import type { KartFinish } from "@/lib/kart-stickers/options"
import type { KartPartChoice, KartSizeClass } from "@/lib/kart-stickers/parts"

/** One AI kart sticker design, as the customer's page shows it. */
export interface KartDesign {
  id: string
  /** A whole-kit layout id, or "parts" for a design made part by part. */
  layout: string
  /** Part-by-part designs: the kart size and the parts chosen. */
  sizeClass: KartSizeClass | null
  parts: KartPartChoice[]
  kartModel: string
  prompt: string
  raceNumber: string
  driverName: string
  /** The race number's class colour, or "" for the design's own. */
  numberBackground: string
  finish: KartFinish
  /** Storage paths in design-logos. */
  logos: string[]
  /** A short-lived link to the picture, or null if it couldn't be signed. */
  imageUrl: string | null
  createdAt: string
}
