-- Client, 4 Dec 2026.
-- 1. Genuine Arai SK-6 visors with the client's prices: five updated, six new (light and dark
--    smoke, three dual pane, red mirror), in the client's order. Bell KC7 visors unchanged.
-- 2. Helmet templates are switched back on for testing the first final design, Maple Crown:
--    it's the only Arai SK-6 template on show (the earlier SK-6 designs are hidden).

update public.visors v
set name = x.name, price = x.price, sort_order = x.sort_order, is_active = true
from (values
  ('clear-arai-sk6', 'Clear', 100.99, 10),
  ('arai-sk6-mirror-blue', 'Blue Mirror', 167.99, 70),
  ('arai-sk6-mirror-gold', 'Gold Mirror', 167.99, 80),
  ('arai-sk6-mirror-green', 'Green Mirror', 167.99, 90),
  ('arai-sk6-mirror-silver', 'Silver Mirror', 167.99, 110)
) as x (id, name, price, sort_order)
where v.id = x.id;

insert into public.visors (id, model_id, name, kind, tint, opacity, metalness, price, is_active, sort_order) values
  ('arai-sk6-light-smoke', 'arai-sk6', 'Light Smoke', 'smoked', '#4a4f57', 0.45, 0, 113.99, true, 20),
  ('arai-sk6-dark-smoke', 'arai-sk6', 'Dark Smoke', 'smoked', '#2b2f36', 0.72, 0, 113.99, true, 30),
  ('arai-sk6-dual-pane-clear', 'arai-sk6', 'Dual Pane Clear', 'clear', '#ffffff', 0.16, 0, 143.99, true, 40),
  ('arai-sk6-dual-pane-light-smoke', 'arai-sk6', 'Dual Pane Light Smoke', 'smoked', '#4a4f57', 0.48, 0, 157.00, true, 50),
  ('arai-sk6-dual-pane-dark-smoke', 'arai-sk6', 'Dual Pane Dark Smoke', 'smoked', '#2b2f36', 0.75, 0, 157.00, true, 60),
  ('arai-sk6-mirror-red', 'arai-sk6', 'Red Mirror', 'iridium', '#c8322b', 0.75, 0.85, 167.99, true, 100)
on conflict (id) do update set name = excluded.name, kind = excluded.kind, tint = excluded.tint, opacity = excluded.opacity,
  metalness = excluded.metalness, price = excluded.price, is_active = excluded.is_active, sort_order = excluded.sort_order;

-- "I have my own visor" stays first.
update public.visors set sort_order = 1 where id = 'arai-sk6-own';

-- Maple Crown is the only Arai SK-6 template on show; the earlier SK-6 designs are hidden.
update public.design_templates
set is_active = false
where model_id = 'arai-sk6' and product_slug in ('navy-lime', 'electric-blue', 'red-silver', 'red-yellow', 'blue-current', 'crimson-apex', 'jade-circuit', 'magenta-vector', 'amber-vortex', 'arctic-spear');

update public.site_settings set helmet_templates_live = true where id = 1;
