# Order Management

A small order management system for a business with a **Warehouse** and an **Outlet**. It tracks **Stock** at both **Locations**, and the **Orders** they fulfil, for two **Channels**: **Online** and **In-store**.

Terms are used as defined in [GLOSSARY.md](GLOSSARY.md). Choices where the brief was open are in [docs/ASSUMPTIONS.md](docs/ASSUMPTIONS.md), and the architectural decisions are in [docs/adr/](docs/adr/).

## What it does

- **Products:** **Products**, **Variants** and **Prices** are pulled from a Shopify development store with "Sync from Shopify" and are read-only here. A **Variant** that has disappeared from Shopify (or whose Product is no longer Active) becomes an **Archived variant**: hidden from new documents, kept in history.
- **Goods receipts:** incoming **Stock** arrives at the **Warehouse**.
- **Stock transfers:** **Dispatch** from the **Warehouse**, then **Receive** at the **Outlet**. The **Stock** is **In transit** in between.
- **Orders:** a confirmed **Order** is split into one **Fulfilment** per **Location** (**Split fulfilment**), each with an editable **Allocation**. Pending **Fulfilments** make **Stock** **Reserved**.
- **Fulfilments:** "Mark fulfilled" takes the **Stock** out. An **Order** can be cancelled while every **Fulfilment** is still Pending.
- **Inventory:** **Stock level**, **Reserved** and **Available** per **Variant** and **Location**, with the full **Stock movement** history.

## Architecture

- **Stock ledger** ([ADR 0001](docs/adr/0001-stock-ledger-with-derived-levels.md)): `stock_movements` is append-only. Nothing edits or deletes a movement.
- **Derived levels:** **Stock level**, **Reserved** and **Available** are always computed from the ledger and the Pending **Fulfilments**, never stored.
- **Locked Postgres functions** ([ADR 0003](docs/adr/0003-stock-rules-in-postgres-functions.md)): every action that changes stock is one plpgsql function (create goods receipt, dispatch, receive, confirm order, mark fulfilled, cancel order). It locks the variants it touches, checks the rules and writes everything in one transaction, so concurrent orders can't oversell. Next.js validates input and renders screens.
- **Shopify** ([ADR 0002](docs/adr/0002-shopify-owns-products-app-owns-orders-and-stock.md)): Shopify owns products; this app owns orders and stock. `src/lib/shopify.ts` is a server-only client (client-credentials token cached in memory, Admin GraphQL `2026-10`, only ACTIVE products). The `sync_catalogue` function upserts by Shopify ID, archives missing Shopify variants, and never touches seed variants. **Webhooks:** `POST /api/shopify/webhooks` verifies `X-Shopify-Hmac-Sha256` (HMAC-SHA256 of the raw body with `SHOPIFY_CLIENT_SECRET`) and, for product create/update/delete, runs the same full sync as the button, so retries and duplicates are harmless (A25). The login proxy lets this route through; the Sync button stays.
- **Stack:** Next.js 16 (Cache Components), Supabase (Postgres, Auth, RLS), shadcn/ui, Vitest.

## Setup

Two hosted Supabase projects: **erp-oms** (app/demo) and **erp-oms-test** (tests only).

1. Copy `.env.example` to `.env.local` (app project) and fill it in. Create `.env.test.local` for the test project the same way, plus `APP_PROJECT_REF` (the app project's ref, so the tests refuse to run against it).
2. Apply the migrations to each project in turn: `npx supabase login`, then for each project `npx supabase link --project-ref <ref>` and `npx supabase db push --remote`. Push to erp-oms-test and run the tests first; push to erp-oms only after they pass.
3. In each project's dashboard, turn off **Authentication → Sign In / Providers → Allow new users to sign up**.
4. `npm run seed` seeds the app project (demo user, **Locations**, currency, sample products).
5. `npm run dev`.

The service-role key is server/CLI only and is never prefixed `NEXT_PUBLIC_`.

### Shopify

1. Create a development store and add sample products (`shopify store create`/the CLI's `--demo-data`, or a CSV import).
2. In the Dev Dashboard (dev.shopify.com/dashboard) create an app with the `read_products` scope only, release a version and install it on the store. The app and the store must belong to the same organisation.
3. (Optional, for auto sync) add webhook subscriptions for `products/create`, `products/update` and `products/delete` to a new app version, with API version `2026-10` and the URL `https://<your-vercel-domain>/api/shopify/webhooks`. See [A25](docs/ASSUMPTIONS.md). Or register them from the CLI with `npm run shopify:webhooks` (idempotent: it only creates the missing subscriptions for `https://erp-oms.vercel.app/api/shopify/webhooks`).
4. Set `SHOPIFY_STORE_DOMAIN` (e.g. `my-store.myshopify.com`), `SHOPIFY_CLIENT_ID` and `SHOPIFY_CLIENT_SECRET` in `.env.local`. Without them the Sync button is disabled.

### Vercel

Set these in the Vercel project (Production):

- `NEXT_PUBLIC_SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_ANON_KEY` from **erp-oms**.
- `SHOPIFY_STORE_DOMAIN`, `SHOPIFY_CLIENT_ID` and `SHOPIFY_CLIENT_SECRET`, as **server-only** variables: never prefix them with `NEXT_PUBLIC_`. Sync runs on the server, so Vercel needs them too.

- `SUPABASE_SERVICE_ROLE_KEY` from **erp-oms**, server-only, for the webhook route (it has no signed-in user). Never prefix it with `NEXT_PUBLIC_`.

The demo password is only needed locally (seed and reset), so don't add it to Vercel.

## Tests

`npm test` runs Vitest against **erp-oms-test** (never the app project). The Shopify client and webhook tests use a faked `fetch`/requests, so they need no Shopify account; the rest are integration tests of the Postgres functions. `npm run typecheck` and `npm run lint` are separate.

## Demo

**Login:** the demo user's email is `DEMO_USER_EMAIL` (default `demo@example.com`) and the password is the `DEMO_USER_PASSWORD` you set in `.env.local` when seeding. There are no roles.

**Routine** (jewellery catalogue from `docs/demo/jewellery-products.csv`; the example uses **Gold Plated Jhumka Earrings / Gold**, SKU `JW-EAR-001-GLD`):

1. **Reset**, removing the seed products so the catalogue is Shopify-only: `npm run reset -- --yes --catalogue` (without `--catalogue` it clears documents and stock but keeps products).
2. **Products → Sync from Shopify.** The counts show created, updated and archived. Try the search box (title or SKU).
3. **Goods receipt:** receive **20** × `JW-EAR-001-GLD` at the **Warehouse**.
4. **Stock transfer:** dispatch **8** to the **Outlet** (Inventory shows 8 In transit), then Receive it.
5. **Order:** an **In-store** order for **10** × `JW-EAR-001-GLD`. The Outlet has only 8, so it is a **Split fulfilment**: Outlet 8 + Warehouse 2. Check **Reserved** in Inventory.
6. **Fulfilments:** Mark fulfilled for both (filter by Location), then open the Variant in Inventory to see the movement history (times are Asia/Karachi).
7. **Optional:** an **Online** order, then Cancel it while Confirmed to see the reservation released.

## Conventions

> **Migrations:** every new public table needs an explicit `grant ... to service_role` (new Supabase projects don't grant it) and `revoke all ... from anon, authenticated` followed by `grant select ... to authenticated`. New constraints get explicit names. Apply with `npx supabase db push --remote` (without `--remote` it targets a local stack).

> **Supabase clients:** `createClient()` is the cookie-bound client for signed-in users. The only exception is `createAdminClient()` in `src/lib/supabase/admin.ts` (service role, no session), used by the Shopify webhook route.

> **Pages (Next 16 `cacheComponents`):** every data page keeps its shell static and puts the data-fetching component inside `<Suspense>` with a skeleton fallback (see `src/app/(app)/products/`). All Supabase access goes through `createClient()` in `src/lib/supabase/server.ts`, which calls `await io()` first.
