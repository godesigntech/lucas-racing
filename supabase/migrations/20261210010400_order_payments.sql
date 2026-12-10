-- Card and Klarna payments through Stripe (client, 9 Dec 2026). Two Stripe accounts:
--  - howard: karts, kart parts, custom kart parts, clothing, teamwear, trophies
--  - stephen: helmets (with their deposit), kart stickers, visor stickers
-- An order with both kinds is paid in two payments. Each payment is one row here, written
-- only by the server (secret key) from what Stripe reports.

create table public.order_payments (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references public.orders (id) on delete restrict,
  account text not null check (account in ('howard', 'stephen')),
  kind text not null check (kind in ('deposit', 'balance', 'full')),
  amount numeric(10, 2) not null check (amount > 0),
  status text not null default 'pending' check (status in ('pending', 'paid', 'expired', 'refunded')),
  stripe_session_id text unique,
  stripe_payment_intent text,
  refunded_amount numeric(10, 2) not null default 0 check (refunded_amount >= 0),
  paid_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index order_payments_order_idx on public.order_payments (order_id);
create index order_payments_intent_idx on public.order_payments (stripe_payment_intent);
-- One payment under way at a time for each side of an order, so nobody pays twice in two tabs.
create unique index order_payments_one_pending on public.order_payments (order_id, account) where status = 'pending';

create trigger order_payments_updated_at before update on public.order_payments
  for each row execute function public.set_updated_at();

alter table public.order_payments enable row level security;
revoke all on public.order_payments from anon, authenticated;
grant select on public.order_payments to authenticated;
grant all on public.order_payments to service_role;

create policy "Customers read own payments" on public.order_payments
  for select to authenticated using (
    (select public.is_admin())
    or exists (select 1 from public.orders o where o.id = order_id and o.user_id = (select auth.uid()))
  );

-- A helmet with its deposit paid is neither unpaid nor paid.
alter table public.orders drop constraint orders_payment_status_check;
alter table public.orders add constraint orders_payment_status_check
  check (payment_status in ('unpaid', 'part_paid', 'paid', 'refunded'));

-- Marks a payment paid and moves the order along. Safe to call twice (the customer's return
-- and Stripe's webhook both do): only the first call says 'recorded'.
create or replace function public.record_order_payment(p_payment uuid, p_intent text, p_amount numeric)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_payment public.order_payments;
  v_order public.orders;
  v_paid numeric(10, 2);
  v_status text;
begin
  select * into v_payment from public.order_payments where id = p_payment;
  if not found then return 'missing'; end if;
  -- The order is locked first, so two payments for it are counted one after the other.
  select * into v_order from public.orders where id = v_payment.order_id for update;
  select * into v_payment from public.order_payments where id = p_payment for update;
  if v_payment.status in ('paid', 'refunded') then return 'already'; end if;

  update public.order_payments
  set status = 'paid', amount = p_amount, stripe_payment_intent = coalesce(p_intent, stripe_payment_intent), paid_at = now()
  where id = p_payment;

  select coalesce(sum(amount), 0) into v_paid from public.order_payments
  where order_id = v_order.id and status = 'paid';

  -- An order an admin already marked paid stays paid.
  v_status := case when v_order.payment_status = 'paid' or v_paid >= v_order.total then 'paid' else 'part_paid' end;
  update public.orders set payment_status = v_status where id = v_order.id;

  insert into public.order_status_events (order_id, status, payment_status, note)
  values (
    v_order.id, v_order.status, v_status,
    case v_payment.kind when 'deposit' then 'Deposit' when 'balance' then 'Balance' else 'Payment' end
      || ' of £' || to_char(p_amount, 'FM999,990.00') || ' received.'
  );
  return 'recorded';
end;
$$;

-- A refund made in Stripe's dashboard. p_refunded is the total refunded so far.
create or replace function public.record_order_refund(p_account text, p_intent text, p_refunded numeric)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_payment public.order_payments;
  v_order public.orders;
  v_status text;
begin
  select * into v_payment from public.order_payments where account = p_account and stripe_payment_intent = p_intent;
  if not found then return 'missing'; end if;
  select * into v_order from public.orders where id = v_payment.order_id for update;
  select * into v_payment from public.order_payments where id = v_payment.id for update;
  if v_payment.refunded_amount >= p_refunded then return 'already'; end if;

  update public.order_payments
  set refunded_amount = p_refunded, status = case when p_refunded >= amount then 'refunded' else status end
  where id = v_payment.id;

  -- The order is refunded once nothing paid is left.
  v_status := case
    when exists (select 1 from public.order_payments where order_id = v_order.id and status = 'paid') then v_order.payment_status
    when p_refunded >= v_payment.amount then 'refunded'
    else v_order.payment_status
  end;
  update public.orders set payment_status = v_status where id = v_order.id and payment_status <> v_status;

  insert into public.order_status_events (order_id, status, payment_status, note)
  values (v_order.id, v_order.status, v_status, 'Refund of £' || to_char(p_refunded - v_payment.refunded_amount, 'FM999,990.00') || ' made.');
  return 'recorded';
end;
$$;

revoke all on function public.record_order_payment(uuid, text, numeric) from public, anon, authenticated;
revoke all on function public.record_order_refund(text, text, numeric) from public, anon, authenticated;
grant execute on function public.record_order_payment(uuid, text, numeric) to service_role;
grant execute on function public.record_order_refund(text, text, numeric) to service_role;

-- The dashboard's "awaiting payment" also counts orders with only their deposit paid.
create or replace function public.admin_order_stats()
returns table (revenue_paid numeric, revenue_last_30_days numeric, orders_last_30_days integer, open_orders integer, awaiting_payment integer, status_counts jsonb)
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if not (select public.is_admin()) then
    raise exception 'You don''t have permission to do that.' using errcode = '42501';
  end if;
  return query
  select
    coalesce(sum(o.total) filter (where o.payment_status = 'paid'), 0),
    coalesce(sum(o.total) filter (where o.created_at >= now() - interval '30 days' and o.status <> 'cancelled'), 0),
    (count(*) filter (where o.created_at >= now() - interval '30 days'))::integer,
    (count(*) filter (where o.status not in ('completed', 'cancelled')))::integer,
    (count(*) filter (where o.status <> 'cancelled' and o.payment_status in ('unpaid', 'part_paid')))::integer,
    coalesce((select jsonb_object_agg(s.status, s.n) from (select o2.status, count(*) as n from public.orders o2 group by o2.status) s), '{}'::jsonb)
  from public.orders o;
end;
$$;
