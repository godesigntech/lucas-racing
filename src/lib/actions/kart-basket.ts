"use server"

import { z } from "zod"

import { getCurrentUser } from "@/lib/auth/session"
import { isDemoMode } from "@/lib/demo/mode"
import { kartPositions } from "@/lib/kart-stickers/parts"
import { canCreateAccounts, createAdminClient } from "@/lib/supabase/admin"
import { createClient } from "@/lib/supabase/server"

/** A kart sticker line's live price, from kart_sticker_price() (the same as checkout), or why it can't be bought. */
export type KartLinePrice =
  | { ok: true; unitPrice: number; name: string; summary: { label: string; value: string }[]; imageUrl: string | null; fullKit: boolean; reprint: boolean }
  | { ok: false; reason: string }

const itemsSchema = z
  .array(z.object({ designId: z.uuid(), positions: z.array(z.enum(kartPositions)).min(1).max(5) }))
  .max(20)

/**
 * Prices kart sticker lines for the basket and the designer: each design must be the
 * signed-in customer's own. A reprint of a design they've ordered before is priced as one.
 */
export async function priceKartItems(items: { designId: string; positions: string[] }[]): Promise<KartLinePrice[]> {
  const parsed = itemsSchema.safeParse(items)
  if (!parsed.success) return items.map(() => ({ ok: false, reason: "These stickers couldn't be priced." }))
  if (isDemoMode()) return items.map(() => ({ ok: false, reason: "Ordering is switched off in demo mode." }))
  const user = await getCurrentUser()
  if (!user) return items.map(() => ({ ok: false, reason: "Log in to order your kart stickers." }))

  const supabase = await createClient()
  const results = await Promise.all(
    parsed.data.map(async (item): Promise<KartLinePrice & { imagePath?: string }> => {
      const { data, error } = await supabase.rpc("kart_sticker_price", { p_design: item.designId, p_positions: item.positions })
      if (error || !data) return { ok: false, reason: error?.code === "22023" || error?.code === "28000" ? error.message : "These stickers couldn't be priced. Please try again." }
      const price = data as { unit_price: number | string; name: string; summary: { label: string; value: string }[]; image_path: string; full_kit: boolean; reprint: boolean }
      return {
        ok: true,
        unitPrice: Number(price.unit_price),
        name: price.name,
        summary: price.summary,
        imageUrl: null,
        imagePath: price.image_path,
        fullKit: price.full_kit,
        reprint: price.reprint,
      }
    }),
  )

  // The designs' pictures are private: short-lived links for the basket thumbnails.
  const paths = results.flatMap((result) => (result.ok && result.imagePath ? [result.imagePath] : []))
  const links = new Map<string, string>()
  if (paths.length && canCreateAccounts) {
    const { data } = await createAdminClient().storage.from("design-uploads").createSignedUrls(paths, 60 * 60)
    for (const link of data ?? []) if (link.path && link.signedUrl) links.set(link.path, link.signedUrl)
  }
  return results.map((result) => {
    if (!result.ok) return result
    const { imagePath, ...rest } = result
    return { ...rest, imageUrl: imagePath ? (links.get(imagePath) ?? null) : null }
  })
}
