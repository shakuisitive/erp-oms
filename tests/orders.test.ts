import { beforeAll, beforeEach, describe, expect, it } from "vitest";
import { dispatch, loggedInClient, receive, resetTestProject, serviceClient, variantIds } from "./helpers";

let ids: number[];
let warehouse: number;
let outlet: number;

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

type Alloc = { location_id: number; quantity: number };
type Line = { variant_id: number; quantity: number; allocation: Alloc[] };

const confirm = (db: Awaited<ReturnType<typeof loggedInClient>>, channel: string, lines: Line[], name = "Sam", address: string | null = "1 Main St") =>
  db.rpc("confirm_order", { p_channel: channel, p_customer_name: name, p_customer_address: address, p_lines: lines });

const propose = (db: Awaited<ReturnType<typeof loggedInClient>>, channel: string, lines: { variant_id: number; quantity: number }[]) =>
  db.rpc("propose_allocation", { p_channel: channel, p_lines: lines });

async function overview(variantId: number) {
  const { data, error } = await (await loggedInClient()).from("inventory_overview").select("*").eq("variant_id", variantId).single();
  expect(error).toBeNull();
  return data!;
}

/** 10 in the Warehouse, 4 in the Outlet for ids[0]. */
async function stock(db: Awaited<ReturnType<typeof loggedInClient>>) {
  await receive(db, [{ variant_id: ids[0], quantity: 14 }]);
  const { data: tr } = await dispatch(db, [{ variant_id: ids[0], quantity: 4 }]);
  expect((await db.rpc("receive_stock_transfer", { p_transfer_id: tr })).error).toBeNull();
}

describe("propose allocation", () => {
  it("uses the Home location of each channel", async () => {
    const db = await loggedInClient();
    await stock(db);
    const online = await propose(db, "online", [{ variant_id: ids[0], quantity: 3 }]);
    expect(online.data[0]).toMatchObject({ shortfall: 0 });
    expect(online.data[0].allocation.map((a: { location_code: string; quantity: number; available: number }) => [a.location_code, a.quantity, a.available])).toEqual([
      ["warehouse", 3, 10],
      ["outlet", 0, 4],
    ]);
    const inStore = await propose(db, "in_store", [{ variant_id: ids[0], quantity: 3 }]);
    expect(inStore.data[0].allocation.map((a: { location_code: string; quantity: number }) => [a.location_code, a.quantity])).toEqual([
      ["outlet", 3],
      ["warehouse", 0],
    ]);
  });

  it("splits when the Home location is short and reports a shortfall", async () => {
    const db = await loggedInClient();
    await stock(db);
    const split = await propose(db, "in_store", [{ variant_id: ids[0], quantity: 9 }]);
    expect(split.data[0].shortfall).toBe(0);
    expect(split.data[0].allocation.map((a: { quantity: number }) => a.quantity)).toEqual([4, 5]);
    const short = await propose(db, "in_store", [{ variant_id: ids[0], quantity: 20 }]);
    expect(short.data[0].shortfall).toBe(6);
    expect(short.data[0].allocation.map((a: { quantity: number }) => a.quantity)).toEqual([4, 10]);
  });

  it("subtracts Reserved from Available", async () => {
    const db = await loggedInClient();
    await stock(db);
    await confirm(db, "in_store", [{ variant_id: ids[0], quantity: 3, allocation: [{ location_id: outlet, quantity: 3 }] }]);
    const p = await propose(db, "in_store", [{ variant_id: ids[0], quantity: 2 }]);
    expect(p.data[0].allocation[0]).toMatchObject({ location_code: "outlet", available: 1, quantity: 1 });
  });
});

describe("confirm order", () => {
  it("reserves stock, creates fulfilments per Location and no stock movements", async () => {
    const db = await loggedInClient();
    await stock(db);
    const before = await serviceClient().from("stock_movements").select("id", { count: "exact", head: true });
    const { data: id, error } = await confirm(db, "in_store", [
      { variant_id: ids[0], quantity: 7, allocation: [{ location_id: outlet, quantity: 4 }, { location_id: warehouse, quantity: 3 }] },
    ]);
    expect(error).toBeNull();
    expect(await overview(ids[0])).toMatchObject({
      outlet_on_hand: 4, outlet_reserved: 4, outlet_available: 0,
      warehouse_on_hand: 10, warehouse_reserved: 3, warehouse_available: 7,
    });
    const after = await serviceClient().from("stock_movements").select("id", { count: "exact", head: true });
    expect(after.count).toBe(before.count);

    const o = await db.from("order_summary").select("*").eq("id", id).single();
    expect(o.data).toMatchObject({ number: "ORD-0001", channel: "in_store", status: "confirmed" });
    const f = await db.from("fulfilments").select("location_id, status").eq("order_id", id);
    expect(f.data!.map((x) => x.status)).toEqual(["pending", "pending"]);
    expect(f.data).toHaveLength(2);
  });

  it("uses one fulfilment when one Location supplies everything", async () => {
    const db = await loggedInClient();
    await stock(db);
    const { data: id } = await confirm(db, "online", [{ variant_id: ids[0], quantity: 2, allocation: [{ location_id: warehouse, quantity: 2 }, { location_id: outlet, quantity: 0 }] }]);
    const f = await db.from("fulfilments").select("id").eq("order_id", id);
    expect(f.data).toHaveLength(1);
  });

  it("copies the unit price, and a later price change does not alter it", async () => {
    const db = await loggedInClient();
    await stock(db);
    const svc = serviceClient();
    const price = (await svc.from("variants").select("price").eq("id", ids[0]).single()).data!.price;
    const { data: id } = await confirm(db, "online", [{ variant_id: ids[0], quantity: 2, allocation: [{ location_id: warehouse, quantity: 2 }] }]);
    await svc.from("variants").update({ price: Number(price) + 5 }).eq("id", ids[0]);
    try {
      const line = await db.from("order_lines").select("unit_price").eq("order_id", id).single();
      expect(Number(line.data!.unit_price)).toBe(Number(price));
      const o = await db.from("order_summary").select("total").eq("id", id).single();
      expect(Number(o.data!.total)).toBeCloseTo(Number(price) * 2, 2);
    } finally {
      await svc.from("variants").update({ price }).eq("id", ids[0]);
    }
  });

  it.each([
    ["an allocation that does not add up", "online", "1 Main St", { quantity: 5, alloc: [{ l: "w", q: 3 }] }, /does not add up/i],
    ["too little Available at a Location", "online", "1 Main St", { quantity: 11, alloc: [{ l: "w", q: 11 }] }, /not enough available/i],
    ["a total shortfall", "online", "1 Main St", { quantity: 20, alloc: [{ l: "w", q: 10 }, { l: "o", q: 10 }] }, /not enough available/i],
    ["Online without an address", "online", "  ", { quantity: 1, alloc: [{ l: "w", q: 1 }] }, /customer address/i],
  ])("rejects %s and writes nothing", async (_n, channel, address, spec, message) => {
    const db = await loggedInClient();
    await stock(db);
    const alloc = spec.alloc.map((a) => ({ location_id: a.l === "w" ? warehouse : outlet, quantity: a.q }));
    const { error } = await confirm(db, channel, [{ variant_id: ids[0], quantity: spec.quantity, allocation: alloc }], "Sam", address);
    expect(error?.message).toMatch(message);
    const orders = await serviceClient().from("orders").select("id", { count: "exact", head: true });
    expect(orders.count).toBe(0);
  });

  it("rejects archived variants", async () => {
    const db = await loggedInClient();
    await stock(db);
    const svc = serviceClient();
    await svc.from("variants").update({ archived_at: new Date().toISOString() }).eq("id", ids[0]);
    try {
      const { error } = await confirm(db, "online", [{ variant_id: ids[0], quantity: 1, allocation: [{ location_id: warehouse, quantity: 1 }] }]);
      expect(error?.message).toMatch(/archived/i);
    } finally {
      await svc.from("variants").update({ archived_at: null }).eq("id", ids[0]);
    }
  });

  it("rejects a blank customer name, no lines and duplicate variants", async () => {
    const db = await loggedInClient();
    await stock(db);
    const line = { variant_id: ids[0], quantity: 1, allocation: [{ location_id: warehouse, quantity: 1 }] };
    expect((await confirm(db, "online", [line], " ")).error?.message).toMatch(/customer name/i);
    expect((await confirm(db, "online", [])).error?.message).toMatch(/at least one line/i);
    expect((await confirm(db, "online", [line, line])).error?.message).toMatch(/more than one line/i);
  });

  it("lets exactly one of two parallel confirms take the last unit", async () => {
    const db = await loggedInClient();
    await receive(db, [{ variant_id: ids[0], quantity: 1 }]);
    const line: Line = { variant_id: ids[0], quantity: 1, allocation: [{ location_id: warehouse, quantity: 1 }] };
    const [a, b] = await Promise.all([confirm(db, "online", [line]), confirm(await loggedInClient(), "online", [line])]);
    expect([a.error, b.error].filter((e) => e === null)).toHaveLength(1);
    expect([a.error, b.error].find((e) => e)?.message).toMatch(/not enough available/i);
    const o = await serviceClient().from("orders").select("id", { count: "exact", head: true });
    expect(o.count).toBe(1);
    expect(await overview(ids[0])).toMatchObject({ warehouse_reserved: 1, warehouse_available: 0 });
  });
});

describe("dispatch respects Reserved", () => {
  it("rejects dispatching more than on hand minus Reserved", async () => {
    const db = await loggedInClient();
    await receive(db, [{ variant_id: ids[0], quantity: 10 }]);
    expect((await confirm(db, "online", [{ variant_id: ids[0], quantity: 7, allocation: [{ location_id: warehouse, quantity: 7 }] }])).error).toBeNull();
    const tooMany = await dispatch(db, [{ variant_id: ids[0], quantity: 4 }]);
    expect(tooMany.error?.message).toMatch(/not enough available.*3 available/i);
    expect((await dispatch(db, [{ variant_id: ids[0], quantity: 3 }])).error).toBeNull();
    expect(await overview(ids[0])).toMatchObject({ warehouse_on_hand: 7, warehouse_reserved: 7, warehouse_available: 0 });
  });
});

describe("reset_data", () => {
  it("clears orders and restarts the order number", async () => {
    const db = await loggedInClient();
    await receive(db, [{ variant_id: ids[0], quantity: 5 }]);
    await confirm(db, "online", [{ variant_id: ids[0], quantity: 1, allocation: [{ location_id: warehouse, quantity: 1 }] }]);
    expect((await serviceClient().rpc("reset_data", { p_include_catalogue: false })).error).toBeNull();
    await receive(db, [{ variant_id: ids[0], quantity: 5 }]);
    const { data: id } = await confirm(db, "online", [{ variant_id: ids[0], quantity: 1, allocation: [{ location_id: warehouse, quantity: 1 }] }]);
    expect((await db.from("orders").select("number").eq("id", id).single()).data!.number).toBe("ORD-0001");
  });
});
