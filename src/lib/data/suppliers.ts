import "server-only"

import { redirect } from "next/navigation"

import { requireStaff } from "@/lib/auth/session"
import { isDemoMode } from "@/lib/demo/mode"
import { createClient } from "@/lib/supabase/server"
import type { CurrentUser } from "@/types/account"

import { isMissingTable } from "./schema-state"

/** A supplier shop: who supplies it, where its orders go and the share Lucas Racing keeps. */
export interface SupplierShop {
  id: string
  name: string
  supplierName: string
  orderEmail: string
  commissionPercent: number
}

/** One supplier shop's sales for a period, and what that means for paying them. */
export interface SupplierSales {
  storeId: string
  storeName: string
  supplierName: string
  commissionPercent: number
  orders: number
  items: number
  /** Their items in orders that weren't cancelled. */
  sales: number
  /** Of those, in orders marked paid. */
  paidSales: number
  /** Lucas Racing's share of the paid sales. */
  commission: number
  /** What to pay the supplier for the paid sales. */
  owed: number
}

/** Admins (everything) and supplier shop staff (their own shop) only. */
export async function requireSupplierViewer(): Promise<CurrentUser> {
  const user = await requireStaff()
  if (user.role !== "admin" && user.role !== "shop") redirect(user.shop ? "/admin/shop" : "/admin")
  return user
}

/** The first and last day of a month given as "YYYY-MM" (this month if missing or invalid). */
export function monthRange(month: string | undefined): { month: string; from: string; to: string } {
  const now = new Date()
  const valid = month && /^\d{4}-(0[1-9]|1[0-2])$/.test(month) ? month : `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}`
  const [year, monthNumber] = valid.split("-").map(Number)
  const last = new Date(Date.UTC(year, monthNumber, 0)).getUTCDate()
  return { month: valid, from: `${valid}-01`, to: `${valid}-${String(last).padStart(2, "0")}` }
}

/** The supplier shops (admins see all, shop staff their own) and their sales for the month. */
export async function getSupplierOverview(month: string | undefined): Promise<{ user: CurrentUser; range: ReturnType<typeof monthRange>; shops: SupplierShop[]; sales: SupplierSales[]; ready: boolean }> {
  const user = await requireSupplierViewer()
  const range = monthRange(month)
  if (isDemoMode()) return { user, range, shops: [], sales: [], ready: true }
  const supabase = await createClient()
  // Row level security limits shop staff to their own shop.
  const [shops, stores, sales] = await Promise.all([
    supabase.from("supplier_shops").select("*"),
    supabase.from("stores").select("id, name, sort_order").order("sort_order"),
    supabase.rpc("supplier_sales", { p_from: range.from, p_to: range.to }),
  ])
  const error = shops.error ?? stores.error ?? sales.error
  if (error) {
    if (isMissingTable(error)) return { user, range, shops: [], sales: [], ready: false }
    throw new Error(`Could not load the supplier shops: ${error.message}`)
  }
  return {
    user,
    range,
    ready: true,
    shops: (stores.data ?? []).flatMap((store) => {
      const row = shops.data?.find((shop) => shop.store_id === store.id)
      return row ? [{ id: store.id, name: store.name, supplierName: row.supplier_name, orderEmail: row.order_email, commissionPercent: Number(row.commission_percent) }] : []
    }),
    sales: (sales.data ?? []).map((row) => {
      const percent = Number(row.commission_percent)
      const paid = Number(row.paid_sales)
      const commission = Math.round(paid * percent) / 100
      return {
        storeId: row.store_id,
        storeName: row.store_name,
        supplierName: row.supplier_name,
        commissionPercent: percent,
        orders: Number(row.orders),
        items: Number(row.items),
        sales: Number(row.sales),
        paidSales: paid,
        commission,
        owed: Math.round((paid - commission) * 100) / 100,
      }
    }),
  }
}
