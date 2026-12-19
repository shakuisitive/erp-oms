# Assumptions

The requirement was short and we could no longer ask the interviewers questions. Every unclear point is recorded here: what we assumed, why, and what we'd change if the other reading was correct.

Requirement (verbatim):

> "ill be needing a Order management system in which an inventory in inbound then we dispatched some qty on outlet as well. then we will be needing both location warehouse (e-commmerce) and outlet will process single order from both domain"

Hints: Shopify as a headless source of products; ERP.

---

### A1. Exactly two fixed locations

- **Assumed:** There are exactly two locations, the Warehouse and the Outlet, created by seed data. There's no screen to add more.
- **Why:** The requirement names exactly these two. A locations-management screen would cost a build slice without adding to the demo.
- **If the other reading was correct (many locations):** Locations are already rows in a table, not hard-coded, so we'd add a locations screen. We'd also generalise stock transfers to any location → any location, and order allocation to pick from N locations.

### A2. Products come from Shopify, one way, read-only

- **Assumed:** Products and variants (title, SKU, price, Shopify ID) are pulled from a Shopify development store with a manual "Sync from Shopify" button. They can't be edited in our app. A seed script provides sample products if Shopify is unreachable.
- **Why:** The interviewers hinted at Shopify as a headless product source. In that model Shopify owns the catalogue and our app owns stock and orders. A manual button is simpler and easier to demo than webhooks.
- **If the other reading was correct:**
  - **Live sync:** add Shopify product webhooks.
  - **Our app owns products:** add product create/edit screens and drop the sync.

### A3. Inbound means a goods receipt, without purchase orders

- **Assumed:** "inventory in inbound" means recording stock that physically arrived. A goods receipt records a free-text supplier name, a date, and lines of variant and quantity. It always goes into the Warehouse.
- **Why:** The requirement describes stock arriving, not buying. Purchase orders and a supplier list would double the inbound work.
- **If the other reading was correct (a full purchasing flow):** add purchase orders and a suppliers table. Goods receipts would then be recorded against a purchase order, with checks for ordered vs received quantities.

### A4. Inbound only goes to the Warehouse

- **Assumed:** All incoming stock arrives at the Warehouse. The Outlet only gets stock through stock transfers.
- **Why:** "inventory in inbound then we dispatched some qty on outlet" describes a Warehouse-first flow.
- **If the other reading was correct (suppliers deliver straight to the Outlet):** add a location choice to the goods receipt.

### A5. Stock transfers have two steps, and the full quantity always arrives

- **Assumed:** A stock transfer is first Dispatched (stock leaves the Warehouse and is in transit), then Received at the Outlet. The Outlet always receives exactly what was dispatched.
- **Why:** The requirement says "dispatched", which implies goods on the way. Two steps is how real ERPs model transfers. Handling short or damaged deliveries isn't needed to show the flow.
- **If the other reading was correct:**
  - **Instant transfer:** merge Dispatch and Receive into one action.
  - **Short deliveries:** let Receive take a smaller quantity and record the difference as a loss.

### A6. Orders are entered in our app, not read from Shopify

- **Assumed:** All orders are created in our app through one form, with a channel of online or in person at the shop. Customer details are a name, plus an address for online orders.
- **Why:** Shopify was hinted only as a product source. Reading Shopify orders would add webhooks and order syncing for little demo value, and in-shop orders wouldn't come from Shopify anyway.
- **If the other reading was correct (online orders come from the Shopify storefront):** add an orders/create webhook that turns each Shopify order into an online order in our app. Everything after order creation stays the same.

### A7. "Process single order from both domain" means unified orders plus split fulfilment

- **Assumed:** Orders from both channels live in one system and one list. One order can be fulfilled from both locations, such as 2 units from the Warehouse and 1 from the Outlet.
- **Why:** "single order from both domain" reads most naturally as one order served by both locations. Split fulfilment includes the simpler reading as a special case: an order served entirely by one location.
- **If the other reading was correct (each order is fulfilled by exactly one location, either one):** limit allocation to a single location per order. The data model stays the same.

### A8. Things deliberately out of scope

- **Assumed:** We leave out payments, tax, discounts, shipping charges, returns and refunds, customer accounts, shipping carriers and tracking, stock counts and adjustments, purchase orders, multiple currencies, and user roles.
- **Why:** None of these appear in the requirement. Each would cost a slice and dilute the core flow: inbound → transfer → orders fulfilled from both locations.
- **If the other reading was correct:** Stock adjustments would be the first to add back, as one more stock movement type. The others are separate features.

### A9. Order lines carry a unit price copied at order time

- **Assumed:** Each order line stores a unit price copied from the variant's Shopify price when the order is created. The app shows line totals and an order total, but no tax, discounts or payment.
- **Why:** An order system without amounts looks unfinished. Copying the price means old orders keep their amounts after a price change in Shopify.
- **If the other reading was correct:**
  - **No prices at all:** hide the price columns.
  - **Full pricing:** add tax and discount lines to the order total.

### A10. One shared demo login, no roles

- **Assumed:** The Vercel demo is protected by Supabase Auth with one email/password demo account. Everyone can do everything.
- **Why:** The demo is on a public URL, so the data shouldn't be open to anyone. Roles aren't in the requirement.
- **If the other reading was correct (warehouse staff and outlet staff see different things):** add a role or location to each user and restrict screens and actions by it.

### A11. A Shopify development store is created for this project

- **Assumed:** No Shopify store existed, so we created a development store in Shopify's Dev Dashboard and filled it with sample products. Our app reads it through a Dev Dashboard app with only the `read_products` scope. The app gets short-lived access tokens (24 hours) with the client-credentials grant, because Shopify no longer lets new stores create admin custom apps with a permanent token (as of January 1, 2026).
- **Why:** We needed a real Shopify source to show the headless integration.
- **If the other reading was correct (the company's real store is the source):** only the store domain and credentials change. The sync code stays the same.
- **Verified (2026-12-19, dev store `erp-oms-demo`):** the token request works as form-encoded (`application/x-www-form-urlencoded`) with `grant_type=client_credentials`, as in Shopify's docs; nothing differs from the spec. The first run (before A24 filtered to Active products) returned 17 products and 26 variants, and 23 of those variants have no SKU, so null SKUs are the normal case for this store.

### A12. Allocation is proposed from the home location first, and the user can edit it

- **Assumed:** When an order is entered, the app proposes an allocation. It takes as much as possible from the channel's home location (Online → Warehouse, In-store → Outlet), then the rest from the other location. The user can change the per-location quantities before confirming.
- **Why:** This serves each channel from its natural location, and uses the other location only when needed. Being able to edit the proposal shows split fulfilment clearly in the demo.
- **If the other reading was correct:**
  - **Fully automatic allocation:** remove the editing.
  - **A different rule** (e.g. always Warehouse first, or nearest stock): replace the proposal function. Nothing else changes.

### A13. Confirming an order reserves its stock

- **Assumed:** Confirming an order reserves the allocated quantities at each location until that location's fulfilment is done. New orders and dispatches can only use available stock (stock level minus reserved).
- **Why:** Without reservations, two orders could be promised the same units that are still on the shelf.
- **If the other reading was correct (no reservations; first to fulfil wins):** drop reserved from the available calculation, and check stock only when a fulfilment is completed.

### A14. No backorders, and stock never goes negative

- **Assumed:** An order can't be confirmed if available stock across both locations is less than the quantity ordered. A dispatch can't be larger than the Warehouse's available stock.
- **Why:** Backorders need a waiting queue and re-allocation when stock arrives. That's a feature of its own, and not in the requirement.
- **If the other reading was correct (backorders allowed):** let orders confirm with an unallocated remainder, and allocate it when new goods receipts arrive.

### A15. A fulfilment is completed all at once

- **Assumed:** Each order has one fulfilment per location it uses. A fulfilment goes from Pending to Fulfilled in one step: there is no partly-picked fulfilment.
- **Why:** Partial picking needs per-line progress tracking and adds little to the demo. Split fulfilment already shows partial progress at the order level (Partially fulfilled).
- **If the other reading was correct (partial picks):** record fulfilled quantities per fulfilment line, and add a Partially fulfilled status to the fulfilment.

### A16. No draft orders

- **Assumed:** Saving the order form confirms the order straight away (allocation plus reservation).
- **Why:** Drafts add a status, an edit flow and stale-allocation problems, for no benefit in the demo.
- **If the other reading was correct (drafts needed):** add a Draft status that reserves nothing until it's confirmed.

### A17. Variants deleted in Shopify are archived, not deleted

- **Assumed:** On re-sync, the title, SKU and price of existing variants are updated. A variant missing from Shopify is archived: hidden from new orders and goods receipts, but kept for history.
- **Why:** Stock movements and order lines reference variants, so deleting one would break history.
- **If the other reading was correct (archived variants should disappear entirely):** this isn't safe with a stock ledger. We'd keep archiving, and also hide archived variants from history screens.

### A18. One currency, taken from the Shopify store

- **Assumed:** All prices are in the Shopify store's default currency, read during sync.
- **Why:** The requirement mentions no currencies. Shopify returns variant prices in the store's default currency.
- **Verified (2026-12-19):** the Admin GraphQL field `shop.currencyCode` exists on API `2026-10` and returned `PKR` for the dev store, as specified. Variant `price` came back as a decimal string, converted to a number.
- **If the other reading was correct (multiple currencies):** store a currency on every price and order, and add exchange rates. Order totals would then be per currency.

### A19. Orders can be cancelled only before any fulfilment is done

- **Assumed:** An order can be cancelled only while it is Confirmed. Cancelling cancels its pending fulfilments, which frees the reserved stock. Once any fulfilment is Fulfilled, the order can't be cancelled.
- **Why:** After a fulfilment the goods have left the location. Reversing that is a return, which is out of scope (A8).
- **If the other reading was correct (cancel a partially fulfilled order):** cancel only its pending fulfilments and add a "Closed short" status. Returns for goods already fulfilled would be a separate feature.

### A20. Confirmed orders can't be edited

- **Assumed:** Changing an order means cancelling it and entering it again.
- **Why:** Editing would need re-allocation, re-reservation and re-checking stock, which is a lot of edge cases for little demo value.
- **If the other reading was correct (orders are editable):** allow editing only while Confirmed, re-running allocation and the stock check in the same transaction.

### A21. Saving a stock transfer dispatches it immediately

- **Assumed:** A new stock transfer is Dispatched as soon as it's saved: stock leaves the Warehouse and is in transit. "Receive" at the Outlet is a separate, later action. There are no draft transfers, and transfers never reserve stock.
- **Why:** In the requirement, the Warehouse simply "dispatched some qty". A draft or approval step adds a status with no demo value.
- **If the other reading was correct (transfers are requested or approved before dispatch):** add Requested and Approved statuses that reserve Warehouse stock until Dispatch.

### A22. Seed products stand in for Shopify until the last slice

- **Assumed:** Slices 1–5 are built and demoed on seed products, which have no Shopify ID. Shopify sync is built last. Sync only archives variants that came from Shopify, so seed variants are never touched. Before the real demo, we run the reset command and remove seed products, so the catalogue is Shopify-only.
- **Why:** The core requirement is inbound, transfers and orders. Shopify setup needs manual steps outside the code. If the Shopify slice runs out of time, the demo still works end to end on seed products.
- **If the other reading was correct (Shopify is the core of the task):** move the sync slice to straight after the skeleton. No design change is needed.

### A23. Hosted Supabase only: one project for the app, one for tests

- **Assumed:** There's no local Supabase or Docker. "erp-oms" serves the app and the Vercel demo. "erp-oms-test" is used only by the Vitest integration tests. Both get the same schema from the same migration files, pushed with the Supabase CLI (via npx), linked to each project in turn.
- **Why:** This avoids running Docker locally. Tests run against the same kind of hosted Postgres the demo uses, and can never wipe or pollute demo data.
- **If the other reading was correct (local development database):** run `supabase start` and point the tests at it. The migrations and tests stay the same.

### A24. Only ACTIVE Shopify products are live

- **Assumed:** Sync asks Shopify only for products with status ACTIVE. Variants of draft or archived Shopify products are therefore absent from the list, and the sync archives them like any other missing variant (A17).
- **Why:** A product that is not Active in Shopify is not for sale, so it should not be orderable here. This reuses the existing rule and needs no extra code path.
- **If the other reading was correct (draft products should also be sellable here):** drop the status filter in the Shopify client.
- **Limit:** sync reads up to 100 variants per product. A product with more makes the sync fail with a clear error instead of archiving the variants it could not read.

### A25. Shopify webhooks trigger a full, idempotent sync

- **Assumed:** `POST /api/shopify/webhooks` handles `products/create`, `products/update` and `products/delete`. It checks the HMAC signature (401 if bad), answers 200 at once, and then runs the same full catalogue sync as the Sync button, using the service-role key (there is no signed-in user). The webhook body is not used to patch one product.
- **Why:** The sync is already idempotent and serialised by an advisory lock (A2, A24), so duplicate, retried or out-of-order deliveries and bursts of events are harmless: the last sync wins and converges on Shopify's state. A deleted product needs no special case: it is simply absent from the list, so its variants are archived (A17). The catalogue is small, so a full sync per event is cheap.
- **Limit:** Because the sync runs after the 200, a failed sync is only logged (Vercel logs) and Shopify does not retry it. The manual Sync button is the fallback.
- **If the other reading was correct (patch one product from the payload):** add a per-product upsert function and use the payload; the route and HMAC check stay the same.

### A26. Lists page on the server; timestamps show in Asia/Karachi
- **Decision:** Orders, Goods receipts, Stock transfers, Fulfilments and the stock movement history load 20 rows per page (`?page=`, Supabase `range` + exact count). The Orders channel/status and Fulfilments location filters live in the URL and are applied in the query, so they combine with paging; changing one drops `page`. A page past the end redirects to page 1. Inventory and Products still search client-side (small, fully loaded lists).
- **Why:** Orders and movements grow without bound; a URL-based state is shareable and survives refresh.
- **Time:** timestamps (stored as UTC `timestamptz`) render in the fixed zone `Asia/Karachi` (labelled PKT) so the server render and the browser agree, with no hydration mismatch. Arrival dates (`received_on`) are plain dates and are not converted.
- **If the other reading was correct (each viewer's own zone):** format in a client component after mount, or store a user time zone.
