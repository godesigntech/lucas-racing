/**
 * Kart stickers part by part: the sizes of kart, the five sticker positions, and how a
 * chosen set of parts is laid out on one sheet (the picture the AI designs on, and the
 * preview the customer sees). Shared by the browser and the server.
 */

export const kartSizeClasses = ["full-size", "cadet", "bambino"] as const
export type KartSizeClass = (typeof kartSizeClasses)[number]

export const kartSizeLabels: Record<KartSizeClass, { label: string; hint: string }> = {
  "full-size": { label: "Full-size", hint: "Senior and junior karts" },
  cadet: { label: "Cadet", hint: "Cadet / Mini karts" },
  bambino: { label: "Bambino", hint: "Bambino karts" },
}

/** In the order the steps show them: front of the kart to the back. */
export const kartPositions = ["nassau", "front", "left-pod", "right-pod", "rear"] as const
export type KartPosition = (typeof kartPositions)[number]

export const kartPositionLabels: Record<KartPosition, string> = {
  nassau: "Nassau panel",
  front: "Front bumper",
  "left-pod": "Left side pod",
  "right-pod": "Right side pod",
  rear: "Rear bumper",
}

/** One sticker shape for one position on one bodywork model, as the designer shows it. */
export interface KartPart {
  code: string
  sizeClass: KartSizeClass
  position: KartPosition
  /** The bodywork model it fits, e.g. "KG 507". */
  model: string
  /** Preview outline (SVG). */
  outlineUrl: string | null
  widthMm: number | null
  heightMm: number | null
  /** Prices for one part (null: not priced yet); side pods also have a pair price. */
  priceWhite?: number | null
  priceHolo?: number | null
  pairPriceWhite?: number | null
  pairPriceHolo?: number | null
}

/** Full kit prices for one size of kart: a new design, or an identical reprint. */
export interface KartKitPrices {
  sizeClass: KartSizeClass
  newWhite: number
  newHolo: number
  reprintWhite: number
  reprintHolo: number
}

/** The two priced finishes: white gloss vinyl and holographic chrome gloss. */
export type KartPriceFinish = "white" | "holo"

/** The designer's finish as priced: gloss is white gloss, holographic is holo chrome; matt and chrome are quoted. */
export function priceFinishFor(finish: string): KartPriceFinish | null {
  return finish === "gloss" ? "white" : finish === "holographic" ? "holo" : null
}

/**
 * What a set of parts costs as a new design, the same way kart_sticker_price() works it out
 * on the server: a full kit (front, Nassau, both pods) at the kit price plus the rear; else
 * each part, with both side pods at the pair price. Null when something isn't priced.
 */
export function estimateKartPrice(parts: KartPart[], finish: KartPriceFinish, kits: KartKitPrices[], reprint = false): number | null {
  if (!parts.length) return null
  const has = (position: KartPosition) => parts.some((part) => part.position === position)
  const full = has("front") && has("nassau") && has("left-pod") && has("right-pod")
  let total = 0
  if (full) {
    const kit = kits.find((item) => item.sizeClass === parts[0].sizeClass)
    if (!kit) return null
    total = reprint ? (finish === "white" ? kit.reprintWhite : kit.reprintHolo) : finish === "white" ? kit.newWhite : kit.newHolo
  }
  const pair = has("left-pod") && has("right-pod")
  let podsPriced = false
  for (const part of parts) {
    if (full && part.position !== "rear") continue
    let price: number | null | undefined
    if (pair && (part.position === "left-pod" || part.position === "right-pod")) {
      if (podsPriced) continue
      const left = parts.find((item) => item.position === "left-pod")!
      price = finish === "white" ? left.pairPriceWhite : left.pairPriceHolo
      podsPriced = true
    } else {
      price = finish === "white" ? part.priceWhite : part.priceHolo
    }
    if (price === null || price === undefined) return null
    total += price
  }
  return Math.round(total * 100) / 100
}

/** A ready-made set of parts for a kart. */
export interface KartKit {
  id: string
  sizeClass: KartSizeClass
  name: string
  parts: Partial<Record<KartPosition, string>>
}

/** A part chosen for a design, as saved with it. */
export interface KartPartChoice {
  position: KartPosition
  code: string
  model: string
}

/** Where a part sits on the sheet, as shares of the sheet's width and height. */
export interface SheetBox {
  position: KartPosition
  x: number
  y: number
  width: number
  height: number
}

/**
 * Lays the chosen parts out on a square sheet like the blank kit layouts: the Nassau panel
 * at the top, the front bumper across the middle, and the side pods (with the rear bumper
 * between them) along the bottom. Each part keeps its own proportions inside its box.
 */
export function sheetLayout(parts: Pick<KartPart, "position" | "widthMm" | "heightMm">[]): SheetBox[] {
  const has = (position: KartPosition) => parts.find((part) => part.position === position)
  const allRows: { positions: KartPosition[]; weight: number }[] = [
    { positions: ["nassau"], weight: 0.4 },
    { positions: ["front"], weight: 0.26 },
    { positions: ["left-pod", "rear", "right-pod"], weight: 0.34 },
  ]
  const rows = allRows.map((row) => ({ ...row, positions: row.positions.filter((position) => has(position)) })).filter((row) => row.positions.length > 0)

  const margin = 0.03
  const gap = 0.025
  const total = rows.reduce((sum, row) => sum + row.weight, 0)
  const usable = 1 - margin * 2 - gap * (rows.length - 1)
  const boxes: SheetBox[] = []
  let top = margin
  for (const row of rows) {
    const height = (row.weight / total) * usable
    const width = (1 - margin * 2 - gap * (row.positions.length - 1)) / row.positions.length
    row.positions.forEach((position, index) => {
      const part = has(position)!
      const cell = { x: margin + index * (width + gap), y: top, width, height }
      boxes.push({ position, ...fit(cell, part.widthMm, part.heightMm) })
    })
    top += height + gap
  }
  return boxes
}

/** The largest box with the part's proportions that fits in the cell, centred. */
function fit(cell: { x: number; y: number; width: number; height: number }, widthMm: number | null, heightMm: number | null) {
  if (!widthMm || !heightMm) return cell
  const ratio = widthMm / heightMm
  let width = cell.width
  let height = width / ratio
  if (height > cell.height) {
    height = cell.height
    width = height * ratio
  }
  return { x: cell.x + (cell.width - width) / 2, y: cell.y + (cell.height - height) / 2, width, height }
}

const placeWords: Record<KartPosition, string> = {
  nassau: "at the top",
  front: "across the middle",
  "left-pod": "at the bottom left",
  "right-pod": "at the bottom right",
  rear: "at the bottom centre",
}

/** The parts in words, for the AI: "a Nassau panel for a KG 509 (at the top), …". */
export function describeParts(parts: KartPartChoice[]): string {
  const ordered = kartPositions.flatMap((position) => parts.filter((part) => part.position === position))
  return ordered.map((part) => `a ${kartPositionLabels[part.position].toLowerCase()} for a ${part.model} (${placeWords[part.position]})`).join(", ")
}

/** Reads saved parts ([{ position, code, model }]) from the database, skipping anything malformed. */
export function toPartChoices(value: unknown): KartPartChoice[] {
  if (!Array.isArray(value)) return []
  return value.flatMap((item) => {
    if (!item || typeof item !== "object") return []
    const { position, code, model } = item as Record<string, unknown>
    if (typeof position !== "string" || !kartPositions.includes(position as KartPosition) || typeof code !== "string") return []
    return [{ position: position as KartPosition, code, model: typeof model === "string" ? model : code }]
  })
}

export function isKartSizeClass(value: unknown): value is KartSizeClass {
  return typeof value === "string" && kartSizeClasses.includes(value as KartSizeClass)
}

/** A short name for a set of parts: the model if they all share one, otherwise "Custom set". */
export function partsSetName(parts: KartPartChoice[]): string {
  const models = [...new Set(parts.map((part) => part.model))]
  if (parts.length === 0) return "No parts"
  return models.length === 1 ? models[0] : "Custom set"
}
