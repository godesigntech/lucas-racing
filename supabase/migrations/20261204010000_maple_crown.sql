-- Maple Crown: the final maple design for the Arai SK-6 (white with blue and purple bands,
-- gold lines and scrolls, maple leaf on top), from "final design.svg" (4 Dec 2026). It
-- replaces Imperial Maple and the local test designs it was checked as (Test Temp 1 to 3),
-- which are removed. Nothing had been ordered or saved with them.

insert into public.products (slug, name, tagline, description, category, model_ids, base_price, badge, features, specs, look, is_active, sort_order)
values (
  'maple-crown', 'Maple Crown', 'White with blue, purple and gold.',
  'A karting design drawn for the Arai SK-6, with a maple leaf on top. Change the colour of any zone, or dip it in a film.',
  'racing-lines', array['arai-sk6'], 295, 'New',
  array['Designed for the Arai SK-6', 'Every colour zone can be changed', 'Names, numbers and logos can be added'],
  '[{"label":"Clear coat","value":"2K automotive lacquer, gloss or matte"},{"label":"Approval","value":"Digital proof signed off before we start"}]'::jsonb,
  '{"layout":"apex","finish":"gloss","base":"#f4f3ee","graphic":"#1f5bd8","accent":"#6a3fb5","film":"none","trim":"#111412","spoiler":false}'::jsonb,
  true, 110
)
on conflict (slug) do nothing;

insert into public.design_templates (product_slug, model_id, svg_url, thumbnail_url, artwork_status, is_active, sort_order)
select 'maple-crown', 'arai-sk6', '/models/templates/arai-sk6/maple-crown/artwork.webp', '/models/templates/arai-sk6/maple-crown/thumbnail.png', 'ready', true, 0
where not exists (select 1 from public.design_templates t where t.product_slug = 'maple-crown' and t.model_id = 'arai-sk6');

insert into public.template_regions (template_id, key, label, kind, mask_url, default_colour, allows_film, allows_chrome, allows_metallic, sort_order, coverage)
select t.id, zones.key, zones.label, 'fill', '/models/templates/arai-sk6/maple-crown/' || zones.key || '-mask.png', zones.colour, true, zones.key <> 'base', true, zones.sort_order, zones.coverage
from public.design_templates t
join (values
  ('base', 'White', '#f4f3ee', 1, 0.2718),
  ('graphic', 'Blue bands', '#1f5bd8', 2, 0.3236),
  ('accent', 'Purple bands and rims', '#6a3fb5', 3, 0.2201),
  ('detail', 'Gold lines and scrolls', '#c9a227', 4, 0.1845)
) as zones (key, label, colour, sort_order, coverage) on true
where t.product_slug = 'maple-crown' and t.model_id = 'arai-sk6'
on conflict (template_id, key) do nothing;

insert into public.template_regions (template_id, key, label, kind, mask_url, default_colour, allows_film, allows_chrome, allows_metallic, sort_order)
select t.id, 'lines', 'Racing lines', 'pinstripe', '/models/templates/arai-sk6/maple-crown/lines-mask.png', '#c9a227', true, false, true, 9
from public.design_templates t
where t.product_slug = 'maple-crown' and t.model_id = 'arai-sk6'
on conflict (template_id, key) do nothing;

-- The designs it replaces.
delete from public.template_regions r using public.design_templates t
where r.template_id = t.id and t.product_slug in ('imperial-maple', 'test-temp', 'test-temp-2', 'test-temp-3');
delete from public.design_templates where product_slug in ('imperial-maple', 'test-temp', 'test-temp-2', 'test-temp-3');
delete from public.products where slug in ('imperial-maple', 'test-temp', 'test-temp-2', 'test-temp-3');
