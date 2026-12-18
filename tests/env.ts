import { config, parse } from "dotenv";
import { existsSync, readFileSync } from "node:fs";

config({ path: ".env.test.local", quiet: true });

/** Throws unless the env points at the test project and not the app project. */
export function assertTestProject() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL ?? "";
  const missing = ["NEXT_PUBLIC_SUPABASE_URL", "NEXT_PUBLIC_SUPABASE_ANON_KEY", "SUPABASE_SERVICE_ROLE_KEY", "APP_PROJECT_REF"].filter(
    (k) => !process.env[k] || process.env[k]!.includes("REPLACE_ME"),
  );
  if (missing.length) throw new Error(`Fill in .env.test.local: ${missing.join(", ")}`);

  const appUrls = [`https://${process.env.APP_PROJECT_REF}.supabase.co`];
  // Also compare with the app project's own URL, if .env.local exists.
  if (existsSync(".env.local")) {
    const appUrl = parse(readFileSync(".env.local"))["NEXT_PUBLIC_SUPABASE_URL"];
    if (appUrl) appUrls.push(appUrl);
  }
  const norm = (u: string) => u.replace(/\/+$/, "").toLowerCase();
  if (appUrls.some((a) => norm(a) === norm(url))) {
    throw new Error("Refusing to run: NEXT_PUBLIC_SUPABASE_URL points at the app project (erp-oms), not erp-oms-test.");
  }
}
