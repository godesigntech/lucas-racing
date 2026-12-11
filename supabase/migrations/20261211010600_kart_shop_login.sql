-- Howard's login (client request, Dec 2026): a "Kart shop" staff role that manages the MS
-- Kart shop's products, stock, categories and photos and the wording on its page, and
-- nothing else (no orders, customers or settings), like Delta does for racewear.

alter table public.admin_users drop constraint if exists admin_users_role_check;
alter table public.admin_users
  add constraint admin_users_role_check check (role in ('admin', 'sales', 'teamwear', 'delta', 'shop', 'kart_shop'));

-- The shop the signed-in staff member runs (as before, plus the kart shop).
create or replace function public.staff_store()
returns text
language sql
stable
security definer
set search_path = ''
as $$
  select case a.role when 'teamwear' then 'teamwear' when 'delta' then 'delta' when 'kart_shop' then 'ms-kart' when 'shop' then a.store_id end
  from public.admin_users a
  where a.email = lower(coalesce(auth.jwt() ->> 'email', ''))
  limit 1;
$$;

create or replace function public.is_kart_shop()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.admin_users a
    where a.email = lower(coalesce(auth.jwt() ->> 'email', '')) and a.role = 'kart_shop'
  );
$$;

revoke all on function public.is_kart_shop() from public;
grant execute on function public.is_kart_shop() to anon, authenticated;

create policy "Kart shop manages kart products" on public.shop_products
  for all to authenticated
  using (store_id = 'ms-kart' and (select public.is_kart_shop()))
  with check (store_id = 'ms-kart' and (select public.is_kart_shop()));

create policy "Kart shop manages kart options" on public.shop_variants
  for all to authenticated
  using ((select public.is_kart_shop()) and exists (select 1 from public.shop_products p where p.id = product_id and p.store_id = 'ms-kart'))
  with check ((select public.is_kart_shop()) and exists (select 1 from public.shop_products p where p.id = product_id and p.store_id = 'ms-kart'));

create policy "Kart shop manages kart categories" on public.shop_categories
  for all to authenticated
  using (store_id = 'ms-kart' and (select public.is_kart_shop()))
  with check (store_id = 'ms-kart' and (select public.is_kart_shop()));

create policy "Kart shop reads kart stock history" on public.inventory_movements
  for select to authenticated using (
    (select public.is_kart_shop()) and exists (
      select 1 from public.shop_variants v join public.shop_products p on p.id = v.product_id
      where v.id = variant_id and p.store_id = 'ms-kart'
    )
  );

create policy "Product images: kart shop uploads" on storage.objects
  for insert to authenticated with check (bucket_id = 'product-images' and (select public.is_kart_shop()));

-- Has any of these options ever been ordered? Staff who can't see orders still mustn't
-- delete products that have been sold. Only says yes or no.
create or replace function public.variants_ordered(p_variants uuid[])
returns boolean
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if not (public.is_full_admin() or public.staff_store() is not null) then
    raise exception 'You don''t have permission to do that.' using errcode = '42501';
  end if;
  return exists (select 1 from public.order_items i where i.shop_variant_id = any (p_variants));
end;
$$;

revoke all on function public.variants_ordered(uuid[]) from public, anon;
grant execute on function public.variants_ordered(uuid[]) to authenticated;

-- Wording on a page that staff can change without a developer. One row per page; a field
-- that isn't here shows the site's own wording.
create table public.page_text (
  page text primary key check (page in ('kart-shop')),
  content jsonb not null default '{}' check (jsonb_typeof(content) = 'object' and octet_length(content::text) <= 8000),
  updated_at timestamptz not null default now()
);

create trigger page_text_updated_at before update on public.page_text
  for each row execute function public.set_updated_at();

alter table public.page_text enable row level security;

create policy "Anyone reads page wording" on public.page_text
  for select to anon, authenticated using (true);
create policy "Admins and the kart shop add page wording" on public.page_text
  for insert to authenticated
  with check ((select public.is_full_admin()) or (page = 'kart-shop' and (select public.is_kart_shop())));
create policy "Admins and the kart shop change page wording" on public.page_text
  for update to authenticated
  using ((select public.is_full_admin()) or (page = 'kart-shop' and (select public.is_kart_shop())))
  with check ((select public.is_full_admin()) or (page = 'kart-shop' and (select public.is_kart_shop())));
