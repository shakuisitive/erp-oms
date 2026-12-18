import { Suspense } from "react";
import { createClient } from "@/lib/supabase/server";
import { TableSkeleton } from "../../table-skeleton";
import { TransferForm } from "./transfer-form";

export const metadata = { title: "New stock transfer" };

export default function NewStockTransferPage() {
  return (
    <Suspense fallback={<TableSkeleton rows={5} />}>
      <FormWithVariants />
    </Suspense>
  );
}

async function FormWithVariants() {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("inventory_overview")
    .select("variant_id, product_title, variant_title, sku, warehouse_available")
    .order("product_title")
    .order("variant_title");
  if (error) throw new Error(error.message);
  const variants = data.map((v) => ({
    id: v.variant_id,
    label: `${v.product_title} / ${v.variant_title}${v.sku ? ` (${v.sku})` : ""}`,
    available: v.warehouse_available,
  }));
  return <TransferForm variants={variants} />;
}
