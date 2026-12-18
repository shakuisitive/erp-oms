import { one } from "@/lib/relation";
import { createClient } from "@/lib/supabase/server";
import { FulfilmentsGrid } from "./fulfilments-grid";

export async function FulfilmentsList() {
  const supabase = await createClient();
  const [fulfilments, locations] = await Promise.all([
    supabase
      .from("fulfilments")
      .select(
        "id, location_id, orders(id, number, channel, customer_name), fulfilment_lines(id, quantity, order_lines(variants(title, sku, products(title))))",
      )
      .eq("status", "pending")
      .order("id"),
    supabase.from("locations").select("id, name").order("id"),
  ]);
  if (fulfilments.error) throw new Error(fulfilments.error.message);
  if (locations.error) throw new Error(locations.error.message);

  const rows = fulfilments.data.map((f) => {
    const o = one(f.orders);
    return {
      id: f.id,
      location_id: f.location_id,
      order_id: o?.id as number,
      order_number: o?.number as string,
      channel: o?.channel as string,
      customer_name: o?.customer_name as string,
      lines: f.fulfilment_lines.map((l) => {
        const v = one(one(l.order_lines)?.variants);
        return { id: l.id, label: `${one(v?.products)?.title} / ${v?.title}`, sku: (v?.sku ?? null) as string | null, quantity: l.quantity };
      }),
    };
  });
  return <FulfilmentsGrid rows={rows} locations={locations.data} />;
}
