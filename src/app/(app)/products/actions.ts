"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { runCatalogueSync, type SyncState } from "@/lib/catalogue-sync";

export type { SyncResult, SyncState } from "@/lib/catalogue-sync";

// useActionState passes the previous state and the form data; neither is used.
export async function syncFromShopify(...[]: [SyncState, FormData]): Promise<SyncState> {
  const supabase = await createClient();
  const { data: auth } = await supabase.auth.getUser();
  if (!auth.user) return { error: "You need to be signed in to sync." };

  const state = await runCatalogueSync(supabase);
  if (state.result) revalidatePath("/", "layout");
  return state;
}
