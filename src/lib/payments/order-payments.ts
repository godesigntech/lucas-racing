import "server-only"

import type Stripe from "stripe"

import { isDemoMode } from "@/lib/demo/mode"
import { isMissingTable } from "@/lib/data/schema-state"
import { siteUrl } from "@/lib/email/send"
import { createAdminClient } from "@/lib/supabase/admin"
import type { OrderPaymentRow } from "@/lib/supabase/database.types"
import { createClient } from "@/lib/supabase/server"
import type { Order } from "@/types/order"

import { dueShares, sellerNames, type DueShare, type PaymentAccount, type PaymentKind } from "./split"
import { activeAccounts, stripeFor } from "./stripe"

export interface OrderPayment {
  id: string
  account: PaymentAccount
  kind: PaymentKind
  amount: number
  status: "pending" | "paid" | "expired" | "refunded"
  refundedAmount: number
  stripePaymentIntent: string | null
  paidAt: string | null
}

function toPayment(row: OrderPaymentRow): OrderPayment {
  return {
    id: row.id,
    account: row.account as PaymentAccount,
    kind: row.kind as PaymentKind,
    amount: Number(row.amount),
    status: row.status as OrderPayment["status"],
    refundedAmount: Number(row.refunded_amount),
    stripePaymentIntent: row.stripe_payment_intent,
    paidAt: row.paid_at,
  }
}

/** An order's payments, oldest first. Row level security: the customer's own, or any for admins. */
export async function listOrderPayments(orderId: string): Promise<OrderPayment[]> {
  if (isDemoMode()) return []
  const supabase = await createClient()
  const { data, error } = await supabase.from("order_payments").select("*").eq("order_id", orderId).order("created_at")
  if (error) {
    if (isMissingTable(error)) return []
    throw new Error(error.message)
  }
  return data.map(toPayment)
}

/** What's left to pay. A refunded payment still counts, so the customer isn't asked for it again. */
export function orderShares(order: Pick<Order, "items" | "total" | "deliveryPrice" | "partsDiscount" | "depositAmount">, payments: OrderPayment[]): DueShare[] {
  const paid: Record<PaymentAccount, number> = { howard: 0, stephen: 0 }
  for (const payment of payments) if (payment.status === "paid" || payment.status === "refunded") paid[payment.account] += payment.amount
  return dueShares(order, paid)
}

/** Whether an order can still be paid online: not cancelled, refunded or already marked paid. */
export function isPayable(order: Pick<Order, "status" | "paymentStatus">): boolean {
  return order.status !== "cancelled" && (order.paymentStatus === "unpaid" || order.paymentStatus === "part_paid")
}

export type StartResult = { ok: true; url: string } | { ok: false; message: string }

const TRY_AGAIN = "We couldn't open the payment page. Please try again in a moment."

/** Opens a Stripe payment page for one side of an order. The order must already be checked as the customer's own. */
export async function startPayment(order: Order, account: PaymentAccount, kind: PaymentKind): Promise<StartResult> {
  if (!activeAccounts().includes(account)) return { ok: false, message: "Online payment isn't available for this yet. We'll send you a payment link." }
  if (!isPayable(order)) return { ok: false, message: "There's nothing to pay on this order." }

  const payments = await listOrderPayments(order.id)
  const share = orderShares(order, payments).find((entry) => entry.account === account)
  const choice = share?.choices.find((entry) => entry.kind === kind)
  if (!choice) return { ok: false, message: "That's already been paid. Reload the page to see your order." }

  const stripe = stripeFor(account)
  const admin = createAdminClient()

  // A payment page opened earlier is reused, or closed first, so the same thing can't be paid twice.
  const { data: open, error: openError } = await admin
    .from("order_payments")
    .select("*")
    .eq("order_id", order.id)
    .eq("account", account)
    .eq("status", "pending")
    .maybeSingle()
  if (openError) {
    console.error(openError)
    return { ok: false, message: TRY_AGAIN }
  }
  if (open) {
    if (open.stripe_session_id) {
      const session = await stripe.checkout.sessions.retrieve(open.stripe_session_id)
      if (session.status === "complete") {
        await applySession(account, session)
        return {
          ok: false,
          message: session.payment_status === "paid" ? "That's already been paid. Reload the page to see your order." : "Your payment is still being processed. We'll email you when it's through.",
        }
      }
      if (session.status === "open" && session.url && open.kind === kind && Number(open.amount) === choice.amount) return { ok: true, url: session.url }
      if (session.status === "open") await stripe.checkout.sessions.expire(session.id)
    } else if (Date.now() - new Date(open.created_at).getTime() < 60_000) {
      return { ok: false, message: TRY_AGAIN }
    }
    await admin.from("order_payments").update({ status: "expired" }).eq("id", open.id).eq("status", "pending")
  }

  // Saved first: only one can be pending, which stops a double click opening two pages.
  const { data: payment, error } = await admin
    .from("order_payments")
    .insert({ order_id: order.id, account, kind, amount: choice.amount })
    .select("id")
    .single()
  if (error) {
    if (error.code !== "23505") console.error(error)
    return { ok: false, message: TRY_AGAIN }
  }

  try {
    const what = kind === "deposit" ? "Deposit" : kind === "balance" ? "Balance" : "Payment"
    const session = await stripe.checkout.sessions.create(
      {
        mode: "payment",
        client_reference_id: payment.id,
        customer_email: order.customerEmail,
        // Everyone pays the price in pounds, not a converted amount with Stripe's added fee.
        adaptive_pricing: { enabled: false },
        // No payment methods listed: cards, Klarna and the rest come from the account's Stripe dashboard.
        line_items: [
          {
            quantity: 1,
            price_data: {
              currency: "gbp",
              unit_amount: Math.round(choice.amount * 100),
              product_data: { name: `${what} for order ${order.orderNumber}`, description: sellerNames[account] },
            },
          },
        ],
        payment_intent_data: { description: `${what} for order ${order.orderNumber}` },
        metadata: { order_number: order.orderNumber, payment_id: payment.id, kind },
        success_url: `${siteUrl("/api/stripe/return")}?payment=${payment.id}&session={CHECKOUT_SESSION_ID}`,
        cancel_url: siteUrl(`/account/orders/${encodeURIComponent(order.orderNumber)}`),
      },
      { idempotencyKey: payment.id },
    )
    if (!session.url) throw new Error("Stripe returned no payment page.")
    const { error: saveError } = await admin.from("order_payments").update({ stripe_session_id: session.id }).eq("id", payment.id)
    if (saveError) throw new Error(saveError.message)
    return { ok: true, url: session.url }
  } catch (cause) {
    console.error("Stripe checkout failed", cause)
    await admin.from("order_payments").update({ status: "expired" }).eq("id", payment.id).eq("status", "pending")
    return { ok: false, message: TRY_AGAIN }
  }
}

export interface RecordedPayment {
  orderId: string
  account: PaymentAccount
  kind: PaymentKind
  amount: number
}

/**
 * Saves what Stripe says about a payment page. Called when the customer comes back and by
 * the webhook; returns the payment only the first time it's recorded, for the emails.
 * Throws if it can't be saved, so Stripe sends the webhook again.
 */
export async function applySession(account: PaymentAccount, session: Stripe.Checkout.Session): Promise<RecordedPayment | null> {
  const admin = createAdminClient()
  const { data: row, error } = await admin.from("order_payments").select("*").eq("stripe_session_id", session.id).eq("account", account).maybeSingle()
  if (error) throw new Error(error.message)
  // Payments taken in the same Stripe account for something other than the website.
  if (!row) return null

  if (session.payment_status === "paid") {
    const amount = (session.amount_total ?? Math.round(Number(row.amount) * 100)) / 100
    const intent = typeof session.payment_intent === "string" ? session.payment_intent : (session.payment_intent?.id ?? null)
    const { data: outcome, error: recordError } = await admin.rpc("record_order_payment", { p_payment: row.id, p_intent: intent, p_amount: amount })
    if (recordError) throw new Error(recordError.message)
    return outcome === "recorded" ? { orderId: row.order_id, account, kind: row.kind as PaymentKind, amount } : null
  }
  if (session.status === "expired") await closePayment(session.id)
  return null
}

/** A payment page that closed, or a Klarna payment that was declined: the customer can start again. */
export async function closePayment(sessionId: string): Promise<void> {
  const { error } = await createAdminClient().from("order_payments").update({ status: "expired" }).eq("stripe_session_id", sessionId).eq("status", "pending")
  if (error) throw new Error(error.message)
}
