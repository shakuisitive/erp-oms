-- Slice 3: stock transfers (Dispatch -> In transit -> Receive), ADR 0001.
-- In transit is derived from the lines of Dispatched transfers, never stored as a location.

create sequence public.stock_transfer_number_seq;

create table public.stock_transfers (
  id bigint primary key generated always as identity,
  number text not null unique,
  status text not null default 'dispatched' check (status in ('dispatched', 'received')),
  dispatched_at timestamptz not null default now(),
  received_at timestamptz,
  created_at timestamptz not null default now(),
  check ((status = 'received') = (received_at is not null))
);

create table public.stock_transfer_lines (
  id bigint primary key generated always as identity,
  stock_transfer_id bigint not null references public.stock_transfers (id),
  variant_id bigint not null references public.variants (id),
  quantity integer not null check (quantity > 0),
  unique (stock_transfer_id, variant_id)
);
create index stock_transfer_lines_variant_id_idx on public.stock_transfer_lines (variant_id);

alter table public.stock_transfers enable row level security;
alter table public.stock_transfer_lines enable row level security;

revoke all on public.stock_transfers, public.stock_transfer_lines from anon, authenticated;
grant select on public.stock_transfers, public.stock_transfer_lines to authenticated;
grant all on public.stock_transfers, public.stock_transfer_lines to service_role;
grant usage, select, update on sequence public.stock_transfer_number_seq to service_role;

create policy "authenticated read" on public.stock_transfers for select to authenticated using (true);
create policy "authenticated read" on public.stock_transfer_lines for select to authenticated using (true);

-- Ledger: each movement now has exactly one source line, a goods receipt line or a transfer line.
alter table public.stock_movements add column stock_transfer_line_id bigint references public.stock_transfer_lines (id);
create index stock_movements_stock_transfer_line_idx on public.stock_movements (stock_transfer_line_id);
-- Replace the two old check constraints (source line, movement type) without relying on their
-- auto-generated names: find them by definition, then add explicitly named replacements.
do $$
declare
  c record;
begin
  for c in
    select conname from pg_constraint
    where conrelid = 'public.stock_movements'::regclass
      and contype = 'c'
      and (pg_get_constraintdef(oid) like '%num_nonnulls%' or pg_get_constraintdef(oid) like '%movement_type%')
  loop
    execute format('alter table public.stock_movements drop constraint %I', c.conname);
  end loop;
end;
$$;
alter table public.stock_movements
  add constraint stock_movements_one_source_line check (num_nonnulls(goods_receipt_line_id, stock_transfer_line_id) = 1);
alter table public.stock_movements
  add constraint stock_movements_movement_type_known
  check (movement_type in ('goods_receipt', 'transfer_dispatch', 'transfer_receive'));

-- In transit per variant: lines of Dispatched transfers.
create view public.stock_in_transit with (security_invoker = true) as
select l.variant_id, sum(l.quantity)::integer as quantity
from public.stock_transfer_lines l
join public.stock_transfers t on t.id = l.stock_transfer_id
where t.status = 'dispatched'
group by l.variant_id;

revoke all on public.stock_in_transit from anon, authenticated;
grant select on public.stock_in_transit to authenticated;
grant all on public.stock_in_transit to service_role;

create or replace view public.inventory_overview with (security_invoker = true) as
select
  v.id as variant_id,
  p.title as product_title,
  v.title as variant_title,
  v.sku,
  coalesce(w.quantity, 0) as warehouse_on_hand,
  0 as warehouse_reserved,
  coalesce(w.quantity, 0) - 0 as warehouse_available,
  coalesce(t.quantity, 0) as in_transit,
  coalesce(o.quantity, 0) as outlet_on_hand,
  0 as outlet_reserved,
  coalesce(o.quantity, 0) - 0 as outlet_available
from public.variants v
join public.products p on p.id = v.product_id
left join public.stock_levels w
  on w.variant_id = v.id and w.location_id = (select id from public.locations where code = 'warehouse')
left join public.stock_levels o
  on o.variant_id = v.id and o.location_id = (select id from public.locations where code = 'outlet')
left join public.stock_in_transit t on t.variant_id = v.id
where v.archived_at is null;

create or replace view public.stock_movement_history with (security_invoker = true) as
select
  m.id,
  m.variant_id,
  l.code as location_code,
  l.name as location_name,
  m.quantity,
  m.movement_type,
  m.created_at,
  case
    when m.goods_receipt_line_id is not null then 'goods_receipt'
    when m.stock_transfer_line_id is not null then 'stock_transfer'
  end as document_type,
  coalesce(gr.id, st.id) as document_id,
  coalesce(gr.number, st.number) as document_number
from public.stock_movements m
join public.locations l on l.id = m.location_id
left join public.goods_receipt_lines grl on grl.id = m.goods_receipt_line_id
left join public.goods_receipts gr on gr.id = grl.goods_receipt_id
left join public.stock_transfer_lines stl on stl.id = m.stock_transfer_line_id
left join public.stock_transfers st on st.id = stl.stock_transfer_id;

-- Dispatch stock transfer: transfer + lines + negative Warehouse movements, one transaction.
-- Input lines: [{"variant_id": 1, "quantity": 5}, ...].
create function public.dispatch_stock_transfer(p_lines jsonb)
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
  v_on_hand integer;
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
    select coalesce(sum(quantity), 0)::integer into v_on_hand
      from public.stock_movements where variant_id = v_var.id and location_id = v_warehouse;
    -- Reserved is 0 until the reservations slice, so Available = on hand.
    select (l ->> 'quantity')::integer into v_wanted
      from jsonb_array_elements(p_lines) l where (l ->> 'variant_id')::bigint = v_var.id;
    if v_wanted > v_on_hand then
      raise exception 'Not enough Available stock for "%": % requested, % available at the Warehouse.',
        v_var.label, v_wanted, v_on_hand using detail = 'insufficient_stock';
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

-- Receive stock transfer: full quantities arrive at the Outlet.
create function public.receive_stock_transfer(p_transfer_id bigint)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_status text;
  v_outlet smallint;
begin
  select status into v_status from public.stock_transfers where id = p_transfer_id for update;
  if not found then
    raise exception 'That stock transfer does not exist.' using detail = 'unknown_transfer';
  end if;
  if v_status <> 'dispatched' then
    raise exception 'This stock transfer has already been received.' using detail = 'already_received';
  end if;

  select id into v_outlet from public.locations where code = 'outlet';

  update public.stock_transfers set status = 'received', received_at = now() where id = p_transfer_id;

  insert into public.stock_movements (variant_id, location_id, quantity, movement_type, stock_transfer_line_id)
  select variant_id, v_outlet, quantity, 'transfer_receive', id
  from public.stock_transfer_lines where stock_transfer_id = p_transfer_id;
end;
$$;

revoke all on function public.dispatch_stock_transfer(jsonb), public.receive_stock_transfer(bigint) from public, anon;
grant execute on function public.dispatch_stock_transfer(jsonb), public.receive_stock_transfer(bigint) to authenticated, service_role;

create or replace function public.reset_data(p_include_catalogue boolean default false)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  truncate public.stock_movements, public.stock_transfer_lines, public.stock_transfers,
    public.goods_receipt_lines, public.goods_receipts restart identity;
  alter sequence public.goods_receipt_number_seq restart;
  alter sequence public.stock_transfer_number_seq restart;
  if p_include_catalogue then
    truncate public.variants, public.products restart identity cascade;
  end if;
end;
$$;
