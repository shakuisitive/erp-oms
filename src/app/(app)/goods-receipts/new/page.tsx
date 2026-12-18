import { Suspense } from "react";
import { one } from "@/lib/relation";
import { createClient } from "@/lib/supabase/server";
import { TableSkeleton } from "../../table-skeleton";
import { ReceiptForm } from "./receipt-form";

export const metadata = { title: "New goods receipt" };

export default function NewGoodsReceiptPage() {
  return (
    <Suspense fallback={<TableSkeleton rows={5} />}>
      <FormWithVariants />
    </Suspense>
  );
}

async function FormWithVariants() {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("variants")
    .select("id, title, sku, products(title)")
    .is("archived_at", null)
    .order("id");
  if (error) throw new Error(error.message);
  const variants = data.map((v) => ({
    id: v.id,
    label: `${one(v.products)?.title} / ${v.title}${v.sku ? ` (${v.sku})` : ""}`,
  }));
  const today = new Date().toISOString().slice(0, 10);
  return <ReceiptForm variants={variants} today={today} />;
}
