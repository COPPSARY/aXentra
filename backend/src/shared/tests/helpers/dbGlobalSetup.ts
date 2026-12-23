import http from "node:http";
import pg from "pg";
import { migrate } from "../../../cli/migrate.js";
import {
  DB_TEST_API_PORT,
  DB_TEST_DATABASE_URL,
  DB_TEST_POSTGREST_URL,
} from "./dbTestEnv.js";

const LOCAL_HOSTS = new Set(["localhost", "127.0.0.1"]);

/** Creates the roles a Supabase project already has. */
const createSupabaseRoles = async (client: pg.Client) => {
  await client.query(`
    DO $$ BEGIN
      IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') THEN
        CREATE ROLE anon;
      END IF;
      IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'service_role') THEN
        CREATE ROLE service_role BYPASSRLS;
      END IF;
    END $$;
    ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT ALL ON TABLES TO anon, service_role;
    ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT ALL ON SEQUENCES TO anon, service_role;
    GRANT USAGE ON SCHEMA public TO anon, service_role;
  `);
};

/**
 * supabase-js calls `/rest/v1/...`; PostgREST serves the same API at its root.
 * There is no file storage: every bucket is reported as present and uploads fail.
 */
const startApiProxy = async () => {
  const target = new URL(DB_TEST_POSTGREST_URL);
  const server = http.createServer((req, res) => {
    if (req.url?.startsWith("/storage/v1/")) {
      const isBucketLookup = req.method === "GET" && req.url.startsWith("/storage/v1/bucket/");
      res.writeHead(isBucketLookup ? 200 : 501, { "Content-Type": "application/json" });
      res.end(isBucketLookup ? '{"id":"test","name":"test"}' : '{"message":"No storage in tests"}');
      return;
    }
    const upstream = http.request(
      {
        host: target.hostname,
        port: target.port,
        method: req.method,
        path: (req.url || "/").replace(/^\/rest\/v1/, ""),
        headers: req.headers,
      },
      (reply) => {
        res.writeHead(reply.statusCode ?? 502, reply.headers);
        reply.pipe(res);
      }
    );
    upstream.on("error", () => res.writeHead(502).end());
    req.pipe(upstream);
  });
  await new Promise<void>((resolve) => server.listen(DB_TEST_API_PORT, "127.0.0.1", resolve));
  return server;
};

const waitForFunction = async (name: string) => {
  for (let attempt = 0; attempt < 60; attempt += 1) {
    const response = await fetch(DB_TEST_POSTGREST_URL).catch(() => null);
    if (response?.ok && (await response.text()).includes(`/rpc/${name}`)) return;
    await new Promise((resolve) => setTimeout(resolve, 250));
  }
  throw new Error(`PostgREST at ${DB_TEST_POSTGREST_URL} did not load the schema`);
};

export default async function setup() {
  const { hostname, pathname } = new URL(DB_TEST_DATABASE_URL);
  if (!LOCAL_HOSTS.has(hostname) || !pathname.includes("test")) {
    throw new Error(
      "Database tests delete all data. They only run on a local database with 'test' in its name, " +
        `not on ${hostname}${pathname}`
    );
  }

  const client = new pg.Client({ connectionString: DB_TEST_DATABASE_URL });
  await client.connect();
  await client.query("DROP SCHEMA public CASCADE; CREATE SCHEMA public;");
  await createSupabaseRoles(client);
  await client.end();

  await migrate(DB_TEST_DATABASE_URL, { log: () => {} });
  const server = await startApiProxy();
  await waitForFunction("create_asset_loan");

  return async () => {
    await new Promise((resolve) => server.close(resolve));
  };
}
