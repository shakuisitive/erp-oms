import Link from "next/link";
import { Card, CardContent } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { createClient } from "@/lib/supabase/server";

const num = "text-right tabular-nums";

export async function InventoryTable({ searchParams }: { searchParams: Promise<{ q?: string }> }) {
  const { q } = await searchParams;
  const supabase = await createClient();
  let query = supabase.from("inventory_overview").select("*").order("product_title").order("variant_title");
  // Strip characters that have meaning in PostgREST filters and LIKE patterns.
  const term = (q ?? "").replace(/[,()%_*\\]/g, " ").trim();
  if (term) {
    query = query.or(`product_title.ilike.%${term}%,variant_title.ilike.%${term}%,sku.ilike.%${term}%`);
  }
  const { data, error } = await query;
  if (error) throw new Error(error.message);

  return (
    <Card className="py-0">
      <CardContent className="p-0">
        <Table>
          <TableHeader>
            <TableRow className="hover:bg-transparent">
              <TableHead rowSpan={2} className="pl-4 align-bottom">Variant</TableHead>
              <TableHead rowSpan={2} className="align-bottom">SKU</TableHead>
              <TableHead colSpan={3} className="border-l text-center">Warehouse</TableHead>
              <TableHead rowSpan={2} className="border-l text-right align-bottom">In transit</TableHead>
              <TableHead colSpan={3} className="border-l text-center">Outlet</TableHead>
            </TableRow>
            <TableRow className="bg-muted/50">
              <TableHead className="border-l text-right">On hand</TableHead>
              <TableHead className="text-right">Reserved</TableHead>
              <TableHead className="text-right">Available</TableHead>
              <TableHead className="border-l text-right">On hand</TableHead>
              <TableHead className="text-right">Reserved</TableHead>
              <TableHead className="pr-4 text-right">Available</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {data.length === 0 && (
              <TableRow>
                <TableCell colSpan={9} className="text-center text-muted-foreground">
                  {term ? "No variants match your search." : "No variants yet."}
                </TableCell>
              </TableRow>
            )}
            {data.map((r) => (
              <TableRow key={r.variant_id}>
                <TableCell className="pl-4">
                  <Link href={`/inventory/${r.variant_id}`} className="font-medium hover:underline">
                    {r.product_title} / {r.variant_title}
                  </Link>
                </TableCell>
                <TableCell className="font-mono text-xs">{r.sku ?? "—"}</TableCell>
                <TableCell className={`${num} border-l`}>{r.warehouse_on_hand}</TableCell>
                <TableCell className={num}>{r.warehouse_reserved}</TableCell>
                <TableCell className={num}>{r.warehouse_available}</TableCell>
                <TableCell className={`${num} border-l`}>{r.in_transit}</TableCell>
                <TableCell className={`${num} border-l`}>{r.outlet_on_hand}</TableCell>
                <TableCell className={num}>{r.outlet_reserved}</TableCell>
                <TableCell className={`${num} pr-4`}>{r.outlet_available}</TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </CardContent>
    </Card>
  );
}
