-- New Supabase projects don't grant service_role on new public tables by default.
-- The seed, reset and tests use the service-role key, so grant it explicitly.
grant all on public.locations, public.shop_settings, public.products, public.variants to service_role;
grant usage, select, update on all sequences in schema public to service_role;

-- Cover tables/sequences created by later migrations (run as the migration role, postgres),
-- so slices don't have to remember it. Client roles are deliberately NOT included:
-- later migrations must still revoke anon/authenticated defaults and grant select explicitly.
alter default privileges in schema public grant all on tables to service_role;
alter default privileges in schema public grant usage, select, update on sequences to service_role;
