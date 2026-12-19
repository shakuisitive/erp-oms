"use client";

import { useActionState } from "react";
import { RefreshCw } from "lucide-react";
import { Button } from "@/components/ui/button";
import { syncFromShopify, type SyncState } from "./actions";

export function SyncButton({ configured }: { configured: boolean }) {
  const [state, action, pending] = useActionState<SyncState, FormData>(syncFromShopify, {});
  const r = state.result;
  return (
    <form action={action} className="flex flex-col items-end gap-1.5">
      <Button type="submit" disabled={!configured || pending}>
        <RefreshCw className={pending ? "animate-spin" : undefined} />
        {pending ? "Syncing…" : "Sync from Shopify"}
      </Button>
      {!configured && (
        <p className="text-xs text-muted-foreground">
          Set SHOPIFY_STORE_DOMAIN, SHOPIFY_CLIENT_ID and SHOPIFY_CLIENT_SECRET to enable syncing.
        </p>
      )}
      {state.error && (
        <p role="alert" className="max-w-md text-right text-sm text-destructive">
          {state.error}
        </p>
      )}
      {r && (
        <p role="status" className="text-sm text-muted-foreground">
          Synced: {r.created} created, {r.updated} updated, {r.archived} archived.
        </p>
      )}
    </form>
  );
}
