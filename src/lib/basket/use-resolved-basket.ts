"use client"

import type { PriceBook } from "@/types/catalog"
import type { CatalogProduct } from "@/types/product"

import { isKartItem, isProductItem, useBasket, useBasketLoaded } from "./basket-store"
import { basketSubtotal, resolveBasketLine, type ResolvedBasketLine } from "./resolve-basket"
import { useLiveKartPrices } from "./use-live-kart-prices"
import { useLiveVariants } from "./use-live-variants"

/**
 * The basket with every line re-priced: helmets against the catalogue passed in,
 * products against live prices and stock, kart stickers priced on the server. `loaded`
 * is false until all are known.
 */
export function useResolvedBasket(products: CatalogProduct[], priceBook: PriceBook) {
  const items = useBasket()
  const basketLoaded = useBasketLoaded()
  const { variants, loaded: variantsLoaded } = useLiveVariants(
    items.filter(isProductItem).map((item) => item.variantId),
  )
  const { prices: kartPrices, loaded: kartLoaded } = useLiveKartPrices(items.filter(isKartItem))

  const lines: ResolvedBasketLine[] = items.map((item) => resolveBasketLine(item, { products, priceBook, variants, kartPrices }))
  return {
    items,
    lines,
    subtotal: basketSubtotal(lines),
    loaded: basketLoaded && variantsLoaded && kartLoaded,
  }
}
