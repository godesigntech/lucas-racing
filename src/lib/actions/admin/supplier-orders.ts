"use server"

import { revalidatePath } from "next/cache"
import { after } from "next/server"
import { z } from "zod"

import { databaseError, failure, validationError } from "@/lib/actions/result"
import { getCurrentUser } from "@/lib/auth/session"
import { formatUkDateShort } from "@/lib/dates/uk"
import { DEMO_READ_ONLY, isDemoMode } from "@/lib/demo/mode"
import { notifyOrderStatus } from "@/lib/email/notifications"
import { orderStatusMeta } from "@/lib/orders/status"
import { createClient } from "@/lib/supabase/server"
import type { ActionResult } from "@/types/account"

import { supplierStatuses } from "@/lib/orders/supplier"

import { NOT_ALLOWED } from "./guard"

const updateSchema = z.object({
  status: z.enum(supplierStatuses),
  note: z.string().trim().max(1000, "Keep the note under 1,000 characters"),
})

/**
 * Supplier shop staff move an order of their own items along (e.g. Dispatched, with a
 * tracking note). The database checks the order is only their items; the customer gets
 * the usual status email.
 */
export async function supplierUpdateOrder(orderId: string, values: z.input<typeof updateSchema>): Promise<ActionResult> {
  if (isDemoMode()) return DEMO_READ_ONLY
  const user = await getCurrentUser()
  if (user?.role !== "shop") return NOT_ALLOWED
  const parsed = updateSchema.safeParse(values)
  if (!parsed.success) return validationError(parsed.error)

  const supabase = await createClient()
  const { data: current, error: readError } = await supabase
    .from("orders")
    .select("status, order_number, customer_name, customer_email, estimated_completion_date")
    .eq("id", orderId)
    .maybeSingle()
  if (readError || !current) return failure("That order couldn't be found.")

  const { error } = await supabase.rpc("supplier_set_order_status", { p_order: orderId, p_status: parsed.data.status, p_note: parsed.data.note })
  if (error) return databaseError(error, "We couldn't update the order.")

  if (current.status !== parsed.data.status) {
    const meta = orderStatusMeta[parsed.data.status]
    after(() =>
      notifyOrderStatus({
        orderNumber: current.order_number,
        customerName: current.customer_name,
        customerEmail: current.customer_email,
        label: meta.label,
        description: meta.description,
        note: parsed.data.note,
        estimatedCompletionDate: current.estimated_completion_date ? formatUkDateShort(current.estimated_completion_date) : null,
      }),
    )
  }
  revalidatePath(`/admin/orders/${orderId}`)
  revalidatePath("/admin/orders")
  return { ok: true, message: current.status !== parsed.data.status ? "Order updated. The customer has been emailed." : "Note added to the history." }
}

/** A note on an order's history (e.g. posting details) without changing its status. Any order with the supplier's items. */
export async function supplierAddOrderNote(orderId: string, note: string): Promise<ActionResult> {
  if (isDemoMode()) return DEMO_READ_ONLY
  const user = await getCurrentUser()
  if (user?.role !== "shop") return NOT_ALLOWED
  const text = note.trim()
  if (!text || text.length > 1000) return failure("Write a note of up to 1,000 characters.")
  const supabase = await createClient()
  const { error } = await supabase.rpc("supplier_add_order_note", { p_order: orderId, p_note: text })
  if (error) return databaseError(error, "We couldn't add the note.")
  revalidatePath(`/admin/orders/${orderId}`)
  return { ok: true, message: "Note added to the history." }
}
