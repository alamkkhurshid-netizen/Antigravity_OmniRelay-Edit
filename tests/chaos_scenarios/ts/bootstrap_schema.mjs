import fs from "node:fs";
import path from "node:path";
import pg from "pg";

const PG_URI = process.env.CHAOS_PG_URI || "postgres://postgres:postgres@127.0.0.1:55432/postgres";
const url = new URL(PG_URI);
if (!["127.0.0.1", "localhost"].includes(url.hostname)) {
  throw new Error(`[SAFETY] Refusing to bootstrap non-local Postgres target: ${url.hostname}`);
}

const migrationsDir = path.resolve(process.cwd(), "supabase/migrations");
const files = fs
  .readdirSync(migrationsDir)
  .filter((f) => f.endsWith(".sql"))
  .sort();

const client = new pg.Client({ connectionString: PG_URI });
await client.connect();

// Ensure supabase_migrations, private, billing, storage & extensions exist (vector in public matches initial_schema)
await client.query(`
  CREATE SCHEMA IF NOT EXISTS private;
  CREATE SCHEMA IF NOT EXISTS billing;
  CREATE SCHEMA IF NOT EXISTS extensions;
  CREATE SCHEMA IF NOT EXISTS storage;
  CREATE EXTENSION IF NOT EXISTS pgcrypto WITH SCHEMA extensions;
  CREATE EXTENSION IF NOT EXISTS btree_gist WITH SCHEMA extensions;
  CREATE EXTENSION IF NOT EXISTS "uuid-ossp" WITH SCHEMA extensions;
  CREATE EXTENSION IF NOT EXISTS vector WITH SCHEMA public;
  CREATE EXTENSION IF NOT EXISTS citext WITH SCHEMA extensions;
  CREATE EXTENSION IF NOT EXISTS pg_trgm WITH SCHEMA extensions;
  DO $$
  BEGIN
    CREATE TABLE IF NOT EXISTS storage.buckets (
      id text PRIMARY KEY,
      name text NOT NULL,
      public boolean DEFAULT false,
      file_size_limit bigint,
      allowed_mime_types text[],
      created_at timestamptz DEFAULT now()
    );
    CREATE TABLE IF NOT EXISTS storage.objects (
      id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
      bucket_id text,
      name text,
      owner uuid,
      metadata jsonb DEFAULT '{}'::jsonb,
      created_at timestamptz DEFAULT now()
    );
  EXCEPTION WHEN insufficient_privilege THEN
    NULL;
  END $$;
  DO $$
  BEGIN
    CREATE OR REPLACE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql STABLE AS $f$
      SELECT nullif(coalesce(current_setting('request.jwt.claim.sub', true), current_setting('request.jwt.claims', true)::jsonb->>'sub'), '')::uuid;
    $f$;
  EXCEPTION WHEN insufficient_privilege THEN
    NULL;
  END $$;
`);

// Grant PostgREST roles access
await client.query(`
  DO $$
  BEGIN
    IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') THEN CREATE ROLE anon NOLOGIN; END IF;
    IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') THEN CREATE ROLE authenticated NOLOGIN; END IF;
    IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'service_role') THEN CREATE ROLE service_role NOLOGIN BYPASSRLS; END IF;
  END $$;
  GRANT USAGE ON SCHEMA public, billing TO anon, authenticated, service_role;
`);

let applied = 0;
let skipped = 0;
const failures = [];

for (const file of files) {
  const sql = fs.readFileSync(path.join(migrationsDir, file), "utf8");
  try {
    await client.query("BEGIN;");
    await client.query(sql);
    await client.query("COMMIT;");
    applied++;
  } catch (err) {
    await client.query("ROLLBACK;").catch(() => {});
    // Ignore benign re-run/extension-owner errors during full replay, log everything else
    const msg = String(err?.message || err);
    if (
      /already exists|does not exist.*vault|cannot drop.*required|duplicate key|extension.*already/i.test(
        msg
      )
    ) {
      skipped++;
      failures.push({ file, reason: msg.slice(0, 140) });
    } else {
      skipped++;
      failures.push({ file, reason: msg.slice(0, 180) });
    }
  }
}

// Re-apply latest hardening migration explicitly to guarantee exact final state
const latest = path.join(migrationsDir, "20270101030000_converged_audit_hardening.sql");
if (fs.existsSync(latest)) {
  await client.query(fs.readFileSync(latest, "utf8"));
}

// Ensure service_role & postgres can read/write everything via PostgREST + disable auto-seed trigger only during tests if needed
await client.query(`
  GRANT ALL PRIVILEGES ON ALL TABLES IN SCHEMA public, billing TO service_role;
  GRANT ALL PRIVILEGES ON ALL SEQUENCES IN SCHEMA public, billing TO service_role;
  GRANT ALL PRIVILEGES ON ALL FUNCTIONS IN SCHEMA public, billing TO service_role;
  ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT ALL ON TABLES TO service_role;
  ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT ALL ON SEQUENCES TO service_role;
  NOTIFY pgrst, 'reload schema';
`);

const tblCountRes = await client.query(
  "SELECT count(*)::int AS cnt FROM information_schema.tables WHERE table_schema = 'public';"
);
console.log(
  JSON.stringify(
    {
      total: files.length,
      applied,
      skipped,
      public_tables: tblCountRes.rows[0].cnt,
      sample_skipped: failures.slice(0, 8),
    },
    null,
    2
  )
);

await client.end();
