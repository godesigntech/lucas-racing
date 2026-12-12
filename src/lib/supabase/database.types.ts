// Database types for the tables in supabase/migrations.
// Keep in sync with the SQL when the schema changes.

export type Json = string | number | boolean | null | { [key: string]: Json | undefined } | Json[]

type Timestamps = { created_at: string; updated_at: string }

type Relationship = {
  foreignKeyName: string
  columns: string[]
  isOneToOne: boolean
  referencedRelation: string
  referencedColumns: string[]
}

type Table<
  Row,
  Required extends keyof Row,
  Optional extends keyof Row = never,
  Relationships extends Relationship[] = [],
> = {
  Row: Row
  Insert: Pick<Row, Required> & Partial<Pick<Row, Optional>>
  Update: Partial<Row>
  Relationships: Relationships
}

type OrderRelationship<Name extends string> = {
  foreignKeyName: Name
  columns: ["order_id"]
  isOneToOne: false
  referencedRelation: "orders"
  referencedColumns: ["id"]
}

export type SiteSettingsRow = {
  id: number
  business_name: string
  partner_name: string
  contact_email: string
  payment_emails: string
  contact_phone: string
  location: string
  address_note: string
  opening_hours: string
  event_name: string
  event_dates: string
  show_event_banner: boolean
  kart_parts_live: boolean
  show_news: boolean
  show_gallery: boolean
  site_notice: string
  checkout_enabled: boolean
  helmet_templates_live: boolean
  parts_discounts: Json
  show_site_notice: boolean
  social_links: Json
  delivery_methods: Json
  updated_at: string
}

export type HelmetModelRow = Timestamps & {
  id: string
  brand: string
  name: string
  short_name: string
  summary: string
  new_helmet_price: number
  sizes: string[]
  is_active: boolean
  sort_order: number
}

export type ProductRow = Timestamps & {
  id: string
  slug: string
  name: string
  tagline: string
  description: string
  category: string
  model_ids: string[]
  base_price: number | null
  badge: string | null
  features: string[]
  specs: Json
  look: Json
  is_active: boolean
  sort_order: number
}

export type FilmRow = Timestamps & {
  id: string
  name: string
  code: string
  category: string
  pattern: string
  texture_url: string | null
  thumb_url: string | null
  widths: string[]
  price: number
  is_active: boolean
  sort_order: number
}

export type ConfiguratorOptionRow = {
  option_group: string
  value: string
  label: string
  hint: string | null
  swatch: string | null
  /** Null means the price is still to be confirmed; place_order() refuses to sell it. */
  price: number | null
  is_active: boolean
  sort_order: number
  updated_at: string
}

export type DesignTemplateRow = Timestamps & {
  id: string
  product_slug: string
  model_id: string
  svg_url: string | null
  graphic_mask_url: string | null
  accent_mask_url: string | null
  thumbnail_url: string | null
  artwork_status: string
  is_active: boolean
  sort_order: number
}

export type TemplateRegionRow = Timestamps & {
  id: string
  template_id: string
  key: string
  label: string
  kind: string
  mask_url: string | null
  svg_element_id: string | null
  default_colour: string
  allows_film: boolean
  allows_chrome: boolean
  allows_metallic: boolean
  sort_order: number
  /** Share of the shell this zone covers (0–1), for pricing dips by coverage. */
  coverage: number | null
}

export type HelmetModelSizeRow = {
  model_id: string
  size: string
  price: number | null
  is_active: boolean
  sort_order: number
  updated_at: string
}

export type AeroKitRow = Timestamps & {
  id: string
  model_id: string
  name: string
  summary: string | null
  mesh_name: string | null
  price: number | null
  is_active: boolean
  sort_order: number
}

export type VisorRow = Timestamps & {
  id: string
  model_id: string
  name: string
  kind: string
  tint: string
  opacity: number
  metalness: number
  price: number | null
  is_active: boolean
  sort_order: number
}

export type ProductionSettingsRow = {
  id: number
  standard_lead_weeks: number
  weekly_capacity: number
  booking_lead_days: number
  horizon_weeks: number
  rush_enabled: boolean
  updated_at: string
}

export type ProductionRushTierRow = {
  key: string
  label: string
  lead_weeks: number
  fee: number | null
  max_per_week: number
  is_draft: boolean
  is_active: boolean
  sort_order: number
  updated_at: string
}

export type ProductionCapacityRow = {
  week_start: string
  slots: number
  note: string
  updated_at: string
}

export type ProductionBlackoutRow = {
  id: string
  starts_on: string
  ends_on: string
  reason: string
  created_at: string
}

export type ProductionBookingRow = {
  id: string
  order_id: string
  start_date: string
  week_start: string
  rush_tier: string
  lead_weeks: number
  completion_date: string
  helmet_count: number
  created_at: string
}

export type OrderProofRow = Timestamps & {
  id: string
  order_id: string
  order_item_id: string | null
  kind: string
  version: number
  image_path: string
  caption: string
  status: string
  customer_note: string
  responded_at: string | null
  created_by: string | null
}

/** One bookable week from public.production_availability(). */
export type ProductionAvailabilityRow = {
  week_start: string
  slots: number
  booked: number
  available: number
  is_blacked_out: boolean
  is_bookable: boolean
}

export type ProfileRow = Timestamps & {
  id: string
  email: string
  full_name: string
  phone: string
  address_line1: string
  address_line2: string
  city: string
  county: string
  postcode: string
  country: string
}

export type AdminUserRow = {
  email: string
  role: string
  /** The shop a shop-staff login (role "shop") runs. */
  store_id: string | null
  created_at: string
  created_by: string | null
}

export type ContactMessageRow = Timestamps & {
  id: string
  user_id: string | null
  name: string
  email: string
  phone: string
  topic: string
  design: string
  message: string
  status: string
  admin_notes: string
}

export type SavedDesignRow = Timestamps & {
  id: string
  user_id: string
  product_slug: string
  name: string
  config: Json
}

export type OrderRow = Timestamps & {
  id: string
  order_number: string
  user_id: string | null
  status: string
  payment_status: string
  customer_name: string
  customer_email: string
  customer_phone: string
  shipping_address: Json
  delivery_method: string
  delivery_label: string
  delivery_price: number
  subtotal: number
  total: number
  customer_notes: string
  admin_notes: string
  production_start_date: string | null
  estimated_completion_date: string | null
  rush_tier: string | null
  rush_fee: number
  /** 10% of the total, plus the chrome base coat in full for each chrome helmet. Set by order_items_set_deposit(). */
  deposit_amount: number
  /** Taken off the total by a voucher (place_order_with_voucher()); 0 without one. */
  discount_amount: number
  voucher_code: string | null
  /** Kart parts quantity discount (order_items_apply_parts_discount()); 0 without one. */
  parts_discount: number
}

/** One online payment for an order (order_payments migration). Written with the secret key only. */
export type OrderPaymentRow = Timestamps & {
  id: string
  order_id: string
  /** Whose Stripe account: 'howard' or 'stephen'. */
  account: string
  kind: string
  amount: number
  status: string
  stripe_session_id: string | null
  stripe_payment_intent: string | null
  refunded_amount: number
  paid_at: string | null
}

/** One AI kart sticker design (kart_stickers migration). */
export type KartStickerDesignRow = {
  id: string
  user_id: string
  layout: string
  kart_model: string
  prompt: string
  race_number: string
  driver_name: string
  /** The race number's background colour (by driver class), or "" for the designer's choice. */
  number_background: string
  /** gloss, matt, holographic or chrome. */
  finish: string
  logos: string[]
  image_path: string
  /** Designs made part by part (kart_sticker_parts migration); null on whole-kit layouts. */
  size_class: string | null
  /** The parts chosen: [{ position, code, model }]; [] on whole-kit layouts. */
  parts: Json
  created_at: string
}

/** One kart sticker shape for one position on one bodywork model (kart_sticker_parts migration). */
export type KartStickerPartRow = {
  code: string
  size_class: string
  position: string
  model: string
  outline_url: string | null
  width_mm: number | null
  height_mm: number | null
  /** Original templates in the private kart-templates bucket. */
  template_paths: string[]
  status: string
  status_note: string
  is_active: boolean
  sort_order: number
  /** Prices (kart_sticker_prices migration); null until priced. */
  price_white: number | null
  price_holo: number | null
  pair_price_white: number | null
  pair_price_holo: number | null
  created_at: string
  updated_at: string
}

/** Full kit prices for one size of kart. */
export type KartStickerClassPriceRow = {
  size_class: string
  new_white: number
  new_holo: number
  reprint_white: number
  reprint_holo: number
  updated_at: string
}

/** A ready-made set of kart sticker parts. */
export type KartStickerKitRow = {
  id: string
  size_class: string
  name: string
  is_active: boolean
  sort_order: number
  created_at: string
  updated_at: string
}

/** Which part a kit uses in each position. */
export type KartStickerKitPartRow = {
  kit_id: string
  position: string
  part_code: string
}

/** One use of an AI feature, for its limit (claim_ai_use()). Server only. */
export type AiUsageRow = {
  id: string
  visitor_key: string
  kind: string
  created_at: string
}

/** A percentage off one custom helmet finish, for one customer, single use. */
export type VoucherRow = {
  id: string
  code: string
  user_id: string
  percent_off: number
  description: string
  competition_id: string | null
  competition_entry_id: string | null
  expires_at: string
  redeemed_at: string | null
  order_id: string | null
  created_at: string
}

export type OrderItemRow = {
  id: string
  order_id: string
  product_id: string | null
  product_slug: string
  product_name: string
  configuration: Json
  unit_price: number
  quantity: number
  line_total: number
  created_at: string
  line_kind: string
  store_id: string | null
  shop_variant_id: string | null
}

export type OrderStatusEventRow = {
  id: number
  order_id: string
  status: string
  payment_status: string | null
  note: string
  created_by: string | null
  created_at: string
}

export type CustomerSummaryRow = {
  id: string
  email: string
  full_name: string
  phone: string
  city: string
  postcode: string
  created_at: string
  order_count: number
  total_spent: number
  last_order_at: string | null
}

export type ConversationRow = Timestamps & {
  id: string
  customer_id: string
  status: string
  last_message_at: string | null
  last_message_preview: string
  last_message_role: string | null
  customer_unread_count: number
  admin_unread_count: number
  /** Which team answers it: "lucas" (karts, parts, teamwear) or "hydrokarts" (helmets, customisation). */
  department: string
}

export type MessageRow = {
  id: string
  conversation_id: string
  sender_id: string | null
  sender_role: string
  body: string
  attachment_path: string | null
  created_at: string
}

export type CompetitionRow = Timestamps & {
  id: string
  slug: string
  title: string
  prize: string
  description: string
  rules: string[]
  opens_at: string | null
  closes_at: string | null
  judging_date: string | null
  /** upcoming, open, closed or judged. */
  status: string
  winner_entry_id: string | null
  voting_opens_at: string | null
  voting_closes_at: string | null
  /** The winner's first name and design, kept here once the entries are deleted. */
  winner_name: string
  winner_design: string
}

export type CompetitionEntryRow = Timestamps & {
  id: string
  reference: string
  competition_id: string
  user_id: string
  name: string
  email: string
  design_name: string
  product_slug: string
  config: Json
  summary: Json
  /** entered, shortlisted, winner or disqualified. */
  status: string
  marketing_opt_in: boolean
  agreed_rules_at: string
  admin_notes: string
  /** The entrant's social media post sharing the design. */
  post_url: string
  uk_resident: boolean
  /** A picture of the design (design-uploads), for the anonymous vote. */
  image_path: string | null
  /** 2nd to 5th in the vote. */
  place: number | null
}

export type QuoteRequestRow = Timestamps & {
  id: string
  reference: string
  user_id: string | null
  name: string
  email: string
  phone: string
  helmet: string
  notes: string
  image_path: string | null
  ai_image_path: string | null
  palette: string[]
  concept: Json
  suggested_products: string[]
  status: string
  admin_notes: string
  /** "design" (the design assistant), "own_helmet" (a customer's own shell) or "build" (a bespoke build from the builder). */
  kind: string
  /** Own-helmet requests: photos of the customer's helmet in design-uploads. */
  photo_paths: string[]
  /** Own-helmet requests: the customer's choices (finishes, films, lacquer, text, logos). */
  details: Json
  /** Bespoke builds: the price the workshop sent, and the deposit due. */
  quoted_price: number | null
  quoted_deposit: number | null
  quoted_at: string | null
}

export type NewsCategoryRow = Timestamps & {
  id: string
  name: string
  slug: string
  description: string
  sort_order: number
}

export type NewsPostRow = Timestamps & {
  id: string
  slug: string
  title: string
  excerpt: string
  body: string
  cover_url: string | null
  cover_alt: string
  category_id: string | null
  status: string
  published_at: string | null
  featured: boolean
  author_name: string
  seo_title: string
  seo_description: string
  result: Json | null
}

export type GalleryAlbumRow = Timestamps & {
  id: string
  slug: string
  title: string
  event: string
  album_date: string | null
  description: string
  cover_url: string | null
  is_published: boolean
  sort_order: number
}

export type GalleryPhotoRow = {
  id: string
  album_id: string
  image_url: string
  caption: string
  width: number | null
  height: number | null
  sort_order: number
  created_at: string
}

export type TeamMemberRow = Timestamps & {
  id: string
  name: string
  role: string
  tagline: string
  bio: string
  photo_url: string | null
  photo_alt: string
  featured: boolean
  is_active: boolean
  sort_order: number
}

export type StoreRow = {
  id: string
  name: string
  description: string
  purchasable: boolean
  sort_order: number
}

/** A shop run by an outside supplier (supplier_shops migration): admins and that shop's staff only. */
export type SupplierShopRow = {
  store_id: string
  supplier_name: string
  order_email: string
  /** The percentage of sales Lucas Racing keeps. */
  commission_percent: number
  created_at: string
  updated_at: string
}

/** Staff-edited wording for a page (kart shop login migration). */
export type PageTextRow = { page: string; content: Json; updated_at: string }

export type ShopCategoryRow = Timestamps & {
  id: string
  store_id: string
  parent_id: string | null
  name: string
  slug: string
  description: string
  image_url: string | null
  is_active: boolean
  sort_order: number
}

export type ShopProductRow = Timestamps & {
  id: string
  store_id: string
  category_id: string | null
  slug: string
  title: string
  brand: string
  description: string
  specs: Json
  images: string[]
  option_names: string[]
  source: string
  external_id: string | null
  external_url: string | null
  is_active: boolean
  featured: boolean
  customisable: boolean
  custom_finishes: string[]
  custom_fee: number
  custom_preview: Json | null
  external_clicks: number
  size_guide: string
  sort_order: number
  manual_fields: string[]
}

export type ShopVariantRow = Timestamps & {
  id: string
  product_id: string
  sku: string | null
  option_values: Json
  price: number
  compare_at_price: number | null
  stock_quantity: number
  track_stock: boolean
  allow_backorder: boolean
  weight_grams: number | null
  is_active: boolean
  sort_order: number
  rrp: number | null
  price_is_manual: boolean
}

export type InventoryMovementRow = {
  id: number
  variant_id: string
  change: number
  quantity_after: number
  reason: string
  order_id: string | null
  note: string
  created_by: string | null
  created_at: string
}

export type ImportRunRow = {
  id: string
  store_id: string
  file_name: string
  full_catalogue: boolean
  counts: Json
  errors: Json
  created_by: string | null
  created_at: string
}

export type ShopProductListingRow = {
  id: string
  store_id: string
  category_id: string | null
  slug: string
  title: string
  brand: string
  image_url: string | null
  featured: boolean
  customisable: boolean
  sort_order: number
  created_at: string
  is_active: boolean
  min_price: number
  max_price: number
  compare_at_price: number | null
  variant_count: number
  single_variant_id: string | null
  in_stock: boolean
  stock_total: number
  low_stock: boolean
  skus: string
}

export type Database = {
  public: {
    Tables: {
      site_settings: Table<SiteSettingsRow, never, keyof SiteSettingsRow>
      helmet_models: Table<HelmetModelRow, "id" | "brand" | "name" | "short_name", keyof HelmetModelRow>
      products: Table<ProductRow, "slug" | "name" | "category" | "look", keyof ProductRow>
      films: Table<FilmRow, "id" | "name" | "pattern", keyof FilmRow>
      configurator_options: Table<ConfiguratorOptionRow, "option_group" | "value" | "label", keyof ConfiguratorOptionRow>
      profiles: Table<ProfileRow, "id" | "email", keyof ProfileRow>
      admin_users: Table<AdminUserRow, "email", keyof AdminUserRow>
      orders: Table<OrderRow, "customer_name" | "customer_email" | "delivery_method" | "delivery_label" | "subtotal" | "total", keyof OrderRow>
      order_items: Table<
        OrderItemRow,
        "order_id" | "product_slug" | "product_name" | "configuration" | "unit_price" | "quantity" | "line_total",
        keyof OrderItemRow,
        [OrderRelationship<"order_items_order_id_fkey">]
      >
      order_payments: Table<
        OrderPaymentRow,
        "order_id" | "account" | "kind" | "amount",
        keyof OrderPaymentRow,
        [OrderRelationship<"order_payments_order_id_fkey">]
      >
      order_status_events: Table<
        OrderStatusEventRow,
        "order_id" | "status",
        keyof OrderStatusEventRow,
        [OrderRelationship<"order_status_events_order_id_fkey">]
      >
      conversations: Table<
        ConversationRow,
        "customer_id",
        keyof ConversationRow,
        [
          {
            foreignKeyName: "conversations_customer_id_fkey"
            columns: ["customer_id"]
            isOneToOne: true
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      >
      messages: Table<
        MessageRow,
        "conversation_id" | "sender_role",
        keyof MessageRow,
        [
          {
            foreignKeyName: "messages_conversation_id_fkey"
            columns: ["conversation_id"]
            isOneToOne: false
            referencedRelation: "conversations"
            referencedColumns: ["id"]
          },
        ]
      >
      quote_requests: Table<QuoteRequestRow, "name" | "email" | "helmet", keyof QuoteRequestRow>
      competitions: Table<CompetitionRow, "slug" | "title", keyof CompetitionRow>
      vouchers: Table<VoucherRow, "code" | "user_id" | "percent_off" | "expires_at", keyof VoucherRow>
      kart_sticker_designs: Table<
        KartStickerDesignRow,
        "user_id" | "layout" | "kart_model" | "prompt" | "finish" | "image_path",
        keyof KartStickerDesignRow
      >
      kart_sticker_parts: Table<KartStickerPartRow, "code" | "size_class" | "position" | "model", keyof KartStickerPartRow>
      kart_sticker_kits: Table<KartStickerKitRow, "id" | "size_class" | "name", keyof KartStickerKitRow>
      kart_sticker_class_prices: Table<KartStickerClassPriceRow, "size_class" | "new_white" | "new_holo" | "reprint_white" | "reprint_holo", keyof KartStickerClassPriceRow>
      kart_sticker_kit_parts: Table<
        KartStickerKitPartRow,
        "kit_id" | "position" | "part_code",
        never,
        [
          { foreignKeyName: "kart_sticker_kit_parts_kit_id_fkey"; columns: ["kit_id"]; isOneToOne: false; referencedRelation: "kart_sticker_kits"; referencedColumns: ["id"] },
          { foreignKeyName: "kart_sticker_kit_parts_part_code_fkey"; columns: ["part_code"]; isOneToOne: false; referencedRelation: "kart_sticker_parts"; referencedColumns: ["code"] },
        ]
      >
      ai_usage: Table<AiUsageRow, "visitor_key" | "kind", keyof AiUsageRow>
      competition_entries: Table<
        CompetitionEntryRow,
        "competition_id" | "user_id" | "name" | "email" | "design_name" | "product_slug" | "config" | "agreed_rules_at",
        keyof CompetitionEntryRow
      >
      contact_messages: Table<ContactMessageRow, "name" | "email" | "topic" | "message", keyof ContactMessageRow>
      saved_designs: Table<SavedDesignRow, "product_slug" | "name" | "config", keyof SavedDesignRow>
      team_members: Table<TeamMemberRow, "name", keyof TeamMemberRow>
      news_categories: Table<NewsCategoryRow, "name" | "slug", keyof NewsCategoryRow>
      gallery_albums: Table<GalleryAlbumRow, "slug" | "title", keyof GalleryAlbumRow>
      gallery_photos: Table<
        GalleryPhotoRow,
        "album_id" | "image_url",
        keyof GalleryPhotoRow,
        [{ foreignKeyName: "gallery_photos_album_id_fkey"; columns: ["album_id"]; isOneToOne: false; referencedRelation: "gallery_albums"; referencedColumns: ["id"] }]
      >
      news_posts: Table<
        NewsPostRow,
        "slug" | "title",
        keyof NewsPostRow,
        [{ foreignKeyName: "news_posts_category_id_fkey"; columns: ["category_id"]; isOneToOne: false; referencedRelation: "news_categories"; referencedColumns: ["id"] }]
      >
      stores: Table<StoreRow, "id" | "name", keyof StoreRow>
      supplier_shops: Table<SupplierShopRow, "store_id", keyof SupplierShopRow>
      page_text: Table<PageTextRow, "page", keyof PageTextRow>
      import_runs: Table<ImportRunRow, "store_id", keyof ImportRunRow>
      shop_categories: Table<
        ShopCategoryRow,
        "store_id" | "name" | "slug",
        keyof ShopCategoryRow,
        [
          {
            foreignKeyName: "shop_categories_store_id_fkey"
            columns: ["store_id"]
            isOneToOne: false
            referencedRelation: "stores"
            referencedColumns: ["id"]
          },
        ]
      >
      shop_products: Table<
        ShopProductRow,
        "store_id" | "slug" | "title",
        keyof ShopProductRow,
        [
          {
            foreignKeyName: "shop_products_category_id_fkey"
            columns: ["category_id"]
            isOneToOne: false
            referencedRelation: "shop_categories"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "shop_products_store_id_fkey"
            columns: ["store_id"]
            isOneToOne: false
            referencedRelation: "stores"
            referencedColumns: ["id"]
          },
        ]
      >
      shop_variants: Table<
        ShopVariantRow,
        "product_id" | "price",
        keyof ShopVariantRow,
        [
          {
            foreignKeyName: "shop_variants_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "shop_products"
            referencedColumns: ["id"]
          },
        ]
      >
      inventory_movements: Table<
        InventoryMovementRow,
        "variant_id" | "change" | "quantity_after" | "reason",
        keyof InventoryMovementRow,
        [
          {
            foreignKeyName: "inventory_movements_variant_id_fkey"
            columns: ["variant_id"]
            isOneToOne: false
            referencedRelation: "shop_variants"
            referencedColumns: ["id"]
          },
        ]
      >
      design_templates: Table<DesignTemplateRow, "product_slug" | "model_id", keyof DesignTemplateRow>
      template_regions: Table<TemplateRegionRow, "template_id" | "key" | "label", keyof TemplateRegionRow>
      helmet_model_sizes: Table<HelmetModelSizeRow, "model_id" | "size", keyof HelmetModelSizeRow>
      aero_kits: Table<AeroKitRow, "id" | "model_id" | "name", keyof AeroKitRow>
      visors: Table<VisorRow, "id" | "model_id" | "name" | "kind", keyof VisorRow>
      production_settings: Table<ProductionSettingsRow, never, keyof ProductionSettingsRow>
      production_rush_tiers: Table<ProductionRushTierRow, "key" | "label" | "lead_weeks", keyof ProductionRushTierRow>
      production_capacity: Table<ProductionCapacityRow, "week_start" | "slots", keyof ProductionCapacityRow>
      production_blackouts: Table<ProductionBlackoutRow, "starts_on" | "ends_on", keyof ProductionBlackoutRow>
      production_bookings: Table<
        ProductionBookingRow,
        "order_id" | "start_date" | "rush_tier" | "lead_weeks" | "completion_date",
        keyof ProductionBookingRow,
        [OrderRelationship<"production_bookings_order_id_fkey">]
      >
      order_proofs: Table<
        OrderProofRow,
        "order_id" | "image_path",
        keyof OrderProofRow,
        [OrderRelationship<"order_proofs_order_id_fkey">]
      >
    }
    Views: {
      customer_summaries: { Row: CustomerSummaryRow; Relationships: [] }
      shop_product_listing: { Row: ShopProductListingRow; Relationships: [] }
    }
    Functions: {
      is_admin: { Args: Record<string, never>; Returns: boolean }
      is_full_admin: { Args: Record<string, never>; Returns: boolean }
      is_teamwear: { Args: Record<string, never>; Returns: boolean }
      is_shop_staff: { Args: Record<string, never>; Returns: boolean }
      record_order_payment: { Args: { p_payment: string; p_intent: string | null; p_amount: number }; Returns: string }
      record_order_refund: { Args: { p_account: string; p_intent: string; p_refunded: number }; Returns: string }
      supplier_set_order_status: { Args: { p_order: string; p_status: string; p_note?: string }; Returns: undefined }
      supplier_add_order_note: { Args: { p_order: string; p_note: string }; Returns: undefined }
      supplier_sales: {
        Args: { p_from: string; p_to: string }
        Returns: { store_id: string; store_name: string; supplier_name: string; commission_percent: number; orders: number; items: number; sales: number; paid_sales: number }[]
      }
      record_external_click: { Args: { p_product_id: string }; Returns: string | null }
      release_ai_use: { Args: { p_visitor: string; p_kind: string }; Returns: undefined }
      claim_ai_use: { Args: { p_visitor: string; p_kind: string; p_limit: number; p_window_minutes: number }; Returns: boolean }
      variants_ordered: { Args: { p_variants: string[] }; Returns: boolean }
      set_variant_stock: { Args: { p_variant_id: string; p_quantity: number; p_note?: string }; Returns: number }
      submit_contact_message: {
        Args: { p_name: string; p_email: string; p_phone: string; p_topic: string; p_design: string; p_message: string }
        Returns: string
      }
      mark_conversation_read: { Args: { p_conversation_id: string; p_role: string }; Returns: undefined }
      submit_quote_request: {
        Args: {
          p_name: string
          p_email: string
          p_phone: string
          p_helmet: string
          p_notes: string
          p_image_path: string | null
          p_palette: string[]
          p_concept: Json
          p_suggested_products: string[]
          p_ai_image_path?: string | null
        }
        Returns: { reference: string }[]
      }
      enter_competition: {
        Args: { p_competition: string; p_entry: Json }
        Returns: { reference: string; updated: boolean }[]
      }
      choose_competition_winner: {
        Args: { p_entry: string }
        Returns: undefined
      }
      competition_winner: {
        Args: { p_competition: string }
        Returns: { first_name: string; design_name: string; product_slug: string }[]
      }
      submit_build_quote: {
        Args: { p_build: Json; p_notes: string }
        Returns: { reference: string }[]
      }
      kart_sticker_price: { Args: { p_design: string; p_positions?: string[] | null }; Returns: Json }
      submit_kart_sticker_request: { Args: { p_design: string; p_notes: string; p_positions?: string[] | null }; Returns: { reference: string }[] }
      issue_competition_vouchers: {
        Args: { p_competition: string }
        Returns: { code: string; percent_off: number; expires_at: string; entrant_name: string; entrant_email: string; place: number | null }[]
      }
      admin_order_stats: {
        Args: Record<string, never>
        Returns: {
          revenue_paid: number
          revenue_last_30_days: number
          orders_last_30_days: number
          open_orders: number
          awaiting_payment: number
          status_counts: Json
        }[]
      }
      delete_competition_entries: { Args: { p_competition: string }; Returns: { image_path: string | null }[] }
      check_voucher: { Args: { p_code: string }; Returns: { code: string; percent_off: number; expires_at: string }[] }
      place_order_with_voucher: {
        Args: {
          p_items: Json
          p_customer: Json
          p_shipping: Json
          p_delivery_method: string
          p_notes: string
          p_production: Json
          /** Empty for no voucher. */
          p_voucher: string
        }
        Returns: { order_id: string; order_number: string }[]
      }
      submit_own_helmet_request: {
        Args: { p_notes: string; p_photo_paths: string[]; p_details: Json }
        Returns: { reference: string }[]
      }
      place_order: {
        Args: {
          p_items: Json
          p_customer: Json
          p_shipping: Json
          p_delivery_method: string
          p_notes?: string
          /** { start_date: "YYYY-MM-DD", rush_tier: "standard" } — required once the basket holds a helmet. */
          p_production?: Json
        }
        Returns: { order_id: string; order_number: string }[]
      }
      production_availability: {
        Args: { p_weeks?: number | null }
        Returns: ProductionAvailabilityRow[]
      }
      respond_to_proof: {
        Args: { p_proof_id: string; p_approved: boolean; p_note?: string }
        Returns: undefined
      }
    }
    Enums: Record<string, never>
    CompositeTypes: Record<string, never>
  }
}
