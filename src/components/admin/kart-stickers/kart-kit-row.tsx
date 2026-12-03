"use client"

import { Pencil, Trash2 } from "lucide-react"

import { ActiveSwitch } from "@/components/admin/active-switch"
import { ConfirmDialog } from "@/components/admin/confirm-dialog"
import { Button } from "@/components/ui/button"
import { deleteKartKit, setKartKitActive } from "@/lib/actions/admin/kart-stickers"
import type { AdminKartKit, AdminKartPart } from "@/lib/data/kart-stickers"
import { kartPositionLabels, kartPositions } from "@/lib/kart-stickers/parts"

import { KartKitDialog } from "./kart-kit-dialog"

/** One kit in Admin > Kart stickers: its parts, live switch, edit and remove. */
export function KartKitRow({ kit, parts }: { kit: AdminKartKit; parts: AdminKartPart[] }) {
  const liveParts = kartPositions.filter((position) => parts.find((part) => part.code === kit.parts[position])?.isActive)
  return (
    <li className="flex flex-wrap items-center gap-3 px-4 py-3">
      <div className="min-w-0 flex-1">
        <p className="text-sm font-semibold">{kit.name}</p>
        <p className="text-xs text-muted-foreground">
          {kartPositions
            .filter((position) => kit.parts[position])
            .map((position) => `${kartPositionLabels[position]} ${kit.parts[position]}${liveParts.includes(position) ? "" : " (hidden)"}`)
            .join(" · ") || "No parts yet"}
        </p>
      </div>
      <ActiveSwitch checked={kit.isActive} label={`Show ${kit.name} in the designer`} onToggle={(next) => setKartKitActive(kit.id, next)} />
      <KartKitDialog
        kit={kit}
        parts={parts}
        sizeClass={kit.sizeClass}
        trigger={
          <Button type="button" variant="ghost" size="icon" aria-label={`Edit ${kit.name}`}>
            <Pencil />
          </Button>
        }
      />
      <ConfirmDialog
        trigger={
          <Button type="button" variant="ghost" size="icon" aria-label={`Remove ${kit.name}`}>
            <Trash2 />
          </Button>
        }
        title={`Remove ${kit.name}?`}
        description="Only the kit is removed. Its parts stay available in the designer."
        confirmLabel="Remove"
        onConfirm={() => deleteKartKit(kit.id)}
      />
    </li>
  )
}
