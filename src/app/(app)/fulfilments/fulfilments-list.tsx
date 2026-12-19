import { pageRange, parseChoice, parsePage, type SearchParams } from "@/lib/pagination";
import { one } from "@/lib/relation";
import { createClient } from "@/lib/supabase/server";
import { checkPageQuery, Pager } from "../pager";
import { FulfilmentsGrid } from "./fulfilments-grid";

export async function FulfilmentsList({ searchParams }: { searchParams: Promise<SearchParams> }) {
  const sp = await searchParams;
  const page = parsePage(sp.page);
  const supabase = await createClient();
  const locations = await supabase.from("locations").select("id, name").order("id");
  if (locations.error) throw new Error(locations.error.message);
  const location = parseChoice(sp.location, locations.data.map((l) => String(l.id)));

  let query = supabase
    .from("fulfilments")
    .select(
      "id, location_id, orders(id, number, channel, customer_name), fulfilment_lines(id, quantity, order_lines(variants(title, sku, products(title))))",
      { count: "exact" },
    )
    .eq("status", "pending");
  if (location) query = query.eq("location_id", Number(location));
  const fulfilments = await query.order("id").range(...pageRange(page));
  checkPageQuery(fulfilments.error, "/fulfilments", { location });

  const rows = fulfilments.data!.map((f) => {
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
  return (
    <div className="flex flex-col gap-4">
      <FulfilmentsGrid rows={rows} locations={locations.data} location={location} />
      <Pager basePath="/fulfilments" page={page} count={fulfilments.count ?? 0} filters={{ location }} />
    </div>
  );
}
