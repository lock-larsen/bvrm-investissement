import { GetObjectCommand, S3Client } from '@aws-sdk/client-s3';
import { sessionAccount } from '../../../../../lib/db';
import { AuthUnavailableError } from '../../../../../lib/auth';

const UUID = /^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i;

export async function GET(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  let account: Awaited<ReturnType<typeof sessionAccount>>;
  try {
    account = await sessionAccount();
  } catch (error) {
    if (!(error instanceof AuthUnavailableError)) throw error;
    return Response.json({ error: 'Vérification de session temporairement indisponible. Réessayez dans quelques instants.' }, { status: 503, headers: { 'Cache-Control': 'private, no-store' } });
  }
  if (!account) return Response.json({ error: 'Connexion requise.' }, { status: 401, headers: { 'Cache-Control': 'private, no-store' } });
  const { id } = await params;
  if (!UUID.test(id)) return Response.json({ error: 'Pièce introuvable en base.' }, { status: 404 });
  const [[document]] = await account.run(db => [db`select kind,object_key,mime_type from bvrm.document where id=${id}`]);
  if (!document) {
    console.warn(`[documents] [${account.user.id}] pièce absente en base (${id})`);
    return Response.json({ error: 'Pièce introuvable en base.' }, { status: 404 });
  }
  const { AWS_ENDPOINT_URL_S3: endpoint, AWS_REGION: region, AWS_ACCESS_KEY_ID: accessKeyId, AWS_SECRET_ACCESS_KEY: secretAccessKey } = process.env;
  if (!endpoint || !region || !accessKeyId || !secretAccessKey)
    return Response.json({ error: 'Consultation indisponible : stockage non configuré.' }, { status: 503 });
  const client = new S3Client({ endpoint, region, credentials: { accessKeyId, secretAccessKey }, forcePathStyle: true });
  try {
    const object = await client.send(new GetObjectCommand({
      Bucket: document.kind,
      Key: `${account.user.id}/${document.object_key}`,
    }));
    if (!object.Body) {
      console.warn(`[documents] [${account.user.id}] objet S3 sans corps (${document.kind}/${document.object_key})`);
      return Response.json({ error: 'Pièce vide ou introuvable dans le stockage.' }, { status: 404 });
    }
    const bytes = await object.Body.transformToByteArray();
    return new Response(new Blob([new Uint8Array(bytes)], { type: document.mime_type }), {
      headers: {
        'Content-Type': document.mime_type,
        'Content-Disposition': 'inline',
        'Cache-Control': 'private, no-store',
      },
    });
  } catch (error) {
    const detail = (error as { name?: string; Code?: string; '$metadata'?: { httpStatusCode?: number } });
    console.error(`[documents] [${account.user.id}] lecture S3 impossible (${document.kind}/${document.object_key})`, error);
    return Response.json({
      error: 'Lecture du stockage impossible.',
      detail: `${detail.Code ?? detail.name ?? 'S3 Error'}${detail['$metadata']?.httpStatusCode ? ` (${detail['$metadata'].httpStatusCode})` : ''}`,
    }, { status: 503 });
  } finally {
    client.destroy();
  }
}
