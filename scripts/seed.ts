import { config } from "dotenv";
import { createClient } from "@supabase/supabase-js";
import { seed } from "./seed-lib";

config({ path: ".env.local" });

const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
const demoEmail = process.env.DEMO_USER_EMAIL;
const demoPassword = process.env.DEMO_USER_PASSWORD;
if (!url || !key || !demoEmail || !demoPassword || [url, key, demoPassword].some((v) => v.includes("REPLACE_ME"))) {
  console.error("Fill in NEXT_PUBLIC_SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, DEMO_USER_EMAIL and DEMO_USER_PASSWORD in .env.local");
  process.exit(1);
}

const db = createClient(url, key, { auth: { persistSession: false } });
seed(db, { demoEmail, demoPassword }).then(
  () => console.log("Seed complete."),
  (e) => {
    console.error("Seed failed:", e.message);
    process.exit(1);
  },
);
