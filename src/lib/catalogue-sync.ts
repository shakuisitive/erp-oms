import type { SupabaseClient } from "@supabase/supabase-js";
import { fetchCatalogue, ShopifyError, shopifyConfigured } from "./shopify";

export type SyncResult = { created: number; updated: number; archived: number };
export type SyncState = { error?: string; result?: SyncResult };

/** Reads the whole ACTIVE catalogue from Shopify and applies it with `sync_catalogue`. Idempotent. Shared by the Sync button and the webhook. */
export async function runCatalogueSync(supabase: SupabaseClient): Promise<SyncState> {
  if (!shopifyConfigured()) return { error: "Shopify is not configured on this server." };

  let catalogue;
  try {
    catalogue = await fetchCatalogue();
  } catch (e) {
    // ShopifyError messages are written to be shown; anything else is not.
    return { error: e instanceof ShopifyError ? e.message : "Could not read from Shopify. Please try again." };
  }

  const { data, error } = await supabase.rpc("sync_catalogue", { p_currency: catalogue.currency, p_products: catalogue.products });
  if (error) return { error: error.code === "P0001" ? error.message : "Could not save the Shopify catalogue. Please try again." };
  return { result: data as SyncResult };
}
