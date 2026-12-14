-- The third helmet (id hel-3) is the Arai SKV-R.
update public.helmet_models
set brand = 'Arai', name = 'Arai SKV-R', short_name = 'SKV-R',
  summary = 'Arai''s SKV-R. Explore it in 3D; templates are on their way.'
where id = 'hel-3';
