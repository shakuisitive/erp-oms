import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { assertTestProject } from "./env";
import { seed } from "../scripts/seed-lib";

assertTestProject();

const url = process.env.NEXT_PUBLIC_SUPABASE_URL!;
const anon = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!;
const noSession = { auth: { persistSession: false, autoRefreshToken: false } };

export const email = process.env.DEMO_USER_EMAIL ?? "test@example.com";
export const password = process.env.DEMO_USER_PASSWORD!;

export const serviceClient = () => createClient(url, process.env.SUPABASE_SERVICE_ROLE_KEY!, noSession);
export const anonClient = () => createClient(url, anon, noSession);

// One sign-in per test file: signing in per test trips Supabase's auth rate limit.
let session: Promise<SupabaseClient> | undefined;
export function loggedInClient(): Promise<SupabaseClient> {
  session ??= (async () => {
    const c = anonClient();
    const { error } = await c.auth.signInWithPassword({ email, password });
    if (error) throw new Error(`Login failed: ${error.message}`);
    return c;
  })();
  return session;
}

export async function seedTestProject() {
  await seed(serviceClient(), { demoEmail: email, demoPassword: password });
}

/** Every test file that touches documents or stock starts from a clean erp-oms-test. */
export async function resetTestProject() {
  const { error } = await serviceClient().rpc("reset_data", { p_include_catalogue: false });
  if (error) throw new Error(`Reset failed: ${error.message}`);
  await seedTestProject();
}

export async function variantIds(): Promise<number[]> {
  const { data, error } = await serviceClient().from("variants").select("id").is("archived_at", null).order("id");
  if (error) throw new Error(error.message);
  return data!.map((v) => v.id);
}

export async function receive(db: SupabaseClient, lines: { variant_id: number; quantity: number }[], supplier = "Acme") {
  return db.rpc("create_goods_receipt", { p_supplier: supplier, p_received_on: "2026-12-01", p_lines: lines });
}

export async function dispatch(db: SupabaseClient, lines: { variant_id: number; quantity: number }[]) {
  return db.rpc("dispatch_stock_transfer", { p_lines: lines });
}
