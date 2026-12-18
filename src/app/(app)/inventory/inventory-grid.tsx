"use client";

import { useState } from "react";
import Link from "next/link";
import { Search } from "lucide-react";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";

const num = "text-right tabular-nums";

type Row = {
  variant_id: number;
  product_title: string;
  variant_title: string;
  sku: string | null;
  warehouse_on_hand: number;
  warehouse_reserved: number;
  warehouse_available: number;
  in_transit: number;
  outlet_on_hand: number;
  outlet_reserved: number;
  outlet_available: number;
};

export function InventoryGrid({ rows }: { rows: Row[] }) {
  const [search, setSearch] = useState("");
  const term = search.trim().toLowerCase();
  const data = term
    ? rows.filter((r) => [r.product_title, r.variant_title, r.sku ?? ""].some((s) => s.toLowerCase().includes(term)))
    : rows;

  return (
    <div className="flex flex-col gap-4">
      <div className="relative max-w-sm">
        <Search className="pointer-events-none absolute top-2 left-2.5 size-4 text-muted-foreground" />
        <Input
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Search by title or SKU"
          aria-label="Search by title or SKU"
          className="pl-8"
        />
      </div>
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
    </div>
  );
}
