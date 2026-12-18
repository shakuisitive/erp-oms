import { beforeAll, beforeEach, describe, expect, it } from "vitest";
import { loggedInClient, receive, resetTestProject, serviceClient, variantIds } from "./helpers";

let ids: number[];

beforeAll(async () => {
  await resetTestProject();
  ids = await variantIds();
});

// Each test starts with no documents or movements.
beforeEach(async () => {
  const { error } = await serviceClient().rpc("reset_data", { p_include_catalogue: false });
  expect(error).toBeNull();
});

async function levels(variantId: number) {
  const { data, error } = await serviceClient()
    .from("stock_levels")
    .select("quantity, locations(code)")
    .eq("variant_id", variantId);
  expect(error).toBeNull();
  return Object.fromEntries(data!.map((r) => [(r.locations as unknown as { code: string }).code, r.quantity]));
}

describe("create goods receipt", () => {
  it("raises stock at the Warehouse only", async () => {
    const db = await loggedInClient();
    const { error } = await receive(db, [
      { variant_id: ids[0], quantity: 10 },
      { variant_id: ids[1], quantity: 4 },
    ]);
    expect(error).toBeNull();
    expect(await levels(ids[0])).toEqual({ warehouse: 10 });
    expect(await levels(ids[1])).toEqual({ warehouse: 4 });

    const overview = await db.from("inventory_overview").select("*").eq("variant_id", ids[0]).single();
    expect(overview.data).toMatchObject({
      warehouse_on_hand: 10,
      warehouse_reserved: 0,
      warehouse_available: 10,
      in_transit: 0,
      outlet_on_hand: 0,
      outlet_available: 0,
    });
  });

  it.each([
    ["no lines", [], /at least one line/i],
    ["zero quantity", [{ variant_id: 0, quantity: 0 }], /greater than 0/i],
    ["negative quantity", [{ variant_id: 0, quantity: -3 }], /greater than 0/i],
    ["fractional quantity", [{ variant_id: 0, quantity: 1.5 }], /whole number/i],
    ["duplicate variants", [{ variant_id: 0, quantity: 1 }, { variant_id: 0, quantity: 2 }], /more than one line/i],
    ["unknown variant", [{ variant_id: 999999999, quantity: 1 }], /does not exist/i],
  ])("rejects %s and writes nothing", async (_name, lines, message) => {
    const db = await loggedInClient();
    const real = lines.map((l) => ({ ...l, variant_id: l.variant_id === 0 ? ids[0] : l.variant_id }));
    const { error } = await receive(db, real);
    expect(error?.message).toMatch(message);
    const gr = await serviceClient().from("goods_receipts").select("id", { count: "exact", head: true });
    const mv = await serviceClient().from("stock_movements").select("id", { count: "exact", head: true });
    expect([gr.count, mv.count]).toEqual([0, 0]);
  });

  it("rejects a blank supplier", async () => {
    const db = await loggedInClient();
    const { error } = await receive(db, [{ variant_id: ids[0], quantity: 1 }], "   ");
    expect(error?.message).toMatch(/supplier is required/i);
  });

  it("rejects an archived variant, and a bad line leaves the good ones unrecorded", async () => {
    const svc = serviceClient();
    const archivedId = ids[ids.length - 1];
    await svc.from("variants").update({ archived_at: new Date().toISOString() }).eq("id", archivedId);
    try {
      const db = await loggedInClient();
      const { error } = await receive(db, [
        { variant_id: ids[0], quantity: 2 },
        { variant_id: archivedId, quantity: 1 },
      ]);
      expect(error?.message).toMatch(/archived/i);
      expect(await levels(ids[0])).toEqual({});
    } finally {
      await svc.from("variants").update({ archived_at: null }).eq("id", archivedId);
    }
  });

  it("numbers documents sequentially as GR-0001, GR-0002…", async () => {
    const db = await loggedInClient();
    for (let i = 0; i < 3; i++) expect((await receive(db, [{ variant_id: ids[0], quantity: 1 }])).error).toBeNull();
    const { data } = await db.from("goods_receipts").select("number").order("id");
    expect(data!.map((r) => r.number)).toEqual(["GR-0001", "GR-0002", "GR-0003"]);
  });

  it("restarts numbering after a reset", async () => {
    const db = await loggedInClient();
    await receive(db, [{ variant_id: ids[0], quantity: 1 }]);
    await serviceClient().rpc("reset_data", { p_include_catalogue: false });
    await receive(db, [{ variant_id: ids[0], quantity: 1 }]);
    const { data } = await db.from("goods_receipts").select("number");
    expect(data).toEqual([{ number: "GR-0001" }]);
  });
});

describe("stock levels", () => {
  it("equal the sum of movement history", async () => {
    const db = await loggedInClient();
    await receive(db, [{ variant_id: ids[0], quantity: 7 }]);
    await receive(db, [{ variant_id: ids[0], quantity: 5 }, { variant_id: ids[1], quantity: 2 }]);

    const history = await db.from("stock_movement_history").select("*").eq("variant_id", ids[0]).order("id");
    expect(history.data!.map((m) => [m.quantity, m.location_code, m.document_type, m.document_number])).toEqual([
      [7, "warehouse", "goods_receipt", "GR-0001"],
      [5, "warehouse", "goods_receipt", "GR-0002"],
    ]);
    const sum = history.data!.reduce((s, m) => s + m.quantity, 0);
    expect((await levels(ids[0])).warehouse).toBe(sum);
    expect(sum).toBe(12);
  });
});

describe("ledger access", () => {
  it("denies direct writes from a logged-in client", async () => {
    const db = await loggedInClient();
    const wh = (await serviceClient().from("locations").select("id").eq("code", "warehouse").single()).data!.id;
    await receive(db, [{ variant_id: ids[0], quantity: 3 }]);
    const lineId = (await serviceClient().from("goods_receipt_lines").select("id").limit(1).single()).data!.id;

    const attempts = [
      await db.from("stock_movements").insert({ variant_id: ids[0], location_id: wh, quantity: 100, movement_type: "goods_receipt", goods_receipt_line_id: lineId }),
      await db.from("stock_movements").update({ quantity: 999 }).neq("id", 0),
      await db.from("stock_movements").delete().neq("id", 0),
      await db.from("goods_receipts").insert({ number: "GR-9999", supplier: "x", received_on: "2026-12-01" }),
      await db.from("goods_receipt_lines").insert({ goods_receipt_id: 1, variant_id: ids[0], quantity: 1 }),
      await db.from("goods_receipts").delete().neq("id", 0),
    ];
    // 42501 = insufficient_privilege: denied by missing grants, not by a constraint or RLS filtering.
    for (const r of attempts) expect(r.error?.code).toBe("42501");
    expect((await levels(ids[0])).warehouse).toBe(3);
  });

  it("denies the reset function to logged-in clients", async () => {
    const db = await loggedInClient();
    expect((await db.rpc("reset_data", { p_include_catalogue: true })).error).not.toBeNull();
  });

  it("rejects a movement with no source line, even from the service role", async () => {
    const svc = serviceClient();
    const wh = (await svc.from("locations").select("id").eq("code", "warehouse").single()).data!.id;
    const { error } = await svc
      .from("stock_movements")
      .insert({ variant_id: ids[0], location_id: wh, quantity: 1, movement_type: "goods_receipt" });
    expect(error).not.toBeNull();
  });
});

describe("ledger is append-only even for the service role", () => {
  it("denies update and delete, but reset_data still clears the ledger", async () => {
    const svc = serviceClient();
    expect((await receive(await loggedInClient(), [{ variant_id: ids[0], quantity: 2 }])).error).toBeNull();

    const attempts = [
      await svc.from("stock_movements").update({ quantity: 999 }).neq("id", 0),
      await svc.from("stock_movements").delete().neq("id", 0),
    ];
    for (const r of attempts) expect(r.error?.code).toBe("42501");
    expect((await levels(ids[0])).warehouse).toBe(2);

    expect((await svc.rpc("reset_data", { p_include_catalogue: false })).error).toBeNull();
    const mv = await svc.from("stock_movements").select("id", { count: "exact", head: true });
    expect(mv.count).toBe(0);
  });
});
