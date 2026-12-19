import Link from "next/link";
import { Card, CardContent } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { pageRange, parsePage, type SearchParams } from "@/lib/pagination";
import { createClient } from "@/lib/supabase/server";
import { checkPageQuery, Pager } from "../pager";

export async function ReceiptsTable({ searchParams }: { searchParams: Promise<SearchParams> }) {
  const page = parsePage((await searchParams).page);
  const supabase = await createClient();
  const { data, error, count } = await supabase
    .from("goods_receipts")
    .select("id, number, supplier, received_on, created_at, goods_receipt_lines(quantity)", { count: "exact" })
    .order("id", { ascending: false })
    .range(...pageRange(page));
  checkPageQuery(error, "/goods-receipts");
  const rows = data!;

  return (
    <div className="flex flex-col gap-4">
      <Card className="py-0">
        <CardContent className="p-0">
          <Table>
            <TableHeader>
              <TableRow className="bg-muted/50">
                <TableHead className="pl-4">Number</TableHead>
                <TableHead>Supplier</TableHead>
                <TableHead>Arrived on</TableHead>
                <TableHead className="text-right">Lines</TableHead>
                <TableHead className="pr-4 text-right">Units</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {rows.length === 0 && (
                <TableRow>
                  <TableCell colSpan={5} className="text-center text-muted-foreground">
                    No goods receipts yet.
                  </TableCell>
                </TableRow>
              )}
              {rows.map((r) => (
                <TableRow key={r.id}>
                  <TableCell className="pl-4 font-mono text-xs">
                    <Link href={`/goods-receipts/${r.id}`} className="font-medium text-primary hover:underline">
                      {r.number}
                    </Link>
                  </TableCell>
                  <TableCell>{r.supplier}</TableCell>
                  <TableCell>{r.received_on}</TableCell>
                  <TableCell className="text-right tabular-nums">{r.goods_receipt_lines.length}</TableCell>
                  <TableCell className="pr-4 text-right tabular-nums">
                    {r.goods_receipt_lines.reduce((s, l) => s + l.quantity, 0)}
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </CardContent>
      </Card>
      <Pager basePath="/goods-receipts" page={page} count={count ?? 0} />
    </div>
  );
}
