"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { fetchCatalogue, ShopifyError, shopifyConfigured } from "@/lib/shopify";

export type SyncResult = { created: number; updated: number; archived: number };
export type SyncState = { error?: string; result?: SyncResult };

// useActionState passes the previous state and the form data; neither is used.
export async function syncFromShopify(...[]: [SyncState, FormData]): Promise<SyncState> {
  if (!shopifyConfigured()) return { error: "Shopify is not configured on this server." };
  const supabase = await createClient();
  const { data: auth } = await supabase.auth.getUser();
  if (!auth.user) return { error: "You need to be signed in to sync." };

  let catalogue;
  try {
    catalogue = await fetchCatalogue();
  } catch (e) {
    // ShopifyError messages are written to be shown; anything else is not.
    return { error: e instanceof ShopifyError ? e.message : "Could not read from Shopify. Please try again." };
  }

  const { data, error } = await supabase.rpc("sync_catalogue", { p_currency: catalogue.currency, p_products: catalogue.products });
  if (error) return { error: error.code === "P0001" ? error.message : "Could not save the Shopify catalogue. Please try again." };

  revalidatePath("/", "layout");
  return { result: data as SyncResult };
}
