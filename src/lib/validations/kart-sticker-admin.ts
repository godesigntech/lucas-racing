import { z } from "zod"

import { kartPositions, kartSizeClasses } from "@/lib/kart-stickers/parts"

/** A template PDF uploaded in Admin > Kart stickers, for one part. */
export const kartTemplateSchema = z.object({
  sizeClass: z.enum(kartSizeClasses),
  position: z.enum(kartPositions),
  model: z.string().trim().min(1, "Which bodywork model is it for? e.g. KG 507").max(80),
  /** Optional: the part number (e.g. G35). Left empty, it's made from the model and position. */
  code: z
    .string()
    .trim()
    .max(40)
    .regex(/^[A-Za-z0-9-]*$/, "Letters, numbers and dashes only"),
  /** Where the browser put the PDF in the kart-templates bucket. */
  uploadedPath: z.string().regex(/^uploads\/[0-9a-f-]{36}\/[A-Za-z0-9._-]{1,120}\.pdf$/, "Upload the template PDF first"),
})

export type KartTemplateValues = z.infer<typeof kartTemplateSchema>

/** A ready-made set of parts. */
export const kartKitSchema = z.object({
  sizeClass: z.enum(kartSizeClasses),
  name: z.string().trim().min(2, "Give the kit a name, e.g. KG 507 / KG 506").max(80),
  parts: z.object(Object.fromEntries(kartPositions.map((position) => [position, z.string().regex(/^[A-Za-z0-9-]{0,40}$/)])) as Record<(typeof kartPositions)[number], z.ZodString>),
})

export type KartKitValues = z.infer<typeof kartKitSchema>

/** A price in pounds, or "" for not priced yet. */
const price = z.union([z.literal(""), z.coerce.number().min(0, "Can't be negative").max(5000)])

/** One part's prices: white gloss and holo chrome, and the pair prices for side pods. */
export const kartPartPricesSchema = z.object({ white: price, holo: price, pairWhite: price, pairHolo: price })
export type KartPartPricesValues = z.input<typeof kartPartPricesSchema>

/** Full kit prices for one size of kart. */
export const kartKitPricesSchema = z.object({
  newWhite: z.coerce.number().min(0).max(5000),
  newHolo: z.coerce.number().min(0).max(5000),
  reprintWhite: z.coerce.number().min(0).max(5000),
  reprintHolo: z.coerce.number().min(0).max(5000),
})
export type KartKitPricesValues = z.input<typeof kartKitPricesSchema>
