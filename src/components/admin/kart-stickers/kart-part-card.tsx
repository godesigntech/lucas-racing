"use client"

import { FileUp, Trash2 } from "lucide-react"

import { ActiveSwitch } from "@/components/admin/active-switch"
import { ConfirmDialog } from "@/components/admin/confirm-dialog"
import { Button } from "@/components/ui/button"
import { deleteKartPart, setKartPartActive } from "@/lib/actions/admin/kart-stickers"
import type { AdminKartPart } from "@/lib/data/kart-stickers"
import { formatMoney } from "@/lib/format"
import { cn } from "@/lib/utils"

import { KartPartPricesDialog } from "./kart-prices-forms"
import { KartTemplateDialog } from "./kart-template-dialog"

/** One part in Admin > Kart stickers: its outline, model, size, status and live switch. */
export function KartPartCard({ part, models, kitCount }: { part: AdminKartPart; models: string[]; kitCount: number }) {
  return (
    <li className={cn("flex flex-col overflow-hidden rounded-2xl border bg-card", part.isActive ? "border-carbon/15" : "border-dashed border-carbon/20")}>
      <div className="relative aspect-[4/3] bg-white">
        {part.outlineUrl ? (
          // eslint-disable-next-line @next/next/no-img-element -- small SVG outline
          <img src={part.outlineUrl} alt={`${part.code} outline`} className={cn("absolute inset-0 size-full object-contain p-2", !part.isActive && "opacity-50")} />
        ) : (
          <span className="absolute inset-0 grid place-items-center text-xs text-muted-foreground">No template yet</span>
        )}
      </div>
      <div className="flex flex-1 flex-col gap-2 border-t border-carbon/10 p-3">
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0">
            <p className="truncate text-sm font-semibold">{part.model}</p>
            <p className="text-xs text-muted-foreground">
              {part.code}
              {part.widthMm && part.heightMm ? ` · ${part.widthMm} × ${part.heightMm} mm` : ""}
            </p>
          </div>
          {part.outlineUrl && <ActiveSwitch checked={part.isActive} label={`Show ${part.code} in the designer`} onToggle={(next) => setKartPartActive(part.code, next)} />}
        </div>
        <p className="text-xs">
          <span className={cn("rounded-full px-2 py-0.5 font-medium", part.status === "held" ? "bg-emerald-100 text-emerald-800" : "bg-amber-100 text-amber-900")}>
            {part.status === "held" ? "Held" : "Outstanding"}
          </span>{" "}
          <span className="text-muted-foreground">
            {part.templateCount} file{part.templateCount === 1 ? "" : "s"} · in {kitCount} kit{kitCount === 1 ? "" : "s"}
          </span>
        </p>
        <p className="text-xs">
          {part.priceWhite !== null && part.priceWhite !== undefined ? (
            <>
              <span className="font-semibold">{formatMoney(part.priceWhite)}</span> white · <span className="font-semibold">{formatMoney(part.priceHolo ?? 0)}</span> holo
              {part.pairPriceWhite !== null && part.pairPriceWhite !== undefined && <span className="text-muted-foreground"> · pair {formatMoney(part.pairPriceWhite)}</span>}
            </>
          ) : (
            <span className="text-amber-800">Not priced: quote only</span>
          )}
        </p>
        <div className="mt-auto flex items-center gap-1">
          <KartTemplateDialog
            models={models}
            part={part}
            trigger={
              <Button type="button" variant="outline" size="sm" className="flex-1">
                <FileUp /> {part.outlineUrl ? "New template" : "Add template"}
              </Button>
            }
          />
          <KartPartPricesDialog part={part} />
          <ConfirmDialog
            trigger={
              <Button type="button" variant="ghost" size="icon" aria-label={`Remove ${part.code}`}>
                <Trash2 />
              </Button>
            }
            title={`Remove ${part.code}?`}
            description="The part and its template files are deleted, and it's taken out of any kits. Designs customers already made keep their pictures."
            confirmLabel="Remove"
            onConfirm={() => deleteKartPart(part.code)}
          />
        </div>
      </div>
    </li>
  )
}
