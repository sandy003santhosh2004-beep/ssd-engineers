-- =============================================================================
-- SSD ENGINEERS - PRODUCT MANAGEMENT UPGRADE MIGRATION
-- Safe, non-destructive migration:
--   - Preserves all existing products, product_prices, quotations, enquiries,
--     admin_profiles, and company_settings.
--   - Adds SKU (auto-generated SSD-CAT-HHH-TTT-WWW, permanent after creation),
--     unique Code 128 barcode, product_type, image_url, stock quantity fields
--     (opening_stock, current_stock, minimum_stock, stock_unit), and specs notes.
--   - Creates `product_categories`, `product_stock_history`, and `product-images`
--     storage bucket with strict RLS.
--   - Adds atomic RPCs: `generate_product_sku`, `admin_update_product_stock`,
--     and `admin_create_products_batch` (for Matrix Entry & Excel/CSV import).
-- =============================================================================

set check_function_bodies = off;

-- 1. Product Categories lookup table (supports dynamic category codes for SKU)
create table if not exists public.product_categories (
  id          uuid primary key default gen_random_uuid(),
  name        text not null unique check (char_length(btrim(name)) between 2 and 80),
  code        text not null unique check (code ~ '^[A-Z0-9]{2,8}$'),
  created_at  timestamptz not null default now()
);

insert into public.product_categories (name, code) values
  ('Perforated Cable Tray', 'PCT'),
  ('Ladder Cable Tray', 'LCT'),
  ('Cable Raceway', 'RCW'),
  ('Cable Tray Accessories', 'ACC')
on conflict (name) do nothing;

-- 2. SKU generator helper: SSD-<CAT>-<HHH>-<TTT>-<WWW>
--    Example: Perforated Cable Tray, H=50, T=1.8, W=50  -> SSD-PCT-050-018-050
--             Perforated Cable Tray, H=75, T=2.0, W=150 -> SSD-PCT-075-020-150
create or replace function public.generate_product_sku(
  p_category      text,
  p_height_mm     integer,
  p_thickness_mm  numeric,
  p_width_mm      integer
)
returns text
language plpgsql
stable
set search_path = public
as $$
declare
  v_code    text;
  v_clean   text;
  v_h       text;
  v_t       text;
  v_w       text;
begin
  select pc.code into v_code
  from public.product_categories pc
  where lower(pc.name) = lower(btrim(coalesce(p_category, '')))
  limit 1;

  if v_code is null then
    v_clean := upper(regexp_replace(coalesce(p_category, 'PRD'), '[^A-Za-z0-9 ]', '', 'g'));
    -- Build up to 3-letter acronym from words, fallback to first 3 alphanumeric chars
    select string_agg(substr(word, 1, 1), '')
      into v_code
    from unnest(regexp_split_to_array(btrim(v_clean), '\s+')) as word
    where word <> '';
    if v_code is null or char_length(v_code) < 2 then
      v_code := substr(regexp_replace(v_clean, '\s+', '', 'g'), 1, 3);
    end if;
    v_code := substr(coalesce(nullif(v_code, ''), 'PRD'), 1, 6);
  end if;

  v_h := lpad(greatest(coalesce(p_height_mm, 0), 0)::text, 3, '0');
  v_t := lpad(greatest(round(coalesce(p_thickness_mm, 0) * 10)::integer, 0)::text, 3, '0');
  v_w := lpad(greatest(coalesce(p_width_mm, 0), 0)::text, 3, '0');

  return 'SSD-' || v_code || '-' || v_h || '-' || v_t || '-' || v_w;
end;
$$;

-- 3. Extend existing public.products table non-destructively
alter table public.products
  add column if not exists product_type         text not null default 'Perforated Cable Tray'
    check (char_length(btrim(product_type)) between 2 and 80),
  add column if not exists sku                  text,
  add column if not exists barcode              text,
  add column if not exists image_url            text
    check (image_url is null or (char_length(image_url) <= 1000 and image_url ~* '^https://')),
  add column if not exists opening_stock        numeric(12, 3) not null default 0 check (opening_stock >= 0),
  add column if not exists current_stock        numeric(12, 3) not null default 0 check (current_stock >= 0),
  add column if not exists minimum_stock        numeric(12, 3) not null default 0 check (minimum_stock >= 0),
  add column if not exists stock_unit           text not null default 'pcs'
    check (char_length(btrim(stock_unit)) between 1 and 30),
  add column if not exists specifications_notes text
    check (specifications_notes is null or char_length(specifications_notes) <= 1000);

-- Backfill unique SKUs and Code 128 barcodes for all existing products without deleting/modifying existing data
do $$
declare
  r          record;
  v_base     text;
  v_cand     text;
  v_suffix   integer;
begin
  for r in
    select id, category, height_mm, thickness_mm, width_mm
    from public.products
    where sku is null or btrim(sku) = ''
    order by created_at asc, id asc
  loop
    v_base := public.generate_product_sku(r.category, r.height_mm, r.thickness_mm, r.width_mm);
    v_cand := v_base;
    v_suffix := 2;
    while exists (select 1 from public.products where sku = v_cand and id <> r.id) loop
      v_cand := v_base || '-' || v_suffix;
      v_suffix := v_suffix + 1;
    end loop;

    update public.products
       set sku = v_cand,
           barcode = coalesce(nullif(btrim(barcode), ''), v_cand),
           product_type = coalesce(nullif(btrim(product_type), ''), category)
     where id = r.id;
  end loop;
end;
$$;

alter table public.products
  alter column sku set not null,
  alter column barcode set not null;

do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'products_sku_unique') then
    alter table public.products add constraint products_sku_unique unique (sku);
  end if;
  if not exists (select 1 from pg_constraint where conname = 'products_barcode_unique') then
    alter table public.products add constraint products_barcode_unique unique (barcode);
  end if;
end;
$$;

create index if not exists idx_products_sku on public.products (sku);
create index if not exists idx_products_barcode on public.products (barcode);
create index if not exists idx_products_category on public.products (category);
create index if not exists idx_products_stock on public.products (current_stock, minimum_stock);

-- 4. Update products_before_write trigger:
--    - Auto-generates unique SKU & Code 128 barcode on INSERT if not manually supplied.
--    - Enforces permanent SKU after creation on UPDATE.
create or replace function public.products_before_write()
returns trigger
language plpgsql
set search_path = public
as $$
declare
  v_auto_old text;
  v_thk      text := rtrim(rtrim(to_char(new.thickness_mm, 'FM990.00'), '0'), '.');
  v_base     text;
  v_cand     text;
  v_suffix   integer;
begin
  new.category := btrim(coalesce(new.category, 'Perforated Cable Tray'));
  new.product_type := btrim(coalesce(nullif(new.product_type, ''), new.category));
  new.product_code := 'PT-H' || new.height_mm || '-W' || new.width_mm || '-T' || v_thk;

  if tg_op = 'INSERT' then
    if new.sku is null or btrim(new.sku) = '' then
      v_base := public.generate_product_sku(new.category, new.height_mm, new.thickness_mm, new.width_mm);
      v_cand := v_base;
      v_suffix := 2;
      while exists (select 1 from public.products where sku = v_cand) loop
        v_cand := v_base || '-' || v_suffix;
        v_suffix := v_suffix + 1;
      end loop;
      new.sku := v_cand;
    else
      new.sku := upper(regexp_replace(btrim(new.sku), '\s+', '-', 'g'));
    end if;

    if new.barcode is null or btrim(new.barcode) = '' then
      new.barcode := new.sku;
    else
      new.barcode := upper(btrim(new.barcode));
    end if;
  elsif tg_op = 'UPDATE' then
    -- SKU is permanent once created
    if old.sku is not null and btrim(old.sku) <> '' and new.sku is distinct from old.sku then
      raise exception 'SKU is permanent after product creation and cannot be changed.' using errcode = '22023';
    end if;
    new.sku := old.sku;
    if new.barcode is null or btrim(new.barcode) = '' then
      new.barcode := old.barcode;
    end if;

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

-- 5. Product Stock History table
create table if not exists public.product_stock_history (
  id                uuid primary key default gen_random_uuid(),
  product_id        uuid not null references public.products (id) on delete cascade,
  previous_stock    numeric(12, 3) not null,
  new_stock         numeric(12, 3) not null check (new_stock >= 0),
  change_qty        numeric(12, 3) not null,
  reason            text check (reason is null or char_length(reason) <= 300),
  changed_by        uuid references auth.users (id) on delete set null,
  changed_by_email  text,
  changed_at        timestamptz not null default now()
);

create index if not exists idx_product_stock_history_product_changed
  on public.product_stock_history (product_id, changed_at desc);

-- 6. Atomic RPC: Update Product Stock & Record Stock History
create or replace function public.admin_update_product_stock(
  p_product_id    uuid,
  p_new_stock     numeric,
  p_minimum_stock numeric default null,
  p_stock_unit    text default null,
  p_reason        text default null
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_prev    numeric(12, 3);
  v_new     numeric(12, 3);
  v_email   text;
  v_now     timestamptz := now();
  v_reason  text := nullif(btrim(coalesce(p_reason, '')), '');
begin
  if not public.is_admin() then
    raise exception 'Not authorised.' using errcode = '42501';
  end if;
  if p_product_id is null then
    raise exception 'Product ID is required.' using errcode = '22023';
  end if;
  if p_new_stock is null or p_new_stock < 0 then
    raise exception 'Stock quantity must be 0 or greater.' using errcode = '22023';
  end if;
  if p_minimum_stock is not null and p_minimum_stock < 0 then
    raise exception 'Minimum stock must be 0 or greater.' using errcode = '22023';
  end if;

  select current_stock into v_prev
  from public.products
  where id = p_product_id
  for update;

  if not found then
    raise exception 'Product not found.' using errcode = '22023';
  end if;

  v_new := round(p_new_stock, 3);
  select u.email into v_email from auth.users u where u.id = auth.uid();

  update public.products
     set current_stock = v_new,
         minimum_stock = coalesce(round(p_minimum_stock, 3), minimum_stock),
         stock_unit    = coalesce(nullif(btrim(p_stock_unit), ''), stock_unit),
         updated_at    = v_now
   where id = p_product_id;

  insert into public.product_stock_history (
    product_id, previous_stock, new_stock, change_qty, reason, changed_by, changed_by_email, changed_at
  ) values (
    p_product_id, v_prev, v_new, v_new - v_prev, coalesce(v_reason, 'Manual stock update'), auth.uid(), v_email, v_now
  );

  return jsonb_build_object(
    'product_id', p_product_id,
    'previous_stock', v_prev,
    'new_stock', v_new,
    'change_qty', v_new - v_prev,
    'changed_at', v_now
  );
end;
$$;

-- 7. Atomic Batch Product Creation RPC (used by Matrix Entry & Excel/CSV Import)
create or replace function public.admin_create_products_batch(
  p_items jsonb
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_item      jsonb;
  v_idx       integer := 0;
  v_cat       text;
  v_type      text;
  v_mat       text;
  v_name      text;
  v_sku       text;
  v_h         integer;
  v_w         integer;
  v_t         numeric(4, 2);
  v_price     numeric(10, 2);
  v_open_stk  numeric(12, 3);
  v_curr_stk  numeric(12, 3);
  v_min_stk   numeric(12, 3);
  v_unit      text;
  v_avail     text;
  v_active    boolean;
  v_img       text;
  v_specs     text;
  v_pid       uuid;
  v_final_sku text;
  v_email     text;
  v_now       timestamptz := now();
  v_created   jsonb := '[]'::jsonb;
  v_errors    jsonb := '[]'::jsonb;
begin
  if not public.is_admin() then
    raise exception 'Not authorised.' using errcode = '42501';
  end if;

  if p_items is null or jsonb_typeof(p_items) <> 'array' or jsonb_array_length(p_items) = 0 then
    raise exception 'Provide at least one product to create.' using errcode = '22023';
  end if;

  if jsonb_array_length(p_items) > 500 then
    raise exception 'A single batch can contain at most 500 products.' using errcode = '22023';
  end if;

  select u.email into v_email from auth.users u where u.id = auth.uid();

  for v_item in select value from jsonb_array_elements(p_items)
  loop
    v_idx := v_idx + 1;
    begin
      v_cat := btrim(coalesce(nullif(v_item ->> 'category', ''), 'Perforated Cable Tray'));
      v_type := btrim(coalesce(nullif(v_item ->> 'product_type', ''), v_cat));
      v_mat := nullif(btrim(coalesce(v_item ->> 'material', '')), '');
      v_name := nullif(btrim(coalesce(v_item ->> 'name', '')), '');
      v_sku := nullif(upper(regexp_replace(btrim(coalesce(v_item ->> 'sku', '')), '\s+', '-', 'g')), '');
      v_h := round((v_item ->> 'height_mm')::numeric)::integer;
      v_w := round((v_item ->> 'width_mm')::numeric)::integer;
      v_t := round((v_item ->> 'thickness_mm')::numeric, 2);
      v_price := case
        when v_item ? 'price_per_kg' and nullif(btrim(coalesce(v_item ->> 'price_per_kg', '')), '') is not null
        then round((v_item ->> 'price_per_kg')::numeric, 2)
        else null
      end;
      v_open_stk := round(coalesce(nullif(v_item ->> 'opening_stock', '')::numeric, nullif(v_item ->> 'current_stock', '')::numeric, 0), 3);
      v_curr_stk := round(coalesce(nullif(v_item ->> 'current_stock', '')::numeric, v_open_stk, 0), 3);
      v_min_stk := round(coalesce(nullif(v_item ->> 'minimum_stock', '')::numeric, 0), 3);
      v_unit := btrim(coalesce(nullif(v_item ->> 'stock_unit', ''), 'pcs'));
      v_avail := coalesce(nullif(v_item ->> 'availability', ''), 'made_to_order');
      v_active := coalesce((v_item ->> 'is_active')::boolean, true);
      v_img := nullif(btrim(coalesce(v_item ->> 'image_url', '')), '');
      v_specs := nullif(btrim(coalesce(v_item ->> 'specifications_notes', '')), '');

      if v_h is null or v_h < 10 or v_h > 1000 then
        raise exception 'Height must be between 10 and 1000 mm.';
      end if;
      if v_w is null or v_w < 10 or v_w > 3000 then
        raise exception 'Width must be between 10 and 3000 mm.';
      end if;
      if v_t is null or v_t <= 0 or v_t > 10 then
        raise exception 'Thickness must be between 0.1 and 10 mm.';
      end if;
      if v_price is not null and (v_price <= 0 or v_price >= 100000) then
        raise exception 'Price per kg must be greater than 0 and less than 100000.';
      end if;
      if v_open_stk < 0 or v_curr_stk < 0 or v_min_stk < 0 then
        raise exception 'Stock quantities cannot be negative.';
      end if;

      insert into public.products (
        category, product_type, material, name, sku, barcode,
        width_mm, height_mm, thickness_mm, availability, is_active,
        opening_stock, current_stock, minimum_stock, stock_unit,
        image_url, specifications_notes
      ) values (
        v_cat, v_type, v_mat, coalesce(v_name, ''), v_sku, v_sku,
        v_w, v_h, v_t, v_avail, v_active,
        v_open_stk, v_curr_stk, v_min_stk, v_unit,
        v_img, v_specs
      )
      returning id, sku into v_pid, v_final_sku;

      if v_price is not null then
        insert into public.product_prices (product_id, price_per_kg, updated_at, updated_by, updated_by_email)
        values (v_pid, v_price, v_now, auth.uid(), v_email);

        insert into public.product_price_history (product_id, previous_price, new_price, changed_by, changed_by_email, changed_at)
        values (v_pid, null, v_price, auth.uid(), v_email, v_now);
      end if;

      if v_curr_stk > 0 then
        insert into public.product_stock_history (
          product_id, previous_stock, new_stock, change_qty, reason, changed_by, changed_by_email, changed_at
        ) values (
          v_pid, 0, v_curr_stk, v_curr_stk, 'Opening stock', auth.uid(), v_email, v_now
        );
      end if;

      v_created := v_created || jsonb_build_object(
        'row', v_idx,
        'id', v_pid,
        'sku', v_final_sku
      );
    exception when unique_violation then
      v_errors := v_errors || jsonb_build_object(
        'row', v_idx,
        'sku', v_sku,
        'message', 'Duplicate product configuration or duplicate SKU already exists.'
      );
    when others then
      v_errors := v_errors || jsonb_build_object(
        'row', v_idx,
        'sku', v_sku,
        'message', sqlerrm
      );
    end;
  end loop;

  return jsonb_build_object(
    'created_count', jsonb_array_length(v_created),
    'failed_count', jsonb_array_length(v_errors),
    'created', v_created,
    'errors', v_errors
  );
end;
$$;

-- 8. Storage bucket for product images (public read, admin-only write)
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('product-images', 'product-images', true, 3145728, array['image/png', 'image/jpeg', 'image/webp'])
on conflict (id) do update
  set public = excluded.public,
      file_size_limit = excluded.file_size_limit,
      allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists "product-images: public read" on storage.objects;
create policy "product-images: public read"
  on storage.objects for select
  to anon, authenticated
  using (bucket_id = 'product-images');

drop policy if exists "product-images: admin insert" on storage.objects;
create policy "product-images: admin insert"
  on storage.objects for insert
  to authenticated
  with check (bucket_id = 'product-images' and public.is_admin());

drop policy if exists "product-images: admin update" on storage.objects;
create policy "product-images: admin update"
  on storage.objects for update
  to authenticated
  using (bucket_id = 'product-images' and public.is_admin())
  with check (bucket_id = 'product-images' and public.is_admin());

drop policy if exists "product-images: admin delete" on storage.objects;
create policy "product-images: admin delete"
  on storage.objects for delete
  to authenticated
  using (bucket_id = 'product-images' and public.is_admin());

-- 9. Grants & Row Level Security
revoke all on table public.product_categories, public.product_stock_history from anon, authenticated;

grant select on public.product_categories to anon, authenticated;
grant insert, update, delete on public.product_categories to authenticated;

grant select on public.product_stock_history to authenticated;

revoke all on function public.generate_product_sku(text, integer, numeric, integer) from public;
revoke all on function public.admin_update_product_stock(uuid, numeric, numeric, text, text) from public;
revoke all on function public.admin_create_products_batch(jsonb) from public;

grant execute on function public.generate_product_sku(text, integer, numeric, integer) to authenticated;
grant execute on function public.admin_update_product_stock(uuid, numeric, numeric, text, text) to authenticated;
grant execute on function public.admin_create_products_batch(jsonb) to authenticated;

alter table public.product_categories enable row level security;
alter table public.product_stock_history enable row level security;

drop policy if exists "product_categories: public read" on public.product_categories;
create policy "product_categories: public read"
  on public.product_categories for select
  to anon, authenticated
  using (true);

drop policy if exists "product_categories: admin write" on public.product_categories;
create policy "product_categories: admin write"
  on public.product_categories for all
  to authenticated
  using (public.is_admin())
  with check (public.is_admin());

drop policy if exists "product_stock_history: admin read" on public.product_stock_history;
create policy "product_stock_history: admin read"
  on public.product_stock_history for select
  to authenticated
  using (public.is_admin());
