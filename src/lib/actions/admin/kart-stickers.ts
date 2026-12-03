"use server"

import { revalidatePath, updateTag } from "next/cache"

import { databaseError, failure, validationError } from "@/lib/actions/result"
import { cacheTags } from "@/lib/data/cache-tags"
import { DEMO_READ_ONLY, isDemoMode } from "@/lib/demo/mode"
import { outlineToSvg, readPdfOutline } from "@/lib/kart-stickers/pdf-outline"
import { canCreateAccounts, createAdminClient } from "@/lib/supabase/admin"
import { createClient } from "@/lib/supabase/server"
import { isKartSizeClass } from "@/lib/kart-stickers/parts"
import { kartKitPricesSchema, kartKitSchema, kartPartPricesSchema, kartTemplateSchema, type KartKitPricesValues, type KartKitValues, type KartPartPricesValues, type KartTemplateValues } from "@/lib/validations/kart-sticker-admin"
import type { ActionResult } from "@/types/account"

import { getFullAdmin, NOT_ALLOWED } from "./guard"

/** The kart sticker designer reads parts and kits from a tagged cache. */
function refresh() {
  updateTag(cacheTags.kartStickers)
  revalidatePath("/admin/kart-stickers")
}

/**
 * Deletes a preview outline. Storage only deletes files the user can also read, and the
 * public previews have no read rule for staff, so this uses the secret key (callers have
 * already checked the user is an admin).
 */
async function removePreview(outlineUrl: string | null | undefined) {
  const file = outlineUrl?.split("/kart-part-outlines/")[1]
  if (!file || !canCreateAccounts) return
  await createAdminClient().storage.from("kart-part-outlines").remove([decodeURIComponent(file)])
}

const slug = (text: string) =>
  text
    .normalize("NFKD")
    .toUpperCase()
    .replace(/[^A-Z0-9]+/g, "-")
    .replace(/^-|-$/g, "")

/**
 * Adds a template, or a new version of one: the PDF has already been uploaded to the
 * private kart-templates bucket from the browser (uploadedPath). The website reads its
 * cut outline, saves a preview of it, and puts the part live in the designer.
 * Without a code, the part is named from its model and position (e.g. KG-507-FRONT), so
 * uploading the same model and position again replaces its preview.
 */
export async function addKartTemplate(values: KartTemplateValues): Promise<ActionResult<{ code: string }>> {
  if (isDemoMode()) return DEMO_READ_ONLY
  if (!(await getFullAdmin())) return NOT_ALLOWED
  const parsed = kartTemplateSchema.safeParse(values)
  if (!parsed.success) return validationError(parsed.error)
  const input = parsed.data
  const code = (input.code || `${slug(input.model)}-${input.position.toUpperCase()}`).slice(0, 40)

  const supabase = await createClient()
  const { data: file, error: downloadError } = await supabase.storage.from("kart-templates").download(input.uploadedPath)
  if (downloadError || !file) return failure("The uploaded PDF couldn't be read. Please upload it again.")

  let svg: string
  let outline: ReturnType<typeof readPdfOutline>
  try {
    outline = readPdfOutline(new Uint8Array(await file.arrayBuffer()))
    svg = outlineToSvg(outline)
  } catch (error) {
    await supabase.storage.from("kart-templates").remove([input.uploadedPath])
    return failure(error instanceof Error ? error.message : "That PDF couldn't be read.")
  }

  // A new file name each time, so browsers and the cache never show an old preview.
  const outlinePath = `${code.toLowerCase()}-${Date.now()}.svg`
  const outlines = supabase.storage.from("kart-part-outlines")
  const { error: outlineError } = await outlines.upload(outlinePath, new Blob([svg], { type: "image/svg+xml" }), { contentType: "image/svg+xml" })
  if (outlineError) return failure("The preview couldn't be saved. Please try again.")
  const outlineUrl = outlines.getPublicUrl(outlinePath).data.publicUrl

  const { data: existing } = await supabase.from("kart_sticker_parts").select("code, template_paths, outline_url").eq("code", code).maybeSingle()
  const row = {
    size_class: input.sizeClass,
    position: input.position,
    model: input.model,
    outline_url: outlineUrl,
    width_mm: outline.widthMm,
    height_mm: outline.heightMm,
    status: "held",
    status_note: "Added in admin",
    is_active: true,
  }
  const { error } = existing
    ? await supabase
        .from("kart_sticker_parts")
        .update({ ...row, template_paths: [input.uploadedPath, ...existing.template_paths.filter((path) => path !== input.uploadedPath)].slice(0, 20) })
        .eq("code", code)
    : await supabase.from("kart_sticker_parts").insert({ code, ...row, template_paths: [input.uploadedPath], sort_order: 100000 })
  if (error) return databaseError(error, "We couldn't save the template.")

  // The old preview isn't needed once it's replaced (pack previews live with the site's files).
  await removePreview(existing?.outline_url)

  refresh()
  return {
    ok: true,
    message: existing ? `${code} updated with the new template. It's live in the designer.` : `${code} added. It's live in the designer (${outline.widthMm} × ${outline.heightMm} mm).`,
    data: { code },
  }
}

export async function setKartPartActive(code: string, isActive: boolean): Promise<ActionResult> {
  if (isDemoMode()) return DEMO_READ_ONLY
  if (!(await getFullAdmin())) return NOT_ALLOWED
  const supabase = await createClient()
  const { data: part } = await supabase.from("kart_sticker_parts").select("outline_url").eq("code", code).maybeSingle()
  if (!part) return failure("That part no longer exists.")
  if (isActive && !part.outline_url) return failure("This part has no template yet. Upload its PDF first.")
  const { error } = await supabase.from("kart_sticker_parts").update({ is_active: isActive }).eq("code", code)
  if (error) return databaseError(error, "We couldn't update the part.")
  refresh()
  return { ok: true, message: isActive ? `${code} is live in the designer.` : `${code} is hidden from the designer.` }
}

/** Removes a part and its files. Kits lose it; designs already made keep their picture. */
export async function deleteKartPart(code: string): Promise<ActionResult> {
  if (isDemoMode()) return DEMO_READ_ONLY
  if (!(await getFullAdmin())) return NOT_ALLOWED
  const supabase = await createClient()
  const { data, error } = await supabase.from("kart_sticker_parts").delete().eq("code", code).select("template_paths, outline_url").maybeSingle()
  if (error) return databaseError(error, "We couldn't remove the part.")
  if (!data) return failure("That part no longer exists.")
  if (data.template_paths.length) await supabase.storage.from("kart-templates").remove(data.template_paths)
  await removePreview(data.outline_url)
  refresh()
  return { ok: true, message: `${code} removed.` }
}

/** Adds a kit when `id` is null, otherwise updates its name and parts. */
export async function saveKartKit(id: string | null, values: KartKitValues): Promise<ActionResult> {
  if (isDemoMode()) return DEMO_READ_ONLY
  if (!(await getFullAdmin())) return NOT_ALLOWED
  const parsed = kartKitSchema.safeParse(values)
  if (!parsed.success) return validationError(parsed.error)
  const kit = parsed.data
  const supabase = await createClient()

  // Every part must exist, suit this size of kart and sit in its own position.
  const codes = Object.values(kit.parts).filter(Boolean)
  if (codes.length) {
    const { data: rows } = await supabase.from("kart_sticker_parts").select("code, size_class, position").in("code", codes)
    for (const [position, code] of Object.entries(kit.parts)) {
      if (!code) continue
      const row = rows?.find((item) => item.code === code)
      if (!row || row.size_class !== kit.sizeClass || row.position !== position) return failure(`${code} doesn't fit that position on a ${kit.sizeClass} kart.`)
    }
  }

  const kitId = id ?? `${kit.sizeClass}-${slug(kit.name).toLowerCase()}`.slice(0, 80)
  const { error } = id
    ? await supabase.from("kart_sticker_kits").update({ name: kit.name }).eq("id", id)
    : await supabase.from("kart_sticker_kits").insert({ id: kitId, size_class: kit.sizeClass, name: kit.name, sort_order: 100000 })
  if (error) return databaseError(error, error.code === "23505" ? "There's already a kit with that name." : "We couldn't save the kit.")

  const { error: clearError } = await supabase.from("kart_sticker_kit_parts").delete().eq("kit_id", kitId)
  if (clearError) return databaseError(clearError, "We couldn't save the kit's parts.")
  const links = Object.entries(kit.parts)
    .filter(([, code]) => code)
    .map(([position, code]) => ({ kit_id: kitId, position, part_code: code }))
  if (links.length) {
    const { error: linkError } = await supabase.from("kart_sticker_kit_parts").insert(links)
    if (linkError) return databaseError(linkError, "We couldn't save the kit's parts.")
  }

  refresh()
  return { ok: true, message: id ? `${kit.name} saved.` : `${kit.name} added.` }
}

export async function setKartKitActive(id: string, isActive: boolean): Promise<ActionResult> {
  if (isDemoMode()) return DEMO_READ_ONLY
  if (!(await getFullAdmin())) return NOT_ALLOWED
  const supabase = await createClient()
  const { error } = await supabase.from("kart_sticker_kits").update({ is_active: isActive }).eq("id", id)
  if (error) return databaseError(error, "We couldn't update the kit.")
  refresh()
  return { ok: true, message: isActive ? "Kit shown in the designer." : "Kit hidden from the designer." }
}

export async function deleteKartKit(id: string): Promise<ActionResult> {
  if (isDemoMode()) return DEMO_READ_ONLY
  if (!(await getFullAdmin())) return NOT_ALLOWED
  const supabase = await createClient()
  const { data, error } = await supabase.from("kart_sticker_kits").delete().eq("id", id).select("name").maybeSingle()
  if (error) return databaseError(error, "We couldn't remove the kit.")
  if (!data) return failure("That kit no longer exists.")
  refresh()
  return { ok: true, message: `${data.name} removed. Its parts are still available.` }
}

/** Sets one part's prices (empty: not priced, so it can only be quoted). */
export async function setKartPartPrices(code: string, values: KartPartPricesValues): Promise<ActionResult> {
  if (isDemoMode()) return DEMO_READ_ONLY
  if (!(await getFullAdmin())) return NOT_ALLOWED
  const parsed = kartPartPricesSchema.safeParse(values)
  if (!parsed.success) return validationError(parsed.error)
  const value = (input: number | "") => (input === "" ? null : input)
  const supabase = await createClient()
  const { data, error } = await supabase
    .from("kart_sticker_parts")
    .update({
      price_white: value(parsed.data.white),
      price_holo: value(parsed.data.holo),
      pair_price_white: value(parsed.data.pairWhite),
      pair_price_holo: value(parsed.data.pairHolo),
    })
    .eq("code", code)
    .select("code")
    .maybeSingle()
  if (error) return databaseError(error, "We couldn't save the prices.")
  if (!data) return failure("That part no longer exists.")
  refresh()
  return { ok: true, message: `${code} prices saved.` }
}

/** Sets the full kit prices for one size of kart. */
export async function saveKartKitPrices(sizeClass: string, values: KartKitPricesValues): Promise<ActionResult> {
  if (isDemoMode()) return DEMO_READ_ONLY
  if (!(await getFullAdmin())) return NOT_ALLOWED
  if (!isKartSizeClass(sizeClass)) return failure("Unknown size of kart.")
  const parsed = kartKitPricesSchema.safeParse(values)
  if (!parsed.success) return validationError(parsed.error)
  const supabase = await createClient()
  const { error } = await supabase.from("kart_sticker_class_prices").upsert({
    size_class: sizeClass,
    new_white: parsed.data.newWhite,
    new_holo: parsed.data.newHolo,
    reprint_white: parsed.data.reprintWhite,
    reprint_holo: parsed.data.reprintHolo,
  })
  if (error) return databaseError(error, "We couldn't save the kit prices.")
  refresh()
  return { ok: true, message: "Kit prices saved." }
}
