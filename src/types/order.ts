import type { KartPartChoice } from "@/lib/kart-stickers/parts"
import type { HelmetLook } from "@/types/helmet"
import type { FinishType } from "@/types/shop"

/**
 * In workshop order. "confirmed" predates the proof workflow and is kept so older
 * orders stay readable; new orders go through the design review and proof steps.
 */
export const orderStatuses = [
  "pending",
  "awaiting_design_review",
  "awaiting_proof_approval",
  "approved_for_production",
  "scheduled",
  "confirmed",
  "in_production",
  "quality_check",
  "ready",
  "shipped",
  "completed",
  "cancelled",
] as const
export type OrderStatus = (typeof orderStatuses)[number]

export const paymentStatuses = ["unpaid", "part_paid", "paid", "refunded"] as const
export type PaymentStatus = (typeof paymentStatuses)[number]

export interface ShippingAddress {
  line1: string
  line2: string
  city: string
  county: string
  postcode: string
  country: string
}

export interface OrderSummaryLine {
  label: string
  value: string
}

export interface OrderItem {
  id: string
  /** A custom helmet build, a shop product (MS Kart part, teamwear…) or kart stickers. */
  kind: "helmet" | "product" | "kart"
  /** Which shop a product came from; null for helmets. */
  storeId: string | null
  /** Product photo at the time of ordering; null for helmets (drawn from look). */
  imageUrl: string | null
  productSlug: string
  productName: string
  /** The build as it was ordered (older orders use the earlier, single-film format). */
  values: Record<string, string | undefined>
  summary: OrderSummaryLine[]
  look: HelmetLook | null
  /** The finish on a customised part (MS Kart parts by HydroKarts). */
  finish?: { type: FinishType; value: string; lacquer: string } | null
  /** Kart stickers: the design's picture (private storage path), kart size and the parts printed. */
  kart?: { imagePath: string; sizeClass: string; parts: KartPartChoice[] } | null
  unitPrice: number
  quantity: number
  lineTotal: number
}

export interface OrderEvent {
  id: number
  status: OrderStatus
  paymentStatus: PaymentStatus | null
  note: string
  createdAt: string
}

export interface OrderListItem {
  id: string
  orderNumber: string
  status: OrderStatus
  paymentStatus: PaymentStatus
  customerName: string
  customerEmail: string
  total: number
  itemCount: number
  createdAt: string
}

export interface Order extends OrderListItem {
  userId: string | null
  customerPhone: string
  shippingAddress: ShippingAddress
  deliveryMethod: string
  deliveryLabel: string
  deliveryPrice: number
  subtotal: number
  customerNotes: string
  adminNotes: string
  updatedAt: string
  items: OrderItem[]
  events: OrderEvent[]
  /** When the helmet goes into the workshop. Null for orders with no custom helmet. */
  productionStartDate: string | null
  estimatedCompletionDate: string | null
  rushTier: string | null
  rushFee: number
  /** 10% of the total, plus the chrome base coat in full for each chrome helmet. */
  depositAmount: number
  /** Taken off by a competition voucher; 0 without one. */
  discountAmount: number
  voucherCode: string | null
  /** Kart parts quantity discount: 2 or more custom-finished parts; 0 without. */
  partsDiscount: number
}
