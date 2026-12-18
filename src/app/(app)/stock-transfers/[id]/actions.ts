"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";

export type ReceiveState = { error?: string };

// Bound with the transfer id in ReceiveButton; useActionState also passes the previous state, which is unused.
export async function receiveStockTransfer(id: number, ...[]: [ReceiveState, FormData]): Promise<ReceiveState> {
  const supabase = await createClient();
  const { error } = await supabase.rpc("receive_stock_transfer", { p_transfer_id: id });
  if (error) {
    return { error: error.code === "P0001" ? error.message : "Could not receive the stock transfer. Please try again." };
  }
  revalidatePath(`/stock-transfers/${id}`);
  revalidatePath("/stock-transfers");
  revalidatePath("/inventory");
  return {};
}
