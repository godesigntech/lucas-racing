"use client"

import { useEffect, useState } from "react"

import { priceKartItems, type KartLinePrice } from "@/lib/actions/kart-basket"

import type { KartBasketItem } from "./basket-store"

const lineKey = (item: Pick<KartBasketItem, "designId" | "positions">) => `${item.designId}:${[...item.positions].sort().join("+")}`

/**
 * Live prices for the kart sticker lines in the basket, worked out on the server the same
 * way checkout does (full kit, pair or single parts; new design or reprint).
 */
export function useLiveKartPrices(items: KartBasketItem[]): { prices: Map<string, KartLinePrice>; loaded: boolean } {
  const unique = [...new Map(items.map((item) => [lineKey(item), item])).values()]
  const key = unique.map(lineKey).sort().join(",")
  const [state, setState] = useState<{ key: string; prices: Map<string, KartLinePrice> }>({ key: "", prices: new Map() })
  const [attempt, setAttempt] = useState(0)

  useEffect(() => {
    if (!key) return
    let cancelled = false
    let retry: number | undefined
    priceKartItems(unique.map((item) => ({ designId: item.designId, positions: item.positions })))
      .then((results) => {
        if (cancelled) return
        setState({ key, prices: new Map(unique.map((item, index) => [lineKey(item), results[index]])) })
      })
      .catch(() => {
        // A dropped connection: still loading, ask again shortly.
        if (!cancelled) retry = window.setTimeout(() => setAttempt((count) => count + 1), Math.min(15000, 2000 * 2 ** Math.min(attempt, 3)))
      })
    return () => {
      cancelled = true
      window.clearTimeout(retry)
    }
    // `unique` is derived from `key`.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, attempt])

  return { prices: state.key === key ? state.prices : new Map(), loaded: !key || state.key === key }
}

export { lineKey as kartLineKey }
