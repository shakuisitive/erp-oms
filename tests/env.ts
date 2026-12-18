import { config } from "dotenv";

config({ path: ".env.test.local", quiet: true });

/** Throws unless the env points at the test project. */
export function assertTestProject() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL ?? "";
  const appRef = process.env.APP_PROJECT_REF ?? "";
  const missing = ["NEXT_PUBLIC_SUPABASE_URL", "NEXT_PUBLIC_SUPABASE_ANON_KEY", "SUPABASE_SERVICE_ROLE_KEY", "APP_PROJECT_REF"].filter(
    (k) => !process.env[k] || process.env[k]!.includes("REPLACE_ME"),
  );
  if (missing.length) throw new Error(`Fill in .env.test.local: ${missing.join(", ")}`);
  if (url.includes(appRef)) {
    throw new Error("Refusing to run: NEXT_PUBLIC_SUPABASE_URL points at the app project (erp-oms), not erp-oms-test.");
  }
}
