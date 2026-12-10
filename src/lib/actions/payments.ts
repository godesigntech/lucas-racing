"use server"

import { z } from "zod"

import { getCurrentUser } from "@/lib/auth/session"
import { isDemoMode } from "@/lib/demo/mode"
import { startPayment } from "@/lib/payments/order-payments"
import { paymentAccounts } from "@/lib/payments/split"
import { toOrder } from "@/lib/supabase/mappers"
import { createClient } from "@/lib/supabase/server"
import type { ActionResult } from "@/types/account"

import { failure } from "./result"

const inputSchema = z.object({
  orderNumber: z.string().min(1).max(40),
  account: z.enum(paymentAccounts),
  kind: z.enum(["deposit", "balance", "full"]),
})

/** Opens Stripe's payment page for the signed-in customer's own order. The amount is worked out here, never sent by the browser. */
export async function payForOrder(input: z.infer<typeof inputSchema>): Promise<ActionResult<{ url: string }>> {
  if (isDemoMode()) return failure("Payments aren't available in demo mode.")
  const user = await getCurrentUser()
  if (!user) return failure("Please log in to pay for your order.")
  const parsed = inputSchema.safeParse(input)
  if (!parsed.success) return failure("We couldn't open the payment page. Please reload and try again.")

  try {
    const supabase = await createClient()
    const { data, error } = await supabase
      .from("orders")
      .select("*, order_items(*), order_status_events(*)")
      .eq("order_number", parsed.data.orderNumber)
      .eq("user_id", user.id)
      .maybeSingle()
    if (error) throw error
    if (!data) return failure("We couldn't find that order.")
    const result = await startPayment(toOrder(data), parsed.data.account, parsed.data.kind)
    return result.ok ? { ok: true, data: { url: result.url } } : failure(result.message)
  } catch (cause) {
    console.error("Could not start a payment", cause)
    return failure("We couldn't open the payment page. Please try again in a moment.")
  }
}
