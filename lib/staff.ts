import "server-only";
import { Pool } from "pg";
import { sql } from "./db";

let pool: InstanceType<typeof Pool> | undefined;

export function staffDatabase() {
  if (pool) return pool;
  const connectionString = process.env.BACKOFFICE_DATABASE_URL;
  if (
    !connectionString ||
    new URL(connectionString).searchParams.get("sslmode") !== "verify-full"
  ) {
    throw new Error("BACKOFFICE_DATABASE_URL must use sslmode=verify-full");
  }
  pool = new Pool({ connectionString, max: 3, connectionTimeoutMillis: 8000, idleTimeoutMillis: 10000 });
  pool.on("error", () => {});
  return pool;
}

async function transaction(
  context: { userId?: string; email?: string } | null,
  queries: (db: typeof sql) => ReturnType<typeof sql>[],
) {
  const client = await staffDatabase().connect();
  let discard = false;
  try {
    await client.query("BEGIN");
    await client.query("SET LOCAL statement_timeout = '8s'");
    if (context?.userId) {
      await client.query("select set_config('bvrm.user_id', $1, true)", [context.userId]);
    }
    if (context?.email) {
      await client.query("select set_config('bvrm.staff_email', $1, true)", [context.email]);
    }
    const results = [];
    for (const query of queries(sql)) results.push((await client.query(query)).rows);
    await client.query("COMMIT");
    return results;
  } catch (error) {
    try {
      await client.query("ROLLBACK");
    } catch {
      discard = true;
    }
    throw error;
  } finally {
    client.release(discard);
  }
}

export function staffRun(queries: (db: typeof sql) => ReturnType<typeof sql>[]) {
  return transaction(null, queries);
}

export function runAsStaff(userId: string, queries: (db: typeof sql) => ReturnType<typeof sql>[]) {
  return transaction({ userId }, queries);
}

export function runAsStaffEmail(email: string, queries: (db: typeof sql) => ReturnType<typeof sql>[]) {
  return transaction({ email }, queries);
}
