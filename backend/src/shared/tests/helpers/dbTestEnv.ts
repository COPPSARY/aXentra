import jwt from "jsonwebtoken";

/** Must match the JWT secret PostgREST runs with. For local and CI databases only. */
export const DB_TEST_JWT_SECRET = "axentra-local-test-secret-32-characters";
export const DB_TEST_API_PORT = 55480;
export const DB_TEST_DATABASE_URL =
  process.env.TEST_DATABASE_URL || "postgres://postgres:postgres@127.0.0.1:55432/axentra_test";
export const DB_TEST_POSTGREST_URL =
  process.env.TEST_POSTGREST_URL || "http://127.0.0.1:55433";

const key = (role: string) => jwt.sign({ role }, DB_TEST_JWT_SECRET);

export const DB_TEST_ENV: Record<string, string> = {
  NODE_ENV: "test",
  SUPABASE_URL: `http://127.0.0.1:${DB_TEST_API_PORT}`,
  SUPABASE_KEY: key("anon"),
  SUPABASE_SERVICE_ROLE_KEY: key("service_role"),
};
