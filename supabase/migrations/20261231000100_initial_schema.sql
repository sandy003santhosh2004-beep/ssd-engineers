-- =============================================================================
-- PRIMELINE TRAYS - INITIAL DATABASE SCHEMA
-- Tables, constraints, indexes, triggers, RPC functions, grants and
-- Row Level Security policies.
--
-- Run order:
--   1. supabase/migrations/20261231000100_initial_schema.sql   (this file)
--   2. supabase/migrations/20261231000200_storage.sql
--   3. supabase/seed.sql
--   4. supabase/admin_bootstrap.sql  (after creating the admin user in Auth)
-- =============================================================================

set check_function_bodies = off;

-- -----------------------------------------------------------------------------
-- Generic helpers
-- -----------------------------------------------------------------------------
create or replace function public.set_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

-- -----------------------------------------------------------------------------
-- 1. ADMIN PROFILES
--    A row here (with is_active = true) is what makes an auth user an admin.
--    Rows are created manually by the owner via SQL - there is no public
--    registration path and no RLS insert/update policy.
-- -----------------------------------------------------------------------------
create table if not exists public.admin_profiles (
  user_id     uuid primary key references auth.users (id) on delete cascade,
  full_name   text not null default '' check (char_length(full_name) <= 120),
  email       text check (email is null or char_length(email) <= 254),
  role        text not null default 'admin' check (role in ('admin', 'super_admin')),
  is_active   boolean not null default true,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);

drop trigger if exists trg_admin_profiles_updated_at on public.admin_profiles;
create trigger trg_admin_profiles_updated_at
  before update on public.admin_profiles
  for each row execute function public.set_updated_at();

-- Role check used by every RLS policy and admin RPC.
create or replace function public.is_admin()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.admin_profiles ap
    where ap.user_id = auth.uid()
      and ap.is_active
  );
$$;

-- -----------------------------------------------------------------------------
-- 2. PRODUCTS
--    One row per configuration (width x height x thickness). Height
--    categories are derived from the data, so a new height category is
--    simply a set of new product rows - no source code changes needed.
-- -----------------------------------------------------------------------------
create table if not exists public.products (
  id            uuid primary key default gen_random_uuid(),
  product_code  text not null default '',
  name          text not null default '' check (char_length(name) <= 160),
  category      text not null default 'Perforated Cable Tray'
                  check (char_length(btrim(category)) between 2 and 80),
  width_mm      integer not null check (width_mm between 10 and 3000),
  height_mm     integer not null check (height_mm between 10 and 1000),
  thickness_mm  numeric(4, 2) not null check (thickness_mm > 0 and thickness_mm <= 10),
  availability  text not null default 'made_to_order'
                  check (availability in ('in_stock', 'limited_stock', 'made_to_order', 'out_of_stock')),
  is_active     boolean not null default true,
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now(),
  constraint products_configuration_unique unique (category, width_mm, height_mm, thickness_mm)
);

create index if not exists idx_products_catalogue
  on public.products (height_mm, thickness_mm, width_mm);
create index if not exists idx_products_active on public.products (is_active);
create index if not exists idx_products_availability on public.products (availability);
create index if not exists idx_products_code on public.products (product_code);

-- Keeps product_code / name consistent with the dimensions.
create or replace function public.products_before_write()
returns trigger
language plpgsql
as $$
declare
  v_auto_old text;
  v_thk text := rtrim(rtrim(to_char(new.thickness_mm, 'FM990.00'), '0'), '.');
begin
  new.category := btrim(new.category);
  new.product_code := 'PT-H' || new.height_mm || '-W' || new.width_mm || '-T' || v_thk;

  if tg_op = 'UPDATE' then
    v_auto_old := old.category || ' ' || old.width_mm || ' × ' || old.height_mm || ' mm';
  end if;

  if new.name is null
     or btrim(new.name) = ''
     or (tg_op = 'UPDATE' and old.name = v_auto_old) then
    new.name := new.category || ' ' || new.width_mm || ' × ' || new.height_mm || ' mm';
  else
    new.name := btrim(new.name);
  end if;

  if tg_op = 'UPDATE' then
    new.updated_at := now();
  end if;
  return new;
end;
$$;

drop trigger if exists trg_products_before_write on public.products;
create trigger trg_products_before_write
  before insert or update on public.products
  for each row execute function public.products_before_write();

-- -----------------------------------------------------------------------------
-- 3. PRICING SETTINGS (single row, id = 1)
--    Changed only through public.admin_update_rate() so that every change
--    is written to pricing_history atomically.
-- -----------------------------------------------------------------------------
create table if not exists public.pricing_settings (
  id                smallint primary key default 1 check (id = 1),
  rate_per_kg       numeric(10, 2) not null check (rate_per_kg > 0 and rate_per_kg < 100000),
  currency          text not null default 'INR' check (currency ~ '^[A-Z]{3}$'),
  rate_updated_at   timestamptz not null default now(),
  updated_by        uuid references auth.users (id) on delete set null,
  updated_by_email  text,
  note              text check (note is null or char_length(note) <= 300),
  updated_at        timestamptz not null default now()
);

-- -----------------------------------------------------------------------------
-- 4. PRICING HISTORY
-- -----------------------------------------------------------------------------
create table if not exists public.pricing_history (
  id                bigint generated always as identity primary key,
  rate_per_kg       numeric(10, 2) not null check (rate_per_kg > 0),
  previous_rate     numeric(10, 2),
  currency          text not null default 'INR',
  effective_at      timestamptz not null,
  note              text check (note is null or char_length(note) <= 300),
  changed_by        uuid references auth.users (id) on delete set null,
  changed_by_email  text,
  created_at        timestamptz not null default now()
);

create index if not exists idx_pricing_history_created on public.pricing_history (created_at desc);
create index if not exists idx_pricing_history_effective on public.pricing_history (effective_at desc);

-- -----------------------------------------------------------------------------
-- 5. QUOTATIONS
-- -----------------------------------------------------------------------------
create sequence if not exists public.quotation_number_seq start with 1001;

create table if not exists public.quotations (
  id                 uuid primary key default gen_random_uuid(),
  quotation_number   text not null unique,
  customer_name      text not null check (char_length(btrim(customer_name)) between 2 and 120),
  customer_phone     text not null check (customer_phone ~ '^\+?[0-9][0-9 -]{7,18}$'),
  customer_email     text check (customer_email is null
                                 or (char_length(customer_email) <= 254
                                     and customer_email ~* '^[^@\s]+@[^@\s]+\.[^@\s]+$')),
  customer_company   text check (customer_company is null or char_length(customer_company) <= 160),
  customer_notes     text check (customer_notes is null or char_length(customer_notes) <= 1000),
  total_weight_kg    numeric(12, 3) not null check (total_weight_kg > 0),
  rate_per_kg        numeric(10, 2) not null check (rate_per_kg > 0),
  rate_effective_at  timestamptz,
  currency           text not null default 'INR',
  grand_total        numeric(14, 2) not null check (grand_total >= 0),
  item_count         integer not null check (item_count between 1 and 100),
  status             text not null default 'new'
                       check (status in ('new', 'contacted', 'negotiating', 'confirmed', 'closed', 'cancelled')),
  admin_notes        text check (admin_notes is null or char_length(admin_notes) <= 2000),
  created_at         timestamptz not null default now(),
  updated_at         timestamptz not null default now()
);

create index if not exists idx_quotations_created on public.quotations (created_at desc);
create index if not exists idx_quotations_status on public.quotations (status);
create index if not exists idx_quotations_phone on public.quotations (customer_phone);

drop trigger if exists trg_quotations_updated_at on public.quotations;
create trigger trg_quotations_updated_at
  before update on public.quotations
  for each row execute function public.set_updated_at();

-- -----------------------------------------------------------------------------
-- 6. QUOTATION ITEMS (product snapshot at time of quotation)
-- -----------------------------------------------------------------------------
create table if not exists public.quotation_items (
  id             bigint generated always as identity primary key,
  quotation_id   uuid not null references public.quotations (id) on delete cascade,
  product_id     uuid references public.products (id) on delete set null,
  line_no        integer not null check (line_no >= 1),
  product_name   text not null,
  product_code   text,
  category       text,
  width_mm       integer not null,
  height_mm      integer not null,
  thickness_mm   numeric(4, 2) not null,
  availability   text,
  weight_kg      numeric(12, 3) not null check (weight_kg > 0 and weight_kg <= 100000),
  rate_per_kg    numeric(10, 2) not null check (rate_per_kg > 0),
  subtotal       numeric(14, 2) not null check (subtotal >= 0),
  created_at     timestamptz not null default now(),
  constraint quotation_items_line_unique unique (quotation_id, line_no)
);

create index if not exists idx_quotation_items_quotation on public.quotation_items (quotation_id);
create index if not exists idx_quotation_items_product on public.quotation_items (product_id);

-- -----------------------------------------------------------------------------
-- 7. ENQUIRIES
-- -----------------------------------------------------------------------------
create table if not exists public.enquiries (
  id                  uuid primary key default gen_random_uuid(),
  customer_name       text not null check (char_length(btrim(customer_name)) between 2 and 120),
  company_name        text check (company_name is null or char_length(company_name) <= 160),
  mobile              text not null check (mobile ~ '^\+?[0-9][0-9 -]{7,18}$'),
  email               text check (email is null
                                  or (char_length(email) <= 254
                                      and email ~* '^[^@\s]+@[^@\s]+\.[^@\s]+$')),
  product_type        text not null default 'Perforated Cable Tray'
                        check (char_length(product_type) between 2 and 120),
  thickness_mm        numeric(4, 2) check (thickness_mm is null or (thickness_mm > 0 and thickness_mm <= 10)),
  width_mm            integer check (width_mm is null or width_mm between 10 and 3000),
  height_mm           integer check (height_mm is null or height_mm between 10 and 1000),
  required_weight_kg  numeric(12, 3) check (required_weight_kg is null
                                            or (required_weight_kg > 0 and required_weight_kg <= 1000000)),
  message             text check (message is null or char_length(message) <= 2000),
  source              text not null default 'contact_form'
                        check (source in ('contact_form', 'calculator', 'product_page')),
  status              text not null default 'new'
                        check (status in ('new', 'in_progress', 'responded', 'closed')),
  admin_notes         text check (admin_notes is null or char_length(admin_notes) <= 2000),
  created_at          timestamptz not null default now(),
  updated_at          timestamptz not null default now()
);

create index if not exists idx_enquiries_created on public.enquiries (created_at desc);
create index if not exists idx_enquiries_status on public.enquiries (status);
create index if not exists idx_enquiries_mobile on public.enquiries (mobile);

drop trigger if exists trg_enquiries_updated_at on public.enquiries;
create trigger trg_enquiries_updated_at
  before update on public.enquiries
  for each row execute function public.set_updated_at();

-- -----------------------------------------------------------------------------
-- 8. COMPANY SETTINGS (single row, id = 1)
-- -----------------------------------------------------------------------------
create table if not exists public.company_settings (
  id               smallint primary key default 1 check (id = 1),
  company_name     text not null default 'Primeline Trays'
                     check (char_length(btrim(company_name)) between 2 and 120),
  phone            text not null check (phone ~ '^\+?[0-9][0-9 -]{7,18}$'),
  whatsapp_number  text not null check (whatsapp_number ~ '^\+?[0-9][0-9 -]{7,18}$'),
  email            text check (email is null
                               or (char_length(email) <= 254 and email ~* '^[^@\s]+@[^@\s]+\.[^@\s]+$')),
  address          text check (address is null or char_length(address) <= 500),
  logo_url         text check (logo_url is null or (char_length(logo_url) <= 1000 and logo_url ~* '^https://')),
  updated_by       uuid references auth.users (id) on delete set null,
  updated_at       timestamptz not null default now()
);

create or replace function public.company_settings_before_update()
returns trigger
language plpgsql
as $$
begin
  new.updated_at := now();
  new.updated_by := auth.uid();
  return new;
end;
$$;

drop trigger if exists trg_company_settings_before_update on public.company_settings;
create trigger trg_company_settings_before_update
  before update on public.company_settings
  for each row execute function public.company_settings_before_update();

-- =============================================================================
-- RPC: create_quotation
-- The ONLY way for the public to create a quotation. Prices are calculated
-- here, on the server, from the trusted current rate in pricing_settings and
-- the active product rows. Client-supplied prices are never accepted.
-- =============================================================================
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
  v_rate        numeric(10, 2);
  v_rate_at     timestamptz;
  v_currency    text;
  v_item        jsonb;
  v_product     public.products%rowtype;
  v_weight      numeric;
  v_product_id  uuid;
  v_line        integer := 0;
  v_total_w     numeric := 0;
  v_total       numeric := 0;
  v_sub         numeric;
  v_lines       jsonb := '[]'::jsonb;
  v_qid         uuid;
  v_qno         text;
  v_created     timestamptz := now();
  v_name        text := btrim(coalesce(p_customer_name, ''));
  v_phone       text := btrim(coalesce(p_customer_phone, ''));
  v_email       text := nullif(lower(btrim(coalesce(p_customer_email, ''))), '');
  v_company     text := nullif(btrim(coalesce(p_customer_company, '')), '');
  v_notes       text := nullif(btrim(coalesce(p_customer_notes, '')), '');
begin
  -- ---- validate customer -----------------------------------------------------
  if char_length(v_name) < 2 or char_length(v_name) > 120 then
    raise exception 'Please enter a valid customer name.' using errcode = '22023';
  end if;
  if v_phone !~ '^\+?[0-9][0-9 -]{7,18}$' then
    raise exception 'Please enter a valid phone number.' using errcode = '22023';
  end if;
  if v_email is not null and v_email !~* '^[^@\s]+@[^@\s]+\.[^@\s]+$' then
    raise exception 'Please enter a valid email address.' using errcode = '22023';
  end if;

  -- ---- validate items --------------------------------------------------------
  if p_items is null or jsonb_typeof(p_items) <> 'array' or jsonb_array_length(p_items) = 0 then
    raise exception 'Add at least one product to the quotation.' using errcode = '22023';
  end if;
  if jsonb_array_length(p_items) > 100 then
    raise exception 'A quotation can contain at most 100 products.' using errcode = '22023';
  end if;

  select ps.rate_per_kg, ps.rate_updated_at, ps.currency
    into v_rate, v_rate_at, v_currency
  from public.pricing_settings ps
  where ps.id = 1;

  if v_rate is null then
    raise exception 'Pricing is not configured. Please contact us directly.' using errcode = 'P0001';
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
    where p.id = v_product_id and p.is_active;

    if not found then
      raise exception 'The product on line % is no longer available.', v_line using errcode = '22023';
    end if;

    v_sub := round(v_weight * v_rate, 2);
    v_total_w := v_total_w + v_weight;
    v_total := v_total + v_sub;

    v_lines := v_lines || jsonb_build_object(
      'line_no', v_line,
      'product_id', v_product.id,
      'product_name', v_product.name,
      'product_code', v_product.product_code,
      'category', v_product.category,
      'width_mm', v_product.width_mm,
      'height_mm', v_product.height_mm,
      'thickness_mm', v_product.thickness_mm,
      'availability', v_product.availability,
      'weight_kg', v_weight,
      'rate_per_kg', v_rate,
      'subtotal', v_sub
    );
  end loop;

  -- ---- persist ---------------------------------------------------------------
  v_qno := 'PLT-' || to_char(v_created at time zone 'Asia/Kolkata', 'YYYYMMDD') || '-'
           || lpad(nextval('public.quotation_number_seq')::text, 5, '0');

  insert into public.quotations (
    quotation_number, customer_name, customer_phone, customer_email, customer_company,
    customer_notes, total_weight_kg, rate_per_kg, rate_effective_at, currency,
    grand_total, item_count, status, created_at
  ) values (
    v_qno, v_name, v_phone, v_email, v_company,
    v_notes, v_total_w, v_rate, v_rate_at, v_currency,
    v_total, v_line, 'new', v_created
  )
  returning id into v_qid;

  insert into public.quotation_items (
    quotation_id, product_id, line_no, product_name, product_code, category,
    width_mm, height_mm, thickness_mm, availability, weight_kg, rate_per_kg, subtotal
  )
  select
    v_qid,
    (l ->> 'product_id')::uuid,
    (l ->> 'line_no')::int,
    l ->> 'product_name',
    l ->> 'product_code',
    l ->> 'category',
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
    'rate_per_kg', v_rate,
    'rate_effective_at', v_rate_at,
    'currency', v_currency,
    'total_weight_kg', v_total_w,
    'grand_total', v_total,
    'items', v_lines
  );
end;
$$;

-- =============================================================================
-- RPC: admin_update_rate
-- Updates the current material rate and records the change in history.
-- =============================================================================
create or replace function public.admin_update_rate(
  p_rate          numeric,
  p_effective_at  timestamptz default null,
  p_note          text default null
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_old    public.pricing_settings%rowtype;
  v_new    public.pricing_settings%rowtype;
  v_email  text;
  v_note   text := nullif(btrim(coalesce(p_note, '')), '');
begin
  if not public.is_admin() then
    raise exception 'Not authorised.' using errcode = '42501';
  end if;
  if p_rate is null or p_rate <= 0 or p_rate >= 100000 then
    raise exception 'Rate must be greater than 0 and less than 100000.' using errcode = '22023';
  end if;
  if v_note is not null and char_length(v_note) > 300 then
    raise exception 'Note must be 300 characters or fewer.' using errcode = '22023';
  end if;

  select u.email into v_email from auth.users u where u.id = auth.uid();

  select * into v_old from public.pricing_settings where id = 1 for update;

  if found then
    update public.pricing_settings
       set rate_per_kg      = round(p_rate, 2),
           rate_updated_at  = coalesce(p_effective_at, now()),
           updated_by       = auth.uid(),
           updated_by_email = v_email,
           note             = v_note,
           updated_at       = now()
     where id = 1
     returning * into v_new;
  else
    insert into public.pricing_settings (id, rate_per_kg, rate_updated_at, updated_by, updated_by_email, note)
    values (1, round(p_rate, 2), coalesce(p_effective_at, now()), auth.uid(), v_email, v_note)
    returning * into v_new;
  end if;

  insert into public.pricing_history (
    rate_per_kg, previous_rate, currency, effective_at, note, changed_by, changed_by_email
  ) values (
    v_new.rate_per_kg, v_old.rate_per_kg, v_new.currency, v_new.rate_updated_at, v_note, auth.uid(), v_email
  );

  return jsonb_build_object(
    'rate_per_kg', v_new.rate_per_kg,
    'previous_rate', v_old.rate_per_kg,
    'currency', v_new.currency,
    'rate_updated_at', v_new.rate_updated_at
  );
end;
$$;

-- =============================================================================
-- PRIVILEGES
-- Start from zero for the API roles, then grant exactly what is needed.
-- RLS policies below further restrict which rows are visible/changeable.
-- =============================================================================
revoke all on table
  public.admin_profiles, public.products, public.pricing_settings, public.pricing_history,
  public.quotations, public.quotation_items, public.enquiries, public.company_settings
from anon, authenticated;

revoke all on sequence public.quotation_number_seq from anon, authenticated;

-- products: public read, admin write (RLS)
grant select on public.products to anon, authenticated;
grant insert, update, delete on public.products to authenticated;

-- pricing_settings: public may read only the public columns
grant select (id, rate_per_kg, currency, rate_updated_at) on public.pricing_settings to anon;
grant select on public.pricing_settings to authenticated;

-- pricing_history: admin only (RLS)
grant select on public.pricing_history to authenticated;

-- quotations: created only via create_quotation(); admins may read, delete,
-- and change ONLY status / admin_notes (amounts are immutable).
grant select, delete on public.quotations to authenticated;
grant update (status, admin_notes) on public.quotations to authenticated;
grant select on public.quotation_items to authenticated;

-- enquiries: public may insert customer-facing columns only (status/admin
-- columns cannot be set by the public).
grant insert (customer_name, company_name, mobile, email, product_type, thickness_mm,
              width_mm, height_mm, required_weight_kg, message, source)
  on public.enquiries to anon, authenticated;
grant select, delete on public.enquiries to authenticated;
grant update (status, admin_notes) on public.enquiries to authenticated;

-- admin_profiles: users may read their own row (role verification)
grant select on public.admin_profiles to authenticated;

-- company_settings: public read of public columns, admin update (RLS)
grant select (id, company_name, phone, whatsapp_number, email, address, logo_url, updated_at)
  on public.company_settings to anon;
grant select on public.company_settings to authenticated;
grant update (company_name, phone, whatsapp_number, email, address, logo_url)
  on public.company_settings to authenticated;

-- functions
revoke all on function public.is_admin() from public;
revoke all on function public.create_quotation(text, text, jsonb, text, text, text) from public;
revoke all on function public.admin_update_rate(numeric, timestamptz, text) from public;

grant execute on function public.is_admin() to anon, authenticated;
grant execute on function public.create_quotation(text, text, jsonb, text, text, text) to anon, authenticated;
grant execute on function public.admin_update_rate(numeric, timestamptz, text) to authenticated;

-- =============================================================================
-- ROW LEVEL SECURITY
-- =============================================================================
alter table public.admin_profiles   enable row level security;
alter table public.products         enable row level security;
alter table public.pricing_settings enable row level security;
alter table public.pricing_history  enable row level security;
alter table public.quotations       enable row level security;
alter table public.quotation_items  enable row level security;
alter table public.enquiries        enable row level security;
alter table public.company_settings enable row level security;

-- admin_profiles -------------------------------------------------------------
drop policy if exists "admin_profiles: read own or admin" on public.admin_profiles;
create policy "admin_profiles: read own or admin"
  on public.admin_profiles for select
  to authenticated
  using (user_id = auth.uid() or public.is_admin());

-- products -------------------------------------------------------------------
drop policy if exists "products: public read active" on public.products;
create policy "products: public read active"
  on public.products for select
  to anon, authenticated
  using (is_active or public.is_admin());

drop policy if exists "products: admin insert" on public.products;
create policy "products: admin insert"
  on public.products for insert
  to authenticated
  with check (public.is_admin());

drop policy if exists "products: admin update" on public.products;
create policy "products: admin update"
  on public.products for update
  to authenticated
  using (public.is_admin())
  with check (public.is_admin());

drop policy if exists "products: admin delete" on public.products;
create policy "products: admin delete"
  on public.products for delete
  to authenticated
  using (public.is_admin());

-- pricing_settings: read-only through the API; writes via admin_update_rate()
drop policy if exists "pricing_settings: public read" on public.pricing_settings;
create policy "pricing_settings: public read"
  on public.pricing_settings for select
  to anon, authenticated
  using (true);

-- pricing_history --------------------------------------------------------------
drop policy if exists "pricing_history: admin read" on public.pricing_history;
create policy "pricing_history: admin read"
  on public.pricing_history for select
  to authenticated
  using (public.is_admin());

-- quotations -------------------------------------------------------------------
drop policy if exists "quotations: admin read" on public.quotations;
create policy "quotations: admin read"
  on public.quotations for select
  to authenticated
  using (public.is_admin());

drop policy if exists "quotations: admin update" on public.quotations;
create policy "quotations: admin update"
  on public.quotations for update
  to authenticated
  using (public.is_admin())
  with check (public.is_admin());

drop policy if exists "quotations: admin delete" on public.quotations;
create policy "quotations: admin delete"
  on public.quotations for delete
  to authenticated
  using (public.is_admin());

drop policy if exists "quotation_items: admin read" on public.quotation_items;
create policy "quotation_items: admin read"
  on public.quotation_items for select
  to authenticated
  using (public.is_admin());

-- enquiries --------------------------------------------------------------------
drop policy if exists "enquiries: public insert" on public.enquiries;
create policy "enquiries: public insert"
  on public.enquiries for insert
  to anon, authenticated
  with check (status = 'new' and admin_notes is null);

drop policy if exists "enquiries: admin read" on public.enquiries;
create policy "enquiries: admin read"
  on public.enquiries for select
  to authenticated
  using (public.is_admin());

drop policy if exists "enquiries: admin update" on public.enquiries;
create policy "enquiries: admin update"
  on public.enquiries for update
  to authenticated
  using (public.is_admin())
  with check (public.is_admin());

drop policy if exists "enquiries: admin delete" on public.enquiries;
create policy "enquiries: admin delete"
  on public.enquiries for delete
  to authenticated
  using (public.is_admin());

-- company_settings -------------------------------------------------------------
drop policy if exists "company_settings: public read" on public.company_settings;
create policy "company_settings: public read"
  on public.company_settings for select
  to anon, authenticated
  using (true);

drop policy if exists "company_settings: admin update" on public.company_settings;
create policy "company_settings: admin update"
  on public.company_settings for update
  to authenticated
  using (public.is_admin())
  with check (public.is_admin());
