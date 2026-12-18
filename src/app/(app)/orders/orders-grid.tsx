"use client";

import { useState } from "react";
import Link from "next/link";
import { Card, CardContent } from "@/components/ui/card";
import { Label } from "@/components/ui/label";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { formatTimestamp } from "../stock-transfers/format";
import { CHANNELS, channelLabel, ORDER_STATUSES, OrderStatusBadge } from "./status";

type Row = { id: number; number: string; channel: string; customer_name: string; created_at: string; total: number; status: string };

const selectClass =
  "h-8 rounded-lg border border-input bg-transparent px-2.5 text-sm outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50";

export function OrdersGrid({ rows, currency }: { rows: Row[]; currency: string }) {
  const [channel, setChannel] = useState("");
  const [status, setStatus] = useState("");
  const money = new Intl.NumberFormat("en", { style: "currency", currency });
  const data = rows.filter((r) => (!channel || r.channel === channel) && (!status || r.status === status));

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap gap-4">
        <div className="flex items-center gap-2">
          <Label htmlFor="channel-filter">Channel</Label>
          <select id="channel-filter" className={selectClass} value={channel} onChange={(e) => setChannel(e.target.value)}>
            <option value="">All</option>
            {CHANNELS.map((c) => (
              <option key={c.value} value={c.value}>
                {c.label}
              </option>
            ))}
          </select>
        </div>
        <div className="flex items-center gap-2">
          <Label htmlFor="status-filter">Status</Label>
          <select id="status-filter" className={selectClass} value={status} onChange={(e) => setStatus(e.target.value)}>
            <option value="">All</option>
            {ORDER_STATUSES.map((s) => (
              <option key={s.value} value={s.value}>
                {s.label}
              </option>
            ))}
          </select>
        </div>
      </div>
      <Card className="py-0">
        <CardContent className="p-0">
          <Table>
            <TableHeader>
              <TableRow className="bg-muted/50">
                <TableHead className="pl-4">Number</TableHead>
                <TableHead>Channel</TableHead>
                <TableHead>Customer</TableHead>
                <TableHead>Created (UTC)</TableHead>
                <TableHead>Status</TableHead>
                <TableHead className="pr-4 text-right">Total ({currency})</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {data.length === 0 && (
                <TableRow>
                  <TableCell colSpan={6} className="text-center text-muted-foreground">
                    {rows.length === 0 ? "No orders yet." : "No orders match these filters."}
                  </TableCell>
                </TableRow>
              )}
              {data.map((o) => (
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
