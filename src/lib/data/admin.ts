import "server-only"

import { notFound } from "next/navigation"

import { requireAdmin, requireFullAdmin, requireOrderViewer } from "@/lib/auth/session"
import { demoAdmin } from "@/lib/demo/admin"
import { isDemoMode } from "@/lib/demo/mode"
import { normaliseConfiguration } from "@/lib/configurator/helmet-configuration"
import { getPriceBook, getProducts } from "@/lib/data/products"
import { createClient } from "@/lib/supabase/server"
import {
  toCustomerSummary,
  toFilm,
  toHelmetModel,
  toOption,
  toOrder,
  toOrderListItem,
  toProduct,
  toProfile,
  toSiteSettings,
} from "@/lib/supabase/mappers"
import type { AdminUser, CustomerSummary, Profile, StaffRole } from "@/types/account"
import type { ConfiguratorOption, Film } from "@/types/catalog"
import type { HelmetModel } from "@/types/helmet"
import type { HelmetConfiguration } from "@/types/configurator"
import { orderStatuses, type Order, type OrderItem, type OrderListItem, type OrderStatus } from "@/types/order"
import type { CatalogProduct } from "@/types/product"
import type { Product } from "@/types/product"
import type { SiteSettings } from "@/types/settings"
import type { StoreId } from "@/types/shop"

export const ADMIN_PAGE_SIZE = 20

export interface Paged<T> {
  rows: T[]
  total: number
  page: number
  pageCount: number
}

/** Strips characters that would break a PostgREST `or()` filter. */
function searchTerm(query: string | undefined): string {
  return (query ?? "").replace(/[%,()*]/g, " ").trim()
}

function pageRange(page: number) {
  const current = Math.max(1, Math.floor(page) || 1)
  const from = (current - 1) * ADMIN_PAGE_SIZE
  return { current, from, to: from + ADMIN_PAGE_SIZE - 1 }
}

// ---------------------------------------------------------------------------
// Dashboard
// ---------------------------------------------------------------------------

export interface DashboardStats {
  revenuePaid: number
  revenueLast30Days: number
  ordersLast30Days: number
  openOrders: number
  awaitingPayment: number
  customerCount: number
  statusCounts: Record<OrderStatus, number>
  recentOrders: OrderListItem[]
}

export async function getDashboardStats(): Promise<DashboardStats> {
  await requireAdmin()
  if (isDemoMode()) return demoAdmin.dashboardStats()
  const supabase = await createClient()

  // Totals and counts are worked out in the database (admin_order_stats()), so they stay
  // right however many orders there are.
  const [stats, customers, recent] = await Promise.all([
    supabase.rpc("admin_order_stats"),
    supabase.from("profiles").select("id", { count: "exact", head: true }),
    supabase.from("orders").select("*, order_items(count)").order("created_at", { ascending: false }).limit(6),
  ])
  if (stats.error) throw new Error(stats.error.message)
  const row = stats.data?.[0]
  const byStatus = (row?.status_counts ?? {}) as Record<string, number>
  const statusCounts = Object.fromEntries(orderStatuses.map((status) => [status, Number(byStatus[status] ?? 0)])) as Record<OrderStatus, number>

  return {
    revenuePaid: Number(row?.revenue_paid ?? 0),
    revenueLast30Days: Number(row?.revenue_last_30_days ?? 0),
    ordersLast30Days: row?.orders_last_30_days ?? 0,
    openOrders: row?.open_orders ?? 0,
    awaitingPayment: row?.awaiting_payment ?? 0,
    customerCount: customers.count ?? 0,
    statusCounts,
    recentOrders: (recent.data ?? []).map(toOrderListItem),
  }
}

// ---------------------------------------------------------------------------
// Orders
// ---------------------------------------------------------------------------

/** Order filters by what was bought: custom helmets, or a shop's products. */
export const orderShopFilters = ["helmets", "ms-kart", "teamwear", "hydrokarts-parts", "trophies"] as const

export async function listOrders(options: { query?: string; status?: string; shop?: string; page?: number }): Promise<Paged<OrderListItem>> {
  const user = await requireOrderViewer()
  // Teamwear staff see orders containing teamwear (row level security enforces it too).
  if (user.role === "teamwear") options = { ...options, shop: "teamwear" }
  // Supplier shop staff see orders with their shop's items.
  if (user.role === "shop") options = { ...options, shop: user.shop ?? "none" }
  if (isDemoMode()) return demoAdmin.listOrders(options)
  const supabase = await createClient()
  const { current, from, to } = pageRange(options.page ?? 1)

  // Shop filter: find the orders with a matching line first.
  let orderIds: string[] | null = null
  if (options.shop && (orderShopFilters as readonly string[]).includes(options.shop)) {
    const lines = supabase.from("order_items").select("order_id")
    const { data, error } = await (options.shop === "helmets" ? lines.eq("line_kind", "helmet") : lines.eq("store_id", options.shop)).limit(5000)
    if (error) throw new Error(error.message)
    orderIds = [...new Set(data.map((line) => line.order_id))]
    if (orderIds.length === 0) return { rows: [], total: 0, page: current, pageCount: 1 }
  }

  let request = supabase
    .from("orders")
    .select("*, order_items(count)", { count: "exact" })
    .order("created_at", { ascending: false })
    .range(from, to)

  if (options.status && (orderStatuses as readonly string[]).includes(options.status)) {
    request = request.eq("status", options.status)
  }
  if (orderIds) request = request.in("id", orderIds)
  const term = searchTerm(options.query)
  if (term) {
    request = request.or(`order_number.ilike.%${term}%,customer_name.ilike.%${term}%,customer_email.ilike.%${term}%`)
  }

  const { data, count, error } = await request
  if (error) throw new Error(error.message)
  const total = count ?? 0
  let rows = (data ?? []).map(toOrderListItem)
  // Suppliers only see their own lines, so their count and total are of those lines.
  if (user.role === "shop" && rows.length) {
    const { data: lines } = await supabase.from("order_items").select("order_id, quantity, line_total").in("order_id", rows.map((row) => row.id))
    rows = rows.map((row) => {
      const own = (lines ?? []).filter((line) => line.order_id === row.id)
      return { ...row, itemCount: own.reduce((sum, line) => sum + line.quantity, 0), total: own.reduce((sum, line) => sum + Number(line.line_total), 0) }
    })
  }
  return { rows, total, page: current, pageCount: Math.max(1, Math.ceil(total / ADMIN_PAGE_SIZE)) }
}

export async function getAdminOrder(id: string): Promise<Order> {
  await requireOrderViewer()
  if (isDemoMode()) return demoAdmin.order(id)
  const supabase = await createClient()
  const { data, error } = await supabase
    .from("orders")
    .select("*, order_items(*), order_status_events(*)")
    .eq("id", id)
    .maybeSingle()
  if (error) throw new Error(error.message)
  if (!data) notFound()
  return toOrder(data)
}

// ---------------------------------------------------------------------------
// Customers
// ---------------------------------------------------------------------------

export async function listCustomers(options: { query?: string; page?: number }): Promise<Paged<CustomerSummary>> {
  await requireAdmin()
  if (isDemoMode()) return demoAdmin.listCustomers(options)
  const supabase = await createClient()
  const { current, from, to } = pageRange(options.page ?? 1)

  let request = supabase
    .from("customer_summaries")
    .select("*", { count: "exact" })
    .order("created_at", { ascending: false })
    .range(from, to)

  const term = searchTerm(options.query)
  if (term) request = request.or(`full_name.ilike.%${term}%,email.ilike.%${term}%,postcode.ilike.%${term}%`)

  const { data, count, error } = await request
  if (error) throw new Error(error.message)
  const total = count ?? 0
  return { rows: (data ?? []).map(toCustomerSummary), total, page: current, pageCount: Math.max(1, Math.ceil(total / ADMIN_PAGE_SIZE)) }
}

export async function getCustomer(id: string): Promise<{ profile: Profile; summary: CustomerSummary; orders: OrderListItem[] }> {
  await requireAdmin()
  if (isDemoMode()) return demoAdmin.customer(id)
  const supabase = await createClient()
  const [profile, summary, orders] = await Promise.all([
    supabase.from("profiles").select("*").eq("id", id).maybeSingle(),
    supabase.from("customer_summaries").select("*").eq("id", id).maybeSingle(),
    supabase.from("orders").select("*, order_items(count)").eq("user_id", id).order("created_at", { ascending: false }),
  ])
  if (profile.error) throw new Error(profile.error.message)
  if (!profile.data || !summary.data) notFound()
  return {
    profile: toProfile(profile.data),
    summary: toCustomerSummary(summary.data),
    orders: (orders.data ?? []).map(toOrderListItem),
  }
}

// ---------------------------------------------------------------------------
// Catalogue (includes inactive rows)
// ---------------------------------------------------------------------------

export async function listAdminProducts(): Promise<Product[]> {
  await requireFullAdmin()
  if (isDemoMode()) return demoAdmin.products()
  const supabase = await createClient()
  const { data, error } = await supabase.from("products").select("*").order("sort_order")
  if (error) throw new Error(error.message)
  return (data ?? []).map(toProduct)
}

export async function getAdminProduct(slug: string): Promise<Product> {
  await requireFullAdmin()
  if (isDemoMode()) return demoAdmin.product(slug)
  const supabase = await createClient()
  const { data, error } = await supabase.from("products").select("*").eq("slug", slug).maybeSingle()
  if (error) throw new Error(error.message)
  if (!data) notFound()
  return toProduct(data)
}

export interface FilmCategorySummary {
  name: string
  count: number
  activeCount: number
  minPrice: number
  maxPrice: number
}

/** Every film category with its size and price range, for filters and category pricing. */
function summariseFilmCategories(films: Pick<Film, "category" | "price" | "isActive">[]): FilmCategorySummary[] {
  const byName = new Map<string, FilmCategorySummary>()
  for (const film of films) {
    const entry = byName.get(film.category) ?? { name: film.category, count: 0, activeCount: 0, minPrice: Infinity, maxPrice: 0 }
    entry.count += 1
    if (film.isActive) entry.activeCount += 1
    entry.minPrice = Math.min(entry.minPrice, film.price)
    entry.maxPrice = Math.max(entry.maxPrice, film.price)
    byName.set(film.category, entry)
  }
  return [...byName.values()]
}

/** The film library, filtered by category and code/name search, a page at a time. */
export async function listAdminFilms(options: {
  category?: string
  query?: string
  page?: number
}): Promise<Paged<Film> & { categories: FilmCategorySummary[] }> {
  await requireFullAdmin()
  const { current, from, to } = pageRange(options.page ?? 1)

  if (isDemoMode()) {
    const all = demoAdmin.films()
    const rows = all.filter((film) => !options.category || film.category === options.category)
    return { rows: rows.slice(from, to + 1), total: rows.length, page: current, pageCount: Math.max(1, Math.ceil(rows.length / ADMIN_PAGE_SIZE)), categories: summariseFilmCategories(all) }
  }

  const supabase = await createClient()
  let request = supabase
    .from("films")
    .select("*", { count: "exact" })
    .order("sort_order")
    .order("name")
    .range(from, to)
  if (options.category) request = request.eq("category", options.category)
  const term = searchTerm(options.query)
  if (term) request = request.or(`code.ilike.%${term}%,name.ilike.%${term}%`)

  const [{ data, count, error }, all] = await Promise.all([
    request,
    supabase.from("films").select("category, price, is_active").order("sort_order"),
  ])
  if (error) throw new Error(error.message)

  const total = count ?? 0
  return {
    rows: (data ?? []).map(toFilm),
    total,
    page: current,
    pageCount: Math.max(1, Math.ceil(total / ADMIN_PAGE_SIZE)),
    categories: summariseFilmCategories(
      (all.data ?? []).map((row) => ({ category: row.category, price: Number(row.price), isActive: row.is_active })),
    ),
  }
}

export async function listAdminHelmetModels(): Promise<HelmetModel[]> {
  await requireFullAdmin()
  if (isDemoMode()) return demoAdmin.models()
  const supabase = await createClient()
  const { data, error } = await supabase.from("helmet_models").select("*").order("sort_order")
  if (error) throw new Error(error.message)
  return (data ?? []).map(toHelmetModel)
}

export async function listAdminOptions(): Promise<ConfiguratorOption[]> {
  await requireFullAdmin()
  if (isDemoMode()) return demoAdmin.options()
  const supabase = await createClient()
  const { data, error } = await supabase.from("configurator_options").select("*").order("sort_order")
  if (error) throw new Error(error.message)
  return (data ?? []).map(toOption)
}

// ---------------------------------------------------------------------------
// Settings
// ---------------------------------------------------------------------------

export async function getAdminSettings(): Promise<{ settings: SiteSettings; admins: AdminUser[]; currentEmail: string; supplierShops: { id: StoreId; name: string }[] }> {
  const user = await requireFullAdmin()
  if (isDemoMode()) return demoAdmin.settings()
  const supabase = await createClient()
  const [settings, admins, shops] = await Promise.all([
    supabase.from("site_settings").select("*").eq("id", 1).single(),
    supabase.from("admin_users").select("*").order("created_at"),
    // Supplier shops, for shop-staff logins.
    Promise.all([supabase.from("supplier_shops").select("store_id"), supabase.from("stores").select("id, name").order("sort_order")]),
  ])
  if (settings.error) throw new Error(settings.error.message)
  return {
    settings: toSiteSettings(settings.data),
    admins: (admins.data ?? []).map((row) => ({ email: row.email, role: row.role as StaffRole, storeId: (row.store_id as StoreId | null) ?? null, createdAt: row.created_at })),
    currentEmail: user.email.toLowerCase(),
    supplierShops: (shops[1].data ?? []).filter((store) => (shops[0].data ?? []).some((row) => row.store_id === store.id)).map((row) => ({ id: row.id as StoreId, name: row.name })),
  }
}

/**
 * Storage paths of every file a customer uploaded for a helmet line: the builder's
 * logos, the older single logo, and their own prints for bespoke films.
 */
function logoPaths(item: OrderItem): string[] {
  const values = item.values as unknown as { logo?: unknown; logos?: unknown; regions?: unknown }
  const listed = Array.isArray(values.logos)
    ? values.logos.map((logo) => (logo && typeof logo === "object" ? (logo as { path?: unknown }).path : null))
    : []
  const prints =
    values.regions && typeof values.regions === "object"
      ? Object.values(values.regions).map((treatment) => (treatment && typeof treatment === "object" ? (treatment as { print?: unknown }).print : null))
      : []
  return [...new Set([...listed, values.logo, ...prints].filter((path): path is string => typeof path === "string" && path.length > 0))]
}

/** Short-lived links (an hour) to the logos customers uploaded, by storage path. */
async function signLogos(paths: string[]): Promise<Record<string, string>> {
  if (paths.length === 0) return {}
  const supabase = await createClient()
  const { data } = await supabase.storage.from("design-logos").createSignedUrls(paths, 60 * 60)
  const links: Record<string, string> = {}
  for (const link of data ?? []) if (link.path && link.signedUrl) links[link.path] = link.signedUrl
  return links
}

/** Short-lived links to the logos customers uploaded for an order's helmets. */
export async function getOrderLogos(order: Order): Promise<{ itemName: string; url: string }[]> {
  await requireAdmin()
  if (isDemoMode()) return []
  const items = order.items.filter((item) => item.kind === "helmet")
  const urls = await signLogos(items.flatMap(logoPaths))
  return items.flatMap((item) => logoPaths(item).flatMap((path) => (urls[path] ? [{ itemName: item.productName, url: urls[path] }] : [])))
}

/** A helmet line rebuilt for the workshop's 3D view, exactly as the customer designed it. */
export interface OrderDesign {
  itemId: string
  product: CatalogProduct
  config: HelmetConfiguration
  /** Signed links to its logos, keyed by storage path, so the 3D view can draw them. */
  logoUrls: Record<string, string>
}

/** The customer's helmet designs on an order, ready for the 3D preview. Staff only. */
export async function getOrderDesigns(order: Order): Promise<OrderDesign[]> {
  await requireOrderViewer()
  const items = order.items.filter((item) => item.kind === "helmet")
  if (items.length === 0) return []
  const [products, priceBook] = await Promise.all([getProducts(), getPriceBook()])
  const urls = isDemoMode() ? {} : await signLogos(items.flatMap(logoPaths))
  return items.flatMap((item) => {
    const product = products.find((candidate) => candidate.slug === (item.values.template ?? item.productSlug)) ?? products.find((candidate) => candidate.slug === item.productSlug)
    if (!product) return []
    const config = normaliseConfiguration(item.values as Record<string, unknown>, product, priceBook)
    const logoUrls = Object.fromEntries(logoPaths(item).flatMap((path) => (urls[path] ? [[path, urls[path]]] : [])))
    return [{ itemId: item.id, product, config, logoUrls }]
  })
}
