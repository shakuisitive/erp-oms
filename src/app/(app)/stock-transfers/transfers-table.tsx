import Link from "next/link";
import { Card, CardContent } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { pageRange, parsePage, type SearchParams } from "@/lib/pagination";
import { createClient } from "@/lib/supabase/server";
import { formatTimestamp as fmt, TIME_ZONE_LABEL } from "../format";
import { checkPageQuery, Pager } from "../pager";
import { StatusBadge } from "./status-badge";

export async function TransfersTable({ searchParams }: { searchParams: Promise<SearchParams> }) {
  const page = parsePage((await searchParams).page);
  const supabase = await createClient();
  const { data, error, count } = await supabase
    .from("stock_transfers")
    .select("id, number, status, dispatched_at, received_at, stock_transfer_lines(quantity)", { count: "exact" })
    .order("id", { ascending: false })
    .range(...pageRange(page));
  checkPageQuery(error, "/stock-transfers");
  const rows = data!;

  return (
    <div className="flex flex-col gap-4">
      <Card className="py-0">
        <CardContent className="p-0">
          <Table>
            <TableHeader>
              <TableRow className="bg-muted/50">
                <TableHead className="pl-4">Number</TableHead>
                <TableHead>Status</TableHead>
                <TableHead>Dispatched ({TIME_ZONE_LABEL})</TableHead>
                <TableHead>Received ({TIME_ZONE_LABEL})</TableHead>
                <TableHead className="text-right">Lines</TableHead>
                <TableHead className="pr-4 text-right">Units</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {rows.length === 0 && (
                <TableRow>
                  <TableCell colSpan={6} className="text-center text-muted-foreground">
                    No stock transfers yet.
                  </TableCell>
                </TableRow>
              )}
              {rows.map((t) => (
                <TableRow key={t.id}>
                  <TableCell className="pl-4 font-mono text-xs">
                    <Link href={`/stock-transfers/${t.id}`} className="font-medium text-primary hover:underline">
                      {t.number}
                    </Link>
                  </TableCell>
                  <TableCell>
                    <StatusBadge status={t.status} />
                  </TableCell>
                  <TableCell className="tabular-nums">{fmt(t.dispatched_at)}</TableCell>
                  <TableCell className="tabular-nums">{fmt(t.received_at)}</TableCell>
                  <TableCell className="text-right tabular-nums">{t.stock_transfer_lines.length}</TableCell>
                  <TableCell className="pr-4 text-right tabular-nums">
                    {t.stock_transfer_lines.reduce((s, l) => s + l.quantity, 0)}
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </CardContent>
      </Card>
      <Pager basePath="/stock-transfers" page={page} count={count ?? 0} />
    </div>
  );
}
