"use client";

import { useActionState, useEffect, useRef, useState } from "react";
import { Plus, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardFooter } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { CHANNELS } from "../status";
import { confirmOrder, proposeAllocationAction, type OrderState, type ProposedLine } from "./actions";

const selectClass =
  "h-8 w-full rounded-lg border border-input bg-transparent px-2.5 text-sm outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50";

type Variant = { id: number; label: string; price: number };
type Row = { key: number; variantId: string; quantity: string };

export function OrderForm({ variants, currency }: { variants: Variant[]; currency: string }) {
  const [state, action, pending] = useActionState<OrderState, FormData>(confirmOrder, {});
  const [channel, setChannel] = useState("online");
  const [name, setName] = useState("");
  const [address, setAddress] = useState("");
  const [rows, setRows] = useState<Row[]>([{ key: 0, variantId: "", quantity: "" }]);
  const [nextKey, setNextKey] = useState(1);
  const [proposal, setProposal] = useState<Record<number, ProposedLine>>({});
  const [proposalFailed, setProposalFailed] = useState(false);
  // Operator edits per row key, as strings per location id. Cleared when that row's inputs change.
  const [edits, setEdits] = useState<Record<number, Record<number, string>>>({});
  const requestId = useRef(0);
  const money = new Intl.NumberFormat("en", { style: "currency", currency });

  const parsed = rows.map((r) => ({ ...r, vid: Number(r.variantId), qty: Number(r.quantity) }));
  const valid = parsed.filter((r) => r.variantId !== "" && Number.isInteger(r.qty) && r.qty > 0);
  const linesKey = JSON.stringify([channel, valid.map((r) => [r.vid, r.qty])]);

  // Ask the database for a fresh proposal whenever the channel, a variant or a quantity changes.
  useEffect(() => {
    const id = ++requestId.current;
    const [ch, pairs] = JSON.parse(linesKey) as [string, [number, number][]];
    if (pairs.length === 0) return;
    const t = setTimeout(async () => {
      const result = await proposeAllocationAction(ch, pairs.map(([variant_id, quantity]) => ({ variant_id, quantity })));
      if (id !== requestId.current) return;
      setProposalFailed(result === null);
      if (result === null) setProposal({});
      if (result) setProposal(Object.fromEntries(result.map((p) => [p.variant_id, p])));
    }, 250);
    return () => clearTimeout(t);
  }, [linesKey]);

  const updateRow = (key: number, patch: Partial<Row>) => {
    setRows((rs) => rs.map((r) => (r.key === key ? { ...r, ...patch } : r)));
    setEdits((e) => {
      const rest = { ...e };
      delete rest[key];
      return rest;
    });
  };
  const changeChannel = (c: string) => {
    setChannel(c);
    setEdits({});
  };

  const lines = valid.map((r) => {
    const variant = variants.find((v) => v.id === r.vid)!;
    const p = proposal[r.vid];
    const allocation = (p?.allocation ?? []).map((a) => {
      const edited = edits[r.key]?.[a.location_id];
      return { ...a, quantity: edited !== undefined ? Number(edited) : a.quantity, text: edited };
    });
    const sum = allocation.reduce((s, a) => s + (Number.isFinite(a.quantity) ? a.quantity : 0), 0);
    const problems: string[] = [];
    if (!p) problems.push("Checking stock…");
    else {
      if (p.shortfall > 0 && sum !== r.qty) problems.push(`Can't confirm: short by ${p.shortfall} across both Locations.`);
      else if (sum !== r.qty) problems.push(`Allocated ${sum} of ${r.qty}.`);
      for (const a of allocation) {
        if (!Number.isInteger(a.quantity) || a.quantity < 0) problems.push(`${a.location_name}: enter a whole number, 0 or more.`);
        else if (a.quantity > a.available) problems.push(`${a.location_name}: only ${a.available} Available.`);
      }
    }
    return { ...r, variant, p, allocation, problems, lineTotal: variant.price * r.qty };
  });

  const orderTotal = lines.reduce((s, l) => s + l.lineTotal, 0);
  const duplicate = new Set(valid.map((r) => r.vid)).size !== valid.length;
  const incomplete = parsed.some((r) => r.variantId === "" || !(Number.isInteger(r.qty) && r.qty > 0));
  const cannotConfirm =
    lines.length === 0 || incomplete || duplicate || proposalFailed || lines.some((l) => l.problems.length > 0) ||
    name.trim() === "" || (channel === "online" && address.trim() === "");

  const payload = JSON.stringify({
    channel,
    customer_name: name,
    customer_address: channel === "online" ? address : "",
    lines: lines.map((l) => ({
      variant_id: l.vid,
      quantity: l.qty,
      allocation: l.allocation.map((a) => ({ location_id: a.location_id, quantity: a.quantity })),
    })),
  });

  return (
    <form action={action}>
      <input type="hidden" name="payload" value={payload} />
      <Card className="max-w-4xl">
        <CardContent className="flex flex-col gap-4">
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="channel">Channel</Label>
              <select id="channel" className={selectClass} value={channel} onChange={(e) => changeChannel(e.target.value)}>
                {CHANNELS.map((c) => (
                  <option key={c.value} value={c.value}>
                    {c.label}
                  </option>
                ))}
              </select>
            </div>
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="customer">Customer name</Label>
              <Input id="customer" value={name} onChange={(e) => setName(e.target.value)} required />
            </div>
            {channel === "online" && (
              <div className="flex flex-col gap-1.5 sm:col-span-2">
                <Label htmlFor="address">Customer address</Label>
                <Input id="address" value={address} onChange={(e) => setAddress(e.target.value)} required />
              </div>
            )}
          </div>

          <Label>Order lines</Label>
          {parsed.map((row) => {
            const line = lines.find((l) => l.key === row.key);
            return (
              <div key={row.key} className="flex flex-col gap-2 rounded-lg border p-3">
                <div className="flex items-center gap-2">
                  <select
                    value={row.variantId}
                    required
                    aria-label="Variant"
                    className={selectClass}
                    onChange={(e) => updateRow(row.key, { variantId: e.target.value })}
                  >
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
                    type="number"
                    min={1}
                    step={1}
                    required
                    placeholder="Qty"
                    aria-label="Quantity"
                    className="w-24 shrink-0"
                    value={row.quantity}
                    onChange={(e) => updateRow(row.key, { quantity: e.target.value })}
                  />
                  <span className="w-48 shrink-0 text-right text-sm tabular-nums">
                    {line ? `${money.format(line.variant.price)} × ${line.qty} = ${money.format(line.lineTotal)}` : ""}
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
                {line?.p && (
                  <div className="flex flex-wrap items-start gap-4 text-sm">
                    {line.allocation.map((a, i) => (
                      <div key={a.location_id} className="flex items-center gap-2">
                        <Label htmlFor={`alloc-${row.key}-${a.location_id}`} className="font-normal">
                          {a.location_name}
                          {i === 0 && <span className="text-muted-foreground"> (home)</span>}
                        </Label>
                        <Input
                          id={`alloc-${row.key}-${a.location_id}`}
                          type="number"
                          min={0}
                          step={1}
                          className="w-20"
                          value={a.text ?? String(a.quantity)}
                          onChange={(e) => setEdits((ed) => ({ ...ed, [row.key]: { ...ed[row.key], [a.location_id]: e.target.value } }))}
                        />
                        <span className="text-xs text-muted-foreground tabular-nums">of {a.available} Available</span>
                      </div>
                    ))}
                  </div>
                )}
                {line && line.problems.length > 0 && line.p && (
                  <p role="alert" className="text-sm text-destructive">
                    {line.problems.join(" ")}
                  </p>
                )}
              </div>
            );
          })}
          <div>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => {
                setRows([...rows, { key: nextKey, variantId: "", quantity: "" }]);
                setNextKey(nextKey + 1);
              }}
            >
              <Plus /> Add line
            </Button>
          </div>
          {duplicate && (
            <p role="alert" className="text-sm text-destructive">
              The same variant appears on more than one line. Combine them into one line.
            </p>
          )}
          {proposalFailed && (
            <p role="alert" className="text-sm text-destructive">
              Could not load the allocation proposal. Change a quantity to retry.
            </p>
          )}
          <div className="flex justify-end text-base font-semibold tabular-nums">Order total: {money.format(orderTotal)}</div>
          {state.error && (
            <p role="alert" className="text-sm text-destructive">
              {state.error}
            </p>
          )}
        </CardContent>
        <CardFooter>
          <Button type="submit" disabled={pending || cannotConfirm}>
            {pending ? "Confirming…" : "Confirm order"}
          </Button>
        </CardFooter>
      </Card>
    </form>
  );
}
