import { after } from "next/server";
import { runCatalogueSync } from "@/lib/catalogue-sync";
import { handleShopifyWebhook } from "@/lib/shopify-webhook";
import { createAdminClient } from "@/lib/supabase/admin";

export async function POST(request: Request) {
  return handleShopifyWebhook(request, {
    sync: () => runCatalogueSync(createAdminClient()),
    defer: (work) => after(work),
  });
}
