import { createClient } from "@/lib/supabase/server";

export const metadata = { title: "Products" };

export default async function ProductsPage() {
  const supabase = await createClient();
  const [{ data: products, error }, { data: settings }] = await Promise.all([
    supabase
      .from("products")
      .select("id, title, variants(id, title, sku, price)")
      .order("title")
      .order("title", { referencedTable: "variants" }),
    supabase.from("shop_settings").select("currency_code").maybeSingle(),
  ]);
  if (error) throw new Error(error.message);

  const currency = settings?.currency_code ?? "USD";
  const money = new Intl.NumberFormat("en", { style: "currency", currency });

  return (
    <>
      <h1 className="mb-4 text-2xl font-semibold">Products</h1>
      {products.length === 0 && <p>No products yet.</p>}
      {products.map((p) => (
        <section key={p.id} className="mb-6">
          <h2 className="mb-2 font-medium">{p.title}</h2>
          <table className="w-full text-left text-sm">
            <thead className="text-zinc-500">
              <tr>
                <th className="py-1 font-normal">Variant</th>
                <th className="py-1 font-normal">SKU</th>
                <th className="py-1 text-right font-normal">Price ({currency})</th>
              </tr>
            </thead>
            <tbody>
              {p.variants.map((v) => (
                <tr key={v.id} className="border-t border-zinc-200 dark:border-zinc-800">
                  <td className="py-1">{v.title}</td>
                  <td className="py-1">{v.sku ?? <span className="text-zinc-400">—</span>}</td>
                  <td className="py-1 text-right tabular-nums">{money.format(Number(v.price))}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>
      ))}
    </>
  );
}
