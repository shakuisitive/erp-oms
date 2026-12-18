-- Slice 5: fulfil a Fulfilment (stock leaves, Reserved released) and cancel an Order.
-- The ledger stays append-only: fulfilling only inserts movements.

alter table public.stock_movements add column fulfilment_line_id bigint references public.fulfilment_lines (id);
create index stock_movements_fulfilment_line_idx on public.stock_movements (fulfilment_line_id);

alter table public.stock_movements drop constraint stock_movements_one_source_line;
alter table public.stock_movements
  add constraint stock_movements_one_source_line
  check (num_nonnulls(goods_receipt_line_id, stock_transfer_line_id, fulfilment_line_id) = 1);
alter table public.stock_movements drop constraint stock_movements_movement_type_known;
alter table public.stock_movements
  add constraint stock_movements_movement_type_known
  check (movement_type in ('goods_receipt', 'transfer_dispatch', 'transfer_receive', 'fulfilment'));

-- A given fulfilment line can only ever leave the Location once.
create unique index stock_movements_fulfilment_line_unique on public.stock_movements (fulfilment_line_id)
  where fulfilment_line_id is not null;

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
    when m.fulfilment_line_id is not null then 'order'
  end as document_type,
  coalesce(gr.id, st.id, o.id) as document_id,
  coalesce(gr.number, st.number, o.number) as document_number
from public.stock_movements m
join public.locations l on l.id = m.location_id
left join public.goods_receipt_lines grl on grl.id = m.goods_receipt_line_id
left join public.goods_receipts gr on gr.id = grl.goods_receipt_id
left join public.stock_transfer_lines stl on stl.id = m.stock_transfer_line_id
left join public.stock_transfers st on st.id = stl.stock_transfer_id
left join public.fulfilment_lines fl on fl.id = m.fulfilment_line_id
left join public.fulfilments f on f.id = fl.fulfilment_id
left join public.orders o on o.id = f.order_id;

-- Fulfil: lock the fulfilment, require Pending, mark Fulfilled, one negative movement per line.
create function public.fulfil_fulfilment(p_fulfilment_id bigint)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_f record;
begin
  select id, status, location_id into v_f from public.fulfilments where id = p_fulfilment_id for update;
  if not found then
    raise exception 'That Fulfilment does not exist.' using detail = 'unknown_fulfilment';
  end if;
  if v_f.status <> 'pending' then
    raise exception 'Only a Pending Fulfilment can be marked fulfilled (this one is %).', v_f.status
      using detail = 'not_pending';
  end if;

  update public.fulfilments set status = 'fulfilled', fulfilled_at = now() where id = v_f.id;

  insert into public.stock_movements (variant_id, location_id, quantity, movement_type, fulfilment_line_id)
  select ol.variant_id, v_f.location_id, -fl.quantity, 'fulfilment', fl.id
  from public.fulfilment_lines fl
  join public.order_lines ol on ol.id = fl.order_line_id
  where fl.fulfilment_id = v_f.id;
end;
$$;

-- Cancel order: lock all its fulfilments, require every one Pending, set them Cancelled (releases Reserved).
create function public.cancel_order(p_order_id bigint)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_count integer;
  v_not_pending integer;
begin
  perform 1 from public.orders where id = p_order_id;
  if not found then
    raise exception 'That Order does not exist.' using detail = 'unknown_order';
  end if;

  select count(*), count(*) filter (where status <> 'pending') into v_count, v_not_pending
  from (select status from public.fulfilments where order_id = p_order_id order by id for update) f;

  if v_count = 0 or v_not_pending > 0 then
    raise exception 'This Order can no longer be cancelled: only a Confirmed Order, with every Fulfilment still Pending, can be cancelled.'
      using detail = 'not_cancellable';
  end if;

  update public.fulfilments set status = 'cancelled' where order_id = p_order_id;
end;
$$;

revoke all on function public.fulfil_fulfilment(bigint), public.cancel_order(bigint) from public, anon;
grant execute on function public.fulfil_fulfilment(bigint), public.cancel_order(bigint) to authenticated, service_role;
