import { beforeAll, beforeEach, describe, expect, it } from "vitest";
import { dispatch, loggedInClient, receive, resetTestProject, serviceClient, variantIds } from "./helpers";

let ids: number[];

beforeAll(async () => {
  await resetTestProject();
  ids = await variantIds();
});

beforeEach(async () => {
  const { error } = await serviceClient().rpc("reset_data", { p_include_catalogue: false });
  expect(error).toBeNull();
});

async function overview(variantId: number) {
  const { data, error } = await (await loggedInClient())
    .from("inventory_overview")
    .select("*")
    .eq("variant_id", variantId)
    .single();
  expect(error).toBeNull();
  return data!;
}

describe("dispatch stock transfer", () => {
  it("lowers Warehouse stock and raises In transit", async () => {
    const db = await loggedInClient();
    await receive(db, [{ variant_id: ids[0], quantity: 10 }]);
    const { data: id, error } = await dispatch(db, [{ variant_id: ids[0], quantity: 4 }]);
    expect(error).toBeNull();

    expect(await overview(ids[0])).toMatchObject({ warehouse_on_hand: 6, warehouse_available: 6, in_transit: 4, outlet_on_hand: 0 });
    const t = await db.from("stock_transfers").select("number, status, dispatched_at, received_at").eq("id", id).single();
    expect(t.data).toMatchObject({ number: "TR-0001", status: "dispatched", received_at: null });
    expect(t.data!.dispatched_at).toBeTruthy();
  });

  it("rejects a dispatch above Available and writes nothing", async () => {
    const db = await loggedInClient();
    await receive(db, [{ variant_id: ids[0], quantity: 3 }, { variant_id: ids[1], quantity: 5 }]);
    const { error } = await dispatch(db, [
      { variant_id: ids[1], quantity: 2 },
      { variant_id: ids[0], quantity: 4 },
    ]);
    expect(error?.message).toMatch(/not enough available/i);
    const svc = serviceClient();
    const tr = await svc.from("stock_transfers").select("id", { count: "exact", head: true });
    const mv = await svc.from("stock_movements").select("id", { count: "exact", head: true });
    expect([tr.count, mv.count]).toEqual([0, 2]);
  });

  it.each([
    ["no lines", [], /at least one line/i],
    ["zero quantity", [{ variant_id: 0, quantity: 0 }], /greater than 0/i],
    ["negative quantity", [{ variant_id: 0, quantity: -1 }], /greater than 0/i],
    ["fractional quantity", [{ variant_id: 0, quantity: 1.5 }], /whole number/i],
    ["duplicate variants", [{ variant_id: 0, quantity: 1 }, { variant_id: 0, quantity: 1 }], /more than one line/i],
    ["unknown variant", [{ variant_id: 999999999, quantity: 1 }], /does not exist/i],
  ])("rejects %s", async (_n, lines, message) => {
    const db = await loggedInClient();
    await receive(db, [{ variant_id: ids[0], quantity: 10 }]);
    const real = lines.map((l) => ({ ...l, variant_id: l.variant_id === 0 ? ids[0] : l.variant_id }));
    const { error } = await dispatch(db, real);
    expect(error?.message).toMatch(message);
  });

  it("rejects an archived variant", async () => {
    const svc = serviceClient();
    const archivedId = ids[ids.length - 1];
    const db = await loggedInClient();
    await receive(db, [{ variant_id: archivedId, quantity: 5 }]);
    await svc.from("variants").update({ archived_at: new Date().toISOString() }).eq("id", archivedId);
    try {
      const { error } = await dispatch(db, [{ variant_id: archivedId, quantity: 1 }]);
      expect(error?.message).toMatch(/archived/i);
    } finally {
      await svc.from("variants").update({ archived_at: null }).eq("id", archivedId);
    }
  });

  it("cannot be overdrawn by a second dispatch while stock is In transit", async () => {
    const db = await loggedInClient();
    await receive(db, [{ variant_id: ids[0], quantity: 5 }]);
    expect((await dispatch(db, [{ variant_id: ids[0], quantity: 5 }])).error).toBeNull();
    expect((await dispatch(db, [{ variant_id: ids[0], quantity: 1 }])).error?.message).toMatch(/not enough available/i);
  });

  it("serialises concurrent dispatches: only one of two can take the last units", async () => {
    const db = await loggedInClient();
    await receive(db, [{ variant_id: ids[0], quantity: 5 }]);
    const results = await Promise.all([
      dispatch(await loggedInClient(), [{ variant_id: ids[0], quantity: 5 }]),
      dispatch(await loggedInClient(), [{ variant_id: ids[0], quantity: 5 }]),
    ]);
    expect(results.filter((r) => r.error === null)).toHaveLength(1);
    expect(results.filter((r) => r.error)[0].error!.message).toMatch(/not enough available/i);
    expect((await overview(ids[0])).warehouse_on_hand).toBe(0);
  });
});

describe("receive stock transfer", () => {
  it("moves the stock to the Outlet and clears In transit", async () => {
    const db = await loggedInClient();
    await receive(db, [{ variant_id: ids[0], quantity: 10 }]);
    const { data: id } = await dispatch(db, [{ variant_id: ids[0], quantity: 4 }]);
    const { error } = await db.rpc("receive_stock_transfer", { p_transfer_id: id });
    expect(error).toBeNull();

    expect(await overview(ids[0])).toMatchObject({ warehouse_on_hand: 6, in_transit: 0, outlet_on_hand: 4, outlet_available: 4 });
    const t = await db.from("stock_transfers").select("status, received_at").eq("id", id).single();
    expect(t.data!.status).toBe("received");
    expect(t.data!.received_at).toBeTruthy();
  });

  it("rejects a double Receive and adds no movements", async () => {
    const db = await loggedInClient();
    await receive(db, [{ variant_id: ids[0], quantity: 10 }]);
    const { data: id } = await dispatch(db, [{ variant_id: ids[0], quantity: 4 }]);
    await db.rpc("receive_stock_transfer", { p_transfer_id: id });
    const second = await db.rpc("receive_stock_transfer", { p_transfer_id: id });
    expect(second.error?.message).toMatch(/already been received/i);
    expect((await overview(ids[0])).outlet_on_hand).toBe(4);
  });

  it("rejects an unknown transfer", async () => {
    const db = await loggedInClient();
    expect((await db.rpc("receive_stock_transfer", { p_transfer_id: 999999 })).error?.message).toMatch(/does not exist/i);
  });
});

describe("ledger", () => {
  it("still adds up, and history links to TR- documents", async () => {
    const db = await loggedInClient();
    await receive(db, [{ variant_id: ids[0], quantity: 10 }]);
    const { data: id } = await dispatch(db, [{ variant_id: ids[0], quantity: 4 }]);
    await db.rpc("receive_stock_transfer", { p_transfer_id: id });
    await dispatch(db, [{ variant_id: ids[0], quantity: 2 }]);

    const h = await db.from("stock_movement_history").select("*").eq("variant_id", ids[0]).order("id");
    expect(h.data!.map((m) => [m.quantity, m.location_code, m.document_type, m.document_number])).toEqual([
      [10, "warehouse", "goods_receipt", "GR-0001"],
      [-4, "warehouse", "stock_transfer", "TR-0001"],
      [4, "outlet", "stock_transfer", "TR-0001"],
      [-2, "warehouse", "stock_transfer", "TR-0002"],
    ]);
    // Stock levels at both Locations + In transit = everything ever received.
    const o = await overview(ids[0]);
    expect(o.warehouse_on_hand + o.outlet_on_hand + o.in_transit).toBe(10);
    expect(o).toMatchObject({ warehouse_on_hand: 4, outlet_on_hand: 4, in_transit: 2 });
  });

  it("denies direct writes to transfers from a logged-in client", async () => {
    const db = await loggedInClient();
    const attempts = [
      await db.from("stock_transfers").insert({ number: "TR-9999" }),
      await db.from("stock_transfer_lines").insert({ stock_transfer_id: 1, variant_id: ids[0], quantity: 1 }),
      await db.from("stock_transfers").update({ status: "received" }).neq("id", 0),
      await db.from("stock_transfers").delete().neq("id", 0),
    ];
    for (const r of attempts) expect(r.error?.code).toBe("42501");
  });
});
