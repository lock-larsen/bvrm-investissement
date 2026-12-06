import "server-only";
import { Pool } from "pg";
import { verifiedUser } from "./auth";
import { isUuid, type Identity } from "./onboarding";

let pool: InstanceType<typeof Pool> | undefined;
function database() {
  if (pool) return pool;
  const connectionString = process.env.DATABASE_URL;
  if (
    !connectionString ||
    new URL(connectionString).searchParams.get("sslmode") !== "verify-full"
  ) {
    throw new Error("DATABASE_URL must use sslmode=verify-full");
  }
  pool = new Pool({
    connectionString,
    max: 5,
    connectionTimeoutMillis: 8000,
    idleTimeoutMillis: 10000,
  });
  pool.on("error", () => { });
  return pool;
}

export function sql(strings: TemplateStringsArray, ...values: unknown[]) {
  const text = strings.reduce(
    (query, part, index) => (index ? query + "$" + index + part : part),
    "",
  );
  return { text, values };
}

// Requête brute : ${...} du builder sql produit un paramètre $N, pas une
// substitution de texte. Pour les fragments SQL (colonnes, jointures), passer
// par raw() qui assemble le texte côté serveur d'application.
export function raw(text: string, values: unknown[] = []) {
  return { text, values };
}

export class DatabaseUnavailableError extends Error {
  constructor(cause: unknown) {
    super("Could not connect to PostgreSQL", { cause });
    this.name = "DatabaseUnavailableError";
  }
}

export async function connect() {
  const db = database();
  try {
    return await db.connect();
  } catch (error) {
    const code = (error as NodeJS.ErrnoException | undefined)?.code;
    if (
      [
        "ETIMEDOUT",
        "ECONNRESET",
        "ECONNREFUSED",
        "EHOSTUNREACH",
        "ENETUNREACH",
        "EAI_AGAIN",
        "57P03",
      ].includes(code ?? "") ||
      (error instanceof Error &&
        /^(?:Connection terminated due to connection timeout|timeout exceeded when trying to connect)$/.test(
          error.message,
        ))
    ) {
      throw new DatabaseUnavailableError(error);
    }
    throw error;
  }
}

export async function sessionAccount() {
  const user = await verifiedUser();
  if (!user) return null;
  const run = async (queries: (db: typeof sql) => ReturnType<typeof sql>[]) => {
    const client = await connect();
    let discard = false;
    try {
      await client.query("BEGIN");
      await client.query("SET LOCAL statement_timeout = '8s'");
      await client.query("select set_config('bvrm.user_id', $1, true)", [
        user.id,
      ]);
      const results = [];
      for (const query of queries(sql))
        results.push((await client.query(query)).rows);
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
  };
  return { user, run };
}

export async function accountState(
  account: NonNullable<Awaited<ReturnType<typeof sessionAccount>>>,
) {
  const [[status]] = await account.run((db) => [
    db`select registration_complete from bvrm.account_status`,
  ]);
  return status?.registration_complete ? "complete" : "incomplete";
}

export async function investor() {
  return sessionAccount();
}

export async function registerNewUser(userId: string, identity: Identity) {
  if (!isUuid(userId)) throw new Error("Neon Auth identifier is not a uuid");
  const client = await connect();
  let discard = false;
  try {
    await client.query("BEGIN");
    await client.query("SET LOCAL statement_timeout = '8s'");
    await client.query("select set_config('bvrm.user_id', $1, true)", [userId]);
    await client.query("select bvrm.register_user($1, $2, $3, $4)", [
      identity.firstName,
      identity.lastName,
      identity.phone,
      identity.country,
    ]);
    await client.query("COMMIT");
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
