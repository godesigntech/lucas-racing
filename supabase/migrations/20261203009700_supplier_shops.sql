-- Supplier shops (client request, 18 Nov 2026): outside suppliers sell under the Lucas
-- Racing name from their own shop on the website. The first is the Trophy Shop (Kodi).
--  - A "Shop staff" login (admin_users.role 'shop') is tied to one shop (admin_users.store_id)
--    and manages only that shop's products, stock, categories and images.
--  - It sees only its own order lines, and can update the status of orders made up only of
--    its items (mixed orders stay with Lucas Racing).
--  - Each supplier shop (supplier_shops) has its own order email and a commission: Lucas
--    Racing keeps that share of the shop's sales and pays the rest to the supplier
--    (supplier_sales() reports it).
-- Customers pay Lucas Racing as for any other order.

-- Supplier shops: who supplies the shop, where its orders go, and the commission Lucas Racing
-- keeps. Its own table, because shops (stores) are public and these details aren't: only
-- admins and that shop's staff read them.
create table public.supplier_shops (
  store_id text primary key references public.stores (id) on delete cascade,
  supplier_name text not null default '' check (char_length(supplier_name) <= 80),
  order_email text not null default '' check (order_email = '' or order_email ~* '^[^@\s]+@[^@\s]+\.[^@\s]+$'),
  commission_percent numeric(5, 2) not null default 0 check (commission_percent between 0 and 100),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create trigger supplier_shops_updated_at before update on public.supplier_shops
  for each row execute function public.set_updated_at();

alter table public.supplier_shops enable row level security;

-- Shop staff: a login tied to one shop.
alter table public.admin_users
  add column if not exists store_id text references public.stores (id) on delete cascade;

alter table public.admin_users drop constraint if exists admin_users_role_check;
alter table public.admin_users
  add constraint admin_users_role_check check (role in ('admin', 'sales', 'teamwear', 'delta', 'shop'));
alter table public.admin_users
  add constraint admin_users_shop_store check (role <> 'shop' or store_id is not null);

-- The shop the signed-in staff member runs (Teamwear and Delta as before, plus shop staff).
create or replace function public.staff_store()
returns text
language sql
stable
security definer
set search_path = ''
as $$
  select case a.role when 'teamwear' then 'teamwear' when 'delta' then 'delta' when 'shop' then a.store_id end
  from public.admin_users a
  where a.email = lower(coalesce(auth.jwt() ->> 'email', ''))
  limit 1;
$$;

create or replace function public.is_supplier_staff()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.admin_users a
    where a.email = lower(coalesce(auth.jwt() ->> 'email', '')) and a.role = 'shop' and a.store_id is not null
  );
$$;

revoke all on function public.is_supplier_staff() from public;
grant execute on function public.is_supplier_staff() to anon, authenticated;

create policy "Admins manage supplier shops" on public.supplier_shops
  for all to authenticated using ((select public.is_full_admin())) with check ((select public.is_full_admin()));
create policy "Shop staff read their supplier shop" on public.supplier_shops
  for select to authenticated using ((select public.is_supplier_staff()) and store_id = (select public.staff_store()));

-- Catalogue: shop staff manage their own shop, like Teamwear and Delta.
create policy "Shop staff manage their products" on public.shop_products
  for all to authenticated
  using ((select public.is_supplier_staff()) and store_id = (select public.staff_store()))
  with check ((select public.is_supplier_staff()) and store_id = (select public.staff_store()));

create policy "Shop staff manage their product options" on public.shop_variants
  for all to authenticated
  using ((select public.is_supplier_staff()) and exists (select 1 from public.shop_products p where p.id = product_id and p.store_id = (select public.staff_store())))
  with check ((select public.is_supplier_staff()) and exists (select 1 from public.shop_products p where p.id = product_id and p.store_id = (select public.staff_store())));

create policy "Shop staff manage their categories" on public.shop_categories
  for all to authenticated
  using ((select public.is_supplier_staff()) and store_id = (select public.staff_store()))
  with check ((select public.is_supplier_staff()) and store_id = (select public.staff_store()));

create policy "Shop staff read their stock history" on public.inventory_movements
  for select to authenticated
  using (
    (select public.is_supplier_staff())
    and exists (
      select 1 from public.shop_variants v join public.shop_products p on p.id = v.product_id
      where v.id = variant_id and p.store_id = (select public.staff_store())
    )
  );

create policy "Product images: shop staff upload" on storage.objects
  for insert to authenticated
  with check (bucket_id = 'product-images' and (select public.is_supplier_staff()));

-- Orders: shop staff see orders with their items, but only their own lines of them.
create or replace function public.order_has_store(p_order uuid, p_store text)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (select 1 from public.order_items i where i.order_id = p_order and i.store_id = p_store);
$$;

revoke all on function public.order_has_store(uuid, text) from public;
grant execute on function public.order_has_store(uuid, text) to authenticated;

create policy "Shop staff read orders with their items" on public.orders
  for select to authenticated
  using ((select public.is_supplier_staff()) and public.order_has_store(id, (select public.staff_store())));

create policy "Shop staff read their order lines" on public.order_items
  for select to authenticated
  using ((select public.is_supplier_staff()) and store_id = (select public.staff_store()));

create policy "Shop staff read their order history" on public.order_status_events
  for select to authenticated
  using ((select public.is_supplier_staff()) and public.order_has_store(order_id, (select public.staff_store())));

-- Shop staff move their own orders along (not payment, not cancelling: those stay with
-- Lucas Racing). Only orders made up entirely of their shop's items.
create or replace function public.supplier_set_order_status(p_order uuid, p_status text, p_note text default '')
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_store text := public.staff_store();
  v_order public.orders;
begin
  if not public.is_supplier_staff() or v_store is null then
    raise exception 'You don''t have permission to do that.' using errcode = '42501';
  end if;
  if p_status not in ('confirmed', 'in_production', 'quality_check', 'ready', 'shipped', 'completed') then
    raise exception 'Choose a status for preparing or sending the order.' using errcode = '22023';
  end if;
  if char_length(coalesce(p_note, '')) > 1000 then
    raise exception 'Keep the note under 1,000 characters.' using errcode = '22023';
  end if;

  select * into v_order from public.orders where id = p_order for update;
  if not found or not public.order_has_store(p_order, v_store) then
    raise exception 'That order couldn''t be found.' using errcode = '22023';
  end if;
  if v_order.status = 'cancelled' then
    raise exception 'This order was cancelled.' using errcode = '22023';
  end if;
  if exists (select 1 from public.order_items i where i.order_id = p_order and i.store_id is distinct from v_store) then
    raise exception 'This order also has items from other shops, so Lucas Racing updates its status. Add a note instead.' using errcode = '22023';
  end if;

  update public.orders set status = p_status where id = p_order;
  insert into public.order_status_events (order_id, status, payment_status, note, created_by)
  values (p_order, p_status, v_order.payment_status, btrim(coalesce(p_note, '')), auth.uid());
end;
$$;

revoke all on function public.supplier_set_order_status(uuid, text, text) from public;
grant execute on function public.supplier_set_order_status(uuid, text, text) to authenticated;

-- A note on an order from shop staff (e.g. "posted with Royal Mail, tracking …"), without
-- changing its status. Any order with their items.
create or replace function public.supplier_add_order_note(p_order uuid, p_note text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_store text := public.staff_store();
  v_order public.orders;
begin
  if not public.is_supplier_staff() or v_store is null then
    raise exception 'You don''t have permission to do that.' using errcode = '42501';
  end if;
  if char_length(btrim(coalesce(p_note, ''))) not between 1 and 1000 then
    raise exception 'Write a note of up to 1,000 characters.' using errcode = '22023';
  end if;
  select * into v_order from public.orders where id = p_order;
  if not found or not public.order_has_store(p_order, v_store) then
    raise exception 'That order couldn''t be found.' using errcode = '22023';
  end if;
  insert into public.order_status_events (order_id, status, payment_status, note, created_by)
  values (p_order, v_order.status, v_order.payment_status, btrim(p_note), auth.uid());
end;
$$;

revoke all on function public.supplier_add_order_note(uuid, text) from public;
grant execute on function public.supplier_add_order_note(uuid, text) to authenticated;

-- Sales per supplier shop for a period, for paying suppliers: their items' totals in orders
-- that weren't cancelled, split by whether the order is paid. Admins see every supplier
-- shop; shop staff only their own.
create or replace function public.supplier_sales(p_from date, p_to date)
returns table (store_id text, store_name text, supplier_name text, commission_percent numeric, orders bigint, items bigint, sales numeric, paid_sales numeric)
language plpgsql
stable
security definer
set search_path = ''
as $$
#variable_conflict use_column
begin
  if not (public.is_full_admin() or public.is_supplier_staff()) then
    raise exception 'You don''t have permission to do that.' using errcode = '42501';
  end if;
  return query
  select s.id, s.name, ss.supplier_name, ss.commission_percent,
    coalesce(t.order_count, 0)::bigint, coalesce(t.item_count, 0)::bigint, coalesce(t.total, 0)::numeric, coalesce(t.paid_total, 0)::numeric
  from public.supplier_shops ss
  join public.stores s on s.id = ss.store_id
  left join (
    select i.store_id as shop, count(distinct o.id) as order_count, sum(i.quantity) as item_count,
      sum(i.line_total) as total, sum(i.line_total) filter (where o.payment_status = 'paid') as paid_total
    from public.order_items i
    join public.orders o on o.id = i.order_id
    where o.status <> 'cancelled' and o.created_at >= p_from::timestamptz and o.created_at < (p_to + 1)::timestamptz
    group by i.store_id
  ) t on t.shop = s.id
  where public.is_full_admin() or s.id = public.staff_store()
  order by s.sort_order;
end;
$$;

revoke all on function public.supplier_sales(date, date) from public;
grant execute on function public.supplier_sales(date, date) to authenticated;

-- The Trophy Shop, run by Kodi: Lucas Racing keeps 20%.
insert into public.stores (id, name, description, purchasable, sort_order)
values ('trophies', 'Trophies', 'Trophies and awards for clubs, championships and race days.', true, 50)
on conflict (id) do nothing;

insert into public.supplier_shops (store_id, supplier_name, order_email, commission_percent)
values ('trophies', 'Kodi', 'trophies@lucasracing.co.uk', 20)
on conflict (store_id) do nothing;
