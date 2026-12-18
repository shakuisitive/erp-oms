import { Badge } from "@/components/ui/badge";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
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
    <div className="rounded-md border">
      <Table>
        <TableHeader>
          <TableRow className="bg-muted/50">
            <TableHead>Product / Variant</TableHead>
            <TableHead>SKU</TableHead>
            <TableHead className="text-right">Price ({currency})</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {products.length === 0 && (
            <TableRow>
              <TableCell colSpan={3} className="text-center text-muted-foreground">
                No products yet.
              </TableCell>
            </TableRow>
          )}
          {products.flatMap((p) => [
            <TableRow key={`p${p.id}`} className="bg-muted/30 hover:bg-muted/30">
              <TableCell colSpan={3} className="font-semibold">
                {p.title}
                <span className="ml-2 text-xs font-normal text-muted-foreground">
                  {p.variants.length} variant{p.variants.length === 1 ? "" : "s"}
                </span>
              </TableCell>
            </TableRow>,
            ...p.variants.map((v) => (
              <TableRow key={`v${v.id}`}>
                <TableCell className="pl-8">{v.title}</TableCell>
                <TableCell>
                  {v.sku ? (
                    <span className="font-mono text-xs">{v.sku}</span>
                  ) : (
                    <Badge variant="outline" className="text-muted-foreground">
                      No SKU
                    </Badge>
                  )}
                </TableCell>
                <TableCell className="text-right tabular-nums">{money.format(Number(v.price))}</TableCell>
              </TableRow>
            )),
          ])}
        </TableBody>
      </Table>
    </div>
  );
}
