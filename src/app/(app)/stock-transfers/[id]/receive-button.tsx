"use client";

import { useActionState } from "react";
import { Button } from "@/components/ui/button";
import { receiveStockTransfer, type ReceiveState } from "./actions";

export function ReceiveButton({ id }: { id: number }) {
  const [state, action, pending] = useActionState<ReceiveState, FormData>(receiveStockTransfer.bind(null, id), {});
  return (
    <form action={action} className="flex items-center gap-3">
      {state.error && (
        <p role="alert" className="text-sm text-destructive">
          {state.error}
        </p>
      )}
      <Button type="submit" disabled={pending}>
        {pending ? "Receiving…" : "Receive at Outlet"}
      </Button>
    </form>
  );
}
