import { Badge } from "@/components/ui/badge";
import { Card, CardContent } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { createClient } from "@/lib/supabase/server";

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

  const currency = settings?.currency_code ?? "USD";
  const money = new Intl.NumberFormat("en", { style: "currency", currency });

  return (
    <Card className="py-0">
      <CardContent className="p-0">
        <Table>
          <TableHeader>
            <TableRow className="bg-muted/50">
              <TableHead className="pl-4">Product / Variant</TableHead>
              <TableHead>SKU</TableHead>
              <TableHead className="pr-4 text-right">Price ({currency})</TableHead>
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
                <TableCell colSpan={3} className="px-4 py-2.5 font-semibold">
                  {p.title}
                  <span className="ml-2 text-xs font-normal text-muted-foreground">
                    {p.variants.length} variant{p.variants.length === 1 ? "" : "s"}
                  </span>
                </TableCell>
              </TableRow>,
              ...p.variants.map((v) => (
                <TableRow key={`v${v.id}`} className={v.archived_at ? "text-muted-foreground" : undefined}>
                  <TableCell className="pl-9">
                    {v.title}
                    {v.archived_at && (
                      <Badge variant="outline" className="ml-2 text-muted-foreground">
                        Archived
                      </Badge>
                    )}
                  </TableCell>
                  <TableCell>
                    {v.sku ? (
                      <span className="font-mono text-xs">{v.sku}</span>
                    ) : (
                      <Badge variant="outline" className="text-muted-foreground">
                        No SKU
                      </Badge>
                    )}
                  </TableCell>
                  <TableCell className="pr-4 text-right tabular-nums">{money.format(Number(v.price))}</TableCell>
                </TableRow>
              )),
            ])}
          </TableBody>
        </Table>
      </CardContent>
    </Card>
  );
}
