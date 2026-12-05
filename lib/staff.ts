import "server-only";
import { Pool } from "pg";
import { createHmac, randomBytes, scryptSync, timingSafeEqual } from "node:crypto";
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

const COOKIE_NAME = "bvrm_staff";
const SESSION_TTL_MS = 12 * 60 * 60 * 1000;

function sessionSecret() {
  const secret = process.env.STAFF_SESSION_SECRET;
  if (!secret || secret.length < 32) {
    throw new Error("STAFF_SESSION_SECRET manquant ou trop court (32 caractères minimum).");
  }
  return secret;
}

const b64url = (value: string) => Buffer.from(value, "utf8").toString("base64url");
const unb64url = (value: string) => Buffer.from(value, "base64url").toString("utf8");

export function signStaffSession(email: string) {
  const payload = `${b64url(email)}.${Date.now() + SESSION_TTL_MS}`;
  const signature = createHmac("sha256", sessionSecret()).update(payload).digest("base64url");
  const token = `${payload}.${signature}`;
  const secure = process.env.NODE_ENV === "production" ? "; Secure" : "";
  return `${COOKIE_NAME}=${token}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${SESSION_TTL_MS / 1000}${secure}`;
}

export function clearStaffSession() {
  return `${COOKIE_NAME}=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0`;
}

export function staffEmailFromRequest(request: Request): string | null {
  const header = request.headers.get("cookie");
  if (!header) return null;
  for (const pair of header.split(/;\s*/)) {
    const eq = pair.indexOf("=");
    if (eq < 0 || pair.slice(0, eq) !== COOKIE_NAME) continue;
    const token = pair.slice(eq + 1);
    const parts = token.split(".");
    if (parts.length !== 3) return null;
    const [emailB64, expiry, signature] = parts;
    const payload = `${emailB64}.${expiry}`;
    const expected = createHmac("sha256", sessionSecret()).update(payload).digest();
    const given = Buffer.from(signature, "base64url");
    if (given.length !== expected.length || !timingSafeEqual(given, expected)) return null;
    if (!/^\d+$/.test(expiry) || Number(expiry) < Date.now()) return null;
    const email = unb64url(emailB64);
    return /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email) ? email : null;
  }
  return null;
}

export function hashStaffPassword(password: string) {
  const salt = randomBytes(16);
  const derived = scryptSync(password, salt, 64);
  return `scrypt$${salt.toString("hex")}$${derived.toString("hex")}`;
}

export function verifyStaffPassword(password: string, stored: string) {
  const [scheme, salt, key] = stored.split("$");
  if (scheme !== "scrypt" || !salt || !key) return false;
  const expected = Buffer.from(key, "hex");
  const given = scryptSync(password, Buffer.from(salt, "hex"), expected.length);
  return given.length === expected.length && timingSafeEqual(given, expected);
}
