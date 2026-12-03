"use client"

import { useSyncExternalStore } from "react"

import { sameFinish, type PartFinish } from "@/lib/shop/part-finish"
import type { KartPosition } from "@/lib/kart-stickers/parts"
import type { HelmetConfiguration } from "@/types/configurator"
import type { StoreId } from "@/types/shop"

/** A custom helmet build. Lines saved before shop products existed have no `kind`. */
export interface HelmetBasketItem {
  kind?: "helmet"
  id: string
  slug: string
  name: string
  config: HelmetConfiguration
  quantity: number
}

/** A shop product (MS Kart part, teamwear…), identified by the exact variant bought. */
export interface ProductBasketItem {
  kind: "product"
  id: string
  variantId: string
  productSlug: string
  storeId: StoreId
  /** Shown while prices and stock are re-checked; the live values win. */
  name: string
  variantLabel: string
  imageUrl: string | null
  /** The custom finish for a customisable part (MS Kart parts by HydroKarts). */
  finish?: PartFinish
  /** What to make, for a product made to order (a visor sticker's design, colours and text). */
  details?: { label: string; value: string }[]
  quantity: number
}

/** Kart stickers: the customer's own AI design, all its parts or the ones they picked. */
export interface KartBasketItem {
  kind: "kart"
  id: string
  designId: string
  /** The parts to print, e.g. ["left-pod"] for one replacement side pod. */
  positions: KartPosition[]
  /** Shown while the price is checked; the live values win. */
  name: string
  quantity: number
}

export type BasketItem = HelmetBasketItem | ProductBasketItem | KartBasketItem

export function isProductItem(item: BasketItem): item is ProductBasketItem {
  return item.kind === "product"
}

export function isKartItem(item: BasketItem): item is KartBasketItem {
  return item.kind === "kart"
}

/** Helmet builds (lines saved before shop products existed have no kind). */
export function isHelmetItem(item: BasketItem): item is HelmetBasketItem {
  return item.kind === undefined || item.kind === "helmet"
}

/** Per-line limits: helmets are made to order; products are limited by stock too. */
export const MAX_QUANTITY = 10
export const MAX_PRODUCT_QUANTITY = 99

const STORAGE_KEY = "lucas-racing:basket:v1"
const EMPTY: BasketItem[] = []

let items: BasketItem[] | null = null
const listeners = new Set<() => void>()

function read(): BasketItem[] {
  try {
    const parsed: unknown = JSON.parse(window.localStorage.getItem(STORAGE_KEY) ?? "[]")
    return Array.isArray(parsed) ? (parsed as BasketItem[]) : []
  } catch {
    return []
  }
}

function write(next: BasketItem[]) {
  items = next
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(next))
  } catch {
    // Storage can be unavailable (private mode); the basket still works for this visit.
  }
  for (const listener of listeners) listener()
}

function subscribe(listener: () => void) {
  listeners.add(listener)
  const onStorage = (event: StorageEvent) => {
    if (event.key !== STORAGE_KEY) return
    items = read()
    listener()
  }
  window.addEventListener("storage", onStorage)
  return () => {
    listeners.delete(listener)
    window.removeEventListener("storage", onStorage)
  }
}

function getSnapshot() {
  if (items === null) items = read()
  return items
}

const sameConfig = (a: HelmetConfiguration, b: HelmetConfiguration) => JSON.stringify(a) === JSON.stringify(b)

function limitFor(item: BasketItem) {
  return isProductItem(item) ? MAX_PRODUCT_QUANTITY : MAX_QUANTITY
}

/** Basket actions. The basket lives in localStorage until checkout. */
export const basket = {
  /** Adds a helmet build, or adds to the quantity of an identical one. */
  add(item: Omit<HelmetBasketItem, "id" | "quantity" | "kind">, quantity = 1) {
    const current = getSnapshot()
    const existing = current.find(
      (line): line is HelmetBasketItem => isHelmetItem(line) && line.slug === item.slug && sameConfig(line.config, item.config),
    )
    if (existing) {
      basket.setQuantity(existing.id, existing.quantity + quantity)
      return
    }
    write([...current, { ...item, kind: "helmet", id: crypto.randomUUID(), quantity: Math.min(quantity, MAX_QUANTITY) }])
  },
  /** Adds a product variant (in a finish, if chosen), or adds to its quantity. `max` caps it at what's in stock. */
  addProduct(item: Omit<ProductBasketItem, "id" | "quantity" | "kind">, quantity = 1, max = MAX_PRODUCT_QUANTITY) {
    const current = getSnapshot()
    const limit = Math.min(max, MAX_PRODUCT_QUANTITY)
    const existing = current.find(
      (line): line is ProductBasketItem =>
        isProductItem(line) && line.variantId === item.variantId && sameFinish(line.finish, item.finish),
    )
    if (existing) {
      write(current.map((line) => (line.id === existing.id ? { ...existing, ...item, quantity: Math.min(limit, existing.quantity + quantity) } : line)))
      return
    }
    write([...current, { ...item, kind: "product", id: crypto.randomUUID(), quantity: Math.max(1, Math.min(quantity, limit)) }])
  },
  /** Adds kart stickers from a design, or adds to the quantity of the same design and parts. */
  addKart(item: Omit<KartBasketItem, "id" | "quantity" | "kind">, quantity = 1) {
    const current = getSnapshot()
    const positions = [...item.positions].sort()
    const existing = current.find(
      (line): line is KartBasketItem => isKartItem(line) && line.designId === item.designId && [...line.positions].sort().join() === positions.join(),
    )
    if (existing) {
      basket.setQuantity(existing.id, existing.quantity + quantity)
      return
    }
    write([...current, { ...item, kind: "kart", id: crypto.randomUUID(), quantity: Math.min(quantity, MAX_QUANTITY) }])
  },
  setQuantity(id: string, quantity: number) {
    write(
      getSnapshot().map((line) =>
        line.id === id ? { ...line, quantity: Math.max(1, Math.min(limitFor(line), quantity)) } : line,
      ),
    )
  },
  remove(id: string) {
    write(getSnapshot().filter((line) => line.id !== id))
  },
  clear() {
    write([])
  },
}

export function useBasket(): BasketItem[] {
  return useSyncExternalStore(subscribe, getSnapshot, () => EMPTY)
}

const noSubscription = () => () => {}

/**
 * False on the server and during hydration, when the basket (in localStorage) isn't
 * known yet. Pages use it to show a loading state instead of flashing "empty".
 */
export function useBasketLoaded(): boolean {
  return useSyncExternalStore(noSubscription, () => true, () => false)
}

export function useBasketCount(): number {
  return useBasket().reduce((sum, item) => sum + item.quantity, 0)
}
