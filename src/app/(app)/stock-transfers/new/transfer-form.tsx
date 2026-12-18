"use client";

import { useActionState, useState } from "react";
import { Plus, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardFooter } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { dispatchStockTransfer, type TransferState } from "./actions";

const selectClass =
  "h-8 w-full rounded-lg border border-input bg-transparent px-2.5 text-sm outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50";

type Variant = { id: number; label: string; available: number };

export function TransferForm({ variants }: { variants: Variant[] }) {
  const [state, action, pending] = useActionState<TransferState, FormData>(dispatchStockTransfer, {});
  const [rows, setRows] = useState([{ key: 0, variantId: "" }]);
  const [next, setNext] = useState(1);
  const availableOf = (id: string) => variants.find((v) => String(v.id) === id)?.available;

  return (
    <form action={action}>
      <Card className="max-w-3xl">
        <CardContent className="flex flex-col gap-3">
          <Label>Lines (Warehouse Available shown per Variant)</Label>
          {rows.map((row) => {
            const avail = availableOf(row.variantId);
            return (
              <div key={row.key} className="flex items-center gap-2">
                <select
                  name="variant_id"
                  required
                  value={row.variantId}
                  aria-label="Variant"
                  className={selectClass}
                  onChange={(e) => setRows(rows.map((r) => (r.key === row.key ? { ...r, variantId: e.target.value } : r)))}
                >
                  <option value="" disabled>
                    Select a variant…
                  </option>
                  {variants.map((v) => (
                    <option key={v.id} value={v.id}>
                      {v.label} — {v.available} available
                    </option>
                  ))}
                </select>
                <Input
                  name="quantity"
                  type="number"
                  min={1}
                  max={avail}
                  step={1}
                  required
                  placeholder="Qty"
                  aria-label="Quantity"
                  className="w-24 shrink-0"
                />
                <span className="w-24 shrink-0 text-xs text-muted-foreground tabular-nums">
                  {avail === undefined ? "" : `of ${avail}`}
                </span>
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  aria-label="Remove line"
                  disabled={rows.length === 1}
                  onClick={() => setRows(rows.filter((r) => r.key !== row.key))}
                >
                  <Trash2 />
                </Button>
              </div>
            );
          })}
          <div>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => {
                setRows([...rows, { key: next, variantId: "" }]);
                setNext(next + 1);
              }}
            >
              <Plus /> Add line
            </Button>
          </div>
          {state.error && (
            <p role="alert" className="text-sm text-destructive">
              {state.error}
            </p>
          )}
        </CardContent>
        <CardFooter>
          <Button type="submit" disabled={pending}>
            {pending ? "Dispatching…" : "Dispatch stock transfer"}
          </Button>
        </CardFooter>
      </Card>
    </form>
  );
}
