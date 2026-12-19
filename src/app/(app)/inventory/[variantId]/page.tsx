import { Suspense } from "react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { one } from "@/lib/relation";
import { pageRange, parsePage, type SearchParams } from "@/lib/pagination";
import { createClient } from "@/lib/supabase/server";
import { formatTimestamp, TIME_ZONE_LABEL } from "../../format";
import { checkPageQuery, Pager } from "../../pager";
import { TableSkeleton } from "../../table-skeleton";

export const metadata = { title: "Stock movements" };

export default function MovementsPage({ params, searchParams }: { params: Promise<{ variantId: string }>; searchParams: Promise<SearchParams> }) {
  return (
    <div className="flex flex-col gap-4">
      <div>
        <Button variant="outline" size="sm" render={<Link href="/inventory" />}>
          <ArrowLeft /> Inventory
        </Button>
      </div>
      <Suspense fallback={<TableSkeleton />}>
        <Movements params={params} searchParams={searchParams} />
      </Suspense>
    </div>
  );
}

const TYPE_LABEL: Record<string, string> = {
  goods_receipt: "Goods receipt",
  transfer_dispatch: "Stock transfer dispatched",
  transfer_receive: "Stock transfer received",
  fulfilment: "Order fulfilled",
};
const DOC_PATH: Record<string, string> = { goods_receipt: "goods-receipts", stock_transfer: "stock-transfers", order: "orders" };

async function Movements({ params, searchParams }: { params: Promise<{ variantId: string }>; searchParams: Promise<SearchParams> }) {
  const { variantId } = await params;
  const page = parsePage((await searchParams).page);
  if (!/^\d+$/.test(variantId)) notFound();
  const supabase = await createClient();
  const [variant, history] = await Promise.all([
    supabase.from("variants").select("title, sku, products(title)").eq("id", variantId).maybeSingle(),
    supabase
      .from("stock_movement_history")
      .select("*", { count: "exact" })
      .eq("variant_id", variantId)
      .order("id", { ascending: false })
      .range(...pageRange(page)),
  ]);
  if (variant.error) throw new Error(variant.error.message);
  checkPageQuery(history.error, `/inventory/${variantId}`);
  if (!variant.data) notFound();

  return (
    <>
      <p className="text-sm">
        <span className="font-semibold">
          {one(variant.data.products)?.title} / {variant.data.title}
        </span>
        {variant.data.sku && <span className="ml-2 font-mono text-xs text-muted-foreground">{variant.data.sku}</span>}
      </p>
      <Card className="py-0">
        <CardContent className="p-0">
          <Table>
            <TableHeader>
              <TableRow className="bg-muted/50">
                <TableHead className="pl-4">When ({TIME_ZONE_LABEL})</TableHead>
                <TableHead>Location</TableHead>
                <TableHead>Type</TableHead>
                <TableHead>Document</TableHead>
                <TableHead className="pr-4 text-right">Quantity</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {history.data!.length === 0 && (
                <TableRow>
                  <TableCell colSpan={5} className="text-center text-muted-foreground">
                    No stock movements yet.
                  </TableCell>
                </TableRow>
              )}
              {history.data!.map((m) => (
                <TableRow key={m.id}>
                  <TableCell className="pl-4 tabular-nums">{formatTimestamp(m.created_at)}</TableCell>
                  <TableCell>{m.location_name}</TableCell>
                  <TableCell>
                    <Badge variant="outline">{TYPE_LABEL[m.movement_type] ?? m.movement_type}</Badge>
                  </TableCell>
                  <TableCell className="font-mono text-xs">
                    {m.document_type && m.document_id ? (
                      <Link href={`/${DOC_PATH[m.document_type]}/${m.document_id}`} className="text-primary hover:underline">
                        {m.document_number}
                      </Link>
                    ) : (
                      "—"
                    )}
                  </TableCell>
                  <TableCell className="pr-4 text-right tabular-nums">
                    {m.quantity > 0 ? `+${m.quantity}` : m.quantity}
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </CardContent>
      </Card>
      <Pager basePath={`/inventory/${variantId}`} page={page} count={history.count ?? 0} />
    </>
  );
}
