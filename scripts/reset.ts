import { config } from "dotenv";
import { createClient } from "@supabase/supabase-js";

// Usage: npm run reset -- --yes [--catalogue]
// Targets the project in .env.local (the app project). Deletes all documents, lines and stock
// movements and restarts the sequences; --catalogue also removes products and variants.
config({ path: ".env.local" });

const args = process.argv.slice(2);
const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
if (!url || !key || [url, key].some((v) => v.includes("REPLACE_ME"))) {
  console.error("Fill in NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY in .env.local");
  process.exit(1);
}
if (!args.includes("--yes")) {
  console.error(`This deletes all documents and stock movements on ${url}.\nRe-run with --yes to confirm: npm run reset -- --yes [--catalogue]`);
  process.exit(1);
}

const db = createClient(url, key, { auth: { persistSession: false } });
db.rpc("reset_data", { p_include_catalogue: args.includes("--catalogue") }).then(({ error }) => {
  if (error) {
    console.error("Reset failed:", error.message);
    process.exit(1);
  }
  console.log(`Reset complete on ${url}${args.includes("--catalogue") ? " (including products and variants)" : ""}.`);
});
