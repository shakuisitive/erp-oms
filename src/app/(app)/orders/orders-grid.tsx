import Link from "next/link";
import { Card, CardContent } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { FilterSelect } from "../filter-select";
import { formatTimestamp, TIME_ZONE_LABEL } from "../format";
import { CHANNELS, channelLabel, ORDER_STATUSES, OrderStatusBadge } from "./status";

type Row = { id: number; number: string; channel: string; customer_name: string; created_at: string; total: number; status: string };

export function OrdersGrid({ rows, currency, channel, status }: { rows: Row[]; currency: string; channel: string; status: string }) {
  const money = new Intl.NumberFormat("en", { style: "currency", currency });

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap gap-4">
        <FilterSelect name="channel" label="Channel" value={channel} options={CHANNELS} />
        <FilterSelect name="status" label="Status" value={status} options={ORDER_STATUSES} />
      </div>
      <Card className="py-0">
        <CardContent className="p-0">
          <Table>
            <TableHeader>
              <TableRow className="bg-muted/50">
                <TableHead className="pl-4">Number</TableHead>
                <TableHead>Channel</TableHead>
                <TableHead>Customer</TableHead>
                <TableHead>Created ({TIME_ZONE_LABEL})</TableHead>
                <TableHead>Status</TableHead>
                <TableHead className="pr-4 text-right">Total ({currency})</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {rows.length === 0 && (
                <TableRow>
                  <TableCell colSpan={6} className="text-center text-muted-foreground">
                    {channel || status ? "No orders match these filters." : "No orders yet."}
                  </TableCell>
                </TableRow>
              )}
              {rows.map((o) => (
                <TableRow key={o.id}>
                  <TableCell className="pl-4 font-mono text-xs">
                    <Link href={`/orders/${o.id}`} className="font-medium text-primary hover:underline">
                      {o.number}
                    </Link>
                  </TableCell>
                  <TableCell>{channelLabel(o.channel)}</TableCell>
                  <TableCell>{o.customer_name}</TableCell>
                  <TableCell className="tabular-nums">{formatTimestamp(o.created_at)}</TableCell>
                  <TableCell>
                    <OrderStatusBadge status={o.status} />
                  </TableCell>
                  <TableCell className="pr-4 text-right tabular-nums">{money.format(o.total)}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </CardContent>
      </Card>
    </div>
  );
}
