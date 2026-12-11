import type { StoreId } from "@/types/shop"

/**
 * Staff roles: admins run everything; sales handle orders, customers, messages, quotes and
 * enquiries; teamwear (Wendy) manages Teamwear products and sees Teamwear orders, nothing else;
 * delta (Mary) manages Racewear products; shop is a supplier (e.g. Kodi for Trophies) running
 * one shop: its products, its own order lines, and its sales report; kart_shop (Howard) manages
 * the MS Kart shop's products and its page's wording, nothing else.
 */
export type StaffRole = "admin" | "sales" | "teamwear" | "delta" | "shop" | "kart_shop"

export interface CurrentUser {
  id: string
  email: string
  fullName: string
  /** Admin or Sales: the full staff side (orders, customers, messages...). */
  isAdmin: boolean
  /** Any staff role, Teamwear included: can open the admin panel. */
  isStaff: boolean
  /** Staff role, or null for customers. */
  role: StaffRole | null
  /** The one shop a shop-staff role runs (Teamwear, Delta or a supplier shop), else null. */
  shop: StoreId | null
}

export interface Profile {
  id: string
  email: string
  fullName: string
  phone: string
  addressLine1: string
  addressLine2: string
  city: string
  county: string
  postcode: string
  country: string
  createdAt: string
}

export interface CustomerSummary {
  id: string
  email: string
  fullName: string
  phone: string
  city: string
  postcode: string
  createdAt: string
  orderCount: number
  totalSpent: number
  lastOrderAt: string | null
}

export interface AdminUser {
  email: string
  role: StaffRole
  /** The shop a shop-staff login runs. */
  storeId: StoreId | null
  createdAt: string
}

/** Result shape returned by every Server Action. */
export type ActionResult<T = undefined> =
  | { ok: true; message?: string; data?: T }
  | { ok: false; message: string; fieldErrors?: Record<string, string>; code?: string }
