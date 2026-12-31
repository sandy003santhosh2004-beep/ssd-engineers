-- =============================================================================
-- PRIMELINE TRAYS - GRANT ADMIN ACCESS
--
-- 1. Supabase Dashboard -> Authentication -> Users -> "Add user" -> "Create new user"
--    (enter the owner's email + a strong password, tick "Auto Confirm User").
-- 2. Replace the email below and run this script in the SQL Editor.
--
-- Only users listed (and active) in public.admin_profiles can open the admin
-- dashboard. To revoke access: update public.admin_profiles set is_active = false ...
-- =============================================================================

insert into public.admin_profiles (user_id, full_name, email, role, is_active)
select u.id, 'Primeline Trays Admin', u.email, 'super_admin', true
from auth.users u
where lower(u.email) = lower('owner@example.com')   -- <== CHANGE THIS
on conflict (user_id) do update
  set is_active = true,
      email = excluded.email;

-- Verify:
select ap.user_id, ap.email, ap.role, ap.is_active from public.admin_profiles ap;
