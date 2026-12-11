"use server"

import { updateTag } from "next/cache"

import { databaseError, validationError } from "@/lib/actions/result"
import { getCurrentUser } from "@/lib/auth/session"
import { cacheTags } from "@/lib/data/cache-tags"
import { DEMO_READ_ONLY, isDemoMode } from "@/lib/demo/mode"
import { kartShopTextFields, kartShopTextSchema, type KartShopText } from "@/lib/page-text/kart-shop"
import { createClient } from "@/lib/supabase/server"
import type { ActionResult } from "@/types/account"

import { NOT_ALLOWED } from "./guard"

/** Saves the kart shop page's wording. Admins and the kart shop's staff. An empty field goes back to the site's own wording. */
export async function saveKartShopText(values: KartShopText): Promise<ActionResult> {
  if (isDemoMode()) return DEMO_READ_ONLY
  const user = await getCurrentUser()
  if (user?.role !== "admin" && user?.role !== "kart_shop") return NOT_ALLOWED
  const parsed = kartShopTextSchema.safeParse(values)
  if (!parsed.success) return validationError(parsed.error)

  // Only wording that differs from the site's own is stored.
  const content = Object.fromEntries(
    kartShopTextFields.flatMap(({ name, text }) => (parsed.data[name] && parsed.data[name] !== text ? [[name, parsed.data[name]]] : [])),
  )
  const supabase = await createClient()
  const { error } = await supabase.from("page_text").upsert({ page: "kart-shop", content })
  if (error) return databaseError(error, "We couldn't save the wording.")
  updateTag(cacheTags.pageText)
  return { ok: true, message: "Wording saved. It's on the website now." }
}
