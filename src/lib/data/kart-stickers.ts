import "server-only"

import { createHash } from "node:crypto"

import { cacheLife, cacheTag } from "next/cache"

import { requireFullAdmin } from "@/lib/auth/session"
import { isDemoMode } from "@/lib/demo/mode"
import { DEFAULT_KART_DESIGNS_PER_DAY } from "@/lib/kart-stickers/options"
import { isKartSizeClass, kartPositions, toPartChoices, type KartKit, type KartPart, type KartPosition } from "@/lib/kart-stickers/parts"
import { canCreateAccounts, createAdminClient } from "@/lib/supabase/admin"
import type { KartStickerDesignRow } from "@/lib/supabase/database.types"
import { createClient, createPublicClient } from "@/lib/supabase/server"
import type { KartDesign } from "@/types/kart-stickers"

import { cacheTags } from "./cache-tags"
import { isMissingTable } from "./schema-state"

const LINK_SECONDS = 60 * 60

export interface KartStickerCatalog {
  parts: KartPart[]
  kits: KartKit[]
}

/**
 * The live kart sticker parts and kits, for the designer. Empty until the
 * kart_sticker_parts migration has run (the designer then offers the whole-kit layouts only).
 */
export async function getKartStickerCatalog(): Promise<KartStickerCatalog> {
  "use cache"
  cacheTag(cacheTags.kartStickers)
  cacheLife("hours")

  if (isDemoMode()) return { parts: [], kits: [] }
  const supabase = createPublicClient()
  const [parts, kits, kitParts] = await Promise.all([
    supabase.from("kart_sticker_parts").select("code, size_class, position, model, outline_url, width_mm, height_mm").eq("is_active", true).order("sort_order"),
    supabase.from("kart_sticker_kits").select("id, size_class, name").eq("is_active", true).order("sort_order"),
    supabase.from("kart_sticker_kit_parts").select("kit_id, position, part_code"),
  ])
  const error = parts.error ?? kits.error ?? kitParts.error
  if (error) {
    if (isMissingTable(error)) return { parts: [], kits: [] }
    throw new Error(`Could not load the kart sticker parts: ${error.message}`)
  }

  const liveParts: KartPart[] = (parts.data ?? []).flatMap((row) =>
    isKartSizeClass(row.size_class) && kartPositions.includes(row.position as KartPosition) && row.outline_url
      ? [
          {
            code: row.code,
            sizeClass: row.size_class,
            position: row.position as KartPosition,
            model: row.model,
            outlineUrl: row.outline_url,
            widthMm: row.width_mm,
            heightMm: row.height_mm,
          },
        ]
      : [],
  )
  const live = new Set(liveParts.map((part) => part.code))
  const liveKits: KartKit[] = (kits.data ?? []).flatMap((row) => {
    if (!isKartSizeClass(row.size_class)) return []
    // A kit only offers its live parts; a kit with none isn't shown.
    const chosen = Object.fromEntries(
      (kitParts.data ?? []).filter((link) => link.kit_id === row.id && live.has(link.part_code)).map((link) => [link.position, link.part_code]),
    ) as KartKit["parts"]
    return Object.keys(chosen).length ? [{ id: row.id, sizeClass: row.size_class, name: row.name, parts: chosen }] : []
  })
  return { parts: liveParts, kits: liveKits }
}

/** A part as Admin > Kart stickers shows it: live or not, with its template files. */
export interface AdminKartPart extends KartPart {
  isActive: boolean
  status: "held" | "outstanding"
  statusNote: string
  templateCount: number
}

export interface AdminKartKit extends KartKit {
  isActive: boolean
}

/** Every part and kit, live or not, for Admin > Kart stickers. Null until the migration has run. */
export async function getKartStickerAdmin(): Promise<{ parts: AdminKartPart[]; kits: AdminKartKit[] } | null> {
  await requireFullAdmin()
  const supabase = await createClient()
  const [parts, kits, kitParts] = await Promise.all([
    supabase.from("kart_sticker_parts").select("*").order("sort_order").order("code"),
    supabase.from("kart_sticker_kits").select("*").order("sort_order").order("name"),
    supabase.from("kart_sticker_kit_parts").select("*"),
  ])
  const error = parts.error ?? kits.error ?? kitParts.error
  if (error) {
    if (isMissingTable(error)) return null
    throw new Error(`Could not load the kart sticker parts: ${error.message}`)
  }
  return {
    parts: (parts.data ?? []).flatMap((row) =>
      isKartSizeClass(row.size_class) && kartPositions.includes(row.position as KartPosition)
        ? [
            {
              code: row.code,
              sizeClass: row.size_class,
              position: row.position as KartPosition,
              model: row.model,
              outlineUrl: row.outline_url,
              widthMm: row.width_mm,
              heightMm: row.height_mm,
              isActive: row.is_active,
              status: row.status === "outstanding" ? "outstanding" : "held",
              statusNote: row.status_note,
              templateCount: row.template_paths.length,
            } satisfies AdminKartPart,
          ]
        : [],
    ),
    kits: (kits.data ?? []).flatMap((row) =>
      isKartSizeClass(row.size_class)
        ? [
            {
              id: row.id,
              sizeClass: row.size_class,
              name: row.name,
              isActive: row.is_active,
              parts: Object.fromEntries((kitParts.data ?? []).filter((link) => link.kit_id === row.id).map((link) => [link.position, link.part_code])),
            },
          ]
        : [],
    ),
  }
}

/** The signed-in customer's kart sticker designs (newest first), and how many more they can make today. */
export async function getMyKartStudio(userId: string): Promise<{ designs: KartDesign[]; remaining: number; limit: number }> {
  const setting = Number(process.env.KART_DESIGNS_PER_DAY)
  const limit = Number.isInteger(setting) && setting >= 1 && setting <= 50 ? setting : DEFAULT_KART_DESIGNS_PER_DAY
  const supabase = await createClient()
  const { data, error } = await supabase.from("kart_sticker_designs").select("*").eq("user_id", userId).order("created_at", { ascending: false }).limit(30)
  if (error) throw new Error(`Could not load your designs: ${error.message}`)
  if (!canCreateAccounts) return { designs: (data ?? []).map((row) => ({ ...toKartDesign(row), imageUrl: null })), remaining: 0, limit }

  // Pictures and the daily limit are only readable with the secret key.
  const admin = createAdminClient()
  const since = new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString()
  const key = createHash("sha256").update(`kart:${userId}`).digest("hex")
  const [signed, used] = await Promise.all([
    data?.length ? admin.storage.from("design-uploads").createSignedUrls(data.map((row) => row.image_path), LINK_SECONDS) : Promise.resolve(null),
    admin.from("ai_usage").select("id", { count: "exact", head: true }).eq("visitor_key", key).eq("kind", "kart").gte("created_at", since),
  ])
  const urls = new Map((signed?.data ?? []).flatMap((link) => (link.path && link.signedUrl ? [[link.path, link.signedUrl] as const] : [])))
  return {
    designs: (data ?? []).map((row) => ({ ...toKartDesign(row), imageUrl: urls.get(row.image_path) ?? null })),
    remaining: Math.max(0, limit - (used.count ?? 0)),
    limit,
  }
}

/** A saved design as the page shows it (without its picture link). */
export function toKartDesign(row: Partial<Pick<KartStickerDesignRow, "number_background" | "size_class" | "parts">> & Omit<KartStickerDesignRow, "number_background" | "size_class" | "parts" | "user_id" | "image_path">): Omit<KartDesign, "imageUrl"> {
  return {
    id: row.id,
    layout: row.layout,
    sizeClass: isKartSizeClass(row.size_class) ? row.size_class : null,
    parts: toPartChoices(row.parts),
    kartModel: row.kart_model,
    prompt: row.prompt,
    raceNumber: row.race_number,
    driverName: row.driver_name,
    numberBackground: row.number_background ?? "",
    finish: row.finish as KartDesign["finish"],
    logos: row.logos ?? [],
    createdAt: row.created_at,
  }
}
