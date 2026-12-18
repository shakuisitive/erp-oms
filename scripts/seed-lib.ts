import type { SupabaseClient } from "@supabase/supabase-js";

const LOCATIONS = [
  { code: "warehouse", name: "Warehouse" },
  { code: "outlet", name: "Outlet" },
];

const CATALOGUE = [
  {
    title: "Classic T-Shirt",
    variants: [
      { title: "Small", sku: "TSHIRT-S", price: 19.99 },
      { title: "Medium", sku: "TSHIRT-M", price: 19.99 },
      { title: "Large", sku: "TSHIRT-L", price: 21.99 },
    ],
  },
  {
    title: "Canvas Tote Bag",
    variants: [
      { title: "Natural", sku: "TOTE-NAT", price: 12.5 },
      { title: "Black", sku: "TOTE-BLK", price: 12.5 },
    ],
  },
  {
    title: "Ceramic Mug",
    variants: [
      { title: "Standard", sku: "MUG-STD", price: 9.0 },
      { title: "Gift boxed", sku: null, price: 14.0 },
    ],
  },
];

export type SeedOptions = {
  demoEmail: string;
  demoPassword: string;
  currency?: string;
};

/** Idempotent: running twice changes nothing. Requires a service-role client. */
export async function seed(db: SupabaseClient, opts: SeedOptions) {
  const must = <T>(r: { data: T; error: { message: string } | null }): T => {
    if (r.error) throw new Error(r.error.message);
    return r.data;
  };

  // Demo user
  const list = await db.auth.admin.listUsers({ perPage: 1000 });
  if (list.error) throw new Error(list.error.message);
  const users = list.data.users;
  if (!users.some((u) => u.email === opts.demoEmail)) {
    const { error } = await db.auth.admin.createUser({
      email: opts.demoEmail,
      password: opts.demoPassword,
      email_confirm: true,
    });
    if (error) throw new Error(error.message);
  }

  // Locations (also created by the migration)
  must(await db.from("locations").upsert(LOCATIONS, { onConflict: "code", ignoreDuplicates: true }));

  // Shop currency: set only if absent, so a later Shopify sync value is not overwritten
  must(
    await db
      .from("shop_settings")
      .upsert({ id: true, currency_code: opts.currency ?? "USD" }, { onConflict: "id", ignoreDuplicates: true }),
  );

  // Seed catalogue (no Shopify ID)
  for (const p of CATALOGUE) {
    let product = must(
      await db.from("products").select("id").eq("title", p.title).is("shopify_id", null).maybeSingle(),
    );
    if (!product) {
      product = must(await db.from("products").insert({ title: p.title }).select("id").single());
    }
    for (const v of p.variants) {
      const existing = must(
        await db.from("variants").select("id").eq("product_id", product!.id).eq("title", v.title).maybeSingle(),
      );
      if (!existing) {
        must(await db.from("variants").insert({ product_id: product!.id, ...v }));
      }
    }
  }
}
