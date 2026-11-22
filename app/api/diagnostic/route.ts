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
