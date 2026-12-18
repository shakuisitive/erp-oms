import { describe, expect, it } from "vitest";
import { serviceClient, seedTestProject } from "./helpers";

describe("seed", () => {
  it("is idempotent", async () => {
    const db = serviceClient();
    const counts = async () => ({
      products: (await db.from("products").select("id", { count: "exact", head: true })).count,
      variants: (await db.from("variants").select("id", { count: "exact", head: true })).count,
      locations: (await db.from("locations").select("id", { count: "exact", head: true })).count,
    });
    await seedTestProject();
    const first = await counts();
    await seedTestProject();
    expect(await counts()).toEqual(first);
    expect(first.locations).toBe(2);
  });
});
