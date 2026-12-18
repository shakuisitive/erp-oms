# Shopify owns products; this app owns orders and stock

Shopify is the source of truth for products, variants and prices. They're pulled one way, by a manual sync, and are read-only here. This app is the source of truth for stock (goods receipts, stock transfers, fulfilments) and for orders from both channels, Online and In-store. Orders are entered in this app, not read from Shopify. This keeps the headless integration small and easy to demo. It also gives one orders system for both channels, which is the core of the requirement, because in-store orders wouldn't come from Shopify anyway.

## Considered Options

- **Read Online orders from Shopify via webhooks:** realistic for a live store, but it adds webhook handling, idempotency and order mapping for little demo value. This is the first extension if Online orders should come from a Shopify storefront.
- **Manage products in this app:** contradicts the interviewers' "Shopify as a headless source" hint.

## Consequences

- Variants deleted in Shopify are archived here, not deleted, because stock movements and order lines still reference them.
- Order lines copy the variant price at order time, so later price changes in Shopify don't rewrite past orders.
