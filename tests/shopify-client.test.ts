import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { fetchCatalogue, resetTokenCache, shopifyConfigured, ShopifyError } from "../src/lib/shopify";

const env = { SHOPIFY_STORE_DOMAIN: "my-store.myshopify.com", SHOPIFY_CLIENT_ID: "id-1", SHOPIFY_CLIENT_SECRET: "secret-1" };
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });
const token = (expires_in = 86399, access_token = "tok-1") => json({ access_token, scope: "read_products", expires_in });

type Variant = { id: string; title: string; sku: string | null; price: string };
const page = (products: { id: string; title: string; variants?: Variant[]; moreVariants?: boolean }[], next: string | null = null) =>
  json({
    data: {
      shop: { currencyCode: "EUR" },
      products: {
        nodes: products.map((p) => ({ id: p.id, title: p.title, variants: { nodes: p.variants ?? [], pageInfo: { hasNextPage: p.moreVariants ?? false } } })),
        pageInfo: { hasNextPage: next !== null, endCursor: next },
      },
    },
  });

let fetchMock: ReturnType<typeof vi.fn>;
beforeEach(() => {
  resetTokenCache();
  for (const [k, v] of Object.entries(env)) vi.stubEnv(k, v);
  fetchMock = vi.fn();
  vi.stubGlobal("fetch", fetchMock);
});
afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

describe("shopifyConfigured", () => {
  it("is true only when all three env vars are set", () => {
    expect(shopifyConfigured()).toBe(true);
    vi.stubEnv("SHOPIFY_CLIENT_SECRET", "");
    expect(shopifyConfigured()).toBe(false);
  });
});

describe("token request", () => {
  it("posts a form-encoded client-credentials grant to the store", async () => {
    fetchMock.mockResolvedValueOnce(token()).mockResolvedValueOnce(page([]));
    await fetchCatalogue();
    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe("https://my-store.myshopify.com/admin/oauth/access_token");
    expect(init.method).toBe("POST");
    expect(init.headers["Content-Type"]).toBe("application/x-www-form-urlencoded");
    const body = new URLSearchParams(init.body);
    expect(Object.fromEntries(body)).toEqual({ grant_type: "client_credentials", client_id: "id-1", client_secret: "secret-1" });
  });

  it("calls the 2026-10 Admin GraphQL API with the token", async () => {
    fetchMock.mockResolvedValueOnce(token(86399, "tok-xyz")).mockResolvedValueOnce(page([]));
    await fetchCatalogue();
    const [url, init] = fetchMock.mock.calls[1];
    expect(url).toBe("https://my-store.myshopify.com/admin/api/2026-10/graphql.json");
    expect(init.headers["X-Shopify-Access-Token"]).toBe("tok-xyz");
    expect(init.headers["Content-Type"]).toBe("application/json");
  });

  it("caches the token between syncs", async () => {
    fetchMock.mockResolvedValueOnce(token()).mockImplementation(async () => page([]));
    await fetchCatalogue();
    await fetchCatalogue();
    expect(fetchMock.mock.calls.filter(([u]) => String(u).includes("oauth"))).toHaveLength(1);
  });

  it("fetches a new token shortly before the old one expires", async () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-12-19T00:00:00Z"));
    fetchMock
      .mockResolvedValueOnce(token(86399, "old"))
      .mockResolvedValueOnce(page([]))
      .mockResolvedValueOnce(token(86399, "new"))
      .mockResolvedValueOnce(page([]));
    await fetchCatalogue();
    vi.setSystemTime(new Date("2026-12-19T23:58:00Z")); // 2 minutes before expiry
    await fetchCatalogue();
    expect(fetchMock.mock.calls[3][1].headers["X-Shopify-Access-Token"]).toBe("new");
  });

  it("keeps the token while it is still comfortably valid", async () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-12-19T00:00:00Z"));
    fetchMock.mockResolvedValueOnce(token()).mockImplementation(async () => page([]));
    await fetchCatalogue();
    vi.setSystemTime(new Date("2026-12-19T12:00:00Z"));
    await fetchCatalogue();
    expect(fetchMock.mock.calls.filter(([u]) => String(u).includes("oauth"))).toHaveLength(1);
  });
});

describe("catalogue", () => {
  it("returns the currency and normalised products, with numeric prices and null SKUs", async () => {
    fetchMock.mockResolvedValueOnce(token()).mockResolvedValueOnce(
      page([
        {
          id: "gid://shopify/Product/1",
          title: "Tee",
          variants: [
            { id: "gid://shopify/ProductVariant/11", title: "S", sku: "TEE-S", price: "19.99" },
            { id: "gid://shopify/ProductVariant/12", title: "M", sku: null, price: "20.00" },
          ],
        },
      ]),
    );
    expect(await fetchCatalogue()).toEqual({
      currency: "EUR",
      products: [
        {
          shopify_id: "gid://shopify/Product/1",
          title: "Tee",
          variants: [
            { shopify_id: "gid://shopify/ProductVariant/11", title: "S", sku: "TEE-S", price: 19.99 },
            { shopify_id: "gid://shopify/ProductVariant/12", title: "M", sku: null, price: 20 },
          ],
        },
      ],
    });
  });

  it("treats an empty-string SKU as no SKU", async () => {
    fetchMock.mockResolvedValueOnce(token()).mockResolvedValueOnce(
      page([{ id: "p", title: "T", variants: [{ id: "v", title: "x", sku: "", price: "1.00" }] }]),
    );
    expect((await fetchCatalogue()).products[0].variants[0].sku).toBeNull();
  });

  it("pages through products 50 at a time using the cursor", async () => {
    fetchMock
      .mockResolvedValueOnce(token())
      .mockResolvedValueOnce(page([{ id: "p1", title: "One" }], "cursor-1"))
      .mockResolvedValueOnce(page([{ id: "p2", title: "Two" }]));
    const result = await fetchCatalogue();
    expect(result.products.map((p) => p.title)).toEqual(["One", "Two"]);
    const first = JSON.parse(fetchMock.mock.calls[1][1].body);
    const second = JSON.parse(fetchMock.mock.calls[2][1].body);
    expect(first.variables).toEqual({ first: 50, after: null, query: "status:active" });
    expect(second.variables).toEqual({ first: 50, after: "cursor-1", query: "status:active" });
    expect(first.query).toContain("currencyCode");
  });
});

describe("product status", () => {
  it("asks Shopify only for ACTIVE products, so archived and draft ones drop out of the list", async () => {
    fetchMock.mockResolvedValueOnce(token()).mockResolvedValueOnce(page([]));
    await fetchCatalogue();
    const body = JSON.parse(fetchMock.mock.calls[1][1].body);
    expect(body.variables.query).toBe("status:active");
    expect(body.query).toMatch(/products\(first: \$first, after: \$after, query: \$query\)/);
  });
});

describe("errors", () => {
  it("refuses a product whose variants do not fit one page, instead of letting sync archive the rest", async () => {
    fetchMock.mockResolvedValueOnce(token()).mockResolvedValueOnce(page([{ id: "p", title: "Huge", moreVariants: true }]));
    await expect(fetchCatalogue()).rejects.toThrow(/Huge.*more than 100 variants/);
  });

  it("raises a clear error when the token request fails", async () => {
    fetchMock.mockResolvedValueOnce(json({ error: "shop_not_permitted" }, 400));
    await expect(fetchCatalogue()).rejects.toThrow(/token request failed.*400/i);
  });

  it("raises on an HTTP error from the Admin API", async () => {
    fetchMock.mockResolvedValueOnce(token()).mockResolvedValueOnce(new Response("nope", { status: 500 }));
    await expect(fetchCatalogue()).rejects.toThrow(/HTTP 500/);
  });

  it("raises on GraphQL errors, including the message", async () => {
    fetchMock.mockResolvedValueOnce(token()).mockResolvedValueOnce(json({ errors: [{ message: "Access denied for products field" }] }));
    await expect(fetchCatalogue()).rejects.toThrow(/Access denied for products field/);
  });

  it("raises when fetch itself fails", async () => {
    fetchMock.mockRejectedValueOnce(new TypeError("fetch failed"));
    await expect(fetchCatalogue()).rejects.toBeInstanceOf(ShopifyError);
  });

  it("raises when the env vars are missing, without calling Shopify", async () => {
    vi.stubEnv("SHOPIFY_STORE_DOMAIN", "");
    await expect(fetchCatalogue()).rejects.toThrow(/SHOPIFY_STORE_DOMAIN/);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("drops a rejected token so the next sync asks again", async () => {
    fetchMock
      .mockResolvedValueOnce(token(86399, "bad"))
      .mockResolvedValueOnce(new Response("unauthorized", { status: 401 }))
      .mockResolvedValueOnce(token(86399, "good"))
      .mockResolvedValueOnce(page([]));
    await expect(fetchCatalogue()).rejects.toThrow(/401/);
    await fetchCatalogue();
    expect(fetchMock.mock.calls[3][1].headers["X-Shopify-Access-Token"]).toBe("good");
  });
});
