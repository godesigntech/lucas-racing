"use client"

import { useEffect, useState, useTransition } from "react"
import Link from "next/link"
import { Check, Loader2, ShoppingBag } from "lucide-react"
import { toast } from "react-toastify"

import { Button } from "@/components/ui/button"
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog"
import { priceKartItems, type KartLinePrice } from "@/lib/actions/kart-basket"
import { basket } from "@/lib/basket/basket-store"
import { formatMoney } from "@/lib/format"
import { kartPositionLabels, type KartPosition } from "@/lib/kart-stickers/parts"
import type { KartDesign } from "@/types/kart-stickers"

/**
 * Buys a kart sticker design: all its parts (a full kit is priced as one) or just the ones
 * needed, e.g. one replacement side pod. The price comes from the server, so it matches
 * checkout, including reprint prices for a design ordered before.
 */
export function AddKartToBasket({ design }: { design: KartDesign }) {
  const [open, setOpen] = useState(false)
  const [positions, setPositions] = useState<KartPosition[]>(() => design.parts.map((part) => part.position))
  const [price, setPrice] = useState<{ key: string; result: KartLinePrice } | null>(null)
  const [added, setAdded] = useState(false)
  const [, startTransition] = useTransition()
  const key = [...positions].sort().join("+")

  useEffect(() => {
    if (!open || positions.length === 0) return
    let cancelled = false
    priceKartItems([{ designId: design.id, positions }])
      .then(([result]) => !cancelled && setPrice({ key, result }))
      .catch(() => !cancelled && setPrice({ key, result: { ok: false, reason: "We couldn't check the price. Check your connection and try again." } }))
    return () => {
      cancelled = true
    }
    // `positions` is captured by `key`.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, key, design.id])

  const current = price?.key === key ? price.result : null
  const loading = open && positions.length > 0 && !current

  function add() {
    if (!current?.ok) return
    startTransition(() => {
      basket.addKart({ designId: design.id, positions, name: current.name })
      setAdded(true)
      toast.success("Added to your basket.")
    })
  }

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        setOpen(next)
        if (next) setAdded(false)
      }}
    >
      <DialogTrigger asChild>
        <Button type="button">
          <ShoppingBag /> Add to basket
        </Button>
      </DialogTrigger>
      <DialogContent className="sm:max-w-md">
        {added ? (
          <>
            <DialogHeader>
              <DialogTitle className="flex items-center gap-2">
                <Check className="size-5 text-emerald-600" aria-hidden /> In your basket
              </DialogTitle>
              <DialogDescription>We check every design and prepare it for print before it&apos;s made.</DialogDescription>
            </DialogHeader>
            <DialogFooter>
              <Button variant="outline" onClick={() => setOpen(false)}>
                Keep designing
              </Button>
              <Button asChild>
                <Link href="/basket">Go to basket</Link>
              </Button>
            </DialogFooter>
          </>
        ) : (
          <>
            <DialogHeader>
              <DialogTitle>Order these stickers</DialogTitle>
              <DialogDescription>Choose the parts to print. Ordering the front bumper, Nassau panel and both side pods together is priced as a full kit.</DialogDescription>
            </DialogHeader>
            <fieldset className="space-y-2">
              <legend className="sr-only">Parts to print</legend>
              {design.parts.map((part) => (
                <label key={part.position} className="flex items-center gap-2 text-sm">
                  <input
                    type="checkbox"
                    className="size-4 accent-[var(--color-carbon,#111412)]"
                    checked={positions.includes(part.position)}
                    onChange={(event) =>
                      setPositions((list) => (event.target.checked ? [...list, part.position] : list.filter((position) => position !== part.position)))
                    }
                  />
                  <span>
                    {kartPositionLabels[part.position]} <span className="text-muted-foreground">({part.model})</span>
                  </span>
                </label>
              ))}
            </fieldset>
            <div className="rounded-2xl bg-carbon/[0.04] p-4">
              {positions.length === 0 ? (
                <p className="text-sm text-muted-foreground">Choose at least one part.</p>
              ) : loading ? (
                <p className="flex items-center gap-2 text-sm text-muted-foreground">
                  <Loader2 className="size-4 animate-spin" aria-hidden /> Checking the price…
                </p>
              ) : current?.ok ? (
                <div className="space-y-1">
                  <p className="flex items-baseline justify-between gap-3">
                    <span className="font-semibold">{current.name}</span>
                    <span className="font-display text-2xl font-bold">{formatMoney(current.unitPrice)}</span>
                  </p>
                  {current.summary
                    .filter((line) => line.label === "Finish" || line.label === "Order")
                    .map((line) => (
                      <p key={line.label} className="text-xs text-muted-foreground">
                        {line.label}: {line.value}
                      </p>
                    ))}
                </div>
              ) : (
                <p className="text-sm text-destructive">{current?.reason}</p>
              )}
            </div>
            <DialogFooter>
              <Button type="button" disabled={!current?.ok || loading} onClick={add}>
                <ShoppingBag /> Add to basket
              </Button>
            </DialogFooter>
          </>
        )}
      </DialogContent>
    </Dialog>
  )
}
