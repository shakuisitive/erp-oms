import { afterAll, afterEach, beforeAll, describe, expect, it } from "vitest";
import { loggedInClient, resetTestProject, serviceClient } from "./helpers";

const P = (n: number) => `gid://shopify/Product/9${n}`;
const V = (n: number) => `gid://shopify/ProductVariant/9${n}`;
const variant = (n: number, title = `V${n}`, price = 10, sku: string | null = `SKU-${n}`) => ({ shopify_id: V(n), title, sku, price });
const product = (n: number, variants: ReturnType<typeof variant>[], title = `P${n}`) => ({ shopify_id: P(n), title, variants });

async function sync(currency: string, products: ReturnType<typeof product>[]) {
  const db = await loggedInClient();
  const { data, error } = await db.rpc("sync_catalogue", { p_currency: currency, p_products: products });
  return { data: data as { created: number; updated: number; archived: number } | null, error };
}

async function shopifyVariant(n: number) {
  const { data } = await serviceClient().from("variants").select("*").eq("shopify_id", V(n)).maybeSingle();
  return data;
}

let seedIds: number[];

beforeAll(async () => {
  await resetTestProject();
  const { data } = await serviceClient().from("variants").select("id").is("shopify_id", null);
  seedIds = data!.map((v) => v.id);
});

async function cleanUp() {
  const svc = serviceClient();
  await svc.from("variants").delete().like("shopify_id", "gid://shopify/ProductVariant/9%");
  await svc.from("products").delete().like("shopify_id", "gid://shopify/Product/9%");
  await svc.from("shop_settings").update({ currency_code: "USD" }).eq("id", true);
}
afterEach(cleanUp);
afterAll(cleanUp);

describe("sync_catalogue", () => {
  it("creates products and variants, stores the currency, and counts them", async () => {
    const { data, error } = await sync("eur", [product(1, [variant(1), variant(2, "Big", 12.5, null)]), product(2, [variant(3)])]);
    expect(error).toBeNull();
    expect(data).toEqual({ created: 3, updated: 0, archived: 0 });
    const v = await shopifyVariant(2);
    expect(v).toMatchObject({ title: "Big", sku: null, archived_at: null });
    expect(Number(v!.price)).toBe(12.5);
    const { data: s } = await serviceClient().from("shop_settings").select("currency_code").single();
    expect(s!.currency_code).toBe("EUR");
  });

  it("updates title, SKU and price by Shopify ID without creating duplicates", async () => {
    await sync("USD", [product(1, [variant(1)])]);
    const before = await shopifyVariant(1);
    const { data } = await sync("USD", [product(1, [variant(1, "Renamed", 15.99, "NEW-SKU")], "P1 renamed")]);
    expect(data).toEqual({ created: 0, updated: 1, archived: 0 });
    const after = await shopifyVariant(1);
    expect(after).toMatchObject({ id: before!.id, title: "Renamed", sku: "NEW-SKU" });
    expect(Number(after!.price)).toBe(15.99);
    const { data: p } = await serviceClient().from("products").select("title").eq("shopify_id", P(1)).single();
    expect(p!.title).toBe("P1 renamed");
  });

  it("is idempotent: a second identical sync changes nothing", async () => {
    const list = [product(1, [variant(1), variant(2)])];
    await sync("USD", list);
    expect((await sync("USD", list)).data).toEqual({ created: 0, updated: 0, archived: 0 });
  });

  it("archives Shopify variants that disappeared, and un-archives them when they return", async () => {
    await sync("USD", [product(1, [variant(1), variant(2)])]);
    const gone = await sync("USD", [product(1, [variant(1)])]);
    expect(gone.data).toEqual({ created: 0, updated: 0, archived: 1 });
    expect((await shopifyVariant(2))!.archived_at).not.toBeNull();
    expect((await shopifyVariant(1))!.archived_at).toBeNull();

    // Archiving is not repeated on the next sync.
    expect((await sync("USD", [product(1, [variant(1)])])).data!.archived).toBe(0);

    const back = await sync("USD", [product(1, [variant(1), variant(2)])]);
    expect(back.data).toEqual({ created: 0, updated: 1, archived: 0 });
    expect((await shopifyVariant(2))!.archived_at).toBeNull();
  });

  it("archives variants of a product that is gone entirely", async () => {
    await sync("USD", [product(1, [variant(1)]), product(2, [variant(2)])]);
    expect((await sync("USD", [product(1, [variant(1)])])).data!.archived).toBe(1);
    expect((await shopifyVariant(2))!.archived_at).not.toBeNull();
  });

  it("never touches seed variants, even on an empty sync", async () => {
    await sync("USD", [product(1, [variant(1)])]);
    const { data } = await sync("USD", []);
    expect(data).toEqual({ created: 0, updated: 0, archived: 1 });
    const { data: seeds } = await serviceClient().from("variants").select("id, archived_at").in("id", seedIds);
    expect(seeds).toHaveLength(seedIds.length);
    expect(seeds!.every((s) => s.archived_at === null)).toBe(true);
  });

  it("keeps the variant id when it moves between products", async () => {
    await sync("USD", [product(1, [variant(1)]), product(2, [])]);
    const before = await shopifyVariant(1);
    await sync("USD", [product(1, []), product(2, [variant(1)])]);
    const after = await shopifyVariant(1);
    expect(after!.id).toBe(before!.id);
    expect(after!.product_id).not.toBe(before!.product_id);
  });

  it("rejects a bad currency and leaves the catalogue untouched", async () => {
    const { error } = await sync("DOLLARS", [product(1, [variant(1)])]);
    expect(error?.message).toMatch(/3-letter/);
    expect(await shopifyVariant(1)).toBeNull();
  });

  it("is not callable without a session", async () => {
    const { anonClient } = await import("./helpers");
    const { error } = await anonClient().rpc("sync_catalogue", { p_currency: "USD", p_products: [] });
    expect(error).not.toBeNull();
  });
});
