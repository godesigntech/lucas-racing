import { after, NextResponse, type NextRequest } from "next/server"
import { z } from "zod"

import { notifyPaymentReceived } from "@/lib/email/notifications"
import { siteUrl } from "@/lib/email/send"
import { applySession } from "@/lib/payments/order-payments"
import { isPaymentAccount, stripeFor } from "@/lib/payments/stripe"
import { createAdminClient } from "@/lib/supabase/admin"

/**
 * Where Stripe sends the customer after paying. The payment is checked with Stripe and saved
 * here too, so the order shows it at once without waiting for the webhook.
 */
export async function GET(request: NextRequest) {
  const orders = NextResponse.redirect(siteUrl("/account/orders"))
  const id = z.uuid().safeParse(request.nextUrl.searchParams.get("payment"))
  if (!id.success) return orders

  try {
    const { data: payment } = await createAdminClient()
      .from("order_payments")
      .select("account, stripe_session_id, orders(order_number)")
      .eq("id", id.data)
      .maybeSingle()
    if (!payment?.stripe_session_id || !payment.orders || !isPaymentAccount(payment.account)) return orders
    // The session id is only known to Stripe and the customer who paid.
    if (payment.stripe_session_id !== request.nextUrl.searchParams.get("session")) return orders

    const page = siteUrl(`/account/orders/${encodeURIComponent(payment.orders.order_number)}`)
    try {
      const session = await stripeFor(payment.account).checkout.sessions.retrieve(payment.stripe_session_id)
      const recorded = await applySession(payment.account, session)
      if (recorded) after(() => notifyPaymentReceived(recorded))
      if (session.status !== "complete") return NextResponse.redirect(page)
      return NextResponse.redirect(`${page}?payment=${session.payment_status === "paid" ? "received" : "processing"}`)
    } catch (cause) {
      // The webhook will still record it.
      console.error("Could not check a payment on return", cause)
      return NextResponse.redirect(`${page}?payment=processing`)
    }
  } catch (cause) {
    console.error("Payment return failed", cause)
    return orders
  }
}
