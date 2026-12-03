"use client"

import { useState, useTransition } from "react"
import { Loader2, PoundSterling } from "lucide-react"
import { toast } from "react-toastify"

import { Button } from "@/components/ui/button"
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog"
import { Input } from "@/components/ui/input"
import { saveKartKitPrices, setKartPartPrices } from "@/lib/actions/admin/kart-stickers"
import { kartSizeLabels, type KartKitPrices, type KartSizeClass } from "@/lib/kart-stickers/parts"
import type { AdminKartPart } from "@/lib/data/kart-stickers"

const show = (value: number | null | undefined) => (value === null || value === undefined ? "" : String(value))

function PriceInput({ label, value, onChange }: { label: string; value: string; onChange: (value: string) => void }) {
  return (
    <label className="space-y-1.5 text-sm font-medium">
      {label}
      <Input type="number" min={0} step={0.01} value={value} onChange={(event) => onChange(event.target.value)} placeholder="Not priced" />
    </label>
  )
}

async function run(action: () => Promise<{ ok: boolean; message?: string }>): Promise<boolean> {
  try {
    const result = await action()
    if (result.ok) toast.success(result.message)
    else toast.error(result.message)
    return result.ok
  } catch {
    toast.error("That didn't save. Check your connection and try again.")
    return false
  }
}

/** One part's prices. Side pods also take the pair price (both pods ordered together). */
export function KartPartPricesDialog({ part }: { part: AdminKartPart }) {
  const pod = part.position === "left-pod" || part.position === "right-pod"
  const [open, setOpen] = useState(false)
  const [white, setWhite] = useState(show(part.priceWhite))
  const [holo, setHolo] = useState(show(part.priceHolo))
  const [pairWhite, setPairWhite] = useState(show(part.pairPriceWhite))
  const [pairHolo, setPairHolo] = useState(show(part.pairPriceHolo))
  const [pending, startTransition] = useTransition()

  return (
    <Dialog open={open} onOpenChange={(next) => !pending && setOpen(next)}>
      <DialogTrigger asChild>
        <Button type="button" variant="ghost" size="icon" aria-label={`Prices for ${part.code}`}>
          <PoundSterling />
        </Button>
      </DialogTrigger>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Prices for {part.code}</DialogTitle>
          <DialogDescription>
            {part.model}. Leave a price empty and customers send this part for a quote instead.{pod ? " The pair price is used when both side pods are ordered together." : ""}
          </DialogDescription>
        </DialogHeader>
        <div className="grid gap-3 sm:grid-cols-2">
          <PriceInput label="White gloss (£)" value={white} onChange={setWhite} />
          <PriceInput label="Holo chrome (£)" value={holo} onChange={setHolo} />
          {pod && <PriceInput label="Pair, white gloss (£)" value={pairWhite} onChange={setPairWhite} />}
          {pod && <PriceInput label="Pair, holo chrome (£)" value={pairHolo} onChange={setPairHolo} />}
        </div>
        <DialogFooter>
          <Button
            type="button"
            disabled={pending}
            onClick={() =>
              startTransition(async () => {
                if (await run(() => setKartPartPrices(part.code, { white, holo, pairWhite: pod ? pairWhite : "", pairHolo: pod ? pairHolo : "" }))) setOpen(false)
              })
            }
          >
            {pending && <Loader2 className="animate-spin" aria-hidden />}
            Save prices
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

/** Full kit prices for one size of kart: a new design, and an identical reprint. */
export function KartKitPricesForm({ sizeClass, prices }: { sizeClass: KartSizeClass; prices: KartKitPrices | undefined }) {
  const [newWhite, setNewWhite] = useState(show(prices?.newWhite))
  const [newHolo, setNewHolo] = useState(show(prices?.newHolo))
  const [reprintWhite, setReprintWhite] = useState(show(prices?.reprintWhite))
  const [reprintHolo, setReprintHolo] = useState(show(prices?.reprintHolo))
  const [pending, startTransition] = useTransition()

  return (
    <form
      onSubmit={(event) => {
        event.preventDefault()
        startTransition(async () => {
          await run(() => saveKartKitPrices(sizeClass, { newWhite, newHolo, reprintWhite, reprintHolo }))
        })
      }}
      className="space-y-3"
    >
      <div className="grid gap-3 sm:grid-cols-4">
        <PriceInput label="New kit, white (£)" value={newWhite} onChange={setNewWhite} />
        <PriceInput label="New kit, holo (£)" value={newHolo} onChange={setNewHolo} />
        <PriceInput label="Reprint, white (£)" value={reprintWhite} onChange={setReprintWhite} />
        <PriceInput label="Reprint, holo (£)" value={reprintHolo} onChange={setReprintHolo} />
      </div>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-xs text-muted-foreground">
          {kartSizeLabels[sizeClass].label} kits: front bumper, Nassau panel and both side pods. The rear bumper is added at its own price. A reprint is the same design ordered again.
        </p>
        <Button type="submit" disabled={pending || !newWhite || !newHolo || !reprintWhite || !reprintHolo}>
          {pending && <Loader2 className="animate-spin" aria-hidden />}
          Save kit prices
        </Button>
      </div>
    </form>
  )
}
