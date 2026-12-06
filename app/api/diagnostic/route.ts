import 'server-only';
import { S3Client, PutObjectCommand, DeleteObjectCommand } from '@aws-sdk/client-s3';
import { randomUUID } from 'node:crypto';

const reply = (body: unknown, status = 200) => Response.json(body, { status, headers: { 'Cache-Control': 'private, no-store' } });
const buckets = ['identity-card', 'passport', 'residence-card'];

async function databaseProbe() {
  const { connect, DatabaseUnavailableError } = await import('../../../lib/db');
  try {
    const client = await connect();
    try {
      const users = await client.query('select count(*)::int as total from bvrm.users');
      const documents = await client.query('select count(*)::int as total from bvrm.document');
      return { reachable: true, users: users.rows[0]?.total ?? null, documents: documents.rows[0]?.total ?? null };
    } finally {
      client.release();
    }
  } catch (error) {
    return {
      reachable: false,
      error: error instanceof DatabaseUnavailableError ? 'connexion impossible (timeout/reseau)' : String((error as Error).message ?? error).slice(0, 200),
    };
  }
}

async function marketProbe() {
  const { connect } = await import('../../../lib/db');
  try {
    const client = await connect();
    try {
      const { rows } = await client.query(`
        select
          (select count(*)::int from bvrm.instrument where is_tradable) as tradable_instruments,
          (select count(*)::int from bvrm.quote) as quotes,
          (select count(*)::int from bvrm.bond_terms) as bond_terms
      `);
      const r = rows[0] ?? {};
      return {
        reachable: true,
        tradable_instruments: r.tradable_instruments ?? null,
        bond_terms: r.bond_terms ?? null,
        quotes: r.quotes ?? null,
        migration_011: (r.tradable_instruments ?? 0) > 0 && (r.quotes ?? 0) > 0,
      };
    } finally {
      client.release();
    }
  } catch (error) {
    return { reachable: false, error: String((error as Error).message ?? error).slice(0, 200) };
  }
}

// Rejoue les VRAIES requêtes Ordres/Investisseurs par le même chemin que
// l'API (staffRun + builder), pour détecter ce qu'un simple contrôle de
// privilèges ne voit pas (schéma dérivant, requête mal construite, RLS…).
async function queriesProbe() {
  try {
    const [{ staffRun }, queries] = await Promise.all([
      import('../../../lib/staff'),
      import('../../../lib/backoffice-queries'),
    ]);
    const [orders, investors] = await staffRun(() => [
      queries.ordersListQuery(),
      queries.investorsListQuery(),
    ]);
    return { reachable: true, orders_rows: orders.length, investors_rows: investors.length };
  } catch (error) {
    return {
      reachable: false,
      error: String((error as Error).message ?? error).replace(/\s+/g, ' ').slice(0, 200),
    };
  }
}

async function backOfficeProbe() {
  const { staffDatabase } = await import('../../../lib/staff');
  let pool;
  try {
    pool = staffDatabase();
  } catch (error) {
    return { configured: false, error: String((error as Error).message ?? error).slice(0, 200) };
  }
  const client = await pool.connect().catch(error => ({ release: () => {}, error }));
  if ('error' in (client as object)) {
    return { reachable: false, error: String((client as { error: Error }).error.message ?? '').slice(0, 200) };
  }
  try {
    const { rows } = await client.query(`
      select
        has_table_privilege('bvrm_backoffice', 'bvrm.trade_order', 'SELECT') as trade_order_read,
        has_table_privilege('bvrm_backoffice', 'bvrm.cash_account', 'SELECT') as cash_account_read,
        has_table_privilege('bvrm_backoffice', 'bvrm.holding', 'SELECT') as holding_read,
        has_table_privilege('bvrm_backoffice', 'bvrm.cash_ledger_entry', 'SELECT') as cash_ledger_read,
        has_function_privilege('bvrm_backoffice', coalesce(to_regprocedure('bvrm.execute_order(uuid)'), 0::oid), 'EXECUTE') as execute_order,
        has_function_privilege('bvrm_backoffice', coalesce(to_regprocedure('bvrm.cancel_order(uuid)'), 0::oid), 'EXECUTE') as cancel_order,
        (select count(*)::int from bvrm.instrument where is_tradable) as tradable_instruments,
        (select count(*)::int from bvrm.bond_terms) as bond_terms,
        (select count(*)::int from bvrm.quote) as quotes,
        (select count(*)::int from bvrm.users) as users
    `);
    const r = rows[0] ?? {};
    return {
      reachable: true,
      migrations: {
        '010-orders-backoffice': r.cash_account_read === true && r.holding_read === true && r.cancel_order === true,
        '011-market-data': (r.tradable_instruments ?? 0) > 0 && (r.quotes ?? 0) > 0,
      },
      privileges: {
        trade_order_read: r.trade_order_read === true,
        cash_account_read: r.cash_account_read === true,
        holding_read: r.holding_read === true,
        cash_ledger_read: r.cash_ledger_read === true,
        execute_order: r.execute_order === true,
        cancel_order: r.cancel_order === true,
      },
      market: {
        tradable_instruments: r.tradable_instruments ?? null,
        bond_terms: r.bond_terms ?? null,
        quotes: r.quotes ?? null,
      },
      users: r.users ?? null,
      queries: await queriesProbe(),
      market_application_connection: await marketProbe(),
    };
  } catch (error) {
    return { reachable: true, error: String((error as Error).message ?? error).slice(0, 200) };
  } finally {
    client.release();
  }

}

async function storageProbe() {
  const { AWS_ENDPOINT_URL_S3: endpoint, AWS_REGION: region, AWS_ACCESS_KEY_ID: accessKeyId, AWS_SECRET_ACCESS_KEY: secretAccessKey } = process.env;
  if (!endpoint || !region || !accessKeyId || !secretAccessKey) return { configured: false };
  const client = new S3Client({ endpoint, region, credentials: { accessKeyId, secretAccessKey }, forcePathStyle: true });
  try {
    const bucketsStatus: Record<string, unknown> = {};
    for (const bucket of buckets) {
      const probeKey = `diagnostic/${randomUUID()}.txt`;
      try {
        await client.send(new PutObjectCommand({ Bucket: bucket, Key: probeKey, Body: Buffer.from('diagnostic bvrm'), ContentType: 'text/plain' }));
        try { await client.send(new DeleteObjectCommand({ Bucket: bucket, Key: probeKey })); } catch { /* suppression non permise */ }
        bucketsStatus[bucket] = 'ecriture reussie';
      } catch (error) {
        bucketsStatus[bucket] = { error: String((error as { name?: string; Code?: string }).name ?? (error as { Code?: string }).Code ?? error).slice(0, 120) };
      }
    }
    return { configured: true, buckets: bucketsStatus };
  } finally {
    client.destroy();
  }
}

function maskEmail(email: string) {
  const [local, domain] = email.split('@');
  return `${local.slice(0, 2)}\u2026@${domain}`;
}

async function sessionProbe() {
  const { auth } = await import('../../../lib/auth');
  const provider = auth();
  if (!provider) return { configured: false };
  const read = ({ data, error }: { data: unknown; error: unknown }) => {
    const user = (data as { user?: { id?: unknown; email?: unknown; emailVerified?: unknown } } | null)?.user;
    return {
      sessionTrouvee: !error && typeof user?.id === 'string',
      emailVerifie: user?.emailVerified === true,
      email: typeof user?.email === 'string' ? maskEmail(user.email) : null,
      erreur: error ? String((error as { message?: string }).message ?? error).slice(0, 120) : null,
    };
  };
  try {
    const [cache, direct] = await Promise.all([
      provider.getSession() as Promise<{ data: unknown; error: unknown }>,
      provider.getSession({ query: { disableCookieCache: 'true' } }) as Promise<{ data: unknown; error: unknown }>,
    ]);
    return { configured: true, cacheCookie: read(cache), interrogationDirecteNeonAuth: read(direct) };
  } catch (error) {
    return { configured: true, error: String((error as Error).message ?? error).slice(0, 200) };
  }
}

export async function GET(request: Request) {
  if (new URL(request.url).searchParams.get('probe') === 'session') return reply(await sessionProbe());
  if (new URL(request.url).searchParams.get('probe') === 'back-office') return reply(await backOfficeProbe());
  const sslmode = process.env.DATABASE_URL ? new URL(process.env.DATABASE_URL).searchParams.get('sslmode') : null;
  return reply({
    env: {
      DATABASE_URL: !!process.env.DATABASE_URL,
      sslmodeVerifyFull: sslmode === 'verify-full',
      NEON_AUTH_BASE_URL: !!process.env.NEON_AUTH_BASE_URL,
      NEON_AUTH_COOKIE_SECRET: !!process.env.NEON_AUTH_COOKIE_SECRET,
      AWS_ENDPOINT_URL_S3: !!process.env.AWS_ENDPOINT_URL_S3,
      AWS_REGION: !!process.env.AWS_REGION,
      AWS_ACCESS_KEY_ID: !!process.env.AWS_ACCESS_KEY_ID,
      AWS_SECRET_ACCESS_KEY: !!process.env.AWS_SECRET_ACCESS_KEY,
    },
    database: await databaseProbe(),
    storage: await storageProbe(),
    session: await sessionProbe(),
  });
}
