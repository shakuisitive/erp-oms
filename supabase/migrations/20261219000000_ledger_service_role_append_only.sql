-- The ledger is append-only for every role, including service_role (ADR 0001).
-- service_role keeps select and insert. reset_data() is security definer (owned by the
-- migration role), so it can still truncate the ledger.
revoke update, delete, truncate on public.stock_movements from service_role;
