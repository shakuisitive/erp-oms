import { revalidatePath } from "next/cache";
import { after } from "next/server";
import { runCatalogueSync } from "@/lib/catalogue-sync";
import { handleShopifyWebhook } from "@/lib/shopify-webhook";
import { createAdminClient } from "@/lib/supabase/admin";

// The sync runs in after(), which is limited by this; a full catalogue sync can outlast the default.
export const maxDuration = 60;

export async function POST(request: Request) {
  return handleShopifyWebhook(request, {
    sync: async () => {
      const state = await runCatalogueSync(createAdminClient());
      if (state.result) revalidatePath("/", "layout"); // same as the Sync button, so cached pages show the new catalogue
      return state;
    },
    defer: (work) => after(work),
  });
}
