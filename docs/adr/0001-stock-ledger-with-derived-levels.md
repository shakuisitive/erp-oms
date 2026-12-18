# Stock is a ledger; stock levels and reservations are derived

Every change in stock is recorded as an immutable stock movement: inserted once, never updated or deleted. A stock level (per variant, per location) is never stored. It's computed as the sum of that variant's stock movements at that location. By the same rule, the reserved quantity is computed from the lines of pending fulfilments, the in-transit quantity from the lines of Dispatched stock transfers, and available = stock level − reserved. We chose this so every number on screen can be traced back to the movements or fulfilment lines behind it. There's no stored counter that can drift out of sync with its history, and the full audit trail comes for free, which is what an ERP is expected to provide.

## Considered Options

- **A stored `quantity` column per variant/location, updated on every change:** fast reads, but it can drift from reality, has no history, and causes lost-update bugs when two writes race. Rejected.
- **A stored counter plus a movements log:** history exists, but there are two sources of truth to keep in sync. Rejected.

## Consequences

- Reads aggregate over movements. That's fine at demo scale. At real scale we'd add snapshots or a materialized view, still derived and never hand-edited.
- Rules that depend on available stock (no backorders, no negative stock) must be checked and written in the same database transaction, so two concurrent orders can't both pass the check.
- Fixing a mistake means recording a new, opposite movement, never editing an old one.
