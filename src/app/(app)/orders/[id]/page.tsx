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
import { channelLabel, FulfilmentStatusBadge, OrderStatusBadge } from "../status";
import { CancelButton } from "./cancel-button";

export const metadata = { title: "Order" };

export default function OrderPage({ params }: { params: Promise<{ id: string }> }) {
  return (
    <div className="flex flex-col gap-4">
      <div>
        <Button variant="outline" size="sm" render={<Link href="/orders" />}>
          <ArrowLeft /> Orders
        </Button>
      </div>
      <Suspense fallback={<TableSkeleton rows={6} />}>
        <Order params={params} />
      </Suspense>
    </div>
  );
}

async function Order({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!/^\d+$/.test(id)) notFound();
  const supabase = await createClient();
  const [summary, lines, fulfilments, settings] = await Promise.all([
    supabase.from("order_summary").select("*").eq("id", id).maybeSingle(),
    supabase
      .from("order_lines")
      .select("id, quantity, unit_price, variants(id, title, sku, products(title))")
      .eq("order_id", id)
      .order("id"),
    supabase
      .from("fulfilments")
      .select("id, status, fulfilled_at, locations(name), fulfilment_lines(id, quantity, order_line_id)")
      .eq("order_id", id)
      .order("id"),
    supabase.from("shop_settings").select("currency_code").maybeSingle(),
  ]);
  for (const r of [summary, lines, fulfilments]) if (r.error) throw new Error(r.error.message);
  const order = summary.data;
  if (!order) notFound();

  const money = new Intl.NumberFormat("en", { style: "currency", currency: settings.data?.currency_code ?? "USD" });
  const label = (lineId: number) => {
    const l = lines.data!.find((x) => x.id === lineId);
    const v = one(l?.variants);
    return `${one(v?.products)?.title} / ${v?.title}`;
  };

  return (
    <>
      <Card className="py-0">
        <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-x-6 gap-y-1 border-b py-4">
          <CardTitle className="flex flex-wrap items-baseline gap-x-6 gap-y-1">
            <span className="font-mono">{order.number}</span>
            <OrderStatusBadge status={order.status!} />
            <span className="text-sm font-normal text-muted-foreground">{channelLabel(order.channel!)}</span>
            <span className="text-sm font-normal text-muted-foreground">Created: {fmt(order.created_at)} {TIME_ZONE_LABEL}</span>
          </CardTitle>
          {order.status === "confirmed" && <CancelButton id={order.id!} />}
        </CardHeader>
        <CardContent className="flex flex-col gap-1 py-4 text-sm">
          <div>
            <span className="text-muted-foreground">Customer: </span>
            {order.customer_name}
          </div>
          {order.customer_address && (
            <div>
              <span className="text-muted-foreground">Address: </span>
              {order.customer_address}
            </div>
          )}
        </CardContent>
      </Card>

      <Card className="py-0">
        <CardContent className="p-0">
          <Table>
            <TableHeader>
              <TableRow className="bg-muted/50">
                <TableHead className="pl-4">Variant</TableHead>
                <TableHead>SKU</TableHead>
                <TableHead className="text-right">Quantity</TableHead>
                <TableHead className="text-right">Unit price</TableHead>
                <TableHead className="pr-4 text-right">Line total</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {lines.data!.map((l) => {
                const v = one(l.variants);
                return (
                  <TableRow key={l.id}>
                    <TableCell className="pl-4">
                      <Link href={`/inventory/${v?.id}`} className="hover:underline">
                        {one(v?.products)?.title} / {v?.title}
                      </Link>
                    </TableCell>
                    <TableCell className="font-mono text-xs">{v?.sku ?? "—"}</TableCell>
                    <TableCell className="text-right tabular-nums">{l.quantity}</TableCell>
                    <TableCell className="text-right tabular-nums">{money.format(Number(l.unit_price))}</TableCell>
                    <TableCell className="pr-4 text-right tabular-nums">{money.format(l.quantity * Number(l.unit_price))}</TableCell>
                  </TableRow>
                );
              })}
              <TableRow className="font-semibold hover:bg-transparent">
                <TableCell colSpan={4} className="pl-4 text-right">
                  Order total
                </TableCell>
                <TableCell className="pr-4 text-right tabular-nums">{money.format(Number(order.total))}</TableCell>
              </TableRow>
            </TableBody>
          </Table>
        </CardContent>
      </Card>

      {fulfilments.data!.map((f) => (
        <Card key={f.id} className="py-0">
          <CardHeader className="flex flex-row flex-wrap items-center gap-x-4 border-b py-3">
            <CardTitle className="flex items-center gap-3 text-sm">
              Fulfilment · {one(f.locations)?.name}
              <FulfilmentStatusBadge status={f.status} />
              {f.fulfilled_at && <span className="font-normal text-muted-foreground">{fmt(f.fulfilled_at)} {TIME_ZONE_LABEL}</span>}
            </CardTitle>
          </CardHeader>
          <CardContent className="p-0">
            <Table>
              <TableHeader>
                <TableRow className="bg-muted/50">
                  <TableHead className="pl-4">Variant</TableHead>
                  <TableHead className="pr-4 text-right">Quantity</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {f.fulfilment_lines.map((fl) => (
                  <TableRow key={fl.id}>
                    <TableCell className="pl-4">{label(fl.order_line_id)}</TableCell>
                    <TableCell className="pr-4 text-right tabular-nums">{fl.quantity}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </CardContent>
        </Card>
      ))}
    </>
  );
}
