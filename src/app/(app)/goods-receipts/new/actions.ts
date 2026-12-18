"use server";

import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";

export type ReceiptState = { error?: string };

export async function createGoodsReceipt(_prev: ReceiptState, formData: FormData): Promise<ReceiptState> {
  const variantIds = formData.getAll("variant_id").map(String);
  const quantities = formData.getAll("quantity").map(String);
  const lines = variantIds.map((v, i) => ({
    variant_id: v === "" ? null : Number(v),
    quantity: quantities[i] === "" ? null : Number(quantities[i]),
  }));

  const supabase = await createClient();
  const { data, error } = await supabase.rpc("create_goods_receipt", {
    p_supplier: String(formData.get("supplier") ?? ""),
    p_received_on: String(formData.get("received_on") ?? "") || null,
    p_lines: lines,
  });
  if (error) {
    // Our function raises readable messages (SQLSTATE P0001); anything else gets a generic one.
    return { error: error.code === "P0001" ? error.message : "Could not save the goods receipt. Please try again." };
  }
  redirect(`/goods-receipts/${data}`);
}
