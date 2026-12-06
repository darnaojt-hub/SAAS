import { Pool, types } from "pg";

// numeric -> number, bigint -> number, date -> 'YYYY-MM-DD' string
types.setTypeParser(1700, (v: string) => parseFloat(v));
types.setTypeParser(20, (v: string) => parseInt(v, 10));
types.setTypeParser(1082, (v: string) => v);

declare global {
  // eslint-disable-next-line no-var
  var __fixtrackPool: Pool | undefined;
}

function pool(): Pool {
  if (globalThis.__fixtrackPool) return globalThis.__fixtrackPool;
  const connectionString = process.env.DATABASE_URL;
  if (!connectionString) throw new Error("DATABASE_URL is not set");
  const p = new Pool({
    connectionString,
    max: Number(process.env.DB_POOL_MAX ?? 10),
    idleTimeoutMillis: 30_000,
    ssl: process.env.DATABASE_SSL === "true" ? { rejectUnauthorized: false } : undefined,
    options: "-c timezone=Asia/Manila",
  });
  p.on("error", (err: Error) => console.error("[db] idle client error", err));
  globalThis.__fixtrackPool = p;
  return p;
}

export type Row = Record<string, unknown>;

export interface Db {
  q<T = Row>(text: string, params?: unknown[]): Promise<T[]>;
  one<T = Row>(text: string, params?: unknown[]): Promise<T | null>;
}

interface Queryable {
  query(text: string, values?: unknown[]): Promise<{ rows: unknown[] }>;
}

function wrap(c: Queryable): Db {
  return {
    async q<T = Row>(text: string, params: unknown[] = []): Promise<T[]> {
      const r = await c.query(text, params);
      return r.rows as T[];
    },
    async one<T = Row>(text: string, params: unknown[] = []): Promise<T | null> {
      const r = await c.query(text, params);
      return (r.rows[0] as T | undefined) ?? null;
    },
  };
}

/** Privileged connection (table owner). Use only for auth, platform-admin and token-scoped public reads. */
export const db: Db = {
  q: (text, params) => wrap(pool() as unknown as Queryable).q(text, params),
  one: (text, params) => wrap(pool() as unknown as Queryable).one(text, params),
};

/** Privileged transaction. */
export async function tx<T>(fn: (d: Db) => Promise<T>): Promise<T> {
  const client = await pool().connect();
  try {
    await client.query("begin");
    const result = await fn(wrap(client as unknown as Queryable));
    await client.query("commit");
    return result;
  } catch (err) {
    await client.query("rollback").catch(() => {});
    throw err;
  } finally {
    client.release();
  }
}

/**
 * Tenant-scoped transaction. Switches to the restricted `fixtrack_app` role and
 * pins `app.business_id`, so Postgres row-level security only exposes rows that
 * belong to this business — even if a query forgets its WHERE clause.
 * Never call redirect() inside `fn`: it throws and would roll the transaction back.
 */
export async function tenantTx<T>(businessId: string, fn: (d: Db) => Promise<T>): Promise<T> {
  const client = await pool().connect();
  try {
    await client.query("begin");
    await client.query("set local role fixtrack_app");
    await client.query("select set_config('app.business_id', $1, true)", [businessId]);
    const result = await fn(wrap(client as unknown as Queryable));
    await client.query("commit");
    return result;
  } catch (err) {
    await client.query("rollback").catch(() => {});
    throw err;
  } finally {
    client.release();
  }
}
