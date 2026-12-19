import { createHmac } from "node:crypto";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { handleShopifyWebhook, verifyShopifyHmac } from "../src/lib/shopify-webhook";

const SECRET = "test-client-secret";
const BODY = JSON.stringify({ id: 123, title: "Shirt" });
const sign = (body: string, secret = SECRET) => createHmac("sha256", secret).update(body).digest("base64");

beforeEach(() => {
  vi.stubEnv("SHOPIFY_CLIENT_SECRET", SECRET);
});
afterEach(() => {
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
});

describe("verifyShopifyHmac", () => {
  it("accepts a valid signature", () => {
    expect(verifyShopifyHmac(BODY, sign(BODY), SECRET)).toBe(true);
  });
  it("rejects a tampered body", () => {
    expect(verifyShopifyHmac(BODY + " ", sign(BODY), SECRET)).toBe(false);
  });
  it("rejects a signature made with another secret, and garbage", () => {
    expect(verifyShopifyHmac(BODY, sign(BODY, "other"), SECRET)).toBe(false);
    expect(verifyShopifyHmac(BODY, "not-base64!!", SECRET)).toBe(false);
  });
  it("rejects a missing header or a missing secret", () => {
    expect(verifyShopifyHmac(BODY, null, SECRET)).toBe(false);
    expect(verifyShopifyHmac(BODY, sign(BODY), undefined)).toBe(false);
  });
});

function setup() {
  const sync = vi.fn(async () => ({ result: { created: 0, updated: 1, archived: 0 } }));
  const pending: Promise<void>[] = [];
  const defer = (work: () => Promise<void>) => void pending.push(work());
  const call = async (headers: Record<string, string>, body = BODY) => {
    const res = await handleShopifyWebhook(new Request("http://x/api/shopify/webhooks", { method: "POST", headers, body }), { sync, defer });
    await Promise.all(pending);
    return res;
  };
  return { sync, call };
}

describe("handleShopifyWebhook", () => {
  it.each(["products/create", "products/update", "products/delete"])("runs the sync for %s", async (topic) => {
    const { sync, call } = setup();
    const res = await call({ "x-shopify-hmac-sha256": sign(BODY), "x-shopify-topic": topic });
    expect(res.status).toBe(200);
    expect(sync).toHaveBeenCalledTimes(1);
  });

  it("returns 401 and does not sync when the header is missing", async () => {
    const { sync, call } = setup();
    expect((await call({ "x-shopify-topic": "products/update" })).status).toBe(401);
    expect(sync).not.toHaveBeenCalled();
  });

  it("returns 401 and does not sync when the body was tampered with", async () => {
    const { sync, call } = setup();
    const res = await call({ "x-shopify-hmac-sha256": sign(BODY), "x-shopify-topic": "products/update" }, BODY.replace("Shirt", "Hat"));
    expect(res.status).toBe(401);
    expect(sync).not.toHaveBeenCalled();
  });

  it("acknowledges but ignores other topics", async () => {
    const { sync, call } = setup();
    const res = await call({ "x-shopify-hmac-sha256": sign(BODY), "x-shopify-topic": "orders/create" });
    expect(res.status).toBe(200);
    expect(sync).not.toHaveBeenCalled();
  });

  it("still answers 200 when the sync fails (Shopify must not retry forever; the log has the error)", async () => {
    const { sync, call } = setup();
    sync.mockRejectedValueOnce(new Error("boom"));
    vi.spyOn(console, "error").mockImplementation(() => {});
    const res = await call({ "x-shopify-hmac-sha256": sign(BODY), "x-shopify-topic": "products/update" });
    expect(res.status).toBe(200);
  });
});
