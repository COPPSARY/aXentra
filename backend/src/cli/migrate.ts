/**
 * Applies pending SQL migrations.
 *
 *   npm run migrate          apply every pending migration
 *   npm run migrate:status   list applied and pending migrations, change nothing
 *
 * An empty database gets `schema.sql` first. Applied files are recorded in
 * `public.schema_migrations`. A database set up by hand has no records, so the
 * first run applies every migration again. That is safe: each one is written to
 * be re-runnable.
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import dotenv from "dotenv";
import pg from "pg";

const MIGRATIONS_DIR = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  "../../migrations"
);
/** Any constant works; it only has to be the same for every run. */
const LOCK_ID = 7_214_001;

export interface MigrationReport {
  applied: string[];
  pending: string[];
}

const migrationFiles = () =>
  fs
    .readdirSync(MIGRATIONS_DIR)
    .filter((file) => /^migration_\d{8}_.+\.sql$/.test(file))
    .sort();

const relationExists = async (client: pg.Client, name: string): Promise<boolean> => {
  const { rows } = await client.query<{ found: boolean }>(
    "SELECT to_regclass($1) IS NOT NULL AS found",
    [name]
  );
  return rows[0]?.found ?? false;
};

const readApplied = async (client: pg.Client): Promise<Set<string>> => {
  if (!(await relationExists(client, "public.schema_migrations"))) return new Set();
  const { rows } = await client.query<{ name: string }>(
    "SELECT name FROM public.schema_migrations"
  );
  return new Set(rows.map((row) => row.name));
};

export const migrate = async (
  connectionString: string,
  { statusOnly = false, log = console.log }: {
    statusOnly?: boolean;
    log?: (message: string) => void;
  } = {}
): Promise<MigrationReport> => {
  const client = new pg.Client({ connectionString });
  await client.connect();

  try {
    if (statusOnly) {
      const applied = await readApplied(client);
      const pending = migrationFiles().filter((file) => !applied.has(file));
      return { applied: [...applied].sort(), pending };
    }

    // Held until the connection closes, so two runs cannot overlap.
    await client.query("SELECT pg_advisory_lock($1)", [LOCK_ID]);

    if (!(await relationExists(client, "public.users"))) {
      log("Empty database: applying schema.sql");
      await client.query(fs.readFileSync(path.join(MIGRATIONS_DIR, "schema.sql"), "utf8"));
    }

    await client.query(`
      CREATE TABLE IF NOT EXISTS public.schema_migrations (
        name       TEXT PRIMARY KEY,
        applied_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      );
      ALTER TABLE public.schema_migrations ENABLE ROW LEVEL SECURITY;
    `);

    const applied = await readApplied(client);
    const newlyApplied: string[] = [];
    for (const file of migrationFiles().filter((name) => !applied.has(name))) {
      log(`Applying ${file}`);
      // Each file has its own transaction. If the run stops before the record is
      // written, the file is applied again next time, which is safe.
      await client.query(fs.readFileSync(path.join(MIGRATIONS_DIR, file), "utf8"));
      await client.query("INSERT INTO public.schema_migrations (name) VALUES ($1)", [file]);
      newlyApplied.push(file);
    }

    // Makes the Supabase API pick up new functions and columns.
    await client.query("NOTIFY pgrst, 'reload schema'");
    return { applied: newlyApplied, pending: [] };
  } finally {
    await client.end();
  }
};

const main = async () => {
  dotenv.config();
  const connectionString = process.env.DATABASE_URL;
  if (!connectionString) {
    throw new Error("DATABASE_URL is not set. Use the direct Postgres connection string.");
  }

  const statusOnly = process.argv.includes("--status");
  const report = await migrate(connectionString, { statusOnly });
  if (statusOnly) {
    report.applied.forEach((file) => console.log(`applied  ${file}`));
    report.pending.forEach((file) => console.log(`pending  ${file}`));
    return;
  }
  console.log(
    report.applied.length ? `Applied ${report.applied.length} migration(s).` : "Up to date."
  );
};

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main().catch((error: Error) => {
    console.error(`Migration failed: ${error.message}`);
    process.exitCode = 1;
  });
}
