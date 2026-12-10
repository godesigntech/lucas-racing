import { after } from "next/server"
import type Stripe from "stripe"

import { notifyPaymentReceived } from "@/lib/email/notifications"
import { applySession, closePayment } from "@/lib/payments/order-payments"
import type { PaymentAccount } from "@/lib/payments/split"
import { activeAccounts, isPaymentAccount, stripeFor, webhookSecret } from "@/lib/payments/stripe"
import { createAdminClient } from "@/lib/supabase/admin"

/**
 * Stripe's messages about payments: /api/stripe/webhook/howard and /api/stripe/webhook/stephen,
 * one set up in each Stripe account. Anything but a 2xx makes Stripe try again.
 */
export async function POST(request: Request, { params }: RouteContext<"/api/stripe/webhook/[account]">) {
  const { account } = await params
  const secret = isPaymentAccount(account) ? webhookSecret(account) : undefined
  if (!isPaymentAccount(account) || !secret || !activeAccounts().includes(account)) return new Response("Not set up", { status: 404 })

  const body = await request.text()
  let event: Stripe.Event
  try {
    event = await stripeFor(account).webhooks.constructEventAsync(body, request.headers.get("stripe-signature") ?? "", secret)
  } catch {
    return new Response("Invalid signature", { status: 400 })
  }

  try {
    await handle(account, event)
  } catch (cause) {
    console.error(`Stripe webhook ${event.type} failed`, cause)
    return new Response("Failed", { status: 500 })
  }
  return new Response("OK")
}

async function handle(account: PaymentAccount, event: Stripe.Event): Promise<void> {
  switch (event.type) {
    // Klarna can finish a little after the customer does.
    case "checkout.session.completed":
    case "checkout.session.async_payment_succeeded":
    case "checkout.session.expired": {
      const recorded = await applySession(account, event.data.object)
      if (recorded) after(() => notifyPaymentReceived(recorded))
      return
    }
    case "checkout.session.async_payment_failed":
      return closePayment(event.data.object.id)
    case "charge.refunded": {
      const { payment_intent, amount_refunded } = event.data.object
      const intent = typeof payment_intent === "string" ? payment_intent : payment_intent?.id
      if (!intent) return
      const { error } = await createAdminClient().rpc("record_order_refund", { p_account: account, p_intent: intent, p_refunded: amount_refunded / 100 })
      if (error) throw new Error(error.message)
    }
  }
}
