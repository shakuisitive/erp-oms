"use client";

import { useActionState } from "react";
import { Button } from "@/components/ui/button";
import { cancelOrder, type CancelState } from "./actions";

export function CancelButton({ id }: { id: number }) {
  const [state, action, pending] = useActionState<CancelState, FormData>(cancelOrder.bind(null, id), {});
  return (
    <form action={action} className="flex items-center gap-3">
      {state.error && (
        <p role="alert" className="text-sm text-destructive">
          {state.error}
        </p>
      )}
      <Button type="submit" variant="destructive" disabled={pending}>
        {pending ? "Cancelling…" : "Cancel order"}
      </Button>
    </form>
  );
}
