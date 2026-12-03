import { z } from "zod"

import { kartFinishes, MAX_KART_LOGOS, numberBackgrounds, readyKartLayouts } from "@/lib/kart-stickers/options"
import { kartPositions, kartSizeClasses } from "@/lib/kart-stickers/parts"

const logoPath = z.string().regex(/^[0-9a-f-]{36}\/[0-9a-f-]{36}\.(png|jpg|webp)$/, "That logo isn't valid")
/** A part code, or "" when that position isn't wanted. */
const partCode = z.string().regex(/^[A-Za-z0-9-]{0,40}$/, "That part isn't valid")
const readyLayoutIds = new Set(readyKartLayouts.map((layout) => layout.id))

/**
 * What the customer asks the AI to design. Two ways to choose the stickers:
 *  - "parts": a part for each position they want (any model), e.g. just a side pod;
 *  - "layout": one of the whole-kit layouts, for karts not in the parts list.
 */
export const kartDesignSchema = z
  .object({
    mode: z.enum(["parts", "layout"]),
    layout: z.string(),
    sizeClass: z.enum(kartSizeClasses),
    parts: z.object(Object.fromEntries(kartPositions.map((position) => [position, partCode])) as Record<(typeof kartPositions)[number], typeof partCode>),
    kartModel: z.string().trim().min(2, "Tell us your kart's make and model").max(80),
    prompt: z.string().trim().min(10, "Describe the design you'd like, even roughly").max(1000, "Keep the description under 1,000 characters"),
    raceNumber: z
      .string()
      .trim()
      .max(4, "Up to 4 characters")
      .regex(/^[0-9A-Za-z]*$/, "Letters and numbers only"),
    driverName: z.string().trim().max(40, "Keep the name under 40 characters"),
    numberBackground: z.enum(numberBackgrounds.map((item) => item.id) as [string, ...string[]]),
    finish: z.enum(kartFinishes),
    logos: z.array(logoPath).max(MAX_KART_LOGOS, `Add up to ${MAX_KART_LOGOS} logos`),
  })
  .superRefine((values, context) => {
    if (values.mode === "layout" && !readyLayoutIds.has(values.layout)) {
      context.addIssue({ code: "custom", path: ["layout"], message: "Choose a layout" })
    }
    if (values.mode === "parts" && !Object.values(values.parts).some(Boolean)) {
      context.addIssue({ code: "custom", path: ["parts"], message: "Choose at least one part" })
    }
  })

export type KartDesignValues = z.infer<typeof kartDesignSchema>

export const kartRequestSchema = z.object({
  designId: z.uuid(),
  notes: z.string().trim().max(2000, "Keep this under 2,000 characters"),
  /** The parts to print, for designs made part by part; omitted means all of them. */
  positions: z.array(z.enum(kartPositions)).min(1, "Choose at least one part to print").max(5).optional(),
})
