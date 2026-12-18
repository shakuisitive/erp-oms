import { createClient } from "@/lib/supabase/server";
import { OrdersGrid } from "./orders-grid";

export async function OrdersList() {
  const supabase = await createClient();
  const [{ data, error }, { data: settings }] = await Promise.all([
    supabase.from("order_summary").select("id, number, channel, customer_name, created_at, total, status").order("id", { ascending: false }),
    supabase.from("shop_settings").select("currency_code").maybeSingle(),
  ]);
  if (error) throw new Error(error.message);
  const rows = data.map((o) => ({
    id: o.id!,
    number: o.number!,
    channel: o.channel!,
    customer_name: o.customer_name!,
    created_at: o.created_at!,
    total: Number(o.total),
    status: o.status!,
  }));
  return <OrdersGrid rows={rows} currency={settings?.currency_code ?? "USD"} />;
}
