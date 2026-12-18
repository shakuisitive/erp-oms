import { Badge } from "@/components/ui/badge";

export const ORDER_STATUSES = [
  { value: "confirmed", label: "Confirmed" },
  { value: "partially_fulfilled", label: "Partially fulfilled" },
  { value: "fulfilled", label: "Fulfilled" },
  { value: "cancelled", label: "Cancelled" },
] as const;

export const CHANNELS = [
  { value: "online", label: "Online" },
  { value: "in_store", label: "In-store" },
] as const;

export const channelLabel = (c: string) => CHANNELS.find((x) => x.value === c)?.label ?? c;

export function OrderStatusBadge({ status }: { status: string }) {
  const label = ORDER_STATUSES.find((s) => s.value === status)?.label ?? status;
  return <Badge variant={status === "confirmed" ? "default" : status === "cancelled" ? "destructive" : "secondary"}>{label}</Badge>;
}

export function FulfilmentStatusBadge({ status }: { status: string }) {
  const label = status.charAt(0).toUpperCase() + status.slice(1);
  return <Badge variant={status === "pending" ? "default" : status === "cancelled" ? "destructive" : "secondary"}>{label}</Badge>;
}
