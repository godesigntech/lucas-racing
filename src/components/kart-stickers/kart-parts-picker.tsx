"use client"

import { useMemo, useRef } from "react"
import { Check, Info } from "lucide-react"

import { kartPositionLabels, kartPositions, kartSizeClasses, kartSizeLabels, type KartKit, type KartPart, type KartPosition, type KartSizeClass } from "@/lib/kart-stickers/parts"
import { cn } from "@/lib/utils"

export type PartsValue = Record<KartPosition, string>

interface KartPartsPickerProps {
  parts: KartPart[]
  kits: KartKit[]
  sizeClass: KartSizeClass
  value: PartsValue
  onSizeClassChange: (sizeClass: KartSizeClass) => void
  onChange: (value: PartsValue) => void
  /** A kit was chosen: its name, for the "your kart" field. */
  onKitChosen?: (kit: KartKit) => void
  error?: string
}

const emptyParts: PartsValue = { nassau: "", front: "", "left-pod": "", "right-pod": "", rear: "" }

/** The kit's parts, every position filled from it (or left out). */
export function partsFromKit(kit: KartKit): PartsValue {
  return { ...emptyParts, ...kit.parts }
}

/**
 * Step 1 of the kart sticker designer, part by part: the size of kart, an optional kit to
 * start from, then a model for each sticker position. Untick any part that isn't needed,
 * e.g. to order a single replacement side pod.
 */
export function KartPartsPicker({ parts, kits, sizeClass, value, onSizeClassChange, onChange, onKitChosen, error }: KartPartsPickerProps) {
  const classes = kartSizeClasses.filter((item) => parts.some((part) => part.sizeClass === item))
  const classKits = useMemo(() => kits.filter((kit) => kit.sizeClass === sizeClass), [kits, sizeClass])
  const options = useMemo(
    () => Object.fromEntries(kartPositions.map((position) => [position, parts.filter((part) => part.sizeClass === sizeClass && part.position === position)])) as Record<KartPosition, KartPart[]>,
    [parts, sizeClass],
  )
  // The last model picked for each position, to bring back when it's ticked again.
  const remembered = useRef<Partial<PartsValue>>({})
  const matchingKit = classKits.find((kit) => kartPositions.every((position) => (kit.parts[position] ?? "") === value[position]))

  function choose(position: KartPosition, code: string) {
    const next = { ...value, [position]: code }
    if (code) remembered.current[position] = code
    // Side pods come in pairs: picking one side's model picks the same model on the other.
    const other: KartPosition | null = position === "left-pod" ? "right-pod" : position === "right-pod" ? "left-pod" : null
    const model = options[position].find((part) => part.code === code)?.model
    if (other && model && next[other]) {
      const pair = options[other].find((part) => part.model === model)
      if (pair) next[other] = pair.code
    }
    onChange(next)
  }

  function toggle(position: KartPosition, on: boolean) {
    if (!on) return onChange({ ...value, [position]: "" })
    const code = remembered.current[position] ?? matchingKitPart(position) ?? options[position][0]?.code ?? ""
    onChange({ ...value, [position]: code })
  }

  function matchingKitPart(position: KartPosition): string | undefined {
    return classKits.find((kit) => kit.parts[position])?.parts[position]
  }

  return (
    <div className="space-y-4">
      <div className="space-y-2">
        <p className="text-sm font-medium">Size of kart</p>
        <div className="grid grid-cols-3 gap-2">
          {classes.map((item) => (
            <button
              key={item}
              type="button"
              aria-pressed={sizeClass === item}
              onClick={() => onSizeClassChange(item)}
              className={cn(
                "rounded-2xl border px-3 py-2 text-left transition-colors",
                sizeClass === item ? "border-carbon bg-carbon text-paper" : "border-carbon/15 hover:border-carbon/40",
              )}
            >
              <span className="block text-sm font-semibold leading-tight">{kartSizeLabels[item].label}</span>
              <span className={cn("block text-xs leading-snug", sizeClass === item ? "text-paper/70" : "text-muted-foreground")}>{kartSizeLabels[item].hint}</span>
            </button>
          ))}
        </div>
      </div>

      {classKits.length > 0 && (
        <div className="space-y-1.5">
          <label htmlFor="kart-kit" className="text-sm font-medium">
            Start from your kart <span className="font-normal text-muted-foreground">(optional)</span>
          </label>
          <select
            id="kart-kit"
            value={matchingKit?.id ?? ""}
            onChange={(event) => {
              const kit = classKits.find((item) => item.id === event.target.value)
              if (!kit) return
              for (const [position, code] of Object.entries(kit.parts)) if (code) remembered.current[position as KartPosition] = code
              onChange(partsFromKit(kit))
              onKitChosen?.(kit)
            }}
            className="h-10 w-full rounded-xl border border-carbon/15 bg-card px-3 text-sm focus-visible:outline-2 focus-visible:outline-brand-ink"
          >
            <option value="">{matchingKit ? matchingKit.name : "Choose your kart to fill in its parts…"}</option>
            {classKits.map((kit) => (
              <option key={kit.id} value={kit.id}>
                {kit.name}
              </option>
            ))}
          </select>
          <p className="text-xs text-muted-foreground">Fills in the usual parts for that kart. You can still change any part below.</p>
        </div>
      )}

      <fieldset className="space-y-2">
        <legend className="text-sm font-medium">Parts</legend>
        <ul className="divide-y divide-carbon/10 overflow-hidden rounded-2xl border border-carbon/10">
          {kartPositions.map((position) => {
            const available = options[position]
            const code = value[position]
            const chosen = available.find((part) => part.code === code)
            const id = `kart-part-${position}`
            return (
              <li key={position} className={cn("flex items-center gap-3 px-3 py-2.5", !code && "bg-carbon/[0.03]")}>
                <input
                  type="checkbox"
                  id={`${id}-on`}
                  checked={Boolean(code)}
                  disabled={available.length === 0}
                  onChange={(event) => toggle(position, event.target.checked)}
                  className="size-4 shrink-0 accent-[var(--color-carbon,#111412)]"
                  aria-label={`Include the ${kartPositionLabels[position].toLowerCase()}`}
                />
                <span className="grid size-12 shrink-0 place-items-center overflow-hidden rounded-lg border border-carbon/10 bg-white">
                  {chosen?.outlineUrl ? (
                    // eslint-disable-next-line @next/next/no-img-element -- small SVG outline
                    <img src={chosen.outlineUrl} alt="" className="size-full object-contain p-1" />
                  ) : null}
                </span>
                <span className="min-w-0 flex-1 space-y-1">
                  <label htmlFor={id} className={cn("block text-sm font-semibold leading-tight", !code && "text-muted-foreground")}>
                    {kartPositionLabels[position]}
                  </label>
                  {available.length === 0 ? (
                    <span className="block text-xs text-muted-foreground">Not available for this size yet</span>
                  ) : (
                    <select
                      id={id}
                      value={code}
                      onChange={(event) => choose(position, event.target.value)}
                      className="h-9 w-full rounded-lg border border-carbon/15 bg-card px-2 text-sm focus-visible:outline-2 focus-visible:outline-brand-ink"
                    >
                      <option value="">Not needed</option>
                      {available.map((part) => (
                        <option key={part.code} value={part.code}>
                          {part.model} ({part.code})
                        </option>
                      ))}
                    </select>
                  )}
                </span>
                {code && <Check className="size-4 shrink-0 text-brand-ink" aria-hidden />}
              </li>
            )
          })}
        </ul>
        {error && (
          <p role="alert" className="text-xs font-medium text-destructive">
            {error}
          </p>
        )}
      </fieldset>

      <p className="flex items-start gap-2 rounded-xl bg-accent px-3 py-2 text-xs text-accent-foreground">
        <Info className="mt-0.5 size-3.5 shrink-0 text-brand-ink" aria-hidden />
        <span>
          Mix models to match your kart (e.g. a KG 507 front bumper with a KG 506 Nassau panel). Replacing damaged stickers? Keep only the parts you need.
        </span>
      </p>
    </div>
  )
}
