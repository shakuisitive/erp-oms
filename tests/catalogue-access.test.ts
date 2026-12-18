import { beforeAll, describe, expect, it } from "vitest";
import { anonClient, loggedInClient, seedTestProject } from "./helpers";

const TABLES = ["locations", "shop_settings", "products", "variants"] as const;

beforeAll(seedTestProject);

describe("logged-in client", () => {
  it("reads exactly the Warehouse and Outlet locations", async () => {
    const db = await loggedInClient();
    const { data, error } = await db.from("locations").select("code, name").order("code");
    expect(error).toBeNull();
    expect(data).toEqual([
      { code: "outlet", name: "Outlet" },
      { code: "warehouse", name: "Warehouse" },
    ]);
  });

  it("reads the currency, products and variants", async () => {
    const db = await loggedInClient();
    const cur = await db.from("shop_settings").select("currency_code").single();
    expect(cur.data?.currency_code).toBeTruthy();
    const { data, error } = await db.from("products").select("title, variants(title, sku, price)");
    expect(error).toBeNull();
    expect(data!.length).toBeGreaterThan(0);
    expect(data!.every((p) => p.variants.length >= 2)).toBe(true);
  });

  it("is denied writing to locations and the catalogue", async () => {
    const db = await loggedInClient();
    const attempts = [
      await db.from("locations").insert({ code: "x", name: "X" }),
      await db.from("locations").update({ name: "Hacked" }).eq("code", "warehouse"),
      await db.from("locations").delete().eq("code", "warehouse"),
      await db.from("shop_settings").update({ currency_code: "EUR" }).eq("id", true),
      await db.from("products").insert({ title: "Nope" }),
      await db.from("products").update({ title: "Nope" }).neq("id", 0),
      await db.from("products").delete().neq("id", 0),
      await db.from("variants").insert({ product_id: 1, title: "Nope", price: 1 }),
      await db.from("variants").update({ price: 0 }).neq("id", 0),
      await db.from("variants").delete().neq("id", 0),
    ];
    for (const r of attempts) expect(r.error).not.toBeNull();

    // And nothing changed
    const names = await db.from("locations").select("name").order("name");
    expect(names.data).toEqual([{ name: "Outlet" }, { name: "Warehouse" }]);
  });
});

describe("anonymous client", () => {
  it.each(TABLES)("reads nothing from %s", async (table) => {
    const { data, error } = await anonClient().from(table).select("*");
    // anon has no grant, so the query must fail rather than return an empty list
    expect(error).not.toBeNull();
    expect(data).toBeNull();
  });
});
