import { createClient } from "@/lib/supabase/server";
import { InventoryGrid } from "./inventory-grid";

export async function InventoryTable() {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("inventory_overview")
    .select("*")
    .order("product_title")
    .order("variant_title");
  if (error) throw new Error(error.message);
  return <InventoryGrid rows={data} />;
}
