import {
  calculateHelmetPrice,
  configurationToLook,
  normaliseConfiguration,
  summariseConfiguration,
} from "@/lib/configurator/helmet-configuration"
import { quoteReasons } from "@/lib/configurator/pricing-rules"
import { isCustomisable, priceFinish } from "@/lib/shop/part-finish"
import { maxQuantity, stockStatus, variantLabel } from "@/lib/shop/stock"
import type { PriceBook } from "@/types/catalog"
import type { ConfigSummaryLine } from "@/types/configurator"
import type { HelmetLook } from "@/types/helmet"
import type { CatalogProduct } from "@/types/product"
import type { ShopProduct, ShopVariant, StockStatus } from "@/types/shop"

import type { KartLinePrice } from "@/lib/actions/kart-basket"

import { isKartItem, isProductItem, type BasketItem, type HelmetBasketItem, type KartBasketItem, type ProductBasketItem } from "./basket-store"
import { kartLineKey } from "./use-live-kart-prices"
import type { LiveVariant } from "./use-live-variants"

export interface ResolvedHelmetLine {
  kind: "helmet"
  available: true
  item: HelmetBasketItem
  product: CatalogProduct
  look: HelmetLook
  summary: ConfigSummaryLine[]
  unitPrice: number
  quantity: number
  lineTotal: number
}

export interface ResolvedProductLine {
  kind: "product"
  available: true
  item: ProductBasketItem
  product: ShopProduct
  variant: ShopVariant
  variantLabel: string
  /** Finish and lacquer lines for a customised part; empty otherwise. */
  finishSummary: ConfigSummaryLine[]
  status: StockStatus
  /** Most that can be ordered now (stock or the per-line limit). */
  maxQuantity: number
  /** The quantity that will be ordered: the basket's, capped at what's in stock. */
  quantity: number
  /** Explains a reduced quantity, e.g. "Only 2 left". */
  note?: string
  unitPrice: number
  lineTotal: number
}

/** Kart stickers from the customer's own design, priced on the server. */
export interface ResolvedKartLine {
  kind: "kart"
  available: true
  item: KartBasketItem
  name: string
  summary: ConfigSummaryLine[]
  imageUrl: string | null
  unitPrice: number
  quantity: number
  lineTotal: number
}

export interface UnavailableLine {
  kind: "helmet" | "product" | "kart"
  available: false
  item: BasketItem
  reason: string
}

export type AvailableLine = ResolvedHelmetLine | ResolvedProductLine | ResolvedKartLine
export type ResolvedBasketLine = AvailableLine | UnavailableLine

export interface CatalogContext {
  products: CatalogProduct[]
  priceBook: PriceBook
  /** Live shop variants, from useLiveVariants(). */
  variants: Map<string, LiveVariant>
  /** Live kart sticker prices, from useLiveKartPrices(). */
  kartPrices?: Map<string, KartLinePrice>
}

function resolveKartLine(item: KartBasketItem, { kartPrices }: CatalogContext): ResolvedBasketLine {
  const price = kartPrices?.get(kartLineKey(item))
  if (!price) return { kind: "kart", available: false, item, reason: "These stickers couldn't be priced, so they won't be ordered." }
  if (!price.ok) return { kind: "kart", available: false, item, reason: price.reason }
  return {
    kind: "kart",
    available: true,
    item,
    name: price.name,
    summary: price.summary.map((line, index) => ({ key: `kart-${index}`, label: line.label, value: line.value })),
    imageUrl: price.imageUrl,
    unitPrice: price.unitPrice,
    quantity: item.quantity,
    lineTotal: price.unitPrice * item.quantity,
  }
}

function resolveHelmetLine(item: HelmetBasketItem, { products, priceBook }: CatalogContext): ResolvedBasketLine {
  const unavailable = { kind: "helmet" as const, available: false as const, item, reason: "This design is no longer available, so it won't be ordered." }
  const product = products.find((candidate) => candidate.slug === item.slug)
  if (!product || !product.models.includes(item.config.model)) return unavailable

  const config = normaliseConfiguration(item.config, product, priceBook)
  const price = calculateHelmetPrice(product, config, priceBook)
  if (!price) return unavailable
  // Bespoke images and dips are priced by hand: these go to the workshop for a quote.
  if (quoteReasons(config, priceBook).length > 0) {
    return { ...unavailable, reason: "This is a bespoke design, so it needs a quote. Open it in the builder and choose Get a quote." }
  }

  return {
    kind: "helmet",
    available: true,
    item: { ...item, config },
    product,
    look: configurationToLook(product, config, priceBook),
    summary: summariseConfiguration(product, config, priceBook),
    unitPrice: price.total,
    quantity: item.quantity,
    lineTotal: price.total * item.quantity,
  }
}

function resolveProductLine(item: ProductBasketItem, { variants, priceBook }: CatalogContext): ResolvedBasketLine {
  const live = variants.get(item.variantId)
  if (!live) return { kind: "product", available: false, item, reason: "This item is no longer available, so it won't be ordered." }
  if (!live.purchasable) return { kind: "product", available: false, item, reason: "This item is ordered directly with our partner." }

  const status = stockStatus(live.variant)
  const max = maxQuantity(live.variant)
  if (max === 0) return { kind: "product", available: false, item, reason: "This item is now out of stock, so it won't be ordered." }

  // A customisable part is always ordered in a finish, priced from the helmet price list.
  let unitPrice = live.variant.price
  let finishSummary: ConfigSummaryLine[] = []
  if (isCustomisable(live.product)) {
    const finish = item.finish ? priceFinish(live.product, item.finish, priceBook) : null
    if (!finish) return { kind: "product", available: false, item, reason: "The finish chosen for this part is no longer available. Please choose it again." }
    unitPrice += finish.extra
    finishSummary = [...finish.summary]
  } else if (item.finish) {
    return { kind: "product", available: false, item, reason: "This part is no longer offered with a custom finish." }
  }

  // Made-to-order details (a visor sticker's design and text) show like a finish.
  for (const [index, detail] of (item.details ?? []).entries()) finishSummary.push({ key: `detail-${index}`, label: detail.label, value: detail.value })

  const quantity = Math.min(item.quantity, max)
  return {
    kind: "product",
    available: true,
    item,
    product: live.product,
    variant: live.variant,
    variantLabel: variantLabel(live.variant),
    finishSummary,
    status,
    maxQuantity: max,
    quantity,
    note: quantity < item.quantity ? `Only ${max} left, so we've reduced the quantity.` : undefined,
    unitPrice,
    lineTotal: unitPrice * quantity,
  }
}

/**
 * Re-prices a basket line against the live catalogue (prices and stock may have
 * changed since it was added). Older helmet lines are brought up to the current format.
 */
export function resolveBasketLine(item: BasketItem, context: CatalogContext): ResolvedBasketLine {
  if (isKartItem(item)) return resolveKartLine(item, context)
  return isProductItem(item) ? resolveProductLine(item, context) : resolveHelmetLine(item, context)
}

export function basketSubtotal(lines: ResolvedBasketLine[]): number {
  return lines.reduce((sum, line) => sum + (line.available ? line.lineTotal : 0), 0)
}

/** What checkout sends to place_order(): helmet builds, product variants (with any finish) and kart stickers. */
export function toOrderItems(lines: AvailableLine[]) {
  return lines.map((line) =>
    line.kind === "product"
      ? { kind: "product" as const, variantId: line.variant.id, quantity: line.quantity, finish: line.item.finish, details: line.item.details }
      : line.kind === "kart"
        ? { kind: "kart" as const, designId: line.item.designId, positions: line.item.positions, quantity: line.quantity }
        : { kind: "helmet" as const, slug: line.item.slug, quantity: line.item.quantity, config: line.item.config },
  )
}
