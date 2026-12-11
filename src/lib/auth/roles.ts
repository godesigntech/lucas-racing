import type { StaffRole } from "@/types/account"
import type { StoreId } from "@/types/shop"

/**
 * Shop staff: roles that run one shop's catalogue and nothing else. Teamwear (Wendy) runs
 * the Teamwear shop; Delta (Mary at Delta Racewear) runs the Racewear shop; Kart shop (Howard)
 * runs the MS Kart shop.
 */
const shopStaff: Partial<Record<StaffRole, StoreId>> = {
  teamwear: "teamwear",
  delta: "delta",
  kart_shop: "ms-kart",
}

/** The one shop a staff role runs; shop staff (suppliers) bring their own, set in Admin > Settings. */
export function shopForRole(role: StaffRole | null | undefined, storeId: string | null | undefined): StoreId | null {
  if (role === "shop") return (storeId as StoreId | null | undefined) ?? null
  return (role && shopStaff[role]) ?? null
}

/** The one shop this user manages, or null for Admin, Sales and customers. */
export function staffShop(user: { shop: StoreId | null } | null | undefined): StoreId | null {
  return user?.shop ?? null
}
