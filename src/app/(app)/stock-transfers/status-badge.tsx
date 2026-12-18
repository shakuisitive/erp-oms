import { Badge } from "@/components/ui/badge";

export function StatusBadge({ status }: { status: string }) {
  return status === "received" ? <Badge variant="secondary">Received</Badge> : <Badge>Dispatched</Badge>;
}

export const fmt = (ts: string | null) => (ts ? ts.slice(0, 16).replace("T", " ") : "—");
