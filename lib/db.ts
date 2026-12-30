import "server-only";
import { migrations } from "./schema";

// One small interface, two databases:
//  - on your PC: PGlite, a complete Postgres that runs inside Node and saves to the ".data" folder
//  - online: a normal Postgres server, found through DATABASE_URL
type Row = Record<string, any>;
export type Query = <T = Row>(sql: string, params?: unknown[]) => Promise<T[]>;
type Db = { query: Query; exec: (sql: string) => Promise<unknown>; tx: <T>(work: (q: Query, exec: (sql: string) => Promise<unknown>) => Promise<T>) => Promise<T> };

export const usesLocalDb = !process.env.DATABASE_URL;
// "npm run practice" starts a second, separate database full of made-up people and places, for trying things out.
export const practice = usesLocalDb && process.env.DAPIT_PRACTICE === "1";
// Vercel's disk is read-only, so the local database cannot work there.
export const dbMissing = usesLocalDb && !!process.env.VERCEL;

const cleaned = ".data/cleaned.txt"; // this file exists once the cleanup is done

async function openLocal(): Promise<Db> {
  const { PGlite } = await import("@electric-sql/pglite");
  const { cpSync, existsSync, mkdirSync } = await import("node:fs");
  const folder = practice ? ".data-practice" : ".data";
  mkdirSync(folder, { recursive: true });
  // Version 4 takes the made-up people out of older databases. Before it does, it keeps a copy, just in case.
  if (!practice && existsSync(".data/db") && !existsSync(cleaned) && !existsSync(".data/before-cleanup")) cpSync(".data/db", ".data/before-cleanup", { recursive: true });
  const lite = await PGlite.create(`${folder}/db`);
  return {
    query: async (sql, params) => (await lite.query(sql, params as any[])).rows as any,
    exec: (sql) => lite.exec(sql),
    tx: (work) => lite.transaction((t) => work(async (sql, params) => (await t.query(sql, params as any[])).rows as any, (sql) => t.exec(sql))) as any,
  };
}

async function openServer(): Promise<Db> {
  const { Pool } = await import("pg");
  const pool = new Pool({ connectionString: process.env.DATABASE_URL, max: 5, idleTimeoutMillis: 20_000, connectionTimeoutMillis: 12_000, keepAlive: true });
  pool.on("error", (e) => console.error("Database connection dropped:", e.message));
  // Vercel puts a quiet server to sleep. This closes the connections first, so nobody gets a dead one after it wakes up.
  if (process.env.VERCEL) (await import("@vercel/functions")).attachDatabasePool(pool);
  const ask = async (sql: string, params?: unknown[]) => (await pool.query(sql, params as any[])).rows as any;
  return {
    // A dropped connection is tried once more, but only for questions that change nothing.
    query: (sql, params) => ask(sql, params).catch((e) => { if (/^\s*select/i.test(sql) && /terminated|ECONNRESET|EPIPE/.test(`${e.code} ${e.message}`)) return ask(sql, params); throw e; }),
    exec: (sql) => pool.query(sql),
    tx: async (work) => {
      const c = await pool.connect();
      try {
        await c.query("begin");
        const out = await work(async (sql, params) => (await c.query(sql, params as any[])).rows as any, (sql) => c.query(sql));
        await c.query("commit");
        return out;
      } catch (e) {
        await c.query("rollback").catch(() => {});
        throw e;
      } finally { c.release(); }
    },
  };
}

// A mark in the migrations table that says "the 16 starting places are in". Changed the list in favorites.ts? Make this -2, then -3.
const PLACED = -1;

async function open() {
  if (dbMissing) throw new Error("DATABASE_URL is not set. Add it in Vercel under Settings, Environment Variables.");
  const db = usesLocalDb ? await openLocal() : await openServer();
  // One question first: is everything already there? Nearly always it is, and then a server that just woke up can start right away.
  const [now] = await db.query<{ done: number; placed: boolean }>("select coalesce(max(n), 0)::int as done, coalesce(bool_or(n = $1::int), false) as placed from migrations", [PLACED])
    .catch((e) => { if (e.code === "42P01") return [{ done: 0, placed: false }]; throw e; }); // 42P01: a new, empty database
  if (now.done < migrations.length) await db.tx(async (q, exec) => {
    // The lock makes sure two servers starting together do not both build the tables.
    await q("select pg_advisory_xact_lock(727274)");
    await exec("create table if not exists migrations (n int primary key, at timestamptz default now())");
    const [{ done }] = await q<{ done: number }>("select coalesce(max(n), 0)::int as done from migrations");
    for (let n = Math.max(0, done) + 1; n <= migrations.length; n++) {
      await exec(migrations[n - 1]);
      await q("insert into migrations (n) values ($1)", [n]);
    }
  });
  if (practice) {
    const samples = await import("./samples");
    await samples.addSamples(db.query);
    await samples.addMoreSamples(db.query);
  } else if (usesLocalDb) {
    const { existsSync, writeFileSync } = await import("node:fs");
    if (!existsSync(cleaned)) {
      await (await import("./samples")).removeSamples(db.query);
      writeFileSync(cleaned, "The made-up people and listings were removed. The database from before that is in the folder before-cleanup.\n");
    }
  }
  if (!now.placed || practice) {
    await (await import("./favorites")).addFavorites(db.query);
    await db.query("insert into migrations (n) values ($1) on conflict do nothing", [PLACED]);
  }
  return db;
}

// Next.js reloads files while you code. Keeping the connection on globalThis avoids opening it twice.
const store = globalThis as unknown as { __db?: Promise<Db> };
function connection() {
  store.__db ??= open().catch((e) => { store.__db = undefined; throw e; });
  return store.__db;
}

// Always pass values through params ($1, $2...). Never paste them into the SQL text:
// that is how "SQL injection" attacks happen.
export const query: Query = async (sql, params) => (await connection()).query(sql, params);
export const one = async <T = Row>(sql: string, params?: unknown[]) => (await query<T>(sql, params))[0] as T | undefined;
/** Wakes the database while someone is still typing, so it is ready when they press the button. Three at once, because signing in asks three things at once. */
export const wake = async () => { await Promise.allSettled([1, 2, 3].map(() => query("select 1"))); };
export const transaction = async <T>(work: (q: Query) => Promise<T>) => (await connection()).tx((q) => work(q));
