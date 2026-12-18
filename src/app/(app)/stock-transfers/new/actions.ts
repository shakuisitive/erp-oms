"use server";

import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";

export type TransferState = { error?: string };

export async function dispatchStockTransfer(_prev: TransferState, formData: FormData): Promise<TransferState> {
  const variantIds = formData.getAll("variant_id").map(String);
  const quantities = formData.getAll("quantity").map(String);
  const lines = variantIds.map((v, i) => ({
    variant_id: v === "" ? null : Number(v),
    quantity: quantities[i] === "" ? null : Number(quantities[i]),
  }));

  const supabase = await createClient();
  const { data, error } = await supabase.rpc("dispatch_stock_transfer", { p_lines: lines });
  if (error) {
    return { error: error.code === "P0001" ? error.message : "Could not dispatch the stock transfer. Please try again." };
  }
  redirect(`/stock-transfers/${data}`);
}
