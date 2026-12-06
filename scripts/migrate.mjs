// Applies SQL migrations in db/migrations (in filename order) exactly once,
// then optionally resets the isolated demo workspace (SEED_DEMO=true).
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import pg from "pg";
import { seedDemo } from "./seed-demo.mjs";
import { selfTest } from "./selftest.mjs";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const dir = path.join(__dirname, "..", "db", "migrations");

if (!process.env.DATABASE_URL) {
  console.error("[migrate] DATABASE_URL is not set");
  process.exit(1);
}

const client = new pg.Client({
  connectionString: process.env.DATABASE_URL,
  ssl: process.env.DATABASE_SSL === "true" ? { rejectUnauthorized: false } : undefined,
  options: "-c timezone=Asia/Manila",
});

async function connectWithRetry(attempts = 10) {
  for (let i = 1; i <= attempts; i++) {
    try {
      await client.connect();
      return;
    } catch (err) {
      console.warn(`[migrate] database not ready (attempt ${i}/${attempts}): ${err.message}`);
      await new Promise((r) => setTimeout(r, 3000));
    }
  }
  throw new Error("could not connect to database");
}

async function main() {
  await connectWithRetry();
  await client.query("select pg_advisory_lock(727274)");
  try {
    await client.query(`create table if not exists schema_migrations (
      name text primary key,
      applied_at timestamptz not null default now()
    )`);
    const { rows } = await client.query("select name from schema_migrations");
    const applied = new Set(rows.map((r) => r.name));
    const files = fs.readdirSync(dir).filter((f) => f.endsWith(".sql")).sort();
    for (const file of files) {
      if (applied.has(file)) continue;
      const sql = fs.readFileSync(path.join(dir, file), "utf8");
      console.log(`[migrate] applying ${file}`);
      await client.query("begin");
      try {
        await client.query(sql);
        await client.query("insert into schema_migrations (name) values ($1)", [file]);
        await client.query("commit");
      } catch (err) {
        await client.query("rollback");
        throw new Error(`${file}: ${err.message}`);
      }
    }
    console.log("[migrate] schema up to date");

    if (process.env.SEED_DEMO === "true") {
      await seedDemo(client);
      console.log("[migrate] demo workspace reset");
    }
    if (process.env.SELF_TEST === "true") {
      // Never blocks startup; results are written to the deploy logs.
      await selfTest(client).catch((err) => console.error("[selftest] crashed:", err));
    }
  } finally {
    await client.query("select pg_advisory_unlock(727274)").catch(() => {});
    await client.end();
  }
}

main().catch((err) => {
  console.error("[migrate] failed:", err);
  process.exit(1);
});
