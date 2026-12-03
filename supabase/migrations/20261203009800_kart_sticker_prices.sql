-- Kart sticker prices (client's "Kart-Template-Parts-Priced" and "Lucas-Kart-Templates",
-- 3 Dec 2026): kart stickers can now be bought, not only quoted.
--  - Two finishes: white gloss and holographic chrome gloss (the designer's "gloss" and
--    "holographic"). Matt and plain chrome vinyl stay quote only.
--  - Each part has a white and a holo price; side pods also have a pair price (a single pod
--    is 60% of the pair). Lucas Racing is 10% below Garage29.
--  - A complete kit (front bumper, Nassau panel and both side pods) has one price per kart
--    size: "new kit" the first time a design is ordered, "identical reprint" after that.
--    The rear bumper is always added at its own price.
-- kart_sticker_price() works the price out on the server; place_order() uses it for the new
-- 'kart' order lines, so the basket and the order always agree.

alter table public.kart_sticker_parts
  add column if not exists price_white numeric(8, 2) check (price_white is null or price_white >= 0),
  add column if not exists price_holo numeric(8, 2) check (price_holo is null or price_holo >= 0),
  add column if not exists pair_price_white numeric(8, 2) check (pair_price_white is null or pair_price_white >= 0),
  add column if not exists pair_price_holo numeric(8, 2) check (pair_price_holo is null or pair_price_holo >= 0);

create table if not exists public.kart_sticker_class_prices (
  size_class text primary key check (size_class in ('full-size', 'cadet', 'bambino')),
  new_white numeric(8, 2) not null check (new_white >= 0),
  new_holo numeric(8, 2) not null check (new_holo >= 0),
  reprint_white numeric(8, 2) not null check (reprint_white >= 0),
  reprint_holo numeric(8, 2) not null check (reprint_holo >= 0),
  updated_at timestamptz not null default now()
);

drop trigger if exists kart_sticker_class_prices_updated_at on public.kart_sticker_class_prices;
create trigger kart_sticker_class_prices_updated_at before update on public.kart_sticker_class_prices
  for each row execute function public.set_updated_at();

alter table public.kart_sticker_class_prices enable row level security;
create policy "Anyone reads kart sticker kit prices" on public.kart_sticker_class_prices
  for select to anon, authenticated using (true);
create policy "Admins manage kart sticker kit prices" on public.kart_sticker_class_prices
  for all to authenticated using ((select public.is_full_admin())) with check ((select public.is_full_admin()));

-- Kart sticker order lines.
alter table public.order_items drop constraint if exists order_items_line_kind_check;
alter table public.order_items add constraint order_items_line_kind_check check (line_kind in ('helmet', 'product', 'kart'));

-- The price of printing a customer's own design (all its parts, or the positions given),
-- with what to show on the order. Raises a customer-facing message when it can't be bought
-- (not theirs, a whole-kit layout, a finish or part without a price): those go for a quote.
create or replace function public.kart_sticker_price(p_design uuid, p_positions text[] default null)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_user uuid := auth.uid();
  v_design public.kart_sticker_designs;
  v_finish text;
  v_chosen jsonb;
  v_part public.kart_sticker_parts;
  v_choice jsonb;
  v_positions text[];
  v_full boolean;
  v_reprint boolean;
  v_kit public.kart_sticker_class_prices;
  v_total numeric(10, 2) := 0;
  v_price numeric(8, 2);
  v_labels jsonb := jsonb_build_object(
    'nassau', 'Nassau panel', 'front', 'Front bumper', 'left-pod', 'Left side pod', 'right-pod', 'Right side pod', 'rear', 'Rear bumper'
  );
  v_described text := '';
  v_pods_priced boolean := false;
begin
  if v_user is null then
    raise exception 'Please log in to order your stickers.' using errcode = '28000';
  end if;
  select * into v_design from public.kart_sticker_designs d where d.id = p_design and d.user_id = v_user;
  if not found then
    raise exception 'That design couldn''t be found. Please make it again.' using errcode = '22023';
  end if;
  if v_design.layout <> 'parts' or jsonb_array_length(v_design.parts) = 0 then
    raise exception 'This design was made on a whole-kit layout, so it''s priced by quote. Send it for a quote.' using errcode = '22023';
  end if;
  v_finish := case v_design.finish when 'gloss' then 'white' when 'holographic' then 'holo' end;
  if v_finish is null then
    raise exception 'Matt and chrome vinyl are priced on request. Send this design for a quote.' using errcode = '22023';
  end if;

  select coalesce(jsonb_agg(p.value order by array_position(array['nassau', 'front', 'left-pod', 'right-pod', 'rear'], p.value ->> 'position')), '[]'::jsonb)
  into v_chosen
  from jsonb_array_elements(v_design.parts) as p(value)
  where p_positions is null or (p.value ->> 'position') = any (p_positions);
  if jsonb_array_length(v_chosen) = 0 then
    raise exception 'Choose at least one part to print.' using errcode = '22023';
  end if;
  select array_agg(c.value ->> 'position') into v_positions from jsonb_array_elements(v_chosen) as c(value);

  v_full := v_positions @> array['front', 'nassau', 'left-pod', 'right-pod'];
  -- Ordered before (and not cancelled): this is a reprint of the same design.
  v_reprint := exists (
    select 1 from public.order_items i join public.orders o on o.id = i.order_id
    where o.user_id = v_user and o.status <> 'cancelled' and i.line_kind = 'kart' and i.configuration ->> 'design_id' = v_design.id::text
  );

  if v_full then
    select * into v_kit from public.kart_sticker_class_prices where size_class = v_design.size_class;
    if not found then
      raise exception 'Full kits for this size of kart aren''t priced yet. Send this design for a quote.' using errcode = '22023';
    end if;
    v_total := case
      when v_reprint and v_finish = 'white' then v_kit.reprint_white
      when v_reprint then v_kit.reprint_holo
      when v_finish = 'white' then v_kit.new_white
      else v_kit.new_holo
    end;
  end if;

  for v_choice in select c.value from jsonb_array_elements(v_chosen) as c(value)
  loop
    select * into v_part from public.kart_sticker_parts where code = v_choice ->> 'code' and is_active;
    if not found then
      raise exception 'The % in this design is no longer available. Choose another part and design again.', lower(v_labels ->> (v_choice ->> 'position')) using errcode = '22023';
    end if;
    v_described := v_described || case when v_described = '' then '' else ', ' end || (v_labels ->> (v_choice ->> 'position')) || ' (' || v_part.model || ')';

    -- A full kit's price covers everything but the rear bumper.
    if v_full and v_choice ->> 'position' <> 'rear' then
      continue;
    end if;
    if v_choice ->> 'position' in ('left-pod', 'right-pod') and v_positions @> array['left-pod', 'right-pod'] then
      -- Both side pods: the pair price, counted once (from the left pod).
      if v_pods_priced then
        continue;
      end if;
      v_price := case when v_finish = 'white' then v_part.pair_price_white else v_part.pair_price_holo end;
      v_pods_priced := true;
    else
      v_price := case when v_finish = 'white' then v_part.price_white else v_part.price_holo end;
    end if;
    if v_price is null then
      raise exception 'The % (%) isn''t priced yet. Send this design for a quote instead.', lower(v_labels ->> (v_choice ->> 'position')), v_part.model using errcode = '22023';
    end if;
    v_total := v_total + v_price;
  end loop;

  return jsonb_build_object(
    'unit_price', v_total,
    'name', case when v_full then 'Kart sticker kit' else 'Kart stickers' end,
    'full_kit', v_full,
    'reprint', v_reprint,
    'finish', v_finish,
    'design_id', v_design.id,
    'size_class', v_design.size_class,
    'parts', v_chosen,
    'image_path', v_design.image_path,
    'summary', jsonb_build_array(
      jsonb_build_object('label', 'Parts', 'value', v_described),
      jsonb_build_object('label', 'Finish', 'value', case when v_finish = 'white' then 'White gloss' else 'Holographic chrome gloss' end),
      jsonb_build_object('label', 'Order', 'value', case
        when v_full and v_reprint then 'Full kit, identical reprint'
        when v_full then 'Full kit, new design'
        when v_reprint then 'Reprint of your design'
        else 'New design' end)
    ) || case when coalesce(v_design.race_number, '') <> '' then jsonb_build_array(jsonb_build_object('label', 'Race number', 'value',
           v_design.race_number || case when coalesce(v_design.number_background, '') <> '' then ' on ' || v_design.number_background else '' end)) else '[]'::jsonb end
      || case when coalesce(v_design.driver_name, '') <> '' then jsonb_build_array(jsonb_build_object('label', 'Driver name', 'value', v_design.driver_name)) else '[]'::jsonb end
      || jsonb_build_array(jsonb_build_object('label', 'Kart', 'value', v_design.kart_model))
  );
end;
$$;

revoke all on function public.kart_sticker_price(uuid, text[]) from public;
grant execute on function public.kart_sticker_price(uuid, text[]) to authenticated;

-- Part prices from the client's sheet (white, holo, and pair prices for side pods).
update public.kart_sticker_parts p
set price_white = v.white, price_holo = v.holo, pair_price_white = v.pair_white, pair_price_holo = v.pair_holo
from (values
  ('G08-L', 32.4, 39.15, 54, 65.25),
  ('G08-R', 32.4, 39.15, 54, 65.25),
  ('G20', 36, 47.25, null, null),
  ('G36', 42.75, 54, null, null),
  ('G46', 34.65, 45.9, null, null),
  ('G07-L', 32.4, 39.15, 54, 65.25),
  ('G07-R', 32.4, 39.15, 54, 65.25),
  ('G19', 38.25, 49.5, null, null),
  ('G35', 42.75, 54, null, null),
  ('G43', 42.75, 54, null, null),
  ('G13-L', 35.1, 41.85, 58.5, 69.75),
  ('G13-R', 35.1, 41.85, 58.5, 69.75),
  ('G31', 34.65, 45.9, null, null),
  ('G44', 42.75, 54, null, null),
  ('G49', 27, 38.25, null, null),
  ('G45', 42.75, 54, null, null),
  ('G14-L', 35.1, 41.85, 58.5, 69.75),
  ('G14-R', 35.1, 41.85, 58.5, 69.75),
  ('G30', 34.65, 45.9, null, null),
  ('G42', 42.75, 54, null, null),
  ('G09-L', 32.4, 39.15, 54, 65.25),
  ('G09-R', 32.4, 39.15, 54, 65.25),
  ('G10-L', 32.4, 39.15, 54, 65.25),
  ('G10-R', 32.4, 39.15, 54, 65.25),
  ('G24', 34.65, 45.9, null, null),
  ('G41', 42.75, 54, null, null),
  ('G40', 42.75, 54, null, null),
  ('G26', 34.65, 45.9, null, null),
  ('G39', 42.75, 54, null, null),
  ('G23', 34.65, 45.9, null, null),
  ('G38', 42.75, 54, null, null),
  ('G12-L', 35.1, 41.85, 58.5, 69.75),
  ('G12-R', 35.1, 41.85, 58.5, 69.75),
  ('G05-L', 32.4, 39.15, 54, 65.25),
  ('G05-R', 32.4, 39.15, 54, 65.25),
  ('G22', 34.65, 45.9, null, null),
  ('G37', 42.75, 54, null, null),
  ('G04-L', 32.4, 39.15, 54, 65.25),
  ('G04-R', 32.4, 39.15, 54, 65.25),
  ('G21', 34.65, 45.9, null, null),
  ('G11-L', 32.4, 39.15, 54, 65.25),
  ('G11-R', 32.4, 39.15, 54, 65.25),
  ('G28', 34.65, 45.9, null, null),
  ('G06-L', 32.4, 39.15, 54, 65.25),
  ('G06-R', 32.4, 39.15, 54, 65.25),
  ('G50', 34.65, 45.9, null, null),
  ('G27', 34.65, 45.9, null, null),
  ('G01-L', 32.4, 39.15, 54, 65.25),
  ('G01-R', 32.4, 39.15, 54, 65.25),
  ('G15', 34.65, 45.9, null, null),
  ('G32', 42.75, 54, null, null),
  ('G48', 34.65, 45.9, null, null),
  ('G16', 34.65, 45.9, null, null),
  ('G33', 42.75, 54, null, null),
  ('G47', 34.65, 45.9, null, null),
  ('G03-L', 32.4, 39.15, 54, 65.25),
  ('G03-R', 32.4, 39.15, 54, 65.25),
  ('G02-L', 32.4, 39.15, 54, 65.25),
  ('G02-R', 32.4, 39.15, 54, 65.25),
  ('G18', 34.65, 45.9, null, null),
  ('G34', 42.75, 54, null, null),
  ('G17', 61.65, 72.9, null, null),
  ('G52', 34.65, 45.9, null, null),
  ('G29', 34.65, 45.9, null, null),
  ('G57-L', 29.7, 36.45, 49.5, 60.75),
  ('G57-R', 29.7, 36.45, 49.5, 60.75),
  ('G60', 34.65, 45.9, null, null),
  ('G66', 38.25, 49.5, null, null),
  ('G72', 34.65, 45.9, null, null),
  ('G74', 34.65, 45.9, null, null),
  ('G54-L', 29.7, 36.45, 49.5, 60.75),
  ('G54-R', 29.7, 36.45, 49.5, 60.75),
  ('G61', 34.65, 45.9, null, null),
  ('G71', 38.25, 49.5, null, null),
  ('G62', 34.65, 45.9, null, null),
  ('G70', 38.25, 49.5, null, null),
  ('G76', 34.65, 45.9, null, null),
  ('G58-L', 29.7, 36.45, 49.5, 60.75),
  ('G58-R', 29.7, 36.45, 49.5, 60.75),
  ('G55-L', 29.7, 36.45, 49.5, 60.75),
  ('G55-R', 29.7, 36.45, 49.5, 60.75),
  ('G63', 34.65, 45.9, null, null),
  ('G67', 38.25, 49.5, null, null),
  ('G53-L', 29.7, 36.45, 49.5, 60.75),
  ('G53-R', 29.7, 36.45, 49.5, 60.75),
  ('G59', 34.65, 45.9, null, null),
  ('G56-L', 29.7, 36.45, 49.5, 60.75),
  ('G56-R', 29.7, 36.45, 49.5, 60.75),
  ('G64', 34.65, 45.9, null, null),
  ('G69', 38.25, 49.5, null, null),
  ('G73', 34.65, 45.9, null, null),
  ('G65', 34.65, 45.9, null, null),
  ('G68', 38.25, 49.5, null, null),
  ('G75', 34.65, 45.9, null, null),
  ('G80', 33.75, 45, null, null),
  ('G77-L', 27, 33.75, 45, 56.25),
  ('G77-R', 27, 33.75, 45, 56.25),
  ('G78', 24.75, 36, null, null),
  ('G79', 36, 47.25, null, null)
) as v (code, white, holo, pair_white, pair_holo)
where p.code = v.code;

-- Full kit prices per kart size.
insert into public.kart_sticker_class_prices (size_class, new_white, new_holo, reprint_white, reprint_holo) values
  ('full-size', 116.99, 161.09, 98.99, 139.49),
  ('cadet', 107.99, 152.09, 94.49, 134.99),
  ('bambino', 98.99, 143.09, 85.49, 125.99)
on conflict (size_class) do update set new_white = excluded.new_white, new_holo = excluded.new_holo, reprint_white = excluded.reprint_white, reprint_holo = excluded.reprint_holo;

-- The OTK M7 Nassau panel's template arrived with the priced pack: the OTK M7 kit uses it.
insert into public.kart_sticker_kit_parts (kit_id, position, part_code) values ('full-size-otk-m7', 'nassau', 'G16')
on conflict (kit_id, position) do update set part_code = excluded.part_code;

-- place_order(): adds kart sticker lines (kind 'kart'); everything else is unchanged.
CREATE OR REPLACE FUNCTION public.place_order(p_items jsonb, p_customer jsonb, p_shipping jsonb, p_delivery_method text, p_notes text DEFAULT ''::text, p_production jsonb DEFAULT '{}'::jsonb)
 RETURNS TABLE(order_id uuid, order_number text)
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  v_kart jsonb;
  v_detail jsonb;
  v_user uuid := auth.uid();
  v_item jsonb;
  v_cfg jsonb;
  v_product public.products;
  v_model public.helmet_models;
  v_film public.films;
  v_option public.configurator_options;
  v_variant public.shop_variants;
  v_shop_product public.shop_products;
  v_store public.stores;
  v_template public.design_templates;
  v_region public.template_regions;
  v_aero public.aero_kits;
  v_spoiler public.aero_kits;
  v_spoiler_count integer;
  v_spoiler_chrome boolean;
  v_images integer;
  v_visor public.visors;
  v_tier public.production_rush_tiers;
  v_settings public.production_settings;
  v_size_price numeric(10, 2);
  v_part text;
  v_kind text;
  v_value text;
  v_part_label text;
  v_qty integer;
  v_unit numeric(10, 2);
  v_subtotal numeric(10, 2) := 0;
  v_summary jsonb;
  v_lines jsonb := '[]'::jsonb;
  v_delivery jsonb;
  v_delivery_price numeric(10, 2);
  v_order_id uuid;
  v_order_number text;
  v_text text;
  v_position text;
  v_logo text;
  v_key text;
  v_stock_after integer;
  v_finish jsonb;
  v_parts_live boolean;
  v_regions jsonb;
  v_entry jsonb;
  v_person jsonb;
  v_logo_item jsonb;
  v_requires_gloss boolean;
  v_region_count integer;
  v_helmets integer := 0;
  v_rush_fee numeric(10, 2) := 0;
  v_tier_key text;
  v_start_date date;
  v_completion date;
  v_route text;
  v_scale numeric;
  v_cover numeric;
  v_part_labels constant jsonb := jsonb_build_object('base', 'Shell', 'graphic', 'Graphic', 'accent', 'Pinstripe');
  v_person_labels constant jsonb := jsonb_build_object(
    'name', 'Name on helmet', 'number', 'Race number', 'initials', 'Initials',
    'flag', 'National flag', 'text', 'Custom text'
  );
  v_positions constant jsonb := jsonb_build_object(
    'sides', 'Both sides', 'left', 'Left side', 'right', 'Right side',
    'front', 'Front', 'back', 'Back', 'top', 'Top'
  );
begin
  if v_user is null then
    raise exception 'Please sign in to place an order.' using errcode = '28000';
  end if;

  if jsonb_typeof(p_items) is distinct from 'array' or jsonb_array_length(p_items) = 0 then
    raise exception 'Your basket is empty.' using errcode = '22023';
  end if;
  if jsonb_array_length(p_items) > 50 then
    raise exception 'Too many items in one order.' using errcode = '22023';
  end if;

  if coalesce(trim(p_customer ->> 'name'), '') = '' or coalesce(trim(p_customer ->> 'email'), '') = '' then
    raise exception 'Name and email are required.' using errcode = '22023';
  end if;

  select d.value into v_delivery
  from public.site_settings s
  cross join lateral jsonb_array_elements(s.delivery_methods) as d(value)
  where d.value ->> 'id' = p_delivery_method and coalesce((d.value ->> 'active')::boolean, true)
  limit 1;
  if v_delivery is null then
    raise exception 'Please choose a delivery option.' using errcode = '22023';
  end if;
  v_delivery_price := coalesce((v_delivery ->> 'price')::numeric, 0);
  select coalesce(s.kart_parts_live, false) into v_parts_live from public.site_settings s where s.id = 1;

  if (v_delivery ->> 'requires_address')::boolean is not false
     and (coalesce(trim(p_shipping ->> 'line1'), '') = '' or coalesce(trim(p_shipping ->> 'postcode'), '') = '') then
    raise exception 'A delivery address is required for this delivery option.' using errcode = '22023';
  end if;

  for v_item in select item.value from jsonb_array_elements(p_items) as item(value)
  loop
    -- Kart stickers: the customer's own AI design, all or some of its parts, priced by
    -- kart_sticker_price() (part, pair and full-kit prices; new design or reprint).
    if v_item ->> 'kind' = 'kart' then
      v_qty := coalesce((v_item ->> 'quantity')::integer, 1);
      if v_qty < 1 or v_qty > 10 then
        raise exception 'Quantities must be between 1 and 10.' using errcode = '22023';
      end if;
      v_kart := public.kart_sticker_price(
        (v_item ->> 'design_id')::uuid,
        case when jsonb_typeof(v_item -> 'positions') = 'array' then array(select jsonb_array_elements_text(v_item -> 'positions')) end
      );
      v_unit := (v_kart ->> 'unit_price')::numeric;
      v_subtotal := v_subtotal + v_unit * v_qty;
      v_lines := v_lines || jsonb_build_object(
        'kind', 'kart',
        'store_id', null,
        'slug', 'kart-stickers',
        'name', v_kart ->> 'name',
        'configuration', v_kart - 'unit_price' - 'name',
        'unit_price', v_unit,
        'quantity', v_qty
      );
      continue;
    end if;

    -- Shop products -----------------------------------------------------------
    if v_item ->> 'kind' = 'product' then
      v_qty := coalesce((v_item ->> 'quantity')::integer, 1);
      if v_qty < 1 or v_qty > 99 then
        raise exception 'Quantities must be between 1 and 99.' using errcode = '22023';
      end if;

      select * into v_variant from public.shop_variants
      where id = (v_item ->> 'variant_id')::uuid and is_active
      for update;
      if not found then
        raise exception 'An item in your basket is no longer available.' using errcode = '22023';
      end if;
      select * into v_shop_product from public.shop_products where id = v_variant.product_id and is_active;
      if not found then
        raise exception 'An item in your basket is no longer available.' using errcode = '22023';
      end if;
      select * into v_store from public.stores where id = v_shop_product.store_id;
      if not v_store.purchasable then
        raise exception '% is ordered directly with %.', v_shop_product.title, v_store.name using errcode = '22023';
      end if;

      if v_variant.track_stock and not v_variant.allow_backorder and v_variant.stock_quantity < v_qty then
        if v_variant.stock_quantity <= 0 then
          raise exception '% is out of stock.', v_shop_product.title using errcode = '22023';
        end if;
        raise exception 'Only % of % left in stock.', v_variant.stock_quantity, v_shop_product.title using errcode = '22023';
      end if;

      v_summary := '[]'::jsonb;
      for v_key in select key from jsonb_each_text(v_variant.option_values) order by key
      loop
        v_summary := v_summary || jsonb_build_object('label', v_key, 'value', v_variant.option_values ->> v_key);
      end loop;
      if coalesce(v_variant.sku, '') <> '' then
        v_summary := v_summary || jsonb_build_object('label', 'Part number', 'value', v_variant.sku);
      end if;

      -- A visor sticker bought on its own: what to print (design, colours, text) comes with
      -- it as extra summary lines. Plain text only, a few short lines, for this product only.
      if v_shop_product.slug = 'visor-sticker' and jsonb_typeof(v_item -> 'details') = 'array' then
        for v_detail in select value from jsonb_array_elements(v_item -> 'details') limit 12
        loop
          if jsonb_typeof(v_detail) = 'object' and coalesce(btrim(v_detail ->> 'label'), '') <> '' then
            v_summary := v_summary || jsonb_build_object(
              'label', left(btrim(v_detail ->> 'label'), 40),
              'value', left(btrim(coalesce(v_detail ->> 'value', '')), 200)
            );
          end if;
        end loop;
      end if;

      v_unit := v_variant.price;
      v_finish := v_item -> 'finish';
      if v_shop_product.customisable and cardinality(v_shop_product.custom_finishes) > 0 then
        if not coalesce(v_parts_live, false) and not public.is_admin() then
          raise exception 'Custom parts aren''t available to order yet.' using errcode = '22023';
        end if;
        if v_finish is null or jsonb_typeof(v_finish) <> 'object' then
          raise exception 'Choose a finish for %.', v_shop_product.title using errcode = '22023';
        end if;
        v_kind := v_finish ->> 'type';
        if v_kind is null or not (v_kind = any (v_shop_product.custom_finishes)) then
          raise exception '% isn''t available in that finish.', v_shop_product.title using errcode = '22023';
        end if;
        v_unit := v_unit + v_shop_product.custom_fee;

        if v_kind = 'paint' then
          select * into v_option from public.configurator_options
          where option_group = 'base' and value = v_finish ->> 'value' and is_active;
          if not found then
            raise exception 'The colour you chose is no longer available.' using errcode = '22023';
          end if;
          if v_option.price is null then
            raise exception '% is priced on request. Please ask us to confirm it before ordering.', v_option.label using errcode = '22023';
          end if;
          v_unit := v_unit + v_option.price;
          v_summary := v_summary || jsonb_build_object('label', 'Finish', 'value', 'Paint · ' || v_option.label);
        elsif v_kind = 'film' then
          select * into v_film from public.films where id = v_finish ->> 'value' and is_active and texture_url is not null;
          if not found then
            raise exception 'The hydro-dip film you chose is no longer available.' using errcode = '22023';
          end if;
          v_unit := v_unit + v_film.price;
          v_summary := v_summary || jsonb_build_object('label', 'Finish', 'value', 'Hydro-dip film · ' || v_film.name);
        else
          select * into v_option from public.configurator_options
          where option_group = 'material' and value = 'chrome' and is_active;
          if not found then
            raise exception 'Chrome isn''t available at the moment.' using errcode = '22023';
          end if;
          if v_option.price is null then
            raise exception 'Chrome is priced on request. Please ask us to confirm it before ordering.' using errcode = '22023';
          end if;
          v_unit := v_unit + v_option.price;
          v_summary := v_summary || jsonb_build_object('label', 'Finish', 'value', v_option.label);
        end if;

        if v_kind in ('paint', 'film') then
          select * into v_option from public.configurator_options
          where option_group = 'finish' and value = v_finish ->> 'lacquer' and is_active;
          if not found then
            raise exception 'Please choose a lacquer for %.', v_shop_product.title using errcode = '22023';
          end if;
          if v_option.price is null then
            raise exception '% is priced on request. Please ask us to confirm it before ordering.', v_option.label using errcode = '22023';
          end if;
          v_unit := v_unit + v_option.price;
          v_summary := v_summary || jsonb_build_object('label', 'Lacquer', 'value', v_option.label);
        end if;

        v_finish := jsonb_build_object(
          'type', v_kind,
          'value', case when v_kind = 'chrome' then 'chrome' else v_finish ->> 'value' end,
          'lacquer', case when v_kind = 'chrome' then '' else v_finish ->> 'lacquer' end
        );
      elsif v_finish is not null and jsonb_typeof(v_finish) <> 'null' then
        raise exception '% can''t be customised.', v_shop_product.title using errcode = '22023';
      else
        v_finish := null;
      end if;

      v_stock_after := null;
      if v_variant.track_stock then
        update public.shop_variants set stock_quantity = stock_quantity - v_qty
        where id = v_variant.id
        returning stock_quantity into v_stock_after;
      end if;

      v_subtotal := v_subtotal + v_unit * v_qty;
      v_lines := v_lines || jsonb_build_object(
        'kind', 'product',
        'store_id', v_shop_product.store_id,
        'variant_id', v_variant.id,
        'stock_after', v_stock_after,
        'slug', v_shop_product.slug,
        'name', v_shop_product.title,
        'configuration', jsonb_build_object(
          'summary', v_summary,
          'image', v_shop_product.images[1],
          'store', v_shop_product.store_id,
          'finish', v_finish
        ),
        'unit_price', v_unit,
        'quantity', v_qty
      );
      continue;
    end if;

    -- Helmet builds -----------------------------------------------------------
    v_cfg := v_item -> 'config';
    v_qty := coalesce((v_item ->> 'quantity')::integer, 1);
    if v_qty < 1 or v_qty > 10 then
      raise exception 'Quantities must be between 1 and 10.' using errcode = '22023';
    end if;
    v_helmets := v_helmets + v_qty;
    v_requires_gloss := false;

    select * into v_product from public.products where slug = v_item ->> 'slug' and is_active;
    if not found then
      raise exception 'A design in your basket is no longer available.' using errcode = '22023';
    end if;
    if v_product.base_price is null then
      raise exception '% is priced on request. Please send us an enquiry instead.', v_product.name using errcode = '22023';
    end if;

    if not ((v_cfg ->> 'model') = any (v_product.model_ids)) then
      raise exception '% is not available on that helmet.', v_product.name using errcode = '22023';
    end if;
    select * into v_model from public.helmet_models where id = v_cfg ->> 'model' and is_active;
    if not found then
      raise exception 'That helmet model is no longer available.' using errcode = '22023';
    end if;

    -- Size: priced from helmet_model_sizes when the model lists its sizes there.
    select s.price into v_size_price
    from public.helmet_model_sizes s
    where s.model_id = v_model.id and s.size = v_cfg ->> 'size' and s.is_active;
    if found then
      if v_size_price is null then
        raise exception 'Size % is priced on request. Please ask us to confirm it before ordering.', v_cfg ->> 'size' using errcode = '22023';
      end if;
    else
      if not ((v_cfg ->> 'size') = any (v_model.sizes)) then
        raise exception 'Please choose a valid helmet size.' using errcode = '22023';
      end if;
      v_size_price := 0;
    end if;

    -- Route: a new helmet from us, or the customer's own shell.
    v_route := coalesce(nullif(btrim(coalesce(v_cfg ->> 'route', '')), ''), 'new');
    select * into v_option from public.configurator_options
    where option_group = 'route' and value = v_route and is_active;
    if not found then
      raise exception 'Please choose whether we supply the helmet.' using errcode = '22023';
    end if;
    if v_option.price is null then
      raise exception '% is priced on request. Please ask us to confirm it before ordering.', v_option.label using errcode = '22023';
    end if;

    v_unit := v_product.base_price + v_option.price + v_size_price;
    if v_route = 'new' then
      v_unit := v_unit + v_model.new_helmet_price;
    end if;

    v_summary := jsonb_build_array(
      jsonb_build_object('label', 'Helmet', 'value', v_model.name || case when v_route = 'new' then ' (new)' else ' (your own shell)' end),
      jsonb_build_object('label', 'Helmet size', 'value', v_cfg ->> 'size'),
      jsonb_build_object('label', 'Template', 'value', v_product.name)
    );

    -- Aero kit (step 2). Older builds carry a yes/no spoiler instead.
    if v_cfg ? 'aero' and coalesce(btrim(v_cfg ->> 'aero'), '') <> '' then
      select * into v_aero from public.aero_kits
      where id = v_cfg ->> 'aero' and model_id = v_model.id and is_active;
      if not found then
        raise exception 'That aero kit isn''t available on this helmet.' using errcode = '22023';
      end if;
      if v_aero.price is null then
        raise exception '% is priced on request. Please ask us to confirm it before ordering.', v_aero.name using errcode = '22023';
      end if;
      v_unit := v_unit + v_aero.price;
      v_summary := v_summary || jsonb_build_object('label', 'Aero kit', 'value', v_aero.name);

      -- Spoilers, any number fitted together (top, rear, chin). Older builds chose one as their aero kit.
      v_spoiler_count := 0;
      for v_text in
        select jsonb_array_elements_text(coalesce(v_cfg -> 'spoilers', case when v_aero.mesh_name is not null then jsonb_build_array(v_aero.id) else '[]'::jsonb end))
      loop
        select * into v_spoiler from public.aero_kits
        where id = v_text and model_id = v_model.id and is_active and mesh_name is not null;
        if not found then
          raise exception 'One of the spoilers you chose isn''t available for this helmet.' using errcode = '22023';
        end if;
        v_spoiler_count := v_spoiler_count + 1;
        if v_spoiler.id <> v_aero.id then
          if v_spoiler.price is null then
            raise exception '% is priced on request. Please ask us to confirm it before ordering.', v_spoiler.name using errcode = '22023';
          end if;
          v_unit := v_unit + v_spoiler.price;
          v_summary := v_summary || jsonb_build_object('label', 'Spoiler', 'value', v_spoiler.name);
        end if;
      end loop;

      v_entry := v_cfg -> 'spoilerFinish';
      if v_spoiler_count > 0 and v_entry is not null and jsonb_typeof(v_entry) = 'object' then
        v_kind := v_entry ->> 'kind';
        -- Older builds had chrome as a finish of its own; it's now a base coat under a colour.
        v_spoiler_chrome := coalesce((v_entry ->> 'chrome')::boolean, false) or v_kind = 'chrome';
        if v_kind = 'chrome' then
          v_kind := 'colour';
        end if;
        select * into v_option from public.configurator_options where option_group = 'spoiler_finish' and value = v_kind and is_active;
        if not found then
          raise exception 'That spoiler finish isn''t available at the moment.' using errcode = '22023';
        end if;
        if v_option.price is null then
          raise exception 'The % spoiler finish is priced on request. Please ask us to confirm it before ordering.', lower(v_option.label) using errcode = '22023';
        end if;
        v_unit := v_unit + v_option.price * v_spoiler_count;
        v_text := v_option.label;
        if v_kind = 'film' then
          select * into v_film from public.films where id = v_entry ->> 'value' and is_active and texture_url is not null;
          if not found then
            raise exception 'The film you chose for the spoiler is no longer available.' using errcode = '22023';
          end if;
          v_text := 'Film ' || v_film.name;
        elsif v_kind in ('colour', 'metallic') and v_entry ->> 'value' ~ '^#[0-9a-fA-F]{6}$' then
          v_text := v_option.label || ' ' || upper(v_entry ->> 'value');
        end if;
        if v_spoiler_chrome then
          -- Over chrome each finish has its own price ('chrome-colour', 'chrome-matched'…),
          -- which replaces the plain one charged above.
          v_unit := v_unit - v_option.price * v_spoiler_count;
          select * into v_option from public.configurator_options where option_group = 'spoiler_finish' and value = 'chrome-' || v_kind and is_active;
          if not found or v_option.price is null then
            raise exception 'A chrome base coat on spoilers isn''t available at the moment.' using errcode = '22023';
          end if;
          v_unit := v_unit + v_option.price * v_spoiler_count;
          v_text := v_text || ' over chrome';
        end if;
        v_summary := v_summary || jsonb_build_object('label', 'Spoiler finish', 'value', v_text || case when v_spoiler_count > 1 then ' × ' || v_spoiler_count else '' end);
      end if;
    else
      select * into v_option from public.configurator_options where option_group = 'spoiler' and value = v_cfg ->> 'spoiler' and is_active;
      if not found then
        raise exception 'Please choose whether you''d like a spoiler.' using errcode = '22023';
      end if;
      if v_option.price is null then
        raise exception '% is priced on request. Please ask us to confirm it before ordering.', v_option.label using errcode = '22023';
      end if;
      v_unit := v_unit + v_option.price;
      v_summary := v_summary || jsonb_build_object('label', 'Rear spoiler', 'value', v_option.label);
    end if;

    -- Design regions (steps 4-7) ----------------------------------------------
    v_regions := v_cfg -> 'regions';
    v_region_count := 0;
    if v_regions is not null and jsonb_typeof(v_regions) = 'object' then
      select * into v_template from public.design_templates
      where product_slug = v_product.slug and model_id = v_model.id and is_active;
      if found then
        for v_region in
          select * from public.template_regions r where r.template_id = v_template.id order by r.sort_order
        loop
          v_region_count := v_region_count + 1;
          v_entry := v_regions -> v_region.key;
          if v_entry is null or jsonb_typeof(v_entry) <> 'object' then
            if v_region.key = 'base' then
              raise exception 'Choose a colour or film for the shell.' using errcode = '22023';
            end if;
            continue;
          end if;

          v_kind := v_entry ->> 'kind';
          v_value := v_entry ->> 'value';

          if v_kind = 'colour' then
            select * into v_option from public.configurator_options
            where option_group = 'base' and value = v_value and is_active;
            if not found and v_value ~ '^#[0-9a-fA-F]{6}$' then
              -- A colour from outside the range is matched to order, at no extra cost.
              v_summary := v_summary || jsonb_build_object('label', v_region.label, 'value', 'Custom ' || upper(v_value));
            else
              if not found then
                raise exception 'One of the colours you chose is no longer available.' using errcode = '22023';
              end if;
              if v_option.price is null then
                raise exception '% is priced on request. Please ask us to confirm it before ordering.', v_option.label using errcode = '22023';
              end if;
              v_unit := v_unit + v_option.price;
              v_summary := v_summary || jsonb_build_object('label', v_region.label, 'value', v_option.label);
            end if;

          elsif v_kind = 'film' then
            if not v_region.allows_film then
              raise exception 'A hydro-dip film can''t be applied to the %.', lower(v_region.label) using errcode = '22023';
            end if;
            select * into v_film from public.films where id = v_value and is_active and texture_url is not null;
            if not found then
              raise exception 'One of the hydro-dip films you chose is no longer available.' using errcode = '22023';
            end if;
            if v_film.category = 'Holographic tape' or v_region.coverage is null then
              -- Tape is a flat price; a zone with no measured coverage keeps the film's own price.
              v_unit := v_unit + v_film.price;
            else
              -- A dip covering 30% of the shell costs 30% of a whole-helmet dip; a print, of a whole-helmet print.
              select * into v_option from public.configurator_options
              where option_group = 'coverage' and value = case when v_film.id = 'bespoke-print' then 'print' else 'dip' end and is_active;
              if not found or v_option.price is null then
                raise exception 'Dips are priced on request at the moment. Please ask us to confirm it before ordering.' using errcode = '22023';
              end if;
              v_unit := v_unit + round(v_option.price * v_region.coverage);
            end if;
            v_summary := v_summary || jsonb_build_object('label', v_region.label, 'value', 'Film ' || v_film.name
              || coalesce(' over ' || case when v_entry ->> 'under' ~ '^#[0-9a-fA-F]{6}$' then upper(v_entry ->> 'under') end, ''));

          elsif v_kind in ('chrome', 'metallic') then
            if v_kind = 'chrome' and not v_region.allows_chrome then
              raise exception 'Chrome can''t be applied to the %.', lower(v_region.label) using errcode = '22023';
            end if;
            if v_kind = 'metallic' and not v_region.allows_metallic then
              raise exception 'Metallic paint can''t be applied to the %.', lower(v_region.label) using errcode = '22023';
            end if;
            select * into v_option from public.configurator_options
            where option_group = 'material'
              and value = case when v_kind = 'metallic' and v_region.kind = 'pinstripe' then 'metallic-tape' else v_kind end
              and is_active;
            if not found then
              raise exception 'That paint finish isn''t available at the moment.' using errcode = '22023';
            end if;
            if v_option.price is null then
              raise exception '% paint is priced on request. Please ask us to confirm it before ordering.', v_option.label using errcode = '22023';
            end if;
            v_unit := v_unit + v_option.price;
            v_requires_gloss := true;
            v_summary := v_summary || jsonb_build_object('label', v_region.label, 'value', v_option.label);

          else
            raise exception 'One of the helmet parts isn''t set up correctly.' using errcode = '22023';
          end if;
        end loop;
      end if;
    end if;

    -- Older builds, and templates with no regions recorded yet.
    if v_region_count = 0 then
      foreach v_part in array array['base', 'graphic', 'accent']
      loop
        v_kind := v_cfg ->> (v_part || 'Kind');
        v_value := v_cfg ->> v_part;
        v_part_label := v_part_labels ->> v_part;
        if v_kind is null then
          if v_part = 'base' then
            raise exception 'Choose a colour or film for the shell.' using errcode = '22023';
          end if;
          continue;
        end if;

        if v_kind = 'colour' then
          select * into v_option from public.configurator_options
          where option_group = 'base' and value = v_value and is_active;
          if not found then
            raise exception 'One of the colours you chose is no longer available.' using errcode = '22023';
          end if;
          if v_option.price is null then
            raise exception '% is priced on request. Please ask us to confirm it before ordering.', v_option.label using errcode = '22023';
          end if;
          v_unit := v_unit + v_option.price;
          v_summary := v_summary || jsonb_build_object('label', v_part_label, 'value', v_option.label);
        elsif v_kind = 'film' then
          select * into v_film from public.films where id = v_value and is_active and texture_url is not null;
          if not found then
            raise exception 'One of the hydro-dip films you chose is no longer available.' using errcode = '22023';
          end if;
          v_unit := v_unit + v_film.price;
          v_summary := v_summary || jsonb_build_object('label', v_part_label, 'value', 'Film ' || v_film.name);
        elsif v_kind in ('chrome', 'metallic') and v_part = 'base' then
          select * into v_option from public.configurator_options
          where option_group = 'material' and value = v_kind and is_active;
          if not found then
            raise exception 'That paint finish isn''t available at the moment.' using errcode = '22023';
          end if;
          if v_option.price is null then
            raise exception '% paint is priced on request. Please ask us to confirm it before ordering.', v_option.label using errcode = '22023';
          end if;
          v_unit := v_unit + v_option.price;
          v_requires_gloss := true;
          v_summary := v_summary || jsonb_build_object('label', v_part_label, 'value', v_option.label);
        else
          raise exception 'One of the helmet parts isn''t set up correctly.' using errcode = '22023';
        end if;
      end loop;
    end if;

    -- Overall finish (step 8). Metallic and chrome are lacquered gloss.
    select * into v_option from public.configurator_options where option_group = 'finish' and value = v_cfg ->> 'finish' and is_active;
    if not found then
      raise exception 'Please choose a finish.' using errcode = '22023';
    end if;
    if v_requires_gloss and v_option.value <> 'gloss' then
      raise exception 'Metallic and chrome paint are finished in gloss. Please choose gloss, or change those sections.' using errcode = '22023';
    end if;
    if v_option.price is null then
      raise exception '% is priced on request. Please ask us to confirm it before ordering.', v_option.label using errcode = '22023';
    end if;
    v_unit := v_unit + v_option.price;
    v_summary := v_summary || jsonb_build_object('label', 'Finish', 'value', v_option.label);

    if v_cfg ->> 'baseCoat' = 'chrome' then
      select * into v_option from public.configurator_options where option_group = 'material' and value = 'chrome' and is_active;
      if not found then
        raise exception 'A chrome base coat isn''t available at the moment.' using errcode = '22023';
      end if;
      if v_option.price is null then
        raise exception 'Chrome is priced on request. Please ask us to confirm it before ordering.' using errcode = '22023';
      end if;
      v_unit := v_unit + v_option.price;
      v_summary := v_summary || jsonb_build_object('label', 'Base coat', 'value', 'Chrome');
    end if;

    -- Rubber trims, eyeport and base, each fitted separately.
    v_value := coalesce(nullif(v_cfg ->> 'eyeportTrim', ''), v_cfg ->> 'trim');
    select * into v_option from public.configurator_options
    where option_group = 'trim' and value = v_value and value <> 'bespoke' and is_active;
    if not found then
      if v_value !~ '^#[0-9a-fA-F]{6}$' then
        raise exception 'Please choose a rubber trim colour.' using errcode = '22023';
      end if;
      select * into v_option from public.configurator_options where option_group = 'trim' and value = 'bespoke' and is_active;
      if not found then
        raise exception 'Bespoke trim colours aren''t available at the moment.' using errcode = '22023';
      end if;
      v_summary := v_summary || jsonb_build_object('label', 'Eyeport trim', 'value', 'Bespoke ' || upper(v_value));
    else
      v_summary := v_summary || jsonb_build_object('label', 'Eyeport trim', 'value', v_option.label);
    end if;
    if v_option.price is null then
      raise exception '% is priced on request. Please ask us to confirm it before ordering.', v_option.label using errcode = '22023';
    end if;
    v_unit := v_unit + v_option.price;

    v_value := coalesce(nullif(v_cfg ->> 'baseTrim', ''), v_cfg ->> 'trim');
    select * into v_option from public.configurator_options
    where option_group = 'trim' and value = v_value and value <> 'bespoke' and is_active;
    if not found then
      if v_value !~ '^#[0-9a-fA-F]{6}$' then
        raise exception 'Please choose a rubber trim colour.' using errcode = '22023';
      end if;
      select * into v_option from public.configurator_options where option_group = 'trim' and value = 'bespoke' and is_active;
      if not found then
        raise exception 'Bespoke trim colours aren''t available at the moment.' using errcode = '22023';
      end if;
      v_summary := v_summary || jsonb_build_object('label', 'Base trim', 'value', 'Bespoke ' || upper(v_value));
    else
      v_summary := v_summary || jsonb_build_object('label', 'Base trim', 'value', v_option.label);
    end if;
    if v_option.price is null then
      raise exception '% is priced on request. Please ask us to confirm it before ordering.', v_option.label using errcode = '22023';
    end if;
    v_unit := v_unit + v_option.price;

    -- Visor (step 12).
    if v_cfg ? 'visor' and coalesce(btrim(v_cfg ->> 'visor'), '') <> '' then
      select * into v_visor from public.visors
      where id = v_cfg ->> 'visor' and model_id = v_model.id and is_active;
      if not found then
        raise exception 'That visor isn''t available on this helmet.' using errcode = '22023';
      end if;
      if v_visor.price is null then
        raise exception 'The % visor is priced on request. Please ask us to confirm it before ordering.', lower(v_visor.name) using errcode = '22023';
      end if;
      v_unit := v_unit + v_visor.price;
      v_summary := v_summary || jsonb_build_object('label', 'Visor', 'value', v_visor.name);
    end if;

    -- Visor fitting kit (Arai SK-6): coloured visor pivot, side covers and screws.
    v_value := btrim(coalesce(v_cfg ->> 'visorKit', ''));
    if v_value <> '' then
      if coalesce(v_cfg ->> 'model', '') <> 'arai-sk6' then
        raise exception 'The visor fitting kit is only available for the Arai SK-6.' using errcode = '22023';
      end if;
      select * into v_option from public.configurator_options where option_group = 'visor_kit' and value = v_value and is_active;
      if not found then
        raise exception 'The visor fitting kit you chose is no longer available.' using errcode = '22023';
      end if;
      if v_option.price is null then
        raise exception 'The % visor fitting kit is priced on request. Please ask us to confirm it before ordering.', v_option.label using errcode = '22023';
      end if;
      v_unit := v_unit + v_option.price;
      v_summary := v_summary || jsonb_build_object('label', 'Visor fitting kit', 'value', v_option.label);
    end if;

    -- Visor screw kit (Arai SK-6): coloured screws and bolts, in a finish style.
    v_value := btrim(coalesce(v_cfg ->> 'visorScrews', ''));
    if v_value <> '' then
      if coalesce(v_cfg ->> 'model', '') <> 'arai-sk6' then
        raise exception 'The visor screw kit is only available for the Arai SK-6.' using errcode = '22023';
      end if;
      select * into v_option from public.configurator_options where option_group = 'visor_screws' and value = v_value and is_active;
      if not found then
        raise exception 'The visor screws you chose are no longer available.' using errcode = '22023';
      end if;
      if v_option.price is null then
        raise exception 'The % visor screws are priced on request. Please ask us to confirm them before ordering.', v_option.label using errcode = '22023';
      end if;
      v_unit := v_unit + v_option.price;
      v_part_label := v_option.label;

      v_value := btrim(coalesce(v_cfg ->> 'visorScrewStyle', ''));
      if v_value <> '' then
        select * into v_option from public.configurator_options where option_group = 'visor_screw_style' and value = v_value and is_active;
        if not found then
          raise exception 'The screw style you chose is no longer available.' using errcode = '22023';
        end if;
        if v_option.price is null then
          raise exception 'The % screw style is priced on request. Please ask us to confirm it before ordering.', v_option.label using errcode = '22023';
        end if;
        v_unit := v_unit + v_option.price;
        v_part_label := v_part_label || ', ' || v_option.label;
      end if;
      v_summary := v_summary || jsonb_build_object('label', 'Visor screws', 'value', v_part_label);
    end if;

    -- Visor strip (step 13).
    v_entry := v_cfg -> 'visorStrip';
    if v_entry is not null and jsonb_typeof(v_entry) = 'object' and coalesce((v_entry ->> 'enabled')::boolean, false) then
      v_text := btrim(coalesce(v_entry ->> 'text', ''));
      if char_length(v_text) > 40 then
        raise exception 'Visor strip text can be up to 40 characters.' using errcode = '22023';
      end if;
      select * into v_option from public.configurator_options
      where option_group = 'visor_strip' and value = 'printed' and is_active;
      if not found then
        raise exception 'Visor strips aren''t available at the moment.' using errcode = '22023';
      end if;
      if v_option.price is null then
        raise exception 'The visor strip is priced on request. Please ask us to confirm it before ordering.' using errcode = '22023';
      end if;
      v_unit := v_unit + v_option.price;
      v_summary := v_summary || jsonb_build_object('label', 'Visor strip', 'value', coalesce(nullif(v_text, ''), 'Plain'));
      if coalesce((v_cfg -> 'visorStrip' ->> 'holographic')::boolean, false) then
        select * into v_option from public.configurator_options where option_group = 'visor_strip' and value = 'holographic' and is_active;
        if not found or v_option.price is null then
          raise exception 'Holographic visor stickers aren''t available at the moment.' using errcode = '22023';
        end if;
        v_unit := v_unit + v_option.price;
        v_summary := v_summary || jsonb_build_object('label', 'Visor strip', 'value', 'Holographic');
      end if;

      -- The band's own finish. A colour is included; film, chrome and metallic are charged.
      v_entry := case when v_cfg -> 'visorStrip' ->> 'kind' is null then null else jsonb_build_object('kind', v_cfg -> 'visorStrip' ->> 'kind', 'value', case when v_cfg -> 'visorStrip' ->> 'kind' = 'film' then v_cfg -> 'visorStrip' ->> 'film' else v_cfg -> 'visorStrip' ->> 'colour' end) end;
      if v_entry is not null and jsonb_typeof(v_entry) = 'object' then
        v_kind := v_entry ->> 'kind';
        v_value := v_entry ->> 'value';
        if v_kind = 'colour' then
          if v_value !~ '^#[0-9a-fA-F]{6}$' then
            raise exception 'One of the colours you chose is no longer available.' using errcode = '22023';
          end if;
          select * into v_option from public.configurator_options where option_group = 'base' and value = v_value;
          v_summary := v_summary || jsonb_build_object('label', 'Visor strip finish', 'value', coalesce(v_option.label, v_value));
        elsif v_kind = 'film' then
          select * into v_film from public.films where id = v_value and is_active and texture_url is not null;
          if not found then
            raise exception 'One of the hydro-dip films you chose is no longer available.' using errcode = '22023';
          end if;
          v_unit := v_unit + v_film.price;
          v_summary := v_summary || jsonb_build_object('label', 'Visor strip finish', 'value', 'Film ' || v_film.name);
        elsif v_kind in ('chrome', 'metallic') then
          select * into v_option from public.configurator_options where option_group = 'material' and value = v_kind and is_active;
          if not found then
            raise exception 'That paint finish isn''t available at the moment.' using errcode = '22023';
          end if;
          if v_option.price is null then
            raise exception '% paint is priced on request. Please ask us to confirm it before ordering.', v_option.label using errcode = '22023';
          end if;
          v_unit := v_unit + v_option.price;
          v_summary := v_summary || jsonb_build_object('label', 'Visor strip finish', 'value', v_option.label);
        elsif v_kind is not null then
          raise exception 'One of the helmet parts isn''t set up correctly.' using errcode = '22023';
        end if;
      end if;
    end if;

    -- Personalisation (step 9). Older builds carry riderName / raceNumber instead.
    v_entry := v_cfg -> 'personalisation';
    if v_entry is not null and jsonb_typeof(v_entry) = 'array' then
      if jsonb_array_length(v_entry) > 6 then
        raise exception 'You can add up to 6 pieces of personalisation.' using errcode = '22023';
      end if;
      for v_person in select p.value from jsonb_array_elements(v_entry) as p(value)
      loop
        v_kind := v_person ->> 'kind';
        v_text := btrim(coalesce(v_person ->> 'value', ''));
        if v_text = '' then
          continue;
        end if;
        if v_kind = 'number' and v_text !~ '^[0-9A-Za-z]{1,3}$' then
          raise exception 'Race numbers can be up to 3 letters or digits.' using errcode = '22023';
        elsif v_kind = 'initials' and v_text !~ '^[A-Za-z]{1,3}$' then
          raise exception 'Initials can be up to 3 letters.' using errcode = '22023';
        elsif v_kind = 'flag' and v_text !~ '^[A-Za-z]{2,3}$' then
          raise exception 'Please choose a country for the flag.' using errcode = '22023';
        elsif v_kind in ('name', 'text') and char_length(v_text) > 24 then
          raise exception 'Text on the helmet can be up to 24 characters.' using errcode = '22023';
        end if;

        select * into v_option from public.configurator_options
        where option_group = 'personalisation' and value = v_kind and is_active;
        if not found then
          raise exception 'That personalisation isn''t available at the moment.' using errcode = '22023';
        end if;
        if v_option.price is null then
          raise exception '% is priced on request. Please ask us to confirm it before ordering.', v_option.label using errcode = '22023';
        end if;
        v_unit := v_unit + v_option.price;
        v_position := coalesce(v_positions ->> (v_person ->> 'position'), 'Both sides');
        v_summary := v_summary || jsonb_build_object(
          'label', coalesce(v_person_labels ->> v_kind, 'Personalisation'),
          'value', v_text || ' · ' || v_position
        );
      end loop;
    else
      v_text := btrim(coalesce(v_cfg ->> 'riderName', ''));
      if char_length(v_text) > 24 then
        raise exception 'The name on the helmet can be up to 24 characters.' using errcode = '22023';
      end if;
      if v_text <> '' then
        v_position := coalesce(v_positions ->> (v_cfg ->> 'namePosition'), 'Both sides');
        v_summary := v_summary || jsonb_build_object('label', 'Name on helmet', 'value', v_text || ' · ' || v_position);
      end if;

      v_text := btrim(coalesce(v_cfg ->> 'raceNumber', ''));
      if v_text !~ '^[0-9A-Za-z]{0,3}$' then
        raise exception 'Race numbers can be up to 3 letters or digits.' using errcode = '22023';
      end if;
      if v_text <> '' then
        v_position := coalesce(v_positions ->> (v_cfg ->> 'numberPosition'), 'Both sides');
        v_summary := v_summary || jsonb_build_object('label', 'Race number', 'value', v_text || ' · ' || v_position);
      end if;
    end if;

    -- Sponsor and team logos (step 10). Each must really be in the customer's folder.
    v_entry := v_cfg -> 'logos';
    if v_entry is not null and jsonb_typeof(v_entry) = 'array' then
      if jsonb_array_length(v_entry) > 16 then
        raise exception 'You can add up to 16 logos and images.' using errcode = '22023';
      end if;
      v_images := 0;
      for v_logo_item in select l.value from jsonb_array_elements(v_entry) as l(value)
      loop
        v_logo := nullif(btrim(coalesce(v_logo_item ->> 'path', '')), '');
        if v_logo is null then
          continue;
        end if;
        if v_logo !~ ('^' || v_user::text || '/[0-9a-f-]{36}\.(png|jpg|webp)$')
           or not exists (select 1 from storage.objects o where o.bucket_id = 'design-logos' and o.name = v_logo) then
          raise exception 'One of your logos didn''t upload. Please add it again.' using errcode = '22023';
        end if;
        v_position := coalesce(v_positions ->> (v_logo_item ->> 'position'), 'Back');
        if v_logo_item ->> 'kind' = 'image' then
          v_images := v_images + 1;
          -- Its share of the helmet: drawn 0.3 of a face wide at size 1, four faces, twice on both sides.
          -- The same as imageCoverage() in src/lib/configurator/pricing-rules.ts.
          v_scale := least(greatest(coalesce((v_logo_item ->> 'scale')::numeric, 1), 0.3), 3);
          v_cover := least(1, power(0.3 * v_scale, 2) / 4 * case when v_logo_item ->> 'position' = 'sides' then 2 else 1 end);
          select * into v_option from public.configurator_options where option_group = 'coverage' and value = 'print' and is_active;
          if not found or v_option.price is null then
            raise exception 'Printed images are priced on request. Please ask us to confirm it before ordering.' using errcode = '22023';
          end if;
          v_unit := v_unit + round(v_option.price * v_cover);
          v_summary := v_summary || jsonb_build_object('label', 'Image', 'value', 'Uploaded · ' || v_position || ' · about ' || greatest(1, round(v_cover * 100)) || '% of the helmet');
        else
          select * into v_option from public.configurator_options where option_group = 'personalisation' and value = 'logo' and is_active;
          if found and v_option.price is not null then
            v_unit := v_unit + v_option.price;
          end if;
          v_summary := v_summary || jsonb_build_object('label', 'Logo', 'value', 'Uploaded · ' || v_position);
        end if;
      end loop;
    else
      v_logo := nullif(btrim(coalesce(v_cfg ->> 'logo', '')), '');
      if v_logo is not null then
        if v_logo !~ ('^' || v_user::text || '/[0-9a-f-]{36}\.(png|jpg|webp)$')
           or not exists (select 1 from storage.objects o where o.bucket_id = 'design-logos' and o.name = v_logo) then
          raise exception 'Your logo didn''t upload. Please add it again.' using errcode = '22023';
        end if;
        v_position := coalesce(v_positions ->> (v_cfg ->> 'logoPosition'), 'Back');
        v_summary := v_summary || jsonb_build_object('label', 'Logo', 'value', 'Uploaded · ' || v_position);
      end if;
    end if;

    v_subtotal := v_subtotal + v_unit * v_qty;

    v_lines := v_lines || jsonb_build_object(
      'kind', 'helmet',
      'product_id', v_product.id,
      'slug', v_product.slug,
      'name', v_product.name,
      'configuration', jsonb_build_object('values', v_cfg, 'summary', v_summary, 'look', v_product.look),
      'unit_price', v_unit,
      'quantity', v_qty
    );
  end loop;

  -- Production slot and rush fee (step 15) ------------------------------------
  -- Only helmet builds go through the workshop; a parts-only order ships from stock.
  if v_helmets > 0 then
    select * into v_settings from public.production_settings where id = 1;
    v_tier_key := coalesce(nullif(btrim(coalesce(p_production ->> 'rush_tier', '')), ''), 'standard');

    select * into v_tier from public.production_rush_tiers where key = v_tier_key;
    if not found or not v_tier.is_active then
      raise exception 'That turnaround is not available.' using errcode = '22023';
    end if;
    if v_tier.key <> 'standard' and not coalesce(v_settings.rush_enabled, false) then
      raise exception 'Rush orders are not available at the moment.' using errcode = '22023';
    end if;
    if v_tier.fee is null then
      raise exception '% is priced on request. Please contact us to book it.', v_tier.label using errcode = '22023';
    end if;
    v_rush_fee := v_tier.fee;

    begin
      v_start_date := (p_production ->> 'start_date')::date;
    exception when others then
      raise exception 'Please choose when you would like production to start.' using errcode = '22023';
    end;

    -- A basket placed before the calendar existed, or a client that didn't send a date,
    -- takes the first week the workshop can actually start. The customer sees the date
    -- on their order and we confirm it with their proof.
    if v_start_date is null then
      select a.week_start into v_start_date
      from public.production_availability(null) a
      where a.is_bookable
      order by a.week_start
      limit 1;
      if v_start_date is null then
        raise exception 'We have no production dates free at the moment. Please contact us to book your helmet.' using errcode = '22023';
      end if;
    end if;
  end if;

  insert into public.orders (
    user_id, customer_name, customer_email, customer_phone, shipping_address,
    delivery_method, delivery_label, delivery_price, subtotal, total, customer_notes,
    production_start_date, rush_tier, rush_fee
  )
  values (
    v_user,
    trim(p_customer ->> 'name'),
    lower(trim(p_customer ->> 'email')),
    coalesce(trim(p_customer ->> 'phone'), ''),
    coalesce(p_shipping, '{}'::jsonb),
    p_delivery_method,
    v_delivery ->> 'label',
    v_delivery_price,
    v_subtotal,
    v_subtotal + v_delivery_price + v_rush_fee,
    left(coalesce(p_notes, ''), 2000),
    v_start_date,
    case when v_helmets > 0 then v_tier_key else null end,
    v_rush_fee
  )
  returning id, orders.order_number into v_order_id, v_order_number;

  -- Takes the slot under an advisory lock, so two checkouts can't share the last one.
  if v_helmets > 0 then
    v_completion := public.book_production_slot(v_order_id, v_start_date, v_tier_key, v_helmets);
    if jsonb_path_exists(p_items, 'lax $.** ? (@.kind == "chrome" || @.baseKind == "chrome" || @.graphicKind == "chrome" || @.accentKind == "chrome")') then
      v_completion := v_completion + 21;
    end if;
    update public.orders set estimated_completion_date = v_completion where id = v_order_id;
  end if;

  insert into public.order_items (
    order_id, line_kind, store_id, product_id, shop_variant_id, product_slug, product_name,
    configuration, unit_price, quantity, line_total
  )
  select
    v_order_id,
    line.value ->> 'kind',
    line.value ->> 'store_id',
    (line.value ->> 'product_id')::uuid,
    (line.value ->> 'variant_id')::uuid,
    line.value ->> 'slug',
    line.value ->> 'name',
    line.value -> 'configuration',
    (line.value ->> 'unit_price')::numeric,
    (line.value ->> 'quantity')::integer,
    (line.value ->> 'unit_price')::numeric * (line.value ->> 'quantity')::integer
  from jsonb_array_elements(v_lines) as line(value);

  insert into public.inventory_movements (variant_id, change, quantity_after, reason, order_id, note, created_by)
  select
    (line.value ->> 'variant_id')::uuid,
    -((line.value ->> 'quantity')::integer),
    (line.value ->> 'stock_after')::integer,
    'order',
    v_order_id,
    'Order ' || v_order_number,
    v_user
  from jsonb_array_elements(v_lines) as line(value)
  where line.value ->> 'kind' = 'product' and line.value ->> 'stock_after' is not null;

  insert into public.order_status_events (order_id, status, payment_status, note, created_by)
  values (v_order_id, 'pending', 'unpaid', 'Order placed', v_user);

  return query select v_order_id, v_order_number;
end;
$function$;
