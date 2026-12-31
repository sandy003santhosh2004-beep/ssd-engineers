-- =============================================================================
-- PRIMELINE TRAYS - STORAGE (company logo uploads)
-- Public read, admin-only write. SVG is intentionally not allowed (it can
-- carry script when opened directly).
-- =============================================================================

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('branding', 'branding', true, 2097152, array['image/png', 'image/jpeg', 'image/webp'])
on conflict (id) do update
  set public = excluded.public,
      file_size_limit = excluded.file_size_limit,
      allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists "branding: public read" on storage.objects;
create policy "branding: public read"
  on storage.objects for select
  to anon, authenticated
  using (bucket_id = 'branding');

drop policy if exists "branding: admin insert" on storage.objects;
create policy "branding: admin insert"
  on storage.objects for insert
  to authenticated
  with check (bucket_id = 'branding' and public.is_admin());

drop policy if exists "branding: admin update" on storage.objects;
create policy "branding: admin update"
  on storage.objects for update
  to authenticated
  using (bucket_id = 'branding' and public.is_admin())
  with check (bucket_id = 'branding' and public.is_admin());

drop policy if exists "branding: admin delete" on storage.objects;
create policy "branding: admin delete"
  on storage.objects for delete
  to authenticated
  using (bucket_id = 'branding' and public.is_admin());
