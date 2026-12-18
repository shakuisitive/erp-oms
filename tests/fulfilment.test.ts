import { beforeAll, beforeEach, describe, expect, it } from "vitest";
import { dispatch, loggedInClient, receive, resetTestProject, serviceClient, variantIds } from "./helpers";

let ids: number[];
let warehouse: number;
let outlet: number;
type Db = Awaited<ReturnType<typeof loggedInClient>>;

beforeAll(async () => {
  await resetTestProject();
  ids = await variantIds();
  const { data } = await serviceClient().from("locations").select("id, code");
  warehouse = data!.find((l) => l.code === "warehouse")!.id;
  outlet = data!.find((l) => l.code === "outlet")!.id;
});

beforeEach(async () => {
  const { error } = await serviceClient().rpc("reset_data", { p_include_catalogue: false });
  expect(error).toBeNull();
});

/** 10 in the Warehouse, 4 in the Outlet for ids[0]. */
async function stock(db: Db) {
  await receive(db, [{ variant_id: ids[0], quantity: 14 }]);
  const { data: tr } = await dispatch(db, [{ variant_id: ids[0], quantity: 4 }]);
  expect((await db.rpc("receive_stock_transfer", { p_transfer_id: tr })).error).toBeNull();
}

/** Order of 7 split Outlet 4 / Warehouse 3. Returns the order id and its fulfilment ids by location. */
async function splitOrder(db: Db) {
  const { data: id, error } = await db.rpc("confirm_order", {
    p_channel: "in_store", p_customer_name: "Sam", p_customer_address: null,
    p_lines: [{ variant_id: ids[0], quantity: 7, allocation: [{ location_id: outlet, quantity: 4 }, { location_id: warehouse, quantity: 3 }] }],
  });
  expect(error).toBeNull();
  const f = await db.from("fulfilments").select("id, location_id").eq("order_id", id);
  return {
    id: id as number,
    outlet: f.data!.find((x) => x.location_id === outlet)!.id as number,
    warehouse: f.data!.find((x) => x.location_id === warehouse)!.id as number,
  };
}

const status = async (db: Db, id: number) => (await db.from("order_summary").select("status").eq("id", id).single()).data!.status;
const fulfil = (db: Db, id: number) => db.rpc("fulfil_fulfilment", { p_fulfilment_id: id });
const cancel = (db: Db, id: number) => db.rpc("cancel_order", { p_order_id: id });

async function overview(db: Db) {
  const { data, error } = await db.from("inventory_overview").select("*").eq("variant_id", ids[0]).single();
  expect(error).toBeNull();
  return data!;
}

describe("fulfil", () => {
  it("lowers the Stock level and releases Reserved at that Location only", async () => {
    const db = await loggedInClient();
    await stock(db);
    const o = await splitOrder(db);
    expect((await fulfil(db, o.outlet)).error).toBeNull();
    expect(await overview(db)).toMatchObject({
      outlet_on_hand: 0, outlet_reserved: 0, outlet_available: 0,
      warehouse_on_hand: 10, warehouse_reserved: 3, warehouse_available: 7,
    });
    const f = await db.from("fulfilments").select("status, fulfilled_at").eq("id", o.outlet).single();
    expect(f.data!.status).toBe("fulfilled");
    expect(f.data!.fulfilled_at).not.toBeNull();
  });

  it("goes Confirmed → Partially fulfilled → Fulfilled across a split order", async () => {
    const db = await loggedInClient();
    await stock(db);
    const o = await splitOrder(db);
    expect(await status(db, o.id)).toBe("confirmed");
    await fulfil(db, o.outlet);
    expect(await status(db, o.id)).toBe("partially_fulfilled");
    await fulfil(db, o.warehouse);
    expect(await status(db, o.id)).toBe("fulfilled");
  });

  it("rejects a second fulfil without a second movement", async () => {
    const db = await loggedInClient();
    await stock(db);
    const o = await splitOrder(db);
    await fulfil(db, o.outlet);
    const again = await fulfil(db, o.outlet);
    expect(again.error?.message).toMatch(/only a pending/i);
    expect((await overview(db)).outlet_on_hand).toBe(0);
  });

  it("rejects fulfilling a cancelled fulfilment", async () => {
    const db = await loggedInClient();
    await stock(db);
    const o = await splitOrder(db);
    await cancel(db, o.id);
    expect((await fulfil(db, o.warehouse)).error?.message).toMatch(/only a pending/i);
  });

  it("lets exactly one of two parallel fulfils win", async () => {
    const db = await loggedInClient();
    await stock(db);
    const o = await splitOrder(db);
    // Same session, concurrent requests: the row lock is what serialises them.
    const [a, b] = await Promise.all([fulfil(db, o.outlet), fulfil(db, o.outlet)]);
    expect([a.error, b.error].filter((e) => e === null)).toHaveLength(1);
    expect((await overview(db)).outlet_on_hand).toBe(0);
  });

  it("rejects an unknown fulfilment", async () => {
    expect((await fulfil(await loggedInClient(), 999999)).error?.message).toMatch(/does not exist/i);
  });

  it("links the movements to the ORD- document in the history", async () => {
    const db = await loggedInClient();
    await stock(db);
    const o = await splitOrder(db);
    await fulfil(db, o.outlet);
    const h = await db.from("stock_movement_history").select("*").eq("variant_id", ids[0]).eq("movement_type", "fulfilment");
    expect(h.data).toHaveLength(1);
    expect(h.data![0]).toMatchObject({ quantity: -4, location_code: "outlet", document_type: "order", document_id: o.id, document_number: "ORD-0001" });
  });

  it("keeps the ledger adding up", async () => {
    const db = await loggedInClient();
    await stock(db);
    const o = await splitOrder(db);
    await fulfil(db, o.outlet);
    await fulfil(db, o.warehouse);
    const { data } = await serviceClient().from("stock_movements").select("quantity, movement_type").eq("variant_id", ids[0]);
    const sum = (t?: string) => data!.filter((m) => !t || m.movement_type === t).reduce((s, m) => s + m.quantity, 0);
    expect(sum("goods_receipt")).toBe(14);
    expect(sum("fulfilment")).toBe(-7);
    expect(sum()).toBe(14 - 4 + 4 - 7); // receipts, dispatch, receive, fulfilments
    const levels = await overview(db);
    expect(levels.warehouse_on_hand + levels.outlet_on_hand + levels.in_transit).toBe(7);
  });

  it("keeps the ledger append-only for the service role", async () => {
    const db = await loggedInClient();
    await stock(db);
    const o = await splitOrder(db);
    await fulfil(db, o.outlet);
    const svc = serviceClient();
    expect((await svc.from("stock_movements").update({ quantity: 0 }).eq("movement_type", "fulfilment")).error).not.toBeNull();
    expect((await svc.from("stock_movements").delete().eq("movement_type", "fulfilment")).error).not.toBeNull();
  });
});

describe("cancel order", () => {
  it("frees Reserved while Confirmed and moves no stock", async () => {
    const db = await loggedInClient();
    await stock(db);
    const o = await splitOrder(db);
    expect((await cancel(db, o.id)).error).toBeNull();
    expect(await status(db, o.id)).toBe("cancelled");
    expect(await overview(db)).toMatchObject({
      outlet_on_hand: 4, outlet_reserved: 0, outlet_available: 4,
      warehouse_on_hand: 10, warehouse_reserved: 0, warehouse_available: 10,
    });
  });

  it("is rejected after any fulfilment, leaving everything unchanged", async () => {
    const db = await loggedInClient();
    await stock(db);
    const o = await splitOrder(db);
    await fulfil(db, o.outlet);
    expect((await cancel(db, o.id)).error?.message).toMatch(/can no longer be cancelled/i);
    expect(await status(db, o.id)).toBe("partially_fulfilled");
    expect((await overview(db)).warehouse_reserved).toBe(3);
  });

  it("is rejected twice and for unknown orders", async () => {
    const db = await loggedInClient();
    await stock(db);
    const o = await splitOrder(db);
    await cancel(db, o.id);
    expect((await cancel(db, o.id)).error?.message).toMatch(/can no longer be cancelled/i);
    expect((await cancel(db, 999999)).error?.message).toMatch(/does not exist/i);
  });

  it("serialises against a parallel fulfil", async () => {
    const db = await loggedInClient();
    await stock(db);
    const o = await splitOrder(db);
    const [c, f] = await Promise.all([cancel(db, o.id), fulfil(db, o.outlet)]);
    expect([c.error, f.error].filter((e) => e === null)).toHaveLength(1);
    const s = await status(db, o.id);
    expect(s).toBe(c.error === null ? "cancelled" : "partially_fulfilled");
  });

  it("frees stock for dispatch afterwards", async () => {
    const db = await loggedInClient();
    await receive(db, [{ variant_id: ids[0], quantity: 5 }]);
    const { data: id } = await db.rpc("confirm_order", {
      p_channel: "online", p_customer_name: "Sam", p_customer_address: "1 Main St",
      p_lines: [{ variant_id: ids[0], quantity: 5, allocation: [{ location_id: warehouse, quantity: 5 }] }],
    });
    expect((await dispatch(db, [{ variant_id: ids[0], quantity: 1 }])).error).not.toBeNull();
    await cancel(db, id);
    expect((await dispatch(db, [{ variant_id: ids[0], quantity: 5 }])).error).toBeNull();
  });
});
