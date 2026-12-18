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

export async function loggedInClient(): Promise<SupabaseClient> {
  const c = anonClient();
  const { error } = await c.auth.signInWithPassword({ email, password });
  if (error) throw new Error(`Login failed: ${error.message}`);
  return c;
}

export async function seedTestProject() {
  await seed(serviceClient(), { demoEmail: email, demoPassword: password });
}
