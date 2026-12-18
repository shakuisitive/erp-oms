import { Suspense } from "react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { one } from "@/lib/relation";
import { createClient } from "@/lib/supabase/server";
import { TableSkeleton } from "../../table-skeleton";

export const metadata = { title: "Goods receipt" };

export default function GoodsReceiptPage({ params }: { params: Promise<{ id: string }> }) {
  return (
    <div className="flex flex-col gap-4">
      <div>
        <Button variant="outline" size="sm" render={<Link href="/goods-receipts" />}>
          <ArrowLeft /> Goods receipts
        </Button>
      </div>
      <Suspense fallback={<TableSkeleton rows={5} />}>
        <Receipt params={params} />
      </Suspense>
    </div>
  );
}

async function Receipt({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!/^\d+$/.test(id)) notFound();
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("goods_receipts")
    .select("id, number, supplier, received_on, goods_receipt_lines(id, quantity, variants(id, title, sku, products(title)))")
    .eq("id", id)
    .order("id", { referencedTable: "goods_receipt_lines" })
    .maybeSingle();
  if (error) throw new Error(error.message);
  if (!data) notFound();

  return (
    <Card className="py-0">
      <CardHeader className="border-b py-4">
        <CardTitle className="flex flex-wrap items-baseline gap-x-6 gap-y-1">
          <span className="font-mono">{data.number}</span>
          <span className="text-sm font-normal text-muted-foreground">Supplier: {data.supplier}</span>
          <span className="text-sm font-normal text-muted-foreground">Arrived on: {data.received_on}</span>
        </CardTitle>
      </CardHeader>
      <CardContent className="p-0">
        <Table>
          <TableHeader>
            <TableRow className="bg-muted/50">
              <TableHead className="pl-4">Variant</TableHead>
              <TableHead>SKU</TableHead>
              <TableHead className="pr-4 text-right">Quantity</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {data.goods_receipt_lines.map((l) => {
              const v = one(l.variants);
              return (
              <TableRow key={l.id}>
                <TableCell className="pl-4">
                  <Link href={`/inventory/${v?.id}`} className="hover:underline">
                    {one(v?.products)?.title} / {v?.title}
                  </Link>
                </TableCell>
                <TableCell className="font-mono text-xs">{v?.sku ?? "—"}</TableCell>
                <TableCell className="pr-4 text-right tabular-nums">{l.quantity}</TableCell>
              </TableRow>
              );
            })}
          </TableBody>
        </Table>
      </CardContent>
    </Card>
  );
}
