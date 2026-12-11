import "server-only"

import { cacheLife, cacheTag } from "next/cache"

import { isDemoMode } from "@/lib/demo/mode"
import { toKartShopText, type KartShopText } from "@/lib/page-text/kart-shop"
import { createPublicClient } from "@/lib/supabase/server"

import { cacheTags } from "./cache-tags"
import { isMissingTable } from "./schema-state"

async function readKartShopText(): Promise<KartShopText> {
  if (isDemoMode()) return toKartShopText(null)
  const { data, error } = await createPublicClient().from("page_text").select("content").eq("page", "kart-shop").maybeSingle()
  // Until its migration has run, the page shows the site's own wording.
  if (error && !isMissingTable(error)) throw new Error(`Could not load the page wording: ${error.message}`)
  return toKartShopText(data?.content)
}

/** The kart shop page's wording, edited in Admin > Page wording. */
export async function getKartShopText(): Promise<KartShopText> {
  "use cache"
  cacheTag(cacheTags.pageText)
  cacheLife("hours")
  return readKartShopText()
}

/** The same, always up to date, for editing it. */
export const getKartShopTextForEditing = readKartShopText
