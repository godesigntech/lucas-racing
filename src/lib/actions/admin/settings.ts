"use server"

import { revalidatePath, updateTag } from "next/cache"

import { databaseError, failure, validationError } from "@/lib/actions/result"
import { cacheTags } from "@/lib/data/cache-tags"
import { DEMO_READ_ONLY, isDemoMode } from "@/lib/demo/mode"
import { fromDeliveryMethods, fromSocialLinks } from "@/lib/supabase/mappers"
import { canCreateAccounts, createAdminClient } from "@/lib/supabase/admin"
import { createClient } from "@/lib/supabase/server"
import {
  adminEmailSchema,
  businessSchema,
  deliveryMethodsSchema,
  socialLinksSchema,
  staffRoles,
  type AdminEmailValues,
  type BusinessValues,
  type DeliveryMethodsValues,
  type SocialLinksValues,
} from "@/lib/validations/admin"
import type { ActionResult, StaffRole } from "@/types/account"
import type { PartsDiscountTier, SocialIconName } from "@/types/settings"

import { getFullAdmin, NOT_ALLOWED } from "./guard"

const socialLabels: Record<SocialIconName, string> = {
  instagram: "Instagram",
  facebook: "Facebook",
  youtube: "YouTube",
  tiktok: "TikTok",
  whatsapp: "WhatsApp",
}

const roleNames: Record<StaffRole, string> = { admin: "an admin", sales: "sales", teamwear: "Teamwear", delta: "Delta Racewear", shop: "shop staff", kart_shop: "Kart shop" }

function refreshSettings() {
  updateTag(cacheTags.settings)
  revalidatePath("/admin/settings")
}

function slugify(value: string): string {
  return value
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "")
    .slice(0, 40)
}

export async function updateBusinessDetails(values: BusinessValues): Promise<ActionResult> {
  if (isDemoMode()) return DEMO_READ_ONLY
  if (!(await getFullAdmin())) return NOT_ALLOWED
  const parsed = businessSchema.safeParse(values)
  if (!parsed.success) return validationError(parsed.error)
  const data = parsed.data

  const supabase = await createClient()
  const { error } = await supabase
    .from("site_settings")
    .update({
      business_name: data.businessName,
      partner_name: data.partnerName,
      contact_email: data.contactEmail,
      payment_emails: data.paymentEmails,
      contact_phone: data.contactPhone,
      location: data.location,
      address_note: data.addressNote,
      opening_hours: data.openingHours,
      event_name: data.eventName,
      event_dates: data.eventDates,
      show_event_banner: data.showEventBanner,
    })
    .eq("id", 1)
  if (error) return databaseError(error, "We couldn't save the settings.")
  refreshSettings()
  return { ok: true, message: "Business details saved." }
}

export async function updateSocialLinks(values: SocialLinksValues): Promise<ActionResult> {
  if (isDemoMode()) return DEMO_READ_ONLY
  if (!(await getFullAdmin())) return NOT_ALLOWED
  const parsed = socialLinksSchema.safeParse(values)
  if (!parsed.success) return validationError(parsed.error)

  const supabase = await createClient()
  const { error } = await supabase
    .from("site_settings")
    .update({
      social_links: fromSocialLinks(
        parsed.data.links.map((link) => ({ ...link, label: link.icon === "whatsapp" && link.label ? link.label : socialLabels[link.icon] })),
      ),
    })
    .eq("id", 1)
  if (error) return databaseError(error, "We couldn't save the social links.")
  refreshSettings()
  return { ok: true, message: "Social links saved." }
}

export async function updateDeliveryMethods(values: DeliveryMethodsValues): Promise<ActionResult> {
  if (isDemoMode()) return DEMO_READ_ONLY
  if (!(await getFullAdmin())) return NOT_ALLOWED
  const parsed = deliveryMethodsSchema.safeParse(values)
  if (!parsed.success) return validationError(parsed.error)
  if (!parsed.data.methods.some((method) => method.active)) {
    return failure("Keep at least one delivery option switched on so customers can check out.")
  }

  // New rows get an id from their name; existing ids never change, so past orders stay linked.
  const used = new Set<string>()
  const methods = parsed.data.methods.map((method) => {
    let id = method.id || slugify(method.label) || "delivery"
    while (used.has(id)) id = `${id}-2`
    used.add(id)
    return { ...method, id }
  })

  const supabase = await createClient()
  const { error } = await supabase
    .from("site_settings")
    .update({ delivery_methods: fromDeliveryMethods(methods) })
    .eq("id", 1)
  if (error) return databaseError(error, "We couldn't save the delivery options.")
  refreshSettings()
  return { ok: true, message: "Delivery options saved." }
}

export async function addAdmin(values: AdminEmailValues): Promise<ActionResult> {
  if (isDemoMode()) return DEMO_READ_ONLY
  const admin = await getFullAdmin()
  if (!admin) return NOT_ALLOWED
  const parsed = adminEmailSchema.safeParse(values)
  if (!parsed.success) return validationError(parsed.error)

  const supabase = await createClient()
  const { email, role, password, storeId } = parsed.data
  if (role === "shop") {
    const { data: shop } = await supabase.from("supplier_shops").select("store_id").eq("store_id", storeId ?? "").maybeSingle()
    if (!shop) return failure("Choose one of the supplier shops.")
  }

  // With a starting password, their account is created now, already confirmed, so they
  // can log in straight away and change the password later in their account.
  let created = false
  if (password) {
    if (!canCreateAccounts) return failure("Creating accounts needs the Supabase secret key on the server (SUPABASE_SECRET_KEY). Leave the password empty and they can sign up themselves.")
    const { error: createError } = await createAdminClient().auth.admin.createUser({ email, password, email_confirm: true })
    if (createError) {
      if (createError.code === "email_exists" || /already/i.test(createError.message)) {
        return failure("That email already has an account. Leave the password empty: they log in with their own password (or use Forgot password).")
      }
      if (createError.code === "weak_password") return failure("That password is too weak. Try a longer one.")
      console.error(createError)
      return failure("We couldn't create that account.")
    }
    created = true
  }

  const { error } = await supabase.from("admin_users").insert({ email, role, store_id: role === "shop" ? storeId! : null, created_by: admin.id })
  if (error) {
    if (error.code === "23505") return failure("That email already has access.")
    return databaseError(error, "We couldn't add that person.")
  }
  revalidatePath("/admin/settings")
  return {
    ok: true,
    message: created
      ? `Account created. ${email} can log in now as ${roleNames[role]} with the password you set.`
      : `${email} can now use the admin panel as ${roleNames[role]}.`,
  }
}

/** Change a team member's role (any role but Shop staff). Shop staff are added with their shop. */
export async function setAdminRole(email: string, role: StaffRole): Promise<ActionResult> {
  if (isDemoMode()) return DEMO_READ_ONLY
  const admin = await getFullAdmin()
  if (!admin) return NOT_ALLOWED
  if (!staffRoles.includes(role)) return failure("Unknown role.")
  if (role === "shop") return failure("To make someone shop staff, remove them and add them again as Shop staff with their shop.")
  if (email.toLowerCase() === admin.email.toLowerCase()) return failure("You can't change your own role.")

  const supabase = await createClient()
  const { error } = await supabase.from("admin_users").update({ role, store_id: null }).eq("email", email.toLowerCase())
  if (error) return databaseError(error, "We couldn't change that role.")
  revalidatePath("/admin/settings")
  return { ok: true, message: `${email} is now ${roleNames[role]}.` }
}

export async function removeAdmin(email: string): Promise<ActionResult> {
  if (isDemoMode()) return DEMO_READ_ONLY
  const admin = await getFullAdmin()
  if (!admin) return NOT_ALLOWED
  if (email.toLowerCase() === admin.email.toLowerCase()) return failure("You can't remove your own admin access.")

  const supabase = await createClient()
  const { error } = await supabase.from("admin_users").delete().eq("email", email.toLowerCase())
  if (error) return databaseError(error, "We couldn't remove that admin.")
  revalidatePath("/admin/settings")
  return { ok: true, message: `${email} no longer has admin access.` }
}

/** Makes MS Kart parts by HydroKarts public once the client approves the branding (off: admins only). */
export async function setKartPartsLive(live: boolean): Promise<ActionResult> {
  if (isDemoMode()) return DEMO_READ_ONLY
  if (!(await getFullAdmin())) return NOT_ALLOWED
  const supabase = await createClient()
  const { error } = await supabase.from("site_settings").update({ kart_parts_live: live === true }).eq("id", 1)
  if (error) return databaseError(error, "We couldn't change that.")
  refreshSettings()
  revalidatePath("/customisation/kart-parts")
  return { ok: true, message: live ? "MS Kart parts by HydroKarts is now public." : "MS Kart parts by HydroKarts is now admin-only." }
}

/** Lets customers place orders, or (off) has the basket ask for a quote instead. */
export async function setCheckoutEnabled(enabled: boolean): Promise<ActionResult> {
  if (isDemoMode()) return DEMO_READ_ONLY
  if (!(await getFullAdmin())) return NOT_ALLOWED
  const supabase = await createClient()
  const { error } = await supabase.from("site_settings").update({ checkout_enabled: enabled === true }).eq("id", 1)
  if (error) return databaseError(error, "We couldn't change that.")
  refreshSettings()
  revalidatePath("/basket")
  revalidatePath("/checkout")
  return { ok: true, message: enabled ? "Checkout is on: customers can place orders." : "Checkout is off: the basket asks for a quote." }
}

/** Opens the helmet templates, or (off) pauses them: the builder shows the 3D helmets and a message only. */
export async function setHelmetTemplatesLive(live: boolean): Promise<ActionResult> {
  if (isDemoMode()) return DEMO_READ_ONLY
  if (!(await getFullAdmin())) return NOT_ALLOWED
  const supabase = await createClient()
  const { error } = await supabase.from("site_settings").update({ helmet_templates_live: live === true }).eq("id", 1)
  if (error) return databaseError(error, "We couldn't change that.")
  refreshSettings()
  revalidatePath("/helmet-builder")
  revalidatePath("/helmet-builder/own-helmet")
  revalidatePath("/customisation/helmets")
  return { ok: true, message: live ? "Helmet templates are open: customers can design and order." : "Helmet templates are paused: the builder shows the 3D helmets only." }
}

/** The notice across the top of every page: its words, and whether it's showing. */
export async function updateSiteNotice(text: string, show: boolean): Promise<ActionResult> {
  if (isDemoMode()) return DEMO_READ_ONLY
  if (!(await getFullAdmin())) return NOT_ALLOWED
  const notice = typeof text === "string" ? text.trim().slice(0, 400) : ""
  if (show && !notice) return failure("Write the notice before switching it on.")
  const supabase = await createClient()
  const { error } = await supabase.from("site_settings").update({ site_notice: notice, show_site_notice: show === true }).eq("id", 1)
  if (error) return databaseError(error, "We couldn't save the notice.")
  refreshSettings()
  revalidatePath("/", "layout")
  return { ok: true, message: show ? "The notice is showing on every page." : "The notice is hidden." }
}

/** Turns the News or Gallery section on or off (off: a coming-soon page until there's content). */
export async function setSectionVisible(section: "news" | "gallery", visible: boolean): Promise<ActionResult> {
  if (isDemoMode()) return DEMO_READ_ONLY
  if (!(await getFullAdmin())) return NOT_ALLOWED
  if (section !== "news" && section !== "gallery") return failure("Unknown section.")
  const supabase = await createClient()
  const { error } = await supabase
    .from("site_settings")
    .update(section === "news" ? { show_news: visible === true } : { show_gallery: visible === true })
    .eq("id", 1)
  if (error) return databaseError(error, "We couldn't change that.")
  refreshSettings()
  revalidatePath(section === "news" ? "/news" : "/gallery")
  revalidatePath("/")
  const name = section === "news" ? "News and results" : "The gallery"
  return { ok: true, message: visible ? `${name} is now on the website.` : `${name} now shows a coming-soon page.` }
}

/**
 * The kart parts quantity discount: from this many custom-finished parts, this % off them.
 * Steps are sorted by parts; each needs a whole number of parts (2 or more) and a % from 1
 * to 90, and no two steps can share a number of parts.
 */
export async function updatePartsDiscounts(tiers: PartsDiscountTier[]): Promise<ActionResult> {
  if (isDemoMode()) return DEMO_READ_ONLY
  if (!(await getFullAdmin())) return NOT_ALLOWED
  if (!Array.isArray(tiers) || tiers.length > 10) return failure("Add up to 10 steps.")
  const clean = tiers.map((tier) => ({ parts: Number(tier?.parts), percent: Number(tier?.percent) }))
  if (clean.some((tier) => !Number.isInteger(tier.parts) || tier.parts < 2 || tier.parts > 50)) return failure("Each step needs a number of parts from 2 to 50.")
  if (clean.some((tier) => !Number.isFinite(tier.percent) || tier.percent < 1 || tier.percent > 90)) return failure("Each discount needs to be from 1% to 90%.")
  if (new Set(clean.map((tier) => tier.parts)).size !== clean.length) return failure("Two steps have the same number of parts.")
  clean.sort((a, b) => a.parts - b.parts)
  const supabase = await createClient()
  const { error } = await supabase.from("site_settings").update({ parts_discounts: clean }).eq("id", 1)
  if (error) return databaseError(error, "We couldn't save the discounts.")
  refreshSettings()
  revalidatePath("/basket")
  revalidatePath("/checkout")
  revalidatePath("/customisation/kart-parts")
  return { ok: true, message: clean.length ? "Kart parts discounts saved." : "Kart parts discounts are off." }
}
