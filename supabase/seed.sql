-- =============================================================================
-- PRIMELINE TRAYS - SEED DATA
-- Idempotent: safe to run more than once (existing rows are left untouched).
--
-- Catalogue supplied by Primeline Trays:
--   Height 50 mm  : 50 75 100 150 200 250 300 350 400 450 600 750 900 1000  (14 widths)
--   Height 75 mm  : 75 100 150 200 250 300 350 400 450 500 600 750 900 1000 (14 widths)
--   Height 100 mm : 100 150 200 250 300 350 400 450 500 550 600 750 900 1000 (14 widths)
--   Thickness     : 1.8 mm and 2 mm for every width
--   => 42 width/height combinations x 2 thicknesses = 84 configurations.
--
-- Stock: 50 x 50 mm, 1.8 mm = Limited Stock; everything else = Made to Order.
-- =============================================================================

-- ---- Products -----------------------------------------------------------------
insert into public.products (category, width_mm, height_mm, thickness_mm, availability, is_active)
select
  'Perforated Cable Tray',
  w.width_mm,
  h.height_mm,
  t.thickness_mm,
  case
    when w.width_mm = 50 and h.height_mm = 50 and t.thickness_mm = 1.8 then 'limited_stock'
    else 'made_to_order'
  end,
  true
from (
  values
    (50,  array[50, 75, 100, 150, 200, 250, 300, 350, 400, 450, 600, 750, 900, 1000]),
    (75,  array[75, 100, 150, 200, 250, 300, 350, 400, 450, 500, 600, 750, 900, 1000]),
    (100, array[100, 150, 200, 250, 300, 350, 400, 450, 500, 550, 600, 750, 900, 1000])
) as h (height_mm, widths)
cross join lateral unnest(h.widths) as w (width_mm)
cross join (values (1.8::numeric), (2.0::numeric)) as t (thickness_mm)
on conflict (category, width_mm, height_mm, thickness_mm) do nothing;

-- ---- Pricing: Rs 120.00 / kg, revised 15 December 2026, 05:30 PM IST ----------
insert into public.pricing_settings (id, rate_per_kg, currency, rate_updated_at, note)
values (1, 120.00, 'INR', '2026-12-15 17:30:00+05:30', 'Initial material rate')
on conflict (id) do nothing;

insert into public.pricing_history (rate_per_kg, previous_rate, currency, effective_at, note)
select 120.00, null, 'INR', '2026-12-15 17:30:00+05:30', 'Initial material rate'
where not exists (select 1 from public.pricing_history);

-- ---- Company settings (placeholder phone / WhatsApp - edit in Admin > Company Settings)
insert into public.company_settings (id, company_name, phone, whatsapp_number, email, address, logo_url)
values (1, 'Primeline Trays', '+91 90000 00000', '+91 90000 00000', null, null, null)
on conflict (id) do nothing;
