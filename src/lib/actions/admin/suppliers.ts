"use server"

import { revalidatePath } from "next/cache"
import { z } from "zod"

import { databaseError, failure, validationError } from "@/lib/actions/result"
import { DEMO_READ_ONLY, isDemoMode } from "@/lib/demo/mode"
import { createClient } from "@/lib/supabase/server"
import type { ActionResult } from "@/types/account"

import { getFullAdmin, NOT_ALLOWED } from "./guard"

const supplierShopSchema = z.object({
  supplierName: z.string().trim().max(80, "Keep the name under 80 characters"),
  orderEmail: z.union([z.literal(""), z.email("Enter a valid email address").trim().toLowerCase()]),
  commissionPercent: z.coerce.number().min(0, "0 to 100").max(100, "0 to 100"),
})

export type SupplierShopValues = z.input<typeof supplierShopSchema>

/** Saves a supplier shop's supplier, order email and the share Lucas Racing keeps. Admins only. */
export async function saveSupplierShop(storeId: string, values: SupplierShopValues): Promise<ActionResult> {
  if (isDemoMode()) return DEMO_READ_ONLY
  if (!(await getFullAdmin())) return NOT_ALLOWED
  const parsed = supplierShopSchema.safeParse(values)
  if (!parsed.success) return validationError(parsed.error)

  const supabase = await createClient()
  const { data, error } = await supabase
    .from("supplier_shops")
    .update({ supplier_name: parsed.data.supplierName, order_email: parsed.data.orderEmail, commission_percent: parsed.data.commissionPercent })
    .eq("store_id", storeId)
    .select("store_id")
    .maybeSingle()
  if (error) return databaseError(error, "We couldn't save the shop.")
  if (!data) return failure("That supplier shop no longer exists.")
  revalidatePath("/admin/suppliers")
  return { ok: true, message: "Shop settings saved." }
}
