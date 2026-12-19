"use client";

import { useState } from "react";
import { Search } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";

type Variant = { id: number; title: string; sku: string | null; price: number; archived: boolean };
type Product = { id: number; title: string; variants: Variant[] };

/** A product whose own title matches keeps all its variants; otherwise only the variants matching by title or SKU. */
function filterProducts(products: Product[], term: string): Product[] {
  if (!term) return products;
  const has = (s: string | null) => (s ?? "").toLowerCase().includes(term);
  return products.flatMap((p) => {
    if (has(p.title)) return [p];
    const variants = p.variants.filter((v) => has(v.title) || has(v.sku));
    return variants.length ? [{ ...p, variants }] : [];
  });
}

export function ProductsGrid({ products, currency }: { products: Product[]; currency: string }) {
  const [search, setSearch] = useState("");
  const term = search.trim().toLowerCase();
  const data = filterProducts(products, term);
  const money = new Intl.NumberFormat("en", { style: "currency", currency });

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
              <TableRow className="bg-muted/50">
                <TableHead className="pl-4">Product / Variant</TableHead>
                <TableHead>SKU</TableHead>
                <TableHead className="pr-4 text-right">Price ({currency})</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {data.length === 0 && (
                <TableRow>
                  <TableCell colSpan={3} className="text-center text-muted-foreground">
                    {term ? "No products match your search." : "No products yet."}
                  </TableCell>
                </TableRow>
              )}
              {data.flatMap((p) => [
                <TableRow key={`p${p.id}`} className="bg-muted/30 hover:bg-muted/30">
                  <TableCell colSpan={3} className="px-4 py-2.5 font-semibold">
                    {p.title}
                    <span className="ml-2 text-xs font-normal text-muted-foreground">
                      {p.variants.length} variant{p.variants.length === 1 ? "" : "s"}
                    </span>
                  </TableCell>
                </TableRow>,
                ...p.variants.map((v) => (
                  <TableRow key={`v${v.id}`} className={v.archived ? "text-muted-foreground" : undefined}>
                    <TableCell className="pl-9">
                      {v.title}
                      {v.archived && (
                        <Badge variant="outline" className="ml-2 text-muted-foreground">
                          Archived
                        </Badge>
                      )}
                    </TableCell>
                    <TableCell>
                      {v.sku ? (
                        <span className="font-mono text-xs">{v.sku}</span>
                      ) : (
                        <Badge variant="outline" className="text-muted-foreground">
                          No SKU
                        </Badge>
                      )}
                    </TableCell>
                    <TableCell className="pr-4 text-right tabular-nums">{money.format(v.price)}</TableCell>
                  </TableRow>
                )),
              ])}
            </TableBody>
          </Table>
        </CardContent>
      </Card>
    </div>
  );
}
