-- Slice 1: locations, shop settings, catalogue. RLS on; writes only via functions (none yet) or service role.

create table public.locations (
  id smallint primary key generated always as identity,
  code text not null unique,
  name text not null
);

create table public.shop_settings (
  id boolean primary key default true check (id), -- single row
  currency_code char(3) not null
);

create table public.products (
  id bigint primary key generated always as identity,
  title text not null,
  shopify_id text unique
);

create table public.variants (
  id bigint primary key generated always as identity,
  product_id bigint not null references public.products (id),
  title text not null,
  sku text,
  price numeric(12, 2) not null check (price >= 0),
  shopify_id text unique,
  archived_at timestamptz
);
create index variants_product_id_idx on public.variants (product_id);

insert into public.locations (code, name) values
  ('warehouse', 'Warehouse'),
  ('outlet', 'Outlet');

alter table public.locations enable row level security;
alter table public.shop_settings enable row level security;
alter table public.products enable row level security;
alter table public.variants enable row level security;

-- Logged-in users read; nobody else gets anything. No insert/update/delete grants for client roles.
revoke all on public.locations, public.shop_settings, public.products, public.variants from anon, authenticated;
grant select on public.locations, public.shop_settings, public.products, public.variants to authenticated;

create policy "authenticated read" on public.locations for select to authenticated using (true);
create policy "authenticated read" on public.shop_settings for select to authenticated using (true);
create policy "authenticated read" on public.products for select to authenticated using (true);
create policy "authenticated read" on public.variants for select to authenticated using (true);
