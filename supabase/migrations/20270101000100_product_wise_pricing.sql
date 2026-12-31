-- =============================================================================
-- SSD ENGINEERS - PRODUCT-WISE INDEPENDENT PRICING MIGRATION
-- Safe, non-destructive migration:
--   - Preserves all existing products, quotations, enquiries, admin_profiles,
--     and company_settings records.
--   - Adds optional `material` attribute to products & quotation_items snapshot.
--   - Creates `product_prices` (1:1 unique per product) and `product_price_history`.
--   - Adds atomic `admin_set_product_price(product_id, new_price)` RPC.
--   - Updates `create_quotation(...)` to use each product's own manual price
--     from `product_prices` (rejecting any product without a manual price).
--   - Enforces strict Row Level Security (RLS) on both new tables.
-- =============================================================================

set check_function_bodies = off;

-- 1. Optional material attribute on products & quotation_items snapshot
alter table public.products
  add column if not exists material text check (material is null or char_length(btrim(material)) <= 60);

alter table public.quotation_items
  add column if not exists material text;

-- Allow multi-rate quotations (per-line rate snapshot lives in quotation_items.rate_per_kg)
alter table public.quotations
  alter column rate_per_kg drop not null;

-- 2. Independent current price per product (one record per product_id)
create table if not exists public.product_prices (
  id                uuid primary key default gen_random_uuid(),
  product_id        uuid not null unique references public.products (id) on delete cascade,
  price_per_kg      numeric(10, 2) not null check (price_per_kg > 0 and price_per_kg < 100000),
  updated_at        timestamptz not null default now(),
  updated_by        uuid references auth.users (id) on delete set null,
  updated_by_email  text
);

create index if not exists idx_product_prices_updated_at
  on public.product_prices (updated_at desc);

-- 3. Complete per-product price change audit log
create table if not exists public.product_price_history (
  id                uuid primary key default gen_random_uuid(),
  product_id        uuid not null references public.products (id) on delete cascade,
  previous_price    numeric(10, 2),
  new_price         numeric(10, 2) not null check (new_price > 0 and new_price < 100000),
  changed_by        uuid references auth.users (id) on delete set null,
  changed_by_email  text,
  changed_at        timestamptz not null default now()
);

create index if not exists idx_product_price_history_product_changed
  on public.product_price_history (product_id, changed_at desc);

-- 4. Atomic admin RPC: updates ONLY one product's price & logs history
create or replace function public.admin_set_product_price(
  p_product_id  uuid,
  p_new_price   numeric
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_prev      numeric(10, 2);
  v_new       numeric(10, 2);
  v_email     text;
  v_now       timestamptz := now();
  v_exists    boolean;
begin
  if not public.is_admin() then
    raise exception 'Not authorised.' using errcode = '42501';
  end if;

  if p_product_id is null then
    raise exception 'Product ID is required.' using errcode = '22023';
  end if;

  if p_new_price is null or p_new_price <= 0 or p_new_price >= 100000 then
    raise exception 'Price per kg must be greater than 0 and less than 100000.' using errcode = '22023';
  end if;

  select exists (select 1 from public.products where id = p_product_id) into v_exists;
  if not v_exists then
    raise exception 'Product not found.' using errcode = '22023';
  end if;

  v_new := round(p_new_price, 2);
  select u.email into v_email from auth.users u where u.id = auth.uid();

  select pp.price_per_kg
    into v_prev
  from public.product_prices pp
  where pp.product_id = p_product_id
  for update;

  insert into public.product_prices (product_id, price_per_kg, updated_at, updated_by, updated_by_email)
  values (p_product_id, v_new, v_now, auth.uid(), v_email)
  on conflict (product_id) do update
    set price_per_kg     = excluded.price_per_kg,
        updated_at       = excluded.updated_at,
        updated_by       = excluded.updated_by,
        updated_by_email = excluded.updated_by_email;

  insert into public.product_price_history (
    product_id, previous_price, new_price, changed_by, changed_by_email, changed_at
  ) values (
    p_product_id, v_prev, v_new, auth.uid(), v_email, v_now
  );

  return jsonb_build_object(
    'product_id', p_product_id,
    'previous_price', v_prev,
    'new_price', v_new,
    'updated_at', v_now,
    'updated_by', auth.uid()
  );
end;
$$;

-- 5. Updated create_quotation RPC: product-wise independent pricing + snapshots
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
  v_item        jsonb;
  v_product     public.products%rowtype;
  v_price       numeric(10, 2);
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
  if char_length(v_name) < 2 or char_length(v_name) > 120 then
    raise exception 'Please enter a valid customer name.' using errcode = '22023';
  end if;
  if v_phone !~ '^\+?[0-9][0-9 -]{7,18}$' then
    raise exception 'Please enter a valid phone number.' using errcode = '22023';
  end if;
  if v_email is not null and v_email !~* '^[^@\s]+@[^@\s]+\.[^@\s]+$' then
    raise exception 'Please enter a valid email address.' using errcode = '22023';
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
    where p.id = v_product_id and p.is_active;

    if not found then
      raise exception 'The product on line % is no longer available.', v_line using errcode = '22023';
    end if;

    -- Fetch ONLY this exact product's manually entered price (never substitute another product or default)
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

-- 6. Privileges & Row Level Security
revoke all on table public.product_prices, public.product_price_history from anon, authenticated;

grant select (id, product_id, price_per_kg, updated_at) on public.product_prices to anon;
grant select on public.product_prices to authenticated;

grant select on public.product_price_history to authenticated;

revoke all on function public.admin_set_product_price(uuid, numeric) from public;
grant execute on function public.admin_set_product_price(uuid, numeric) to authenticated;

alter table public.product_prices enable row level security;
alter table public.product_price_history enable row level security;

drop policy if exists "product_prices: public read active" on public.product_prices;
create policy "product_prices: public read active"
  on public.product_prices for select
  to anon, authenticated
  using (
    public.is_admin()
    or exists (
      select 1 from public.products p
      where p.id = product_id and p.is_active
    )
  );

drop policy if exists "product_price_history: admin read" on public.product_price_history;
create policy "product_price_history: admin read"
  on public.product_price_history for select
  to authenticated
  using (public.is_admin());
