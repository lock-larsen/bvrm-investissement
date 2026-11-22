import 'server-only';
import { S3Client, HeadBucketCommand, PutObjectCommand, DeleteObjectCommand } from '@aws-sdk/client-s3';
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
      try {
        await client.send(new HeadBucketCommand({ Bucket: bucket }));
        bucketsStatus[bucket] = 'accesible';
      } catch (error) {
        bucketsStatus[bucket] = { error: String((error as { name?: string; $metadata?: { httpStatusCode?: number } }).name ?? error).slice(0, 80) };
      }
    }
    const probeKey = `diagnostic/${randomUUID()}.txt`;
    try {
      await client.send(new PutObjectCommand({ Bucket: 'passport', Key: probeKey, Body: Buffer.from('diagnostic bvrm'), ContentType: 'text/plain' }));
      try { await client.send(new DeleteObjectCommand({ Bucket: 'passport', Key: probeKey })); } catch { /* suppression non permise */ }
      return { configured: true, buckets: bucketsStatus, writeTest: 'reussi' };
    } catch (error) {
      return { configured: true, buckets: bucketsStatus, writeTest: { error: String((error as { name?: string }).name ?? error).slice(0, 120) } };
    }
  } finally {
    client.destroy();
  }
}

export async function GET() {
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
  });
}
