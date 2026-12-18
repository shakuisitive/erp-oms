"use client";

import { useActionState } from "react";
import { Button } from "@/components/ui/button";
import { markFulfilled, type FulfilState } from "./actions";

export function FulfilButton({ id }: { id: number }) {
  const [state, action, pending] = useActionState<FulfilState, FormData>(markFulfilled.bind(null, id), {});
  return (
    <form action={action} className="flex items-center gap-3">
      {state.error && (
        <p role="alert" className="text-sm text-destructive">
          {state.error}
        </p>
      )}
      <Button type="submit" disabled={pending}>
        {pending ? "Marking…" : "Mark fulfilled"}
      </Button>
    </form>
  );
}
