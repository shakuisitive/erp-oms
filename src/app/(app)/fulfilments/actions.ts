"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";

export type FulfilState = { error?: string };

// Bound with the fulfilment id in FulfilButton; useActionState also passes the previous state, which is unused.
export async function markFulfilled(id: number, ...[]: [FulfilState, FormData]): Promise<FulfilState> {
  const supabase = await createClient();
  const { error } = await supabase.rpc("fulfil_fulfilment", { p_fulfilment_id: id });
  if (error) {
    return { error: error.code === "P0001" ? error.message : "Could not mark the Fulfilment fulfilled. Please try again." };
  }
  revalidatePath("/fulfilments");
  revalidatePath("/orders", "layout");
  revalidatePath("/inventory", "layout");
  return {};
}
