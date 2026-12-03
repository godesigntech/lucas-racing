-- Kart stickers part by part (client request, 28 Nov 2026): drivers choose the bodywork
-- model for each part (e.g. a KG 507 nose with a KG 506 Nassau panel), and can order a
-- full set or only the parts they need, e.g. one side pod after a crash.
--
-- A part is one sticker shape (the client's "Part ID", e.g. G08-L) for one position on
-- one bodywork model. Kits are ready-made sets of parts that customers can start from.
-- The parts and kits from the client's template pack (3 Dec 2026) are added by
-- 20261203009600_kart_sticker_parts_data.sql. Admins manage both in Admin > Kart stickers.

create table public.kart_sticker_parts (
  code text primary key check (code ~ '^[A-Za-z0-9-]{1,40}$'),
  size_class text not null check (size_class in ('full-size', 'cadet', 'bambino')),
  position text not null check (position in ('left-pod', 'right-pod', 'nassau', 'front', 'rear')),
  model text not null check (char_length(model) between 1 and 80),
  -- Preview outline (SVG): a site path, or a public URL in the kart-part-outlines bucket.
  outline_url text check (outline_url is null or char_length(outline_url) <= 500),
  width_mm integer check (width_mm is null or width_mm between 1 and 5000),
  height_mm integer check (height_mm is null or height_mm between 1 and 5000),
  -- The production templates, in the private kart-templates bucket.
  template_paths text[] not null default '{}' check (cardinality(template_paths) <= 6),
  -- 'held': the template fits; 'outstanding': not confirmed yet.
  status text not null default 'held' check (status in ('held', 'outstanding')),
  status_note text not null default '' check (char_length(status_note) <= 200),
  is_active boolean not null default false,
  sort_order integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index kart_sticker_parts_class_idx on public.kart_sticker_parts (size_class, position, sort_order);
create trigger kart_sticker_parts_updated_at before update on public.kart_sticker_parts
  for each row execute function public.set_updated_at();

create table public.kart_sticker_kits (
  id text primary key check (id ~ '^[a-z0-9-]{1,80}$'),
  size_class text not null check (size_class in ('full-size', 'cadet', 'bambino')),
  name text not null check (char_length(name) between 1 and 80),
  is_active boolean not null default true,
  sort_order integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create trigger kart_sticker_kits_updated_at before update on public.kart_sticker_kits
  for each row execute function public.set_updated_at();

-- Which part a kit uses in each position.
create table public.kart_sticker_kit_parts (
  kit_id text not null references public.kart_sticker_kits (id) on delete cascade on update cascade,
  position text not null check (position in ('left-pod', 'right-pod', 'nassau', 'front', 'rear')),
  part_code text not null references public.kart_sticker_parts (code) on delete cascade on update cascade,
  primary key (kit_id, position)
);

create index kart_sticker_kit_parts_part_idx on public.kart_sticker_kit_parts (part_code);

alter table public.kart_sticker_parts enable row level security;
alter table public.kart_sticker_kits enable row level security;
alter table public.kart_sticker_kit_parts enable row level security;

create policy "Anyone reads live kart sticker parts" on public.kart_sticker_parts
  for select to anon, authenticated using (is_active or (select public.is_admin()));
create policy "Admins manage kart sticker parts" on public.kart_sticker_parts
  for all to authenticated using ((select public.is_full_admin())) with check ((select public.is_full_admin()));

create policy "Anyone reads live kart sticker kits" on public.kart_sticker_kits
  for select to anon, authenticated using (is_active or (select public.is_admin()));
create policy "Admins manage kart sticker kits" on public.kart_sticker_kits
  for all to authenticated using ((select public.is_full_admin())) with check ((select public.is_full_admin()));

create policy "Anyone reads kart sticker kit parts" on public.kart_sticker_kit_parts
  for select to anon, authenticated using (true);
create policy "Admins manage kart sticker kit parts" on public.kart_sticker_kit_parts
  for all to authenticated using ((select public.is_full_admin())) with check ((select public.is_full_admin()));

-- The original templates (PDFs), for the workshop only.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('kart-templates', 'kart-templates', false, 10485760, array['application/pdf'])
on conflict (id) do nothing;

create policy "Kart templates: admins read" on storage.objects
  for select to authenticated using (bucket_id = 'kart-templates' and (select public.is_admin()));
create policy "Kart templates: admins upload" on storage.objects
  for insert to authenticated with check (bucket_id = 'kart-templates' and (select public.is_full_admin()));
create policy "Kart templates: admins replace" on storage.objects
  for update to authenticated using (bucket_id = 'kart-templates' and (select public.is_full_admin()));
create policy "Kart templates: admins remove" on storage.objects
  for delete to authenticated using (bucket_id = 'kart-templates' and (select public.is_full_admin()));

-- Preview outlines of templates added in admin (made by the website from the PDF).
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('kart-part-outlines', 'kart-part-outlines', true, 1048576, array['image/svg+xml'])
on conflict (id) do nothing;

create policy "Kart part outlines: admins upload" on storage.objects
  for insert to authenticated with check (bucket_id = 'kart-part-outlines' and (select public.is_full_admin()));
create policy "Kart part outlines: admins replace" on storage.objects
  for update to authenticated using (bucket_id = 'kart-part-outlines' and (select public.is_full_admin()));
create policy "Kart part outlines: admins remove" on storage.objects
  for delete to authenticated using (bucket_id = 'kart-part-outlines' and (select public.is_full_admin()));

-- Designs remember the parts they were made for: [{ position, code, model }].
-- Older designs used a whole-kit layout and keep an empty list.
alter table public.kart_sticker_designs
  add column if not exists size_class text check (size_class is null or size_class in ('full-size', 'cadet', 'bambino')),
  add column if not exists parts jsonb not null default '[]'::jsonb check (jsonb_typeof(parts) = 'array' and jsonb_array_length(parts) <= 5);

-- Kart sticker requests carry the chosen parts to the workshop (Admin > Quotes). A
-- customer can ask for only some of a design's parts (p_positions), e.g. a replacement
-- side pod from a design they ordered before; null means every part.
drop function if exists public.submit_kart_sticker_request(uuid, text);

create function public.submit_kart_sticker_request(p_design uuid, p_notes text, p_positions text[] default null)
returns table (reference text)
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user uuid := auth.uid();
  v_profile public.profiles;
  v_design public.kart_sticker_designs;
  v_recent integer;
  v_order jsonb;
begin
  if v_user is null then
    raise exception 'Please log in to send your design.' using errcode = '28000';
  end if;
  select * into v_profile from public.profiles where id = v_user;
  if not found then
    raise exception 'Please log in to send your design.' using errcode = '28000';
  end if;

  select * into v_design from public.kart_sticker_designs d where d.id = p_design and d.user_id = v_user;
  if not found then
    raise exception 'That design couldn''t be found. Please make it again.' using errcode = '22023';
  end if;
  if char_length(coalesce(p_notes, '')) > 2000 then
    raise exception 'Please keep your notes under 2,000 characters.' using errcode = '22023';
  end if;

  select count(*) into v_recent
  from public.quote_requests q
  where q.user_id = v_user and q.kind = 'kart_stickers' and q.created_at > now() - interval '1 hour';
  if v_recent >= 5 then
    raise exception 'You''ve sent a few designs in the last hour. We''ll be in touch soon.' using errcode = '22023';
  end if;

  -- The parts to print: the design's own parts, narrowed to the positions asked for.
  select coalesce(jsonb_agg(p.value), '[]'::jsonb) into v_order
  from jsonb_array_elements(v_design.parts) as p(value)
  where p_positions is null or (p.value ->> 'position') = any (p_positions);
  if jsonb_array_length(v_design.parts) > 0 and jsonb_array_length(v_order) = 0 then
    raise exception 'Choose at least one part to print.' using errcode = '22023';
  end if;

  return query
  insert into public.quote_requests (user_id, name, email, phone, helmet, notes, image_path, kind, details)
  values (
    v_user,
    coalesce(nullif(btrim(v_profile.full_name), ''), split_part(v_profile.email, '@', 1)),
    lower(btrim(v_profile.email)),
    btrim(coalesce(v_profile.phone, '')),
    'kart',
    btrim(coalesce(p_notes, '')),
    v_design.image_path,
    'kart_stickers',
    jsonb_build_object(
      'designId', v_design.id,
      'layout', v_design.layout,
      'sizeClass', v_design.size_class,
      'parts', v_design.parts,
      'orderParts', v_order,
      'kartModel', v_design.kart_model,
      'prompt', v_design.prompt,
      'raceNumber', v_design.race_number,
      'driverName', v_design.driver_name,
      'numberBackground', v_design.number_background,
      'finish', v_design.finish,
      'logos', to_jsonb(v_design.logos)
    )
  )
  returning quote_requests.reference;
end;
$$;

revoke all on function public.submit_kart_sticker_request(uuid, text, text[]) from public;
grant execute on function public.submit_kart_sticker_request(uuid, text, text[]) to authenticated;
