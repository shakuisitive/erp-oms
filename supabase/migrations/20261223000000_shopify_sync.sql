-- Slice 6: sync catalogue from Shopify. No new tables; one function.
-- Products, Variants and Prices are upserted by Shopify ID. Variants that came from Shopify and are
-- missing from the list are archived (never deleted: ledger and order lines reference them).
-- Seed variants (shopify_id is null) are never touched. The ledger is not involved.

create function public.sync_catalogue(p_currency text, p_products jsonb)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_created integer;
  v_updated integer;
  v_archived integer;
begin
  if p_currency is null or p_currency !~ '^[A-Za-z]{3}$' then
    raise exception 'The shop currency must be a 3-letter code.' using detail = 'bad_currency';
  end if;
  if p_products is null or jsonb_typeof(p_products) <> 'array' then
    raise exception 'The product list must be a JSON array.' using detail = 'bad_products';
  end if;

  -- One sync at a time.
  perform pg_advisory_xact_lock(hashtext('sync_catalogue'));

  insert into public.shop_settings (id, currency_code) values (true, upper(p_currency))
  on conflict (id) do update set currency_code = excluded.currency_code;

  create temporary table pg_temp.incoming_variants on commit drop as
  select p.shopify_id as product_shopify_id, p.title as product_title,
         v.shopify_id, v.title, v.sku, v.price
  from jsonb_to_recordset(p_products) as p(shopify_id text, title text, variants jsonb),
       jsonb_to_recordset(p.variants) as v(shopify_id text, title text, sku text, price numeric);

  -- Products: upsert by Shopify ID (products with no variants are kept too).
  insert into public.products (shopify_id, title)
  select p.shopify_id, p.title from jsonb_to_recordset(p_products) as p(shopify_id text, title text)
  on conflict (shopify_id) do update set title = excluded.title
  where public.products.title is distinct from excluded.title;

  -- Variants: count what is new, then what actually changes (including coming back from archived).
  select count(*) into v_created
  from pg_temp.incoming_variants i
  where not exists (select 1 from public.variants x where x.shopify_id = i.shopify_id);

  select count(*) into v_updated
  from pg_temp.incoming_variants i
  join public.variants x on x.shopify_id = i.shopify_id
  join public.products p on p.shopify_id = i.product_shopify_id
  where (x.product_id, x.title, x.sku, x.price, x.archived_at is not null)
    is distinct from (p.id, i.title, i.sku, i.price, false);

  insert into public.variants (product_id, title, sku, price, shopify_id)
  select p.id, i.title, i.sku, i.price, i.shopify_id
  from pg_temp.incoming_variants i
  join public.products p on p.shopify_id = i.product_shopify_id
  on conflict (shopify_id) do update
    set product_id = excluded.product_id, title = excluded.title, sku = excluded.sku,
        price = excluded.price, archived_at = null;

  -- Archive Shopify variants that disappeared. Seed variants have no shopify_id, so they never match.
  with archived as (
    update public.variants set archived_at = now()
    where shopify_id is not null and archived_at is null
      and shopify_id not in (select shopify_id from pg_temp.incoming_variants)
    returning 1
  )
  select count(*) into v_archived from archived;

  drop table pg_temp.incoming_variants;
  return jsonb_build_object('created', v_created, 'updated', v_updated, 'archived', v_archived);
end;
$$;

revoke all on function public.sync_catalogue(text, jsonb) from public, anon;
grant execute on function public.sync_catalogue(text, jsonb) to authenticated, service_role;
