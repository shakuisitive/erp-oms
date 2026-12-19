import Link from "next/link";
import { Card, CardContent } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { channelLabel } from "../orders/status";
import { FilterSelect } from "../filter-select";
import { FulfilButton } from "./fulfil-button";

type Row = {
  id: number;
  location_id: number;
  order_id: number;
  order_number: string;
  channel: string;
  customer_name: string;
  lines: { id: number; label: string; sku: string | null; quantity: number }[];
};

export function FulfilmentsGrid({ rows, locations, location }: { rows: Row[]; locations: { id: number; name: string }[]; location: string }) {
  return (
    <div className="flex flex-col gap-4">
      <div>
        <FilterSelect name="location" label="Location" value={location} options={locations.map((l) => ({ value: String(l.id), label: l.name }))} />
      </div>
      <Card className="py-0">
        <CardContent className="p-0">
          <Table>
            <TableHeader>
              <TableRow className="bg-muted/50">
                <TableHead className="pl-4">Order</TableHead>
                <TableHead>Channel</TableHead>
                <TableHead>Customer</TableHead>
                <TableHead>Lines</TableHead>
                <TableHead className="pr-4 text-right" />
              </TableRow>
            </TableHeader>
            <TableBody>
              {rows.length === 0 && (
                <TableRow>
                  <TableCell colSpan={5} className="text-center text-muted-foreground">
                    No Pending Fulfilments.
                  </TableCell>
                </TableRow>
              )}
              {rows.map((f) => (
                <TableRow key={f.id}>
                  <TableCell className="pl-4 align-top font-mono text-xs">
                    <Link href={`/orders/${f.order_id}`} className="font-medium text-primary hover:underline">
                      {f.order_number}
                    </Link>
                  </TableCell>
                  <TableCell className="align-top">{channelLabel(f.channel)}</TableCell>
                  <TableCell className="align-top">{f.customer_name}</TableCell>
                  <TableCell>
                    <ul className="flex flex-col gap-0.5">
                      {f.lines.map((l) => (
                        <li key={l.id}>
                          <span className="tabular-nums">{l.quantity} ×</span> {l.label}
                          {l.sku && <span className="ml-2 font-mono text-xs text-muted-foreground">{l.sku}</span>}
                        </li>
                      ))}
                    </ul>
                  </TableCell>
                  <TableCell className="pr-4 align-top">
                    <div className="flex justify-end">
                      <FulfilButton id={f.id} />
                    </div>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </CardContent>
      </Card>
    </div>
  );
}
