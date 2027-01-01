-- =============================================================================
-- SSD ENGINEERS - SECURITY HARDENING MIGRATION
-- Safe, non-destructive migration:
--   - Preserves all existing products, prices, quotations, enquiries,
--     admin_profiles, and company_settings.
--   - Creates immutable `public.admin_audit_logs` table + automatic triggers
--     logging admin changes to products, prices, quotations, enquiries, and
--     company settings.
--   - Adds server-side rate limiting & anti-abuse guards on public `enquiries`
--     and `create_quotation(...)`.
--   - Tightens RLS/privileges: hides legacy `pricing_settings` from anon,
--     revokes unused `admin_update_rate` RPC, restricts `product_categories`
--     public reads to active categories only.
-- =============================================================================

set check_function_bodies = off;

-- 1. Immutable Admin Audit Log table (append-only via triggers, admin read-only)
create table if not exists public.admin_audit_logs (
  id           uuid primary key default gen_random_uuid(),
  actor_id     uuid references auth.users (id) on delete set null,
  actor_email  text,
  action       text not null check (char_length(action) between 2 and 60),
  entity_type  text not null check (char_length(entity_type) between 2 and 60),
  entity_id    text,
  details      jsonb not null default '{}'::jsonb,
  created_at   timestamptz not null default now()
);

create index if not exists idx_admin_audit_logs_created on public.admin_audit_logs (created_at desc);
create index if not exists idx_admin_audit_logs_entity on public.admin_audit_logs (entity_type, entity_id);

revoke all on table public.admin_audit_logs from anon, authenticated;
grant select on public.admin_audit_logs to authenticated;

alter table public.admin_audit_logs enable row level security;

drop policy if exists "admin_audit_logs: admin read" on public.admin_audit_logs;
create policy "admin_audit_logs: admin read"
  on public.admin_audit_logs for select
  to authenticated
  using (public.is_admin());

-- Generic audit trigger function (records only when performed by an authenticated admin)
create or replace function public.log_admin_audit()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid    uuid := auth.uid();
  v_email  text;
  v_id     text;
  v_detail jsonb := '{}'::jsonb;
begin
  if v_uid is null or not public.is_admin() then
    return coalesce(new, old);
  end if;

  select u.email into v_email from auth.users u where u.id = v_uid;

  if tg_op = 'DELETE' then
    v_id := (to_jsonb(old) ->> 'id');
    v_detail := jsonb_build_object('deleted', to_jsonb(old));
  elsif tg_op = 'INSERT' then
    v_id := (to_jsonb(new) ->> 'id');
    v_detail := jsonb_build_object('created', to_jsonb(new));
  else
    v_id := (to_jsonb(new) ->> 'id');
    v_detail := jsonb_build_object('before', to_jsonb(old), 'after', to_jsonb(new));
  end if;

  insert into public.admin_audit_logs (actor_id, actor_email, action, entity_type, entity_id, details)
  values (v_uid, v_email, tg_op, tg_table_name, v_id, v_detail);

  return coalesce(new, old);
end;
$$;

drop trigger if exists trg_audit_products on public.products;
create trigger trg_audit_products
  after insert or update or delete on public.products
  for each row execute function public.log_admin_audit();

drop trigger if exists trg_audit_product_prices on public.product_prices;
create trigger trg_audit_product_prices
  after insert or update or delete on public.product_prices
  for each row execute function public.log_admin_audit();

drop trigger if exists trg_audit_quotations on public.quotations;
create trigger trg_audit_quotations
  after update or delete on public.quotations
  for each row execute function public.log_admin_audit();

drop trigger if exists trg_audit_enquiries on public.enquiries;
create trigger trg_audit_enquiries
  after update or delete on public.enquiries
  for each row execute function public.log_admin_audit();

drop trigger if exists trg_audit_company_settings on public.company_settings;
create trigger trg_audit_company_settings
  after update on public.company_settings
  for each row execute function public.log_admin_audit();

-- 2. Server-side rate limiting & XSS sanitization guard on public enquiries
create or replace function public.enquiries_before_insert_guard()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_recent_phone  integer;
  v_recent_global integer;
begin
  -- Block obvious HTML/script tag payloads in customer text fields
  if coalesce(new.customer_name, '') ~* '<\s*script|javascript:'
     or coalesce(new.company_name, '') ~* '<\s*script|javascript:'
     or coalesce(new.message, '') ~* '<\s*script|javascript:' then
    raise exception 'Invalid characters detected in enquiry submission.' using errcode = '22023';
  end if;

  -- Skip rate limits for authenticated admins
  if public.is_admin() then
    return new;
  end if;

  select count(*) into v_recent_phone
  from public.enquiries
  where regexp_replace(mobile, '\D', '', 'g') = regexp_replace(new.mobile, '\D', '', 'g')
    and created_at > now() - interval '15 minutes';

  if v_recent_phone >= 5 then
    raise exception 'Too many enquiries submitted recently. Please wait 15 minutes or contact us by phone.'
      using errcode = 'P0001';
  end if;

  select count(*) into v_recent_global
  from public.enquiries
  where created_at > now() - interval '1 minute';

  if v_recent_global >= 30 then
    raise exception 'Service is currently busy. Please try again in a minute.'
      using errcode = 'P0001';
  end if;

  return new;
end;
$$;

drop trigger if exists trg_enquiries_before_insert_guard on public.enquiries;
create trigger trg_enquiries_before_insert_guard
  before insert on public.enquiries
  for each row execute function public.enquiries_before_insert_guard();

-- 3. Add server-side rate limiting + script-tag rejection to create_quotation
create or replace function public.create_quotation(
  p_customer_name     text,
  p_customer_phone    text,
  p_items             jsonb,
  p_customer_email    text default null,
  p_customer_company  text default null,
  p_customer_notes    text default null
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_item          jsonb;
  v_product       public.products%rowtype;
  v_price         numeric(10, 2);
  v_weight        numeric;
  v_product_id    uuid;
  v_line          integer := 0;
  v_total_w       numeric := 0;
  v_total         numeric := 0;
  v_sub           numeric;
  v_lines         jsonb := '[]'::jsonb;
  v_qid           uuid;
  v_qno           text;
  v_created       timestamptz := now();
  v_name          text := btrim(coalesce(p_customer_name, ''));
  v_phone         text := btrim(coalesce(p_customer_phone, ''));
  v_email         text := nullif(lower(btrim(coalesce(p_customer_email, ''))), '');
  v_company       text := nullif(btrim(coalesce(p_customer_company, '')), '');
  v_notes         text := nullif(btrim(coalesce(p_customer_notes, '')), '');
  v_recent_phone  integer;
  v_recent_global integer;
begin
  if char_length(v_name) < 2 or char_length(v_name) > 120 then
    raise exception 'Please enter a valid customer name.' using errcode = '22023';
  end if;
  if v_phone !~ '^\+?[0-9][0-9 -]{7,18}$' then
    raise exception 'Please enter a valid phone number.' using errcode = '22023';
  end if;
  if v_email is not null and v_email !~* '^[^@\s]+@[^@\s]+\.[^@\s]+$' then
    raise exception 'Please enter a valid email address.' using errcode = '22023';
  end if;
  if v_name ~* '<\s*script|javascript:'
     or coalesce(v_company, '') ~* '<\s*script|javascript:'
     or coalesce(v_notes, '') ~* '<\s*script|javascript:' then
    raise exception 'Invalid characters detected in customer details.' using errcode = '22023';
  end if;

  -- Server-side rate limiting for non-admin public requests
  if not public.is_admin() then
    select count(*) into v_recent_phone
    from public.quotations
    where regexp_replace(customer_phone, '\D', '', 'g') = regexp_replace(v_phone, '\D', '', 'g')
      and created_at > now() - interval '15 minutes';

    if v_recent_phone >= 10 then
      raise exception 'Too many quotations created recently. Please wait 15 minutes or call us directly.'
        using errcode = 'P0001';
    end if;

    select count(*) into v_recent_global
    from public.quotations
    where created_at > now() - interval '1 minute';

    if v_recent_global >= 40 then
      raise exception 'Service is currently busy. Please try again in a minute.'
        using errcode = 'P0001';
    end if;
  end if;

  if p_items is null or jsonb_typeof(p_items) <> 'array' or jsonb_array_length(p_items) = 0 then
    raise exception 'Add at least one product to the quotation.' using errcode = '22023';
  end if;
  if jsonb_array_length(p_items) > 100 then
    raise exception 'A quotation can contain at most 100 products.' using errcode = '22023';
  end if;

  for v_item in select value from jsonb_array_elements(p_items)
  loop
    v_line := v_line + 1;

    begin
      v_product_id := (v_item ->> 'product_id')::uuid;
      v_weight := round((v_item ->> 'weight_kg')::numeric, 3);
    exception when others then
      raise exception 'Invalid product or weight on line %.', v_line using errcode = '22023';
    end;

    if v_weight is null or v_weight <= 0 or v_weight > 100000 then
      raise exception 'Weight on line % must be between 0.001 and 100000 kg.', v_line using errcode = '22023';
    end if;

    select * into v_product
    from public.products p
    where p.id = v_product_id and p.is_active and p.category = 'Perforated Cable Tray';

    if not found then
      raise exception 'The product on line % is no longer available.', v_line using errcode = '22023';
    end if;

    select pp.price_per_kg
      into v_price
    from public.product_prices pp
    where pp.product_id = v_product.id;

    if v_price is null then
      raise exception 'Price not available for % (%). Please contact us for a quotation.',
        v_product.name, v_product.product_code
        using errcode = '22023';
    end if;

    v_sub := round(v_weight * v_price, 2);
    v_total_w := v_total_w + v_weight;
    v_total := v_total + v_sub;

    v_lines := v_lines || jsonb_build_object(
      'line_no', v_line,
      'product_id', v_product.id,
      'product_name', v_product.name,
      'product_code', v_product.product_code,
      'category', v_product.category,
      'material', v_product.material,
      'width_mm', v_product.width_mm,
      'height_mm', v_product.height_mm,
      'thickness_mm', v_product.thickness_mm,
      'availability', v_product.availability,
      'weight_kg', v_weight,
      'rate_per_kg', v_price,
      'subtotal', v_sub
    );
  end loop;

  v_qno := 'PLT-' || to_char(v_created at time zone 'Asia/Kolkata', 'YYYYMMDD') || '-'
           || lpad(nextval('public.quotation_number_seq')::text, 5, '0');

  insert into public.quotations (
    quotation_number, customer_name, customer_phone, customer_email, customer_company,
    customer_notes, total_weight_kg, rate_per_kg, rate_effective_at, currency,
    grand_total, item_count, status, created_at
  ) values (
    v_qno, v_name, v_phone, v_email, v_company,
    v_notes, v_total_w, null, null, 'INR',
    v_total, v_line, 'new', v_created
  )
  returning id into v_qid;

  insert into public.quotation_items (
    quotation_id, product_id, line_no, product_name, product_code, category, material,
    width_mm, height_mm, thickness_mm, availability, weight_kg, rate_per_kg, subtotal
  )
  select
    v_qid,
    (l ->> 'product_id')::uuid,
    (l ->> 'line_no')::int,
    l ->> 'product_name',
    l ->> 'product_code',
    l ->> 'category',
    l ->> 'material',
    (l ->> 'width_mm')::int,
    (l ->> 'height_mm')::int,
    (l ->> 'thickness_mm')::numeric,
    l ->> 'availability',
    (l ->> 'weight_kg')::numeric,
    (l ->> 'rate_per_kg')::numeric,
    (l ->> 'subtotal')::numeric
  from jsonb_array_elements(v_lines) as l;

  return jsonb_build_object(
    'id', v_qid,
    'quotation_number', v_qno,
    'created_at', v_created,
    'customer_name', v_name,
    'customer_phone', v_phone,
    'customer_email', v_email,
    'customer_company', v_company,
    'rate_per_kg', null,
    'rate_effective_at', null,
    'currency', 'INR',
    'total_weight_kg', v_total_w,
    'grand_total', v_total,
    'items', v_lines
  );
end;
$$;

-- 4. Minimize public surface area:
--    - Lock legacy pricing_settings to admins only (no longer used publicly)
--    - Revoke unused legacy admin_update_rate RPC
--    - Restrict public product_categories read to active categories only
revoke select on public.pricing_settings from anon;
drop policy if exists "pricing_settings: public read" on public.pricing_settings;
create policy "pricing_settings: admin read"
  on public.pricing_settings for select
  to authenticated
  using (public.is_admin());

revoke execute on function public.admin_update_rate(numeric, timestamptz, text) from anon, authenticated;

drop policy if exists "product_categories: public read" on public.product_categories;
create policy "product_categories: public read active"
  on public.product_categories for select
  to anon, authenticated
  using (is_active or public.is_admin());
