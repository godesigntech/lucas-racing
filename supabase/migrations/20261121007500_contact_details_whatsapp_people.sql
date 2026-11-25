-- Contact details from the client (21 Nov 2026): the workshop address, the office phone
-- and mobile, and the two WhatsApp contacts by person, each with what they handle. In a
-- WhatsApp label, the part after " — " shows as a second line in the WhatsApp menu.
-- All of this stays editable in Admin > Settings (Business, Social links).

update public.site_settings
set location = 'The Croft House, 750 Ripponden Road, Oldham, Lancashire, OL4 2LP',
    contact_phone = '0161 628 9221 · Mobile 07802 758495'
where id = 1;

-- WhatsApp: Danny (HydroKarts) on 07496 236784, Howard on 07802 758495. Other links stay
-- as they are and in their order; the old second number (07999 975755) is replaced.
update public.site_settings s
set social_links = (
  select jsonb_agg(
    case
      when link ->> 'href' = 'https://wa.me/447496236784'
        then jsonb_build_object('label', 'Danny, HydroKarts — Customisation, helmets and stickers', 'icon', 'whatsapp', 'href', 'https://wa.me/447496236784')
      when link ->> 'href' = 'https://wa.me/447999975755'
        then jsonb_build_object('label', 'Howard — Karts, kart parts and general enquiries', 'icon', 'whatsapp', 'href', 'https://wa.me/447802758495')
      else link
    end
    order by position
  )
  from jsonb_array_elements(s.social_links) with ordinality as item(link, position)
)
where s.id = 1;
