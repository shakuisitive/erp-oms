"use server";

import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";

export type OrderState = { error?: string };

export type ProposedLine = {
  variant_id: number;
  quantity: number;
  shortfall: number;
  allocation: { location_id: number; location_code: string; location_name: string; available: number; quantity: number }[];
};

export async function proposeAllocationAction(
  channel: string,
  lines: { variant_id: number; quantity: number }[],
): Promise<ProposedLine[] | null> {
  if (lines.length === 0) return [];
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("propose_allocation", { p_channel: channel, p_lines: lines });
  if (error) return null;
  return data as ProposedLine[];
}

export async function confirmOrder(_prev: OrderState, formData: FormData): Promise<OrderState> {
  let payload: { channel: string; customer_name: string; customer_address: string; lines: unknown[] };
  try {
    payload = JSON.parse(String(formData.get("payload")));
  } catch {
    return { error: "Could not read the order. Please try again." };
  }
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("confirm_order", {
    p_channel: payload.channel,
    p_customer_name: payload.customer_name,
    p_customer_address: payload.customer_address,
    p_lines: payload.lines,
  });
  if (error) {
    return { error: error.code === "P0001" ? error.message : "Could not confirm the order. Please try again." };
  }
  redirect(`/orders/${data}`);
}
