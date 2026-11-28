-- A switch for the helmet templates (Admin > Settings > Launches). Off: the helmet builder
-- still shows both 3D helmets, but templates, customising and ordering are paused and a
-- "templates are being designed" message shows instead. Switched off now while the new
-- templates are finished.
alter table public.site_settings
  add column if not exists helmet_templates_live boolean not null default true;

update public.site_settings set helmet_templates_live = false where id = 1;
