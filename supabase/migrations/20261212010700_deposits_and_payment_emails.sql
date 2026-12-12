-- Client, 12 Dec 2026:
-- 1. Only helmets take a deposit. Karts, parts, clothing and trophies are paid in full, so an
--    order with no helmets has no deposit (before, every order showed 10%).
-- 2. Payment emails go to a list of people set in Admin > Settings (Howard and Wendy).

create or replace function public.order_deposit_amount(p_order uuid)
returns numeric
language sql
stable
security definer
set search_path = ''
as $$
  select case
    when not exists (select 1 from public.order_items i where i.order_id = o.id and i.line_kind = 'helmet') then 0
    else round(o.total * 0.10, 2)
      + coalesce((select c.price from public.configurator_options c where c.option_group = 'material' and c.value = 'chrome' limit 1), 0)
      * (
        select coalesce(sum(i.quantity), 0)
        from public.order_items i
        where i.order_id = o.id and i.line_kind = 'helmet' and i.configuration -> 'values' ->> 'baseCoat' = 'chrome'
      )
  end
  from public.orders o
  where o.id = p_order;
$$;

-- Unpaid orders without helmets lose the deposit they were given.
update public.orders o
set deposit_amount = 0
where o.deposit_amount <> 0
  and o.payment_status = 'unpaid'
  and not exists (select 1 from public.order_items i where i.order_id = o.id and i.line_kind = 'helmet');

-- Who gets an email when a payment comes in: email addresses separated by commas.
alter table public.site_settings
  add column if not exists payment_emails text not null default 'howard@lucasracing.co.uk'
  check (char_length(payment_emails) <= 400);
