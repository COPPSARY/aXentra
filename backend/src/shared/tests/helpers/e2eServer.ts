/**
 * Runs the real backend on port 5000 against a fresh local test database, for
 * the browser tests in `frontend/e2e`. Needs the same Postgres and PostgREST as
 * `npm run test:db`.
 */
import { DB_TEST_ENV } from "./dbTestEnv.js";

// Set before the application loads, so a local .env cannot point it at a real
// project or mail server.
Object.assign(process.env, DB_TEST_ENV, {
  NODE_ENV: "development",
  PORT: "5000",
  FRONTEND_URL: "http://localhost:4200",
  JWT_SECRET: "e2e-only-secret",
  SMTP_HOST: "127.0.0.1",
  SMTP_PORT: "1",
  SMTP_USER: "",
  SMTP_PASS: "",
});

const { default: resetDatabase } = await import("./dbGlobalSetup.js");
await resetDatabase();

const { supabase } = await import("../../../config/supabase.js");
const { User } = await import("../../../features/users/models/userModel.js");

const insert = async (table: string, row: object) => {
  const { data, error } = await supabase.from(table).insert(row).select("*").single();
  if (error) throw new Error(`Seeding ${table} failed: ${error.message}`);
  return data;
};

await insert("users", {
  username: "e2e_admin",
  first_name: "Test",
  last_name: "Admin",
  email: "e2e@example.com",
  password: await User.hashPassword("E2e-password-1"),
  role: "super_admin",
});
const { location_id } = await insert("locations", { name: "HQ", address: "1 Main St" });
await insert("profile", { full_name: "Jane Borrower", phone: "012345678", location_id });
const { asset_type_id } = await insert("asset_type", {
  name: "Laptop",
  type_key: "laptop",
  location_id,
});
await insert("product", { product_name: "Latitude 5420", asset_type_id, location_id });

await import("../../../server.js");
