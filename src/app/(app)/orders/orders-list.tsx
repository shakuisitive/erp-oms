import { pageRange, parseChoice, parsePage, type SearchParams } from "@/lib/pagination";
import { createClient } from "@/lib/supabase/server";
import { checkPageQuery, Pager } from "../pager";
import { OrdersGrid } from "./orders-grid";
import { CHANNELS, ORDER_STATUSES } from "./status";

export async function OrdersList({ searchParams }: { searchParams: Promise<SearchParams> }) {
  const sp = await searchParams;
  const page = parsePage(sp.page);
  const channel = parseChoice(sp.channel, CHANNELS.map((c) => c.value));
  const status = parseChoice(sp.status, ORDER_STATUSES.map((s) => s.value));
  const filters = { channel, status };

  const supabase = await createClient();
  let query = supabase
    .from("order_summary")
    .select("id, number, channel, customer_name, created_at, total, status", { count: "exact" });
  if (channel) query = query.eq("channel", channel);
  if (status) query = query.eq("status", status);
  const [{ data, error, count }, { data: settings }] = await Promise.all([
    query.order("id", { ascending: false }).range(...pageRange(page)),
    supabase.from("shop_settings").select("currency_code").maybeSingle(),
  ]);
  checkPageQuery(error, "/orders", filters);
  const rows = data!.map((o) => ({
    id: o.id!,
    number: o.number!,
    channel: o.channel!,
    customer_name: o.customer_name!,
    created_at: o.created_at!,
    total: Number(o.total),
    status: o.status!,
  }));
  return (
    <div className="flex flex-col gap-4">
      <OrdersGrid rows={rows} currency={settings?.currency_code ?? "USD"} channel={channel} status={status} />
      <Pager basePath="/orders" page={page} count={count ?? 0} filters={filters} />
    </div>
  );
}
