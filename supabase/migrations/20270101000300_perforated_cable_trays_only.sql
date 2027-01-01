-- =============================================================================
-- SSD ENGINEERS - PERFORATED CABLE TRAYS ONLY BUSINESS RULE MIGRATION
-- Safe, non-destructive migration:
--   - Archives (deactivates) unrelated categories and products without deleting
--     any historical products, prices, quotations, or customer enquiries.
--   - Preserves all existing valid Perforated Cable Tray products, SKUs,
--     barcodes, prices, stock quantities, and historical quotations.
--   - Adds optional `length_mm` and `finish` specification columns for
--     Perforated Cable Tray configurations.
--   - Enforces `category = 'Perforated Cable Tray'` on all new product inserts.
-- =============================================================================

set check_function_bodies = off;

-- 1. Archive unrelated categories safely (no table deletion)
alter table public.product_categories
  add column if not exists is_active boolean not null default true;

update public.product_categories
   set is_active = (name = 'Perforated Cable Tray');

insert into public.product_categories (name, code, is_active)
values ('Perforated Cable Tray', 'PCT', true)
on conflict (name) do update
  set code = 'PCT',
      is_active = true;

-- 2. Safely deactivate (archive) unrelated products without deleting any rows
update public.products
   set is_active = false,
       updated_at = now()
 where category <> 'Perforated Cable Tray'
   and is_active = true;

-- 3. Add optional Length (mm) and Finish specifications for Perforated Cable Trays
alter table public.products
  add column if not exists length_mm integer check (length_mm is null or length_mm between 100 and 12000),
  add column if not exists finish    text    check (finish is null or char_length(btrim(finish)) <= 80);

-- Allow distinct material / finish / length configurations of Perforated Cable Tray
alter table public.products
  drop constraint if exists products_configuration_unique;

create unique index if not exists products_perforated_config_unique
  on public.products (
    category,
    width_mm,
    height_mm,
    thickness_mm,
    coalesce(length_mm, 0),
    lower(coalesce(material, '')),
    lower(coalesce(finish, ''))
  );

-- 4. Enforce Perforated Cable Tray only in products_before_write trigger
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
  new.category := btrim(coalesce(nullif(new.category, ''), 'Perforated Cable Tray'));

  if tg_op = 'INSERT' and new.category <> 'Perforated Cable Tray' then
    raise exception 'SSD Engineers manufactures only Perforated Cable Tray products.' using errcode = '22023';
  end if;

  if tg_op = 'UPDATE' and old.category = 'Perforated Cable Tray' and new.category <> 'Perforated Cable Tray' then
    raise exception 'SSD Engineers manufactures only Perforated Cable Tray products.' using errcode = '22023';
  end if;

  new.product_type := btrim(coalesce(nullif(new.product_type, ''), 'Perforated Cable Tray'));
  new.product_code := 'PT-H' || new.height_mm || '-W' || new.width_mm || '-T' || v_thk;

  if tg_op = 'INSERT' then
    if new.sku is null or btrim(new.sku) = '' then
      v_base := public.generate_product_sku('Perforated Cable Tray', new.height_mm, new.thickness_mm, new.width_mm);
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

-- 5. Update batch creation RPC to enforce Perforated Cable Tray only + support length_mm & finish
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
  v_finish    text;
  v_len       integer;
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
      if v_cat <> 'Perforated Cable Tray' then
        raise exception 'Only Perforated Cable Tray products are allowed.';
      end if;

      v_type := btrim(coalesce(nullif(v_item ->> 'product_type', ''), 'Perforated Cable Tray'));
      v_mat := nullif(btrim(coalesce(v_item ->> 'material', '')), '');
      v_finish := nullif(btrim(coalesce(v_item ->> 'finish', '')), '');
      v_len := case
        when v_item ? 'length_mm' and nullif(btrim(coalesce(v_item ->> 'length_mm', '')), '') is not null
        then round((v_item ->> 'length_mm')::numeric)::integer
        else null
      end;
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
      if v_len is not null and (v_len < 100 or v_len > 12000) then
        raise exception 'Length must be between 100 and 12000 mm.';
      end if;
      if v_price is not null and (v_price <= 0 or v_price >= 100000) then
        raise exception 'Price per kg must be greater than 0 and less than 100000.';
      end if;
      if v_open_stk < 0 or v_curr_stk < 0 or v_min_stk < 0 then
        raise exception 'Stock quantities cannot be negative.';
      end if;

      insert into public.products (
        category, product_type, material, finish, length_mm, name, sku, barcode,
        width_mm, height_mm, thickness_mm, availability, is_active,
        opening_stock, current_stock, minimum_stock, stock_unit,
        image_url, specifications_notes
      ) values (
        'Perforated Cable Tray', v_type, v_mat, v_finish, v_len, coalesce(v_name, ''), v_sku, v_sku,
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
        'message', 'Duplicate Perforated Cable Tray configuration or duplicate SKU already exists.'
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

-- 6. Tighten public product read policy so archived unrelated categories never leak to customers
drop policy if exists "products: public read active" on public.products;
create policy "products: public read active"
  on public.products for select
  to anon, authenticated
  using ((is_active and category = 'Perforated Cable Tray') or public.is_admin());
