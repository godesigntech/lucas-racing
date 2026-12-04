-- Maple Crown is the only Arai SK-6 design on show while the client tests it: the earlier
-- SK-6 designs (Arai-only products) are switched off as well as their templates, so they
-- don't appear in the builder or the helmet designs list. Switch them on in admin to bring
-- any back.
update public.products
set is_active = false
where slug in ('navy-lime', 'electric-blue', 'red-silver', 'red-yellow', 'blue-current', 'crimson-apex', 'jade-circuit', 'magenta-vector', 'amber-vortex', 'arctic-spear')
  and model_ids = array['arai-sk6'];
