# Stock rules live in Postgres functions, not in Next.js

Every action that changes stock or reservations is one Postgres function, called from Next.js through Supabase RPC. The actions are: create goods receipt, dispatch transfer, receive transfer, confirm order, mark fulfilment fulfilled, and cancel order. Each function locks the variants it touches, checks the rules (no negative stock, no backorders, valid status changes) and writes the documents and stock movements, all in a single transaction. We put the rules here because ADR 0001 derives available stock from other rows. A check done in Next.js and written later lets two concurrent orders both see the same available stock and oversell. Inside one locked transaction, that race can't happen.

## Considered Options

- **Rules in Next.js server actions, with separate queries to check and write:** more familiar to most Next.js developers, but racy without database locks, and Supabase's client API has no multi-statement transactions. Rejected.
- **Rules in Next.js using a direct Postgres connection and an explicit transaction:** works, but bypasses Supabase's client and splits the data access style. Rejected for a small demo.

## Consequences

- Business rules are written in SQL (plpgsql) and kept in migrations. Next.js handles input validation and screens only.
- The rules are tested with integration tests against a real Postgres, not mocks: a separate hosted Supabase project ("erp-oms-test") that gets the same migrations as the app project ("erp-oms"), so tests never touch demo data.
