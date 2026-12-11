import { z } from "zod"

/** The wording on the kart shop page that staff can change in Admin > Page wording. */
export const kartShopTextFields = [
  { name: "eyebrow", label: "Small line above the heading", max: 60, text: "MS Kart shop" },
  { name: "title", label: "Main heading", max: 80, text: "The UK home of MS Kart" },
  {
    name: "intro",
    label: "Introduction",
    max: 400,
    long: true,
    text: "Complete karts, chassis, genuine parts and spares, from the team that has raced and supported MS Kart since 1999.",
  },
  { name: "featuredHeading", label: "Heading above the featured products", max: 80, text: "Picked by the team" },
  { name: "productsHeading", label: "Heading above all the products", max: 80, text: "Karts, parts and accessories" },
] as const satisfies readonly { name: string; label: string; max: number; long?: boolean; text: string }[]

export type KartShopTextKey = (typeof kartShopTextFields)[number]["name"]
export type KartShopText = Record<KartShopTextKey, string>

export const kartShopTextDefaults = Object.fromEntries(kartShopTextFields.map((field) => [field.name, field.text])) as KartShopText

const line = (name: KartShopTextKey) => {
  const { max } = kartShopTextFields.find((field) => field.name === name)!
  return z.string().trim().max(max, `Keep this under ${max} characters`)
}

export const kartShopTextSchema = z.object({
  eyebrow: line("eyebrow"),
  title: line("title"),
  intro: line("intro"),
  featuredHeading: line("featuredHeading"),
  productsHeading: line("productsHeading"),
})

/** Saved wording over the site's own; anything missing or empty shows the site's own. */
export function toKartShopText(content: unknown): KartShopText {
  const saved = (content ?? {}) as Record<string, unknown>
  const text = { ...kartShopTextDefaults }
  for (const { name } of kartShopTextFields) {
    const value = saved[name]
    if (typeof value === "string" && value.trim()) text[name] = value
  }
  return text
}
