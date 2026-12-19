import { config } from "dotenv";
import { shopifyGraphql, ShopifyError } from "../src/lib/shopify";

// Usage: npm run shopify:webhooks
// Registers PRODUCTS_CREATE/UPDATE/DELETE webhook subscriptions pointing at the app. Idempotent:
// lists existing subscriptions first and only creates the missing ones. Never prints secrets.
config({ path: ".env.local" });

const CALLBACK_URL = "https://erp-oms.vercel.app/api/shopify/webhooks";
const TOPICS = ["PRODUCTS_CREATE", "PRODUCTS_UPDATE", "PRODUCTS_DELETE"] as const;

type Sub = { id: string; topic: string; endpoint: { __typename: string; callbackUrl?: string } };

const LIST = `query { webhookSubscriptions(first: 100) { nodes { id topic endpoint { __typename ... on WebhookHttpEndpoint { callbackUrl } } } } }`;
const CREATE = `mutation($topic: WebhookSubscriptionTopic!, $sub: WebhookSubscriptionInput!) {
  webhookSubscriptionCreate(topic: $topic, webhookSubscription: $sub) {
    webhookSubscription { id topic endpoint { __typename ... on WebhookHttpEndpoint { callbackUrl } } }
    userErrors { field message }
  }
}`;

function fail(msg: string): never {
  console.error(msg);
  process.exit(1);
}

async function main() {
  const list = await shopifyGraphql<{ webhookSubscriptions: { nodes: Sub[] } }>(LIST);
  const rows: { topic: string; url: string; id: string; status: string }[] = [];

  for (const topic of TOPICS) {
    const existing = list.webhookSubscriptions.nodes.find((s) => s.topic === topic && s.endpoint.callbackUrl === CALLBACK_URL);
    if (existing) {
      rows.push({ topic, url: CALLBACK_URL, id: existing.id, status: "existing" });
      continue;
    }
    const res = await shopifyGraphql<{
      webhookSubscriptionCreate: { webhookSubscription: Sub | null; userErrors: { field: string[] | null; message: string }[] };
    }>(CREATE, { topic, sub: { callbackUrl: CALLBACK_URL, format: "JSON" } });
    const { webhookSubscription, userErrors } = res.webhookSubscriptionCreate;
    if (userErrors.length || !webhookSubscription) {
      fail(`Shopify rejected ${topic}:\n${userErrors.map((e) => `- ${e.field?.join(".") ?? "(no field)"}: ${e.message}`).join("\n")}`);
    }
    rows.push({ topic, url: CALLBACK_URL, id: webhookSubscription.id, status: "created" });
  }
  console.table(rows);
}

main().catch((e) => {
  if (e instanceof ShopifyError) {
    const scope = /access denied|scope|required access|permission/i.test(e.message)
      ? "\nLooks like a missing access scope. Webhook subscriptions for products need the read_products scope on the app, released in a version and installed on the store."
      : "";
    fail(`${e.message}${scope}`);
  }
  fail(`Unexpected error: ${e instanceof Error ? e.message : String(e)}`);
});
