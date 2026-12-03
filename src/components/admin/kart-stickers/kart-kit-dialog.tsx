"use client"

import { useState, useTransition } from "react"
import { Loader2 } from "lucide-react"
import { toast } from "react-toastify"

import { Button } from "@/components/ui/button"
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog"
import { Input } from "@/components/ui/input"
import { saveKartKit } from "@/lib/actions/admin/kart-stickers"
import type { AdminKartKit, AdminKartPart } from "@/lib/data/kart-stickers"
import { kartPositionLabels, kartPositions, kartSizeClasses, kartSizeLabels, type KartPosition, type KartSizeClass } from "@/lib/kart-stickers/parts"

type KitParts = Record<KartPosition, string>

/**
 * Adds or edits a kit: a ready-made set of parts customers can start from ("Start from
 * your kart"). Each position takes any part for that size of kart, so mixed karts (e.g. a
 * KG 507 nose with a KG 506 Nassau) can have their own kit.
 */
export function KartKitDialog({ trigger, parts, kit, sizeClass: initialSize }: { trigger: React.ReactNode; parts: AdminKartPart[]; kit?: AdminKartKit; sizeClass: KartSizeClass }) {
  const empty: KitParts = { nassau: "", front: "", "left-pod": "", "right-pod": "", rear: "" }
  const [open, setOpen] = useState(false)
  const [sizeClass, setSizeClass] = useState<KartSizeClass>(kit?.sizeClass ?? initialSize)
  const [name, setName] = useState(kit?.name ?? "")
  const [chosen, setChosen] = useState<KitParts>({ ...empty, ...kit?.parts })
  const [pending, startTransition] = useTransition()

  function save() {
    startTransition(async () => {
      try {
        const result = await saveKartKit(kit?.id ?? null, { sizeClass, name, parts: chosen })
        if (!result.ok) {
          toast.error(result.message)
          return
        }
        toast.success(result.message)
        setOpen(false)
        if (!kit) {
          setName("")
          setChosen(empty)
        }
      } catch {
        toast.error("That didn't save. Check your connection and try again.")
      }
    })
  }

  return (
    <Dialog open={open} onOpenChange={(next) => !pending && setOpen(next)}>
      <DialogTrigger asChild>{trigger}</DialogTrigger>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>{kit ? `Edit ${kit.name}` : "Add a kit"}</DialogTitle>
          <DialogDescription>Customers pick a kit to fill in all its parts at once, then change any part they like.</DialogDescription>
        </DialogHeader>
        <div className="grid gap-4 sm:grid-cols-2">
          <label className="space-y-1.5 text-sm font-medium">
            Kit name
            <Input value={name} onChange={(event) => setName(event.target.value)} maxLength={80} placeholder="e.g. KG 507 / KG 506" />
          </label>
          <label className="space-y-1.5 text-sm font-medium">
            Size of kart
            <select
              value={sizeClass}
              disabled={Boolean(kit)}
              onChange={(event) => {
                setSizeClass(event.target.value as KartSizeClass)
                setChosen(empty)
              }}
              className="h-10 w-full rounded-xl border border-carbon/15 bg-card px-3 font-normal"
            >
              {kartSizeClasses.map((item) => (
                <option key={item} value={item}>
                  {kartSizeLabels[item].label}
                </option>
              ))}
            </select>
          </label>
          {kartPositions.map((position) => {
            const options = parts.filter((part) => part.sizeClass === sizeClass && part.position === position)
            return (
              <label key={position} className="space-y-1.5 text-sm font-medium">
                {kartPositionLabels[position]}
                <select
                  value={chosen[position]}
                  onChange={(event) => setChosen((current) => ({ ...current, [position]: event.target.value }))}
                  className="h-10 w-full rounded-xl border border-carbon/15 bg-card px-3 font-normal"
                >
                  <option value="">None</option>
                  {options.map((part) => (
                    <option key={part.code} value={part.code}>
                      {part.model} ({part.code}){part.isActive ? "" : " – hidden"}
                    </option>
                  ))}
                </select>
              </label>
            )
          })}
        </div>
        <DialogFooter>
          <Button type="button" variant="outline" disabled={pending} onClick={() => setOpen(false)}>
            Cancel
          </Button>
          <Button type="button" disabled={pending} onClick={save}>
            {pending && <Loader2 className="animate-spin" aria-hidden />}
            {kit ? "Save kit" : "Add kit"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
