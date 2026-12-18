-- Slice 2: goods receipts, the append-only stock movement ledger, derived stock views,
-- the "create goods receipt" function (ADR 0001, 0003) and the reset function.

create sequence public.goods_receipt_number_seq;

create table public.goods_receipts (
  id bigint primary key generated always as identity,
  number text not null unique,
  supplier text not null check (btrim(supplier) <> ''),
  received_on date not null,
  created_at timestamptz not null default now()
);

create table public.goods_receipt_lines (
  id bigint primary key generated always as identity,
  goods_receipt_id bigint not null references public.goods_receipts (id),
  variant_id bigint not null references public.variants (id),
  quantity integer not null check (quantity > 0),
  unique (goods_receipt_id, variant_id)
);
create index goods_receipt_lines_variant_id_idx on public.goods_receipt_lines (variant_id);

-- Append-only ledger. Later slices add a source-line column per document type and extend the check.
create table public.stock_movements (
  id bigint primary key generated always as identity,
  variant_id bigint not null references public.variants (id),
  location_id smallint not null references public.locations (id),
  quantity integer not null check (quantity <> 0),
  movement_type text not null check (movement_type in ('goods_receipt')),
  created_at timestamptz not null default now(),
  goods_receipt_line_id bigint references public.goods_receipt_lines (id),
  check (num_nonnulls(goods_receipt_line_id) = 1)
);
create index stock_movements_variant_location_idx on public.stock_movements (variant_id, location_id);
create index stock_movements_goods_receipt_line_idx on public.stock_movements (goods_receipt_line_id);

alter table public.goods_receipts enable row level security;
alter table public.goods_receipt_lines enable row level security;
alter table public.stock_movements enable row level security;

-- Client roles read only. Inserts happen through functions; updates/deletes are never granted.
revoke all on public.goods_receipts, public.goods_receipt_lines, public.stock_movements from anon, authenticated;
grant select on public.goods_receipts, public.goods_receipt_lines, public.stock_movements to authenticated;
grant all on public.goods_receipts, public.goods_receipt_lines, public.stock_movements to service_role;
grant usage, select, update on sequence public.goods_receipt_number_seq to service_role;

create policy "authenticated read" on public.goods_receipts for select to authenticated using (true);
create policy "authenticated read" on public.goods_receipt_lines for select to authenticated using (true);
create policy "authenticated read" on public.stock_movements for select to authenticated using (true);

-- Derived views (ADR 0001). security_invoker so the caller's RLS applies.
create view public.stock_levels with (security_invoker = true) as
select variant_id, location_id, sum(quantity)::integer as quantity
from public.stock_movements
group by variant_id, location_id;

-- One row per active variant. Reserved = 0 until slice 4, In transit = 0 until slice 3.
create view public.inventory_overview with (security_invoker = true) as
select
  v.id as variant_id,
  p.title as product_title,
  v.title as variant_title,
  v.sku,
  coalesce(w.quantity, 0) as warehouse_on_hand,
  0 as warehouse_reserved,
  coalesce(w.quantity, 0) - 0 as warehouse_available,
  0 as in_transit,
  coalesce(o.quantity, 0) as outlet_on_hand,
  0 as outlet_reserved,
  coalesce(o.quantity, 0) - 0 as outlet_available
from public.variants v
join public.products p on p.id = v.product_id
left join public.stock_levels w
  on w.variant_id = v.id and w.location_id = (select id from public.locations where code = 'warehouse')
left join public.stock_levels o
  on o.variant_id = v.id and o.location_id = (select id from public.locations where code = 'outlet')
where v.archived_at is null;

create view public.stock_movement_history with (security_invoker = true) as
select
  m.id,
  m.variant_id,
  l.code as location_code,
  l.name as location_name,
  m.quantity,
  m.movement_type,
  m.created_at,
  case when m.goods_receipt_line_id is not null then 'goods_receipt' end as document_type,
  gr.id as document_id,
  gr.number as document_number
from public.stock_movements m
join public.locations l on l.id = m.location_id
left join public.goods_receipt_lines grl on grl.id = m.goods_receipt_line_id
left join public.goods_receipts gr on gr.id = grl.goods_receipt_id;

revoke all on public.stock_levels, public.inventory_overview, public.stock_movement_history from anon, authenticated;
grant select on public.stock_levels, public.inventory_overview, public.stock_movement_history to authenticated;
grant all on public.stock_levels, public.inventory_overview, public.stock_movement_history to service_role;

-- Create goods receipt: receipt + lines + one positive Warehouse movement per line, one transaction.
-- Input lines: [{"variant_id": 1, "quantity": 5}, ...]. Errors carry a readable message and a name in DETAIL.
create function public.create_goods_receipt(p_supplier text, p_received_on date, p_lines jsonb)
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
  v_receipt_id bigint;
  v_line_id bigint;
  v_warehouse smallint;
begin
  if p_supplier is null or btrim(p_supplier) = '' then
    raise exception 'Supplier is required.' using detail = 'supplier_required';
  end if;
  if p_received_on is null then
    raise exception 'Received date is required.' using detail = 'received_on_required';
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
  end loop;

  -- Lock the variants in ID order, then check them.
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
      raise exception 'Variant "%" is archived and cannot be received.', v_var.label using detail = 'archived_variant';
    end if;
  end loop;
  if v_found <> array_length(v_ids, 1) then
    raise exception 'One of the variants does not exist.' using detail = 'unknown_variant';
  end if;

  select id into v_warehouse from public.locations where code = 'warehouse';

  insert into public.goods_receipts (number, supplier, received_on)
  values ('GR-' || lpad(nextval('public.goods_receipt_number_seq')::text, 4, '0'), btrim(p_supplier), p_received_on)
  returning id into v_receipt_id;

  for v_line in select * from jsonb_array_elements(p_lines) loop
    insert into public.goods_receipt_lines (goods_receipt_id, variant_id, quantity)
    values (v_receipt_id, (v_line ->> 'variant_id')::bigint, (v_line ->> 'quantity')::integer)
    returning id into v_line_id;

    insert into public.stock_movements (variant_id, location_id, quantity, movement_type, goods_receipt_line_id)
    values ((v_line ->> 'variant_id')::bigint, v_warehouse, (v_line ->> 'quantity')::integer, 'goods_receipt', v_line_id);
  end loop;

  return v_receipt_id;
end;
$$;

revoke all on function public.create_goods_receipt(text, date, jsonb) from public, anon;
grant execute on function public.create_goods_receipt(text, date, jsonb) to authenticated, service_role;

-- Reset: deletes all documents, lines and stock movements and restarts the sequences.
-- p_include_catalogue also removes products and variants. Service role only.
create function public.reset_data(p_include_catalogue boolean default false)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  truncate public.stock_movements, public.goods_receipt_lines, public.goods_receipts restart identity;
  alter sequence public.goods_receipt_number_seq restart;
  if p_include_catalogue then
    truncate public.variants, public.products restart identity cascade;
  end if;
end;
$$;

revoke all on function public.reset_data(boolean) from public, anon, authenticated;
grant execute on function public.reset_data(boolean) to service_role;
