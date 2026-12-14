-- Hel 3: the third helmet in 3D (public/models/hel-3.glb, scripts/prepare-hel-3.mjs).
-- No templates yet, so it can only be looked at in the builder while templates are paused;
-- its price and sizes are set in Admin when it goes on sale.
insert into public.helmet_models (id, brand, name, short_name, summary, new_helmet_price, is_active, sort_order)
values ('hel-3', 'Arai', 'Hel 3', 'Hel 3', 'Our third karting helmet. Explore it in 3D; templates are on their way.', 0, true, 3)
on conflict (id) do nothing;
