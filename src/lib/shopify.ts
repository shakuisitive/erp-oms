/**
 * Server-only Shopify Admin API client (never import from a client component: it reads the client secret).
 * Auth is the client-credentials grant for a Dev Dashboard app; tokens last about 24 hours.
 */

const API_VERSION = "2026-10";
const PAGE_SIZE = 50;
/** Ask for a new token when fewer than this many ms of life remain. */
const REFRESH_MARGIN_MS = 5 * 60 * 1000;

export class ShopifyError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "ShopifyError";
  }
}

export type ShopifyVariant = { shopify_id: string; title: string; sku: string | null; price: number };
export type ShopifyProduct = { shopify_id: string; title: string; variants: ShopifyVariant[] };
export type ShopifyCatalogue = { currency: string; products: ShopifyProduct[] };

const ENV_VARS = ["SHOPIFY_STORE_DOMAIN", "SHOPIFY_CLIENT_ID", "SHOPIFY_CLIENT_SECRET"] as const;

export function shopifyConfigured(): boolean {
  return ENV_VARS.every((k) => !!process.env[k]);
}

function config() {
  const missing = ENV_VARS.filter((k) => !process.env[k]);
  if (missing.length) throw new ShopifyError(`Shopify is not configured: set ${missing.join(", ")}.`);
  return {
    domain: process.env.SHOPIFY_STORE_DOMAIN!,
    clientId: process.env.SHOPIFY_CLIENT_ID!,
    clientSecret: process.env.SHOPIFY_CLIENT_SECRET!,
  };
}

let cached: { token: string; expiresAt: number; key: string } | null = null;

/** For tests. */
export function resetTokenCache() {
  cached = null;
}

async function call(url: string, init: RequestInit, what: string): Promise<Response> {
  try {
    return await fetch(url, init);
  } catch (e) {
    throw new ShopifyError(`Could not reach Shopify (${what}): ${e instanceof Error ? e.message : String(e)}`);
  }
}

async function getToken(): Promise<string> {
  const { domain, clientId, clientSecret } = config();
  const key = `${domain}|${clientId}|${clientSecret}`;
  if (cached && cached.key === key && cached.expiresAt - Date.now() > REFRESH_MARGIN_MS) return cached.token;

  const res = await call(
    `https://${domain}/admin/oauth/access_token`,
    {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded", Accept: "application/json" },
      body: new URLSearchParams({ grant_type: "client_credentials", client_id: clientId, client_secret: clientSecret }).toString(),
    },
    "token request",
  );
  if (!res.ok) {
    throw new ShopifyError(`Shopify token request failed (HTTP ${res.status}). Check the store domain, client ID and secret, and that the app is installed on the store.`);
  }
  const body = (await res.json().catch(() => null)) as { access_token?: string; expires_in?: number } | null;
  if (!body?.access_token) throw new ShopifyError("Shopify token response had no access_token.");
  cached = { token: body.access_token, expiresAt: Date.now() + (body.expires_in ?? 86400) * 1000, key };
  return body.access_token;
}

/** Only ACTIVE products are live. Draft and archived ones are left out, so sync archives their variants. */
const PRODUCT_FILTER = "status:active";

const QUERY = `query Catalogue($first: Int!, $after: String, $query: String) {
  shop { currencyCode }
  products(first: $first, after: $after, query: $query) {
    nodes { id title variants(first: 100) { nodes { id title sku price } pageInfo { hasNextPage } } }
    pageInfo { hasNextPage endCursor }
  }
}`;

type Page = {
  data?: {
    shop: { currencyCode: string };
    products: {
      nodes: { id: string; title: string; variants: { nodes: { id: string; title: string; sku: string | null; price: string }[]; pageInfo: { hasNextPage: boolean } } }[];
      pageInfo: { hasNextPage: boolean; endCursor: string | null };
    };
  };
  errors?: { message: string }[];
};

/** Fetches every ACTIVE product with its variants, plus the shop currency. */
export async function fetchCatalogue(): Promise<ShopifyCatalogue> {
  const { domain } = config();
  const token = await getToken();
  const products: ShopifyProduct[] = [];
  let currency = "";
  let after: string | null = null;

  for (;;) {
    const res = await call(
      `https://${domain}/admin/api/${API_VERSION}/graphql.json`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json", "X-Shopify-Access-Token": token },
        body: JSON.stringify({ query: QUERY, variables: { first: PAGE_SIZE, after, query: PRODUCT_FILTER } }),
      },
      "catalogue query",
    );
    if (!res.ok) {
      if (res.status === 401) cached = null; // token revoked or expired early: ask again next time
      throw new ShopifyError(`Shopify catalogue query failed (HTTP ${res.status}).`);
    }
    const body = (await res.json().catch(() => null)) as Page | null;
    if (body?.errors?.length) throw new ShopifyError(`Shopify returned errors: ${body.errors.map((e) => e.message).join("; ")}`);
    if (!body?.data) throw new ShopifyError("Shopify returned an unexpected response.");

    currency = body.data.shop.currencyCode;
    for (const p of body.data.products.nodes) {
      // Sync archives anything missing from the list, so a truncated variant list must fail loudly instead.
      if (p.variants.pageInfo.hasNextPage) {
        throw new ShopifyError(`Product "${p.title}" has more than 100 variants, which sync does not support yet.`);
      }
      products.push({
        shopify_id: p.id,
        title: p.title,
        variants: p.variants.nodes.map((v) => ({
          shopify_id: v.id,
          title: v.title,
          sku: v.sku ? v.sku : null,
          price: Number(v.price),
        })),
      });
    }
    const { hasNextPage, endCursor } = body.data.products.pageInfo;
    if (!hasNextPage) break;
    after = endCursor;
  }
  return { currency, products };
}

/** Runs one Admin GraphQL request with the cached client-credentials token. Throws ShopifyError on HTTP or top-level GraphQL errors. */
export async function shopifyGraphql<T>(query: string, variables: Record<string, unknown> = {}): Promise<T> {
  const { domain } = config();
  const token = await getToken();
  const res = await call(
    `https://${domain}/admin/api/${API_VERSION}/graphql.json`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json", "X-Shopify-Access-Token": token },
      body: JSON.stringify({ query, variables }),
    },
    "graphql request",
  );
  if (!res.ok) {
    if (res.status === 401) cached = null;
    throw new ShopifyError(`Shopify GraphQL request failed (HTTP ${res.status}).`);
  }
  const body = (await res.json().catch(() => null)) as { data?: T; errors?: { message: string }[] } | null;
  if (body?.errors?.length) throw new ShopifyError(`Shopify returned errors: ${body.errors.map((e) => e.message).join("; ")}`);
  if (!body?.data) throw new ShopifyError("Shopify returned an unexpected response.");
  return body.data;
}
