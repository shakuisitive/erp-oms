"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";

export type CancelState = { error?: string };

// Bound with the order id in CancelButton; useActionState also passes the previous state, which is unused.
export async function cancelOrder(id: number, ...[]: [CancelState, FormData]): Promise<CancelState> {
  const supabase = await createClient();
  const { error } = await supabase.rpc("cancel_order", { p_order_id: id });
  if (error) {
    return { error: error.code === "P0001" ? error.message : "Could not cancel the order. Please try again." };
  }
  revalidatePath("/orders", "layout");
  revalidatePath("/fulfilments");
  revalidatePath("/inventory", "layout");
  return {};
}
