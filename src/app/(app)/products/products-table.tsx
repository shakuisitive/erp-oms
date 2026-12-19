import { createClient } from "@/lib/supabase/server";
import { ProductsGrid } from "./products-grid";

export async function ProductsTable() {
  const supabase = await createClient();
  const [{ data: products, error }, { data: settings }] = await Promise.all([
    supabase
      .from("products")
      .select("id, title, variants(id, title, sku, price, archived_at)")
      .order("title")
      .order("title", { referencedTable: "variants" }),
    supabase.from("shop_settings").select("currency_code").maybeSingle(),
  ]);
  if (error) throw new Error(error.message);

  return (
    <ProductsGrid
      currency={settings?.currency_code ?? "USD"}
      products={products.map((p) => ({
        id: p.id,
        title: p.title,
        variants: p.variants.map((v) => ({ id: v.id, title: v.title, sku: v.sku, price: Number(v.price), archived: Boolean(v.archived_at) })),
      }))}
    />
  );
}
