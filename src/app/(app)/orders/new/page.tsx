import { Suspense } from "react";
import { one } from "@/lib/relation";
import { createClient } from "@/lib/supabase/server";
import { TableSkeleton } from "../../table-skeleton";
import { OrderForm } from "./order-form";

export const metadata = { title: "New order" };

export default function NewOrderPage() {
  return (
    <Suspense fallback={<TableSkeleton rows={6} />}>
      <FormWithVariants />
    </Suspense>
  );
}

async function FormWithVariants() {
  const supabase = await createClient();
  const [{ data, error }, { data: settings }] = await Promise.all([
    supabase.from("variants").select("id, title, sku, price, products(title)").is("archived_at", null),
    supabase.from("shop_settings").select("currency_code").maybeSingle(),
  ]);
  if (error) throw new Error(error.message);
  const variants = data
    .map((v) => {
      const product = one(v.products);
      return {
        id: v.id,
        label: `${product?.title} / ${v.title}${v.sku ? ` (${v.sku})` : ""}`,
        price: Number(v.price),
      };
    })
    .sort((a, b) => a.label.localeCompare(b.label));
  return <OrderForm variants={variants} currency={settings?.currency_code ?? "USD"} />;
}
