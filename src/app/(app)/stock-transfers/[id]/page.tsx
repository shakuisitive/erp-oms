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
import { formatTimestamp as fmt, TIME_ZONE_LABEL } from "../../format";
import { StatusBadge } from "../status-badge";
import { ReceiveButton } from "./receive-button";

export const metadata = { title: "Stock transfer" };

export default function StockTransferPage({ params }: { params: Promise<{ id: string }> }) {
  return (
    <div className="flex flex-col gap-4">
      <div>
        <Button variant="outline" size="sm" render={<Link href="/stock-transfers" />}>
          <ArrowLeft /> Stock transfers
        </Button>
      </div>
      <Suspense fallback={<TableSkeleton rows={5} />}>
        <Transfer params={params} />
      </Suspense>
    </div>
  );
}

async function Transfer({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!/^\d+$/.test(id)) notFound();
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("stock_transfers")
    .select(
      "id, number, status, dispatched_at, received_at, stock_transfer_lines(id, quantity, variants(id, title, sku, products(title)))",
    )
    .eq("id", id)
    .order("id", { referencedTable: "stock_transfer_lines" })
    .maybeSingle();
  if (error) throw new Error(error.message);
  if (!data) notFound();

  return (
    <Card className="py-0">
      <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-2 border-b py-4">
        <CardTitle className="flex flex-wrap items-baseline gap-x-6 gap-y-1">
          <span className="font-mono">{data.number}</span>
          <StatusBadge status={data.status} />
          <span className="text-sm font-normal text-muted-foreground">Dispatched: {fmt(data.dispatched_at)} {TIME_ZONE_LABEL}</span>
          <span className="text-sm font-normal text-muted-foreground">Received: {fmt(data.received_at)}{data.received_at && ` ${TIME_ZONE_LABEL}`}</span>
        </CardTitle>
        {data.status === "dispatched" && <ReceiveButton id={data.id} />}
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
            {data.stock_transfer_lines.map((l) => {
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
