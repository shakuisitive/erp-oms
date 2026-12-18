-- Slice 4: orders, fulfilments, Reserved/Available, allocation proposal, confirm order.
-- Confirming an Order creates no stock movements: it only Reserves stock (ADR 0001, 0003).

create sequence public.order_number_seq;

create table public.orders (
  id bigint primary key generated always as identity,
  number text not null unique,
  channel text not null,
  customer_name text not null,
  customer_address text,
  created_at timestamptz not null default now(),
  constraint orders_channel_known check (channel in ('online', 'in_store')),
  constraint orders_customer_name_not_blank check (btrim(customer_name) <> ''),
  constraint orders_online_requires_address check (channel <> 'online' or btrim(coalesce(customer_address, '')) <> '')
);

create table public.order_lines (
  id bigint primary key generated always as identity,
  order_id bigint not null references public.orders (id),
  variant_id bigint not null references public.variants (id),
  quantity integer not null,
  unit_price numeric(12, 2) not null,
  constraint order_lines_quantity_positive check (quantity > 0),
  constraint order_lines_unit_price_non_negative check (unit_price >= 0),
  constraint order_lines_order_variant_unique unique (order_id, variant_id)
);
create index order_lines_variant_id_idx on public.order_lines (variant_id);

create table public.fulfilments (
  id bigint primary key generated always as identity,
  order_id bigint not null references public.orders (id),
  location_id smallint not null references public.locations (id),
  status text not null default 'pending',
  fulfilled_at timestamptz,
  created_at timestamptz not null default now(),
  constraint fulfilments_status_known check (status in ('pending', 'fulfilled', 'cancelled')),
  constraint fulfilments_fulfilled_at_matches_status check ((status = 'fulfilled') = (fulfilled_at is not null)),
  constraint fulfilments_order_location_unique unique (order_id, location_id)
);

create table public.fulfilment_lines (
  id bigint primary key generated always as identity,
  fulfilment_id bigint not null references public.fulfilments (id),
  order_line_id bigint not null references public.order_lines (id),
  quantity integer not null,
  constraint fulfilment_lines_quantity_positive check (quantity > 0),
  constraint fulfilment_lines_fulfilment_order_line_unique unique (fulfilment_id, order_line_id)
);
create index fulfilment_lines_order_line_id_idx on public.fulfilment_lines (order_line_id);

alter table public.orders enable row level security;
alter table public.order_lines enable row level security;
alter table public.fulfilments enable row level security;
alter table public.fulfilment_lines enable row level security;

revoke all on public.orders, public.order_lines, public.fulfilments, public.fulfilment_lines from anon, authenticated;
grant select on public.orders, public.order_lines, public.fulfilments, public.fulfilment_lines to authenticated;
grant all on public.orders, public.order_lines, public.fulfilments, public.fulfilment_lines to service_role;
grant usage, select, update on sequence public.order_number_seq to service_role;

create policy "authenticated read" on public.orders for select to authenticated using (true);
create policy "authenticated read" on public.order_lines for select to authenticated using (true);
create policy "authenticated read" on public.fulfilments for select to authenticated using (true);
create policy "authenticated read" on public.fulfilment_lines for select to authenticated using (true);

-- Reserved = sum of Pending fulfilment lines per variant and location.
create view public.stock_reserved with (security_invoker = true) as
select ol.variant_id, f.location_id, sum(fl.quantity)::integer as quantity
from public.fulfilment_lines fl
join public.fulfilments f on f.id = fl.fulfilment_id
join public.order_lines ol on ol.id = fl.order_line_id
where f.status = 'pending'
group by ol.variant_id, f.location_id;

revoke all on public.stock_reserved from anon, authenticated;
grant select on public.stock_reserved to authenticated;
grant all on public.stock_reserved to service_role;

-- Available = Stock level - Reserved, for one variant at one location. Used by the functions below.
create function public.location_available(p_variant_id bigint, p_location_id smallint)
returns integer
language sql
stable
security definer
set search_path = ''
as $$
  select
    coalesce((select sum(quantity) from public.stock_movements
              where variant_id = p_variant_id and location_id = p_location_id), 0)::integer
    - coalesce((select sum(fl.quantity)
                from public.fulfilment_lines fl
                join public.fulfilments f on f.id = fl.fulfilment_id
                join public.order_lines ol on ol.id = fl.order_line_id
                where f.status = 'pending' and ol.variant_id = p_variant_id and f.location_id = p_location_id), 0)::integer;
$$;

create or replace view public.inventory_overview with (security_invoker = true) as
select
  v.id as variant_id,
  p.title as product_title,
  v.title as variant_title,
  v.sku,
  coalesce(w.quantity, 0) as warehouse_on_hand,
  coalesce(wr.quantity, 0) as warehouse_reserved,
  coalesce(w.quantity, 0) - coalesce(wr.quantity, 0) as warehouse_available,
  coalesce(t.quantity, 0) as in_transit,
  coalesce(o.quantity, 0) as outlet_on_hand,
  coalesce(orr.quantity, 0) as outlet_reserved,
  coalesce(o.quantity, 0) - coalesce(orr.quantity, 0) as outlet_available
from public.variants v
join public.products p on p.id = v.product_id
left join public.stock_levels w
  on w.variant_id = v.id and w.location_id = (select id from public.locations where code = 'warehouse')
left join public.stock_levels o
  on o.variant_id = v.id and o.location_id = (select id from public.locations where code = 'outlet')
left join public.stock_reserved wr
  on wr.variant_id = v.id and wr.location_id = (select id from public.locations where code = 'warehouse')
left join public.stock_reserved orr
  on orr.variant_id = v.id and orr.location_id = (select id from public.locations where code = 'outlet')
left join public.stock_in_transit t on t.variant_id = v.id
where v.archived_at is null;

-- Order total and Order status (status is derived from the fulfilments, never stored).
create view public.order_summary with (security_invoker = true) as
select
  o.id,
  o.number,
  o.channel,
  o.customer_name,
  o.customer_address,
  o.created_at,
  coalesce((select sum(ol.quantity * ol.unit_price) from public.order_lines ol where ol.order_id = o.id), 0)::numeric(14, 2) as total,
  case
    when f.total > 0 and f.cancelled = f.total then 'cancelled'
    when f.total > 0 and f.fulfilled = f.total - f.cancelled then 'fulfilled'
    when f.fulfilled > 0 then 'partially_fulfilled'
    else 'confirmed'
  end as status
from public.orders o
cross join lateral (
  select count(*) as total,
         count(*) filter (where status = 'cancelled') as cancelled,
         count(*) filter (where status = 'fulfilled') as fulfilled
  from public.fulfilments where order_id = o.id
) f;

revoke all on public.order_summary from anon, authenticated;
grant select on public.order_summary to authenticated;
grant all on public.order_summary to service_role;

-- Propose allocation (read-only): Home location first, then the other Location.
-- Input lines: [{"variant_id": 1, "quantity": 5}, ...]. Returns, per line, the Available quantity and
-- proposed quantity at each Location (Home first) plus any shortfall.
create function public.propose_allocation(p_channel text, p_lines jsonb)
returns jsonb
language plpgsql
stable
set search_path = ''
as $$
declare
  v_home text;
  v_line jsonb;
  v_qty numeric;
  v_remaining integer;
  v_take integer;
  v_avail integer;
  v_loc record;
  v_alloc jsonb;
  v_result jsonb := '[]'::jsonb;
begin
  v_home := case p_channel when 'online' then 'warehouse' when 'in_store' then 'outlet' end;
  if v_home is null then
    raise exception 'Channel must be Online or In-store.' using detail = 'invalid_channel';
  end if;
  if p_lines is null or jsonb_typeof(p_lines) <> 'array' then
    raise exception 'Add at least one line.' using detail = 'no_lines';
  end if;

  for v_line in select * from jsonb_array_elements(p_lines) loop
    if jsonb_typeof(v_line -> 'variant_id') is distinct from 'number'
       or jsonb_typeof(v_line -> 'quantity') is distinct from 'number' then
      raise exception 'Every line needs a variant and a quantity.' using detail = 'invalid_line';
    end if;
    v_qty := (v_line ->> 'quantity')::numeric;
    if v_qty <= 0 or v_qty <> trunc(v_qty) or v_qty > 1000000000 then
      raise exception 'Quantity must be a whole number greater than 0.' using detail = 'invalid_quantity';
    end if;
    v_remaining := v_qty::integer;
    v_alloc := '[]'::jsonb;
    for v_loc in select id, code, name from public.locations order by (code <> v_home), id loop
      v_avail := public.location_available((v_line ->> 'variant_id')::bigint, v_loc.id);
      v_take := least(v_remaining, greatest(v_avail, 0));
      v_remaining := v_remaining - v_take;
      v_alloc := v_alloc || jsonb_build_object(
        'location_id', v_loc.id, 'location_code', v_loc.code, 'location_name', v_loc.name,
        'available', v_avail, 'quantity', v_take);
    end loop;
    v_result := v_result || jsonb_build_object(
      'variant_id', (v_line ->> 'variant_id')::bigint, 'quantity', v_qty::integer,
      'shortfall', v_remaining, 'allocation', v_alloc);
  end loop;
  return v_result;
end;
$$;

-- Confirm order: order + lines + fulfilments + fulfilment lines in one transaction, no stock movements.
-- Input lines: [{"variant_id": 1, "quantity": 5, "allocation": [{"location_id": 1, "quantity": 3}, ...]}, ...].
create function public.confirm_order(p_channel text, p_customer_name text, p_customer_address text, p_lines jsonb)
returns bigint
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_ids bigint[] := '{}';
  v_line jsonb;
  v_alloc jsonb;
  v_qty numeric;
  v_vid numeric;
  v_sum numeric;
  v_locs smallint[];
  v_loc smallint;
  v_var record;
  v_found integer := 0;
  v_order_id bigint;
begin
  if p_channel is null or p_channel not in ('online', 'in_store') then
    raise exception 'Channel must be Online or In-store.' using detail = 'invalid_channel';
  end if;
  if p_customer_name is null or btrim(p_customer_name) = '' then
    raise exception 'Enter the Customer name.' using detail = 'customer_required';
  end if;
  if p_channel = 'online' and btrim(coalesce(p_customer_address, '')) = '' then
    raise exception 'Online Orders need a Customer address.' using detail = 'address_required';
  end if;
  if p_lines is null or jsonb_typeof(p_lines) <> 'array' or jsonb_array_length(p_lines) = 0 then
    raise exception 'Add at least one line.' using detail = 'no_lines';
  end if;

  for v_line in select * from jsonb_array_elements(p_lines) loop
    if jsonb_typeof(v_line -> 'variant_id') is distinct from 'number'
       or (v_line ->> 'variant_id')::numeric <> trunc((v_line ->> 'variant_id')::numeric) then
      raise exception 'Every line needs a variant.' using detail = 'variant_required';
    end if;
    v_vid := (v_line ->> 'variant_id')::numeric;
    if jsonb_typeof(v_line -> 'quantity') is distinct from 'number' then
      raise exception 'Quantity must be a whole number greater than 0.' using detail = 'invalid_quantity';
    end if;
    v_qty := (v_line ->> 'quantity')::numeric;
    if v_qty <= 0 or v_qty <> trunc(v_qty) or v_qty > 1000000000 then
      raise exception 'Quantity must be a whole number greater than 0.' using detail = 'invalid_quantity';
    end if;
    if v_vid::bigint = any (v_ids) then
      raise exception 'The same variant appears on more than one line (variant %). Combine them into one line.', v_vid::bigint
        using detail = 'duplicate_variant';
    end if;
    v_ids := v_ids || v_vid::bigint;

    if jsonb_typeof(v_line -> 'allocation') is distinct from 'array' then
      raise exception 'Every line needs an allocation.' using detail = 'allocation_mismatch';
    end if;
    v_sum := 0;
    v_locs := '{}';
    for v_alloc in select * from jsonb_array_elements(v_line -> 'allocation') loop
      if jsonb_typeof(v_alloc -> 'location_id') is distinct from 'number'
         or jsonb_typeof(v_alloc -> 'quantity') is distinct from 'number' then
        raise exception 'Every allocation needs a location and a quantity.' using detail = 'allocation_mismatch';
      end if;
      if (v_alloc ->> 'quantity')::numeric < 0 or (v_alloc ->> 'quantity')::numeric <> trunc((v_alloc ->> 'quantity')::numeric)
         or (v_alloc ->> 'quantity')::numeric > 1000000000 then
        raise exception 'Allocated quantities must be whole numbers, 0 or more.' using detail = 'allocation_mismatch';
      end if;
      if (v_alloc ->> 'location_id')::numeric <> trunc((v_alloc ->> 'location_id')::numeric)
         or not exists (select 1 from public.locations where id = (v_alloc ->> 'location_id')::numeric) then
        raise exception 'An allocation uses a Location that does not exist.' using detail = 'unknown_location';
      end if;
      v_loc := (v_alloc ->> 'location_id')::smallint;
      if v_loc = any (v_locs) then
        raise exception 'A Location appears twice in one allocation.' using detail = 'allocation_mismatch';
      end if;
      v_locs := v_locs || v_loc;
      v_sum := v_sum + (v_alloc ->> 'quantity')::numeric;
    end loop;
    if v_sum <> v_qty then
      raise exception 'The allocation (%) does not add up to the line quantity (%) for variant %.', v_sum, v_qty, v_vid::bigint
        using detail = 'allocation_mismatch';
    end if;
  end loop;

  -- Lock the variants in ID order, then check each Location's share against Available (no backorders).
  for v_var in
    select v.id, v.archived_at, p.title || ' / ' || v.title as label
    from public.variants v
    join public.products p on p.id = v.product_id
    where v.id = any (v_ids)
    order by v.id
    for update of v
  loop
    v_found := v_found + 1;
    if v_var.archived_at is not null then
      raise exception 'Variant "%" is archived and cannot be ordered.', v_var.label using detail = 'archived_variant';
    end if;
    for v_line in select l from jsonb_array_elements(p_lines) l where (l ->> 'variant_id')::bigint = v_var.id loop
      for v_alloc in select * from jsonb_array_elements(v_line -> 'allocation') loop
        if (v_alloc ->> 'quantity')::integer > public.location_available(v_var.id, (v_alloc ->> 'location_id')::smallint) then
          raise exception 'Not enough Available stock for "%" at %: % requested, % available.',
            v_var.label,
            (select name from public.locations where id = (v_alloc ->> 'location_id')::smallint),
            (v_alloc ->> 'quantity')::integer,
            public.location_available(v_var.id, (v_alloc ->> 'location_id')::smallint)
            using detail = 'insufficient_stock';
        end if;
      end loop;
    end loop;
  end loop;
  if v_found <> array_length(v_ids, 1) then
    raise exception 'One of the variants does not exist.' using detail = 'unknown_variant';
  end if;

  insert into public.orders (number, channel, customer_name, customer_address)
  values ('ORD-' || lpad(nextval('public.order_number_seq')::text, 4, '0'), p_channel, btrim(p_customer_name),
          nullif(btrim(coalesce(p_customer_address, '')), ''))
  returning id into v_order_id;

  insert into public.order_lines (order_id, variant_id, quantity, unit_price)
  select v_order_id, (l ->> 'variant_id')::bigint, (l ->> 'quantity')::integer, v.price
  from jsonb_array_elements(p_lines) l
  join public.variants v on v.id = (l ->> 'variant_id')::bigint;

  insert into public.fulfilments (order_id, location_id)
  select distinct v_order_id, (a ->> 'location_id')::smallint
  from jsonb_array_elements(p_lines) l
  cross join jsonb_array_elements(l -> 'allocation') a
  where (a ->> 'quantity')::integer > 0;

  insert into public.fulfilment_lines (fulfilment_id, order_line_id, quantity)
  select f.id, ol.id, (a ->> 'quantity')::integer
  from jsonb_array_elements(p_lines) l
  cross join jsonb_array_elements(l -> 'allocation') a
  join public.order_lines ol on ol.order_id = v_order_id and ol.variant_id = (l ->> 'variant_id')::bigint
  join public.fulfilments f on f.order_id = v_order_id and f.location_id = (a ->> 'location_id')::smallint
  where (a ->> 'quantity')::integer > 0;

  return v_order_id;
end;
$$;

-- Dispatch now respects Reserved: it checks Warehouse Available (Stock level - Reserved).
create or replace function public.dispatch_stock_transfer(p_lines jsonb)
returns bigint
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_ids bigint[] := '{}';
  v_line jsonb;
  v_qty numeric;
  v_vid numeric;
  v_var record;
  v_found integer := 0;
  v_available integer;
  v_wanted integer;
  v_transfer_id bigint;
  v_line_id bigint;
  v_warehouse smallint;
begin
  if p_lines is null or jsonb_typeof(p_lines) <> 'array' or jsonb_array_length(p_lines) = 0 then
    raise exception 'Add at least one line.' using detail = 'no_lines';
  end if;

  for v_line in select * from jsonb_array_elements(p_lines) loop
    if jsonb_typeof(v_line -> 'variant_id') is distinct from 'number'
       or (v_line ->> 'variant_id')::numeric <> trunc((v_line ->> 'variant_id')::numeric) then
      raise exception 'Every line needs a variant.' using detail = 'variant_required';
    end if;
    v_vid := (v_line ->> 'variant_id')::numeric;
    if jsonb_typeof(v_line -> 'quantity') is distinct from 'number' then
      raise exception 'Quantity must be a whole number greater than 0.' using detail = 'invalid_quantity';
    end if;
    v_qty := (v_line ->> 'quantity')::numeric;
    if v_qty <= 0 or v_qty <> trunc(v_qty) or v_qty > 1000000000 then
      raise exception 'Quantity must be a whole number greater than 0.' using detail = 'invalid_quantity';
    end if;
    if v_vid::bigint = any (v_ids) then
      raise exception 'The same variant appears on more than one line (variant %). Combine them into one line.', v_vid::bigint
        using detail = 'duplicate_variant';
    end if;
    v_ids := v_ids || v_vid::bigint;
  end loop;

  select id into v_warehouse from public.locations where code = 'warehouse';

  -- Lock the variants in ID order, then check them against Warehouse Available.
  for v_var in
    select v.id, v.archived_at, p.title || ' / ' || v.title as label
    from public.variants v
    join public.products p on p.id = v.product_id
    where v.id = any (v_ids)
    order by v.id
    for update of v
  loop
    v_found := v_found + 1;
    if v_var.archived_at is not null then
      raise exception 'Variant "%" is archived and cannot be transferred.', v_var.label using detail = 'archived_variant';
    end if;
    v_available := public.location_available(v_var.id, v_warehouse);
    select (l ->> 'quantity')::integer into v_wanted
      from jsonb_array_elements(p_lines) l where (l ->> 'variant_id')::bigint = v_var.id;
    if v_wanted > v_available then
      raise exception 'Not enough Available stock for "%": % requested, % available at the Warehouse.',
        v_var.label, v_wanted, v_available using detail = 'insufficient_stock';
    end if;
  end loop;
  if v_found <> array_length(v_ids, 1) then
    raise exception 'One of the variants does not exist.' using detail = 'unknown_variant';
  end if;

  insert into public.stock_transfers (number)
  values ('TR-' || lpad(nextval('public.stock_transfer_number_seq')::text, 4, '0'))
  returning id into v_transfer_id;

  for v_line in select * from jsonb_array_elements(p_lines) loop
    insert into public.stock_transfer_lines (stock_transfer_id, variant_id, quantity)
    values (v_transfer_id, (v_line ->> 'variant_id')::bigint, (v_line ->> 'quantity')::integer)
    returning id into v_line_id;

    insert into public.stock_movements (variant_id, location_id, quantity, movement_type, stock_transfer_line_id)
    values ((v_line ->> 'variant_id')::bigint, v_warehouse, -(v_line ->> 'quantity')::integer, 'transfer_dispatch', v_line_id);
  end loop;

  return v_transfer_id;
end;
$$;

revoke all on function public.location_available(bigint, smallint), public.propose_allocation(text, jsonb),
  public.confirm_order(text, text, text, jsonb) from public, anon;
grant execute on function public.location_available(bigint, smallint), public.propose_allocation(text, jsonb),
  public.confirm_order(text, text, text, jsonb) to authenticated, service_role;

create or replace function public.reset_data(p_include_catalogue boolean default false)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  truncate public.stock_movements, public.stock_transfer_lines, public.stock_transfers,
    public.goods_receipt_lines, public.goods_receipts,
    public.fulfilment_lines, public.fulfilments, public.order_lines, public.orders restart identity;
  alter sequence public.goods_receipt_number_seq restart;
  alter sequence public.stock_transfer_number_seq restart;
  alter sequence public.order_number_seq restart;
  if p_include_catalogue then
    truncate public.variants, public.products restart identity cascade;
  end if;
end;
$$;
