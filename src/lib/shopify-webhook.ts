import { createHmac, timingSafeEqual } from "node:crypto";
import type { SyncState } from "./catalogue-sync";

/** Topics that trigger a catalogue sync. Anything else is acknowledged and ignored. */
export const SYNC_TOPICS = ["products/create", "products/update", "products/delete"];

/** True when `signature` is the base64 HMAC-SHA256 of the raw body under `secret`. Constant-time compare. */
export function verifyShopifyHmac(rawBody: string, signature: string | null, secret: string | undefined): boolean {
  if (!signature || !secret) return false;
  const expected = createHmac("sha256", secret).update(rawBody, "utf8").digest();
  const given = Buffer.from(signature, "base64");
  return given.length === expected.length && timingSafeEqual(given, expected);
}

type Deps = {
  sync: () => Promise<SyncState>;
  /** Runs work after the response is sent (Next's `after`). */
  defer: (work: () => Promise<void>) => void;
};

/** 401 on a bad signature; 200 for everything else. A sync runs after the response so Shopify is answered quickly. */
export async function handleShopifyWebhook(request: Request, deps: Deps): Promise<Response> {
  const body = await request.text(); // raw text: the signature covers the exact bytes
  if (!verifyShopifyHmac(body, request.headers.get("x-shopify-hmac-sha256"), process.env.SHOPIFY_CLIENT_SECRET)) {
    return new Response("Invalid signature", { status: 401 });
  }
  const topic = request.headers.get("x-shopify-topic");
  if (!topic || !SYNC_TOPICS.includes(topic)) return new Response("Ignored", { status: 200 });

  deps.defer(async () => {
    try {
      const { error } = await deps.sync();
      if (error) console.error(`Shopify webhook ${topic}: sync failed: ${error}`);
    } catch (e) {
      console.error(`Shopify webhook ${topic}: sync crashed`, e);
    }
  });
  return new Response("OK", { status: 200 });
}
