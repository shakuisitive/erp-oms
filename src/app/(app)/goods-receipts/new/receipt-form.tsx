"use client";

import { useActionState, useState } from "react";
import { Plus, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardFooter } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { createGoodsReceipt, type ReceiptState } from "./actions";

const selectClass =
  "h-8 w-full rounded-lg border border-input bg-transparent px-2.5 text-sm outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50";

export function ReceiptForm({ variants, today }: { variants: { id: number; label: string }[]; today: string }) {
  const [state, action, pending] = useActionState<ReceiptState, FormData>(createGoodsReceipt, {});
  const [rows, setRows] = useState([0]);
  const [next, setNext] = useState(1);

  return (
    <form action={action}>
      <Card className="max-w-3xl">
        <CardContent className="flex flex-col gap-5">
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="supplier">Supplier</Label>
              <Input id="supplier" name="supplier" required />
            </div>
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="received_on">Received on</Label>
              <Input id="received_on" name="received_on" type="date" defaultValue={today} required />
            </div>
          </div>

          <div className="flex flex-col gap-2">
            <Label>Lines</Label>
            {rows.map((key) => (
              <div key={key} className="flex items-center gap-2">
                <select name="variant_id" required defaultValue="" aria-label="Variant" className={selectClass}>
                  <option value="" disabled>
                    Select a variant…
                  </option>
                  {variants.map((v) => (
                    <option key={v.id} value={v.id}>
                      {v.label}
                    </option>
                  ))}
                </select>
                <Input
                  name="quantity"
                  type="number"
                  min={1}
                  step={1}
                  required
                  placeholder="Qty"
                  aria-label="Quantity"
                  className="w-24 shrink-0"
                />
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  aria-label="Remove line"
                  disabled={rows.length === 1}
                  onClick={() => setRows(rows.filter((r) => r !== key))}
                >
                  <Trash2 />
                </Button>
              </div>
            ))}
            <div>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => {
                  setRows([...rows, next]);
                  setNext(next + 1);
                }}
              >
                <Plus /> Add line
              </Button>
            </div>
          </div>

          {state.error && (
            <p role="alert" className="text-sm text-destructive">
              {state.error}
            </p>
          )}
        </CardContent>
        <CardFooter>
          <Button type="submit" disabled={pending}>
            {pending ? "Saving…" : "Record goods receipt"}
          </Button>
        </CardFooter>
      </Card>
    </form>
  );
}
