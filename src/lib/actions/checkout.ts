"use server"

import { after } from "next/server"

import { getCurrentUser } from "@/lib/auth/session"
import { getSiteSettings } from "@/lib/data/settings"
import { isDemoMode } from "@/lib/demo/mode"
import { notifyOrderPlaced } from "@/lib/email/notifications"
import { createClient } from "@/lib/supabase/server"
import { checkoutSchema, placeOrderSchema, type PlaceOrderInput } from "@/lib/validations/checkout"
import type { ActionResult } from "@/types/account"

import { databaseError, failure, validationError } from "./result"

/** Checks a voucher code for the signed-in customer: its percentage, if it can be used now. */
export async function checkVoucher(code: string): Promise<ActionResult<{ code: string; percentOff: number }>> {
  if (isDemoMode()) return failure("Vouchers aren't available in demo mode.")
  const user = await getCurrentUser()
  if (!user) return failure("Please log in to use a voucher.")
  const trimmed = code.trim()
  if (!/^[A-Za-z0-9-]{6,24}$/.test(trimmed)) return failure("That voucher code isn't valid.")
  const supabase = await createClient()
  const { data, error } = await supabase.rpc("check_voucher", { p_code: trimmed })
  if (error) return databaseError(error, "We couldn't check that voucher. Please try again.")
  const voucher = data?.[0]
  if (!voucher) return failure("That voucher code isn't valid.")
  return { ok: true, data: { code: voucher.code, percentOff: voucher.percent_off } }
}

/** Places an order. Prices are recalculated in the database by public.place_order(). */
export async function placeOrder(input: PlaceOrderInput): Promise<ActionResult<{ orderNumber: string }>> {
  if (isDemoMode()) return { ok: false, message: "Demo mode: orders aren't saved. Connect Supabase to take real orders." }
  const user = await getCurrentUser()
  if (!user) return failure("Please log in to place your order.")
  // Switched off in Admin > Settings > Launches: no orders until it's back on.
  const settings = await getSiteSettings()
  if (!settings.checkoutEnabled) return failure("We're not taking orders online yet. Please send us your basket for a quote.")

  const parsed = placeOrderSchema.safeParse(input)
  if (!parsed.success) return validationError(parsed.error)
  const { items } = parsed.data

  // Helmet orders need a complete profile (phone and full address). Decided from the
  // basket here, not from the browser's flag, so the rule can't be skipped.
  const hasHelmet = items.some((item) => item.kind === "helmet")
  // Paused in Admin > Settings > Launches while new templates are designed.
  if (hasHelmet && !settings.helmetTemplatesLive) return failure("Helmet templates are being redesigned, so helmets can't be ordered just now. Please remove the helmet from your basket.")
  const profileCheck = checkoutSchema.safeParse({ ...parsed.data.checkout, hasHelmet })
  if (!profileCheck.success) return validationError(profileCheck.error)
  const checkout = profileCheck.data

  const supabase = await createClient()
  // place_order() takes helmet builds as { slug, quantity, config }, products as { kind, variant_id, quantity }
  // and kart stickers as { kind, design_id, positions, quantity }.
  const orderItems = items.map((item) =>
    item.kind === "product"
      ? { kind: "product", variant_id: item.variantId, quantity: item.quantity, ...(item.finish ? { finish: item.finish } : {}), ...(item.details?.length ? { details: item.details } : {}) }
      : item.kind === "kart"
        ? { kind: "kart", design_id: item.designId, positions: item.positions, quantity: item.quantity }
        : { slug: item.slug, quantity: item.quantity, config: item.config },
  )
  const orderArgs = {
    p_items: orderItems,
    p_customer: { name: checkout.name, email: checkout.email, phone: checkout.phone },
    p_shipping: checkout.requiresAddress ? checkout.address : {},
    p_delivery_method: checkout.deliveryMethod,
    p_notes: checkout.notes,
    // The week the customer picked. place_order() books the slot under a lock and
    // falls back to the soonest free week if this is missing.
    p_production: {
      start_date: checkout.productionStartDate ?? null,
      rush_tier: checkout.rushTier ?? "standard",
    },
  }
  // With a voucher, the same order goes through place_order_with_voucher(), which applies
  // it in the same transaction (or refuses the whole order if the voucher can't be used).
  const voucherCode = parsed.data.voucherCode?.trim()
  const { data, error } = voucherCode
    ? await supabase.rpc("place_order_with_voucher", { ...orderArgs, p_voucher: voucherCode })
    : await supabase.rpc("place_order", orderArgs)

  if (error) return databaseError(error, "We couldn't place your order. Please try again.")
  const order = data?.[0]
  if (!order) return failure("We couldn't place your order. Please try again.")

  // Helmet orders always keep the profile complete, so the workshop can reach the customer.
  if (checkout.saveDetails || hasHelmet) {
    const { address } = checkout
    await supabase
      .from("profiles")
      .update({
        full_name: checkout.name,
        phone: checkout.phone,
        ...((checkout.requiresAddress || hasHelmet) && {
          address_line1: address.line1,
          address_line2: address.line2,
          city: address.city,
          county: address.county,
          postcode: address.postcode,
          country: address.country || "United Kingdom",
        }),
      })
      .eq("id", user.id)
  }

  // Confirmation to the customer and an alert to the workshop, after the response is sent.
  const { data: placed } = await supabase
    .from("orders")
    .select("id, order_number, customer_name, customer_email, delivery_label, total, order_items(product_name, quantity, line_total, configuration, line_kind, store_id)")
    .eq("id", order.order_id)
    .single()
  if (placed) {
    after(() =>
      notifyOrderPlaced({
        id: placed.id,
        orderNumber: placed.order_number,
        customerName: placed.customer_name,
        customerEmail: placed.customer_email,
        deliveryLabel: placed.delivery_label,
        total: Number(placed.total),
        hasHelmets: placed.order_items.some((item) => item.line_kind === "helmet"),
        items: placed.order_items.map((item) => ({
          name: item.product_name,
          quantity: item.quantity,
          lineTotal: Number(item.line_total),
          storeId: item.store_id,
          summary: ((item.configuration as { summary?: { label: string; value: string }[] })?.summary ?? []),
        })),
      }),
    )
  }

  return { ok: true, data: { orderNumber: order.order_number } }
}
