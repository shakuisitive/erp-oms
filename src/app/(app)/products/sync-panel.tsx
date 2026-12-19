import { io } from "next/cache";
import { shopifyConfigured } from "@/lib/shopify";
import { SyncButton } from "./sync-button";

// Env vars are read at request time, so this sits inside Suspense with the rest of the dynamic content.
export async function SyncPanel() {
  await io();
  return <SyncButton configured={shopifyConfigured()} />;
}
