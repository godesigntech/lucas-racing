-- The client's final prices (3 Dec 2026), from "Lucas-Racing-price-sheet-FINAL.xlsx" and
-- "Parts-Dipped-Price- calculator -FINAL.xlsx". Only prices the client gave clearly are changed.
-- Still open, and left as they are: template prices (the client wrote "?"), cheap/expensive
-- spoiler tiers, the new visor list (genuine and replica), a flat £45 film price with +£55
-- bespoke film, the Arai SKV-R helmet, the visor kit's colour list, the merged
-- bumpers-and-side-pod-bars item and dropping steel pedals.
-- The builder and place_order() both read these tables, so the site and checkout follow.

-- New helmets supplied by us.
update public.helmet_models set new_helmet_price = 499 where id = 'arai-sk6';
update public.helmet_models set new_helmet_price = 399 where id = 'bell-kc7';

-- Builder options, matched on their group and label.
update public.configurator_options o
set price = v.price
from (values
  ('coverage', 'Dip (film), whole helmet', 600),
  ('material', 'Chrome', 290),
  ('material', 'Metallic', 120),
  ('personalisation', 'Name', 15),
  ('personalisation', 'Racing number', 15),
  ('personalisation', 'Initials', 15),
  ('personalisation', 'National flag', 15),
  ('personalisation', 'Custom text', 15),
  ('spoiler_finish', 'Design matched', 110),
  ('spoiler_finish', 'Standard colour', 40),
  ('spoiler_finish', 'Metallic colour', 50),
  ('spoiler_finish', 'Film', 60),
  ('spoiler_finish', 'Design matched over chrome', 180),
  ('spoiler_finish', 'Colour over chrome', 110),
  ('spoiler_finish', 'Metallic over chrome', 110),
  ('spoiler_finish', 'Film over chrome', 110),
  ('trim', 'Red', 60),
  ('trim', 'White', 60),
  ('trim', 'Dark blue', 60),
  ('trim', 'Yellow', 60),
  ('trim', 'Neon pink', 60),
  ('trim', 'Neon orange', 60),
  ('trim', 'Neon green', 60),
  ('trim', 'Neon yellow', 60),
  ('visor_strip', 'Holographic', 15),
  -- Visor fitting kit: £35, black £25. The client's colours (green, pink, blue, fluorescent
  -- green, black) don't match the site's list exactly; prices only for now.
  ('visor_kit', 'Lime', 35),
  ('visor_kit', 'Pink', 35),
  ('visor_kit', 'Teal', 35),
  ('visor_kit', 'Blue', 35),
  ('visor_kit', 'Black', 25),
  ('visor_screws', 'Black', 28),
  ('visor_screws', 'Blue', 28),
  ('visor_screws', 'Gold', 28),
  ('visor_screws', 'Red', 28),
  ('visor_screws', 'Silver', 28),
  ('visor_screws', 'Titanium', 28)
) as v (option_group, label, price)
where o.option_group = v.option_group and o.label = v.label and o.is_active;

-- Kart parts by HydroKarts (whole job per part or set).
update public.shop_variants s
set price = v.price
from public.shop_products p, (values
  ('rear-wheel-hub', 160),
  ('custom-kelgate-side-plates', 140)
) as v (slug, price)
where s.product_id = p.id and p.store_id = 'hydrokarts-parts' and p.slug = v.slug;
