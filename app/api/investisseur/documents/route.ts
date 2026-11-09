import { randomUUID } from 'node:crypto';
import { PutObjectCommand, S3Client } from '@aws-sdk/client-s3';
import { investor } from '../../../../lib/db';

const buckets = new Set(['identity-card','passport','residence-card','selfie','address-proof','bank-statement','payment-proof']);
const maxSize = 4 * 1024 * 1024;
const reply = (body: unknown, status: number) => Response.json(body, { status, headers: { 'Cache-Control': 'private, no-store' } });

function mime(bytes: Buffer) {
  if (bytes.subarray(0,5).toString() === '%PDF-') return 'application/pdf';
  if (bytes.subarray(0,3).equals(Buffer.from([0xff,0xd8,0xff]))) return 'image/jpeg';
  if (bytes.subarray(0,8).equals(Buffer.from([137,80,78,71,13,10,26,10]))) return 'image/png';
  return null;
}

export async function POST(request: Request) {
  if (!process.env.APP_ORIGIN || request.headers.get('origin') !== process.env.APP_ORIGIN) return reply({},403);
  const account = await investor();
  if (!account) return reply({ error:'Connexion requise.' },401);
  const { AWS_ENDPOINT_URL_S3: endpoint, AWS_REGION: region, AWS_ACCESS_KEY_ID: accessKeyId, AWS_SECRET_ACCESS_KEY: secretAccessKey } = process.env;
  if (!endpoint || !region || !accessKeyId || !secretAccessKey) return reply({error:'Le dépôt de pièces est indisponible.'},503);
  const type = request.headers.get('content-type') ?? '';
  if (!type.startsWith('multipart/form-data;') || !request.body) return reply({},415);
  const reader = request.body.getReader();
  const chunks: Uint8Array[] = [];
  let size = 0;
  try {
    while (true) {
      const { value, done } = await reader.read();
      if (done) break;
      size += value.byteLength;
      if (size > maxSize + 16384) { await reader.cancel(); return reply({error:'Fichier trop volumineux.'},413); }
      chunks.push(value);
    }
    const form = await new Response(Buffer.concat(chunks), {headers:{'Content-Type':type}}).formData();
    const kind = form.get('kind'), file = form.get('file');
    if (typeof kind !== 'string' || !buckets.has(kind) || !(file instanceof File) || !file.size || file.size > maxSize) return reply({error:'Type de pièce ou fichier invalide.'},400);
    const bytes = Buffer.from(await file.arrayBuffer());
    const contentType = mime(bytes);
    if (!contentType || contentType !== file.type || (kind === 'selfie' && contentType === 'application/pdf')) return reply({error:'Format de fichier invalide.'},415);
    const key = randomUUID();
    const [, [row]] = await account.run(db => [
      db`insert into bvrm.kyc_case(user_id) values(current_setting('bvrm.user_id')) on conflict do nothing`,
      db`select 1 from bvrm.kyc_case for update`,
    ]);
    if (!row) return reply({},409);
    const [, [doc]] = await account.run(db => [
      db`select 1 from bvrm.kyc_case for update`,
      db`insert into bvrm.document(user_id,kind,object_key,mime_type,byte_size)
        select current_setting('bvrm.user_id'),${kind},${key},${contentType},${file.size}
        where (select count(*) from bvrm.document) < 30 returning id`,
    ]);
    if (!doc) return reply({error:'Limite de pièces atteinte.'},409);
    const client = new S3Client({ endpoint, region, credentials:{accessKeyId,secretAccessKey}, forcePathStyle:true });
    try {
      await client.send(new PutObjectCommand({Bucket:kind,Key:key,Body:bytes,ContentType:contentType,ContentDisposition:'attachment',CacheControl:'private, no-store'}));
      await account.run(db => [db`update bvrm.document set status='quarantined' where id=${doc.id}::uuid`]);
    } catch {
      await account.run(db => [db`update bvrm.document set status='rejected' where id=${doc.id}::uuid and status='pending'`]).catch(()=>{});
      return reply({error:'Le dépôt n’a pas pu être confirmé.'},503);
    } finally { client.destroy(); }
    return reply({id:doc.id},201);
  } catch {
    return reply({error:'Le dépôt n’a pas pu être confirmé.'},503);
  }
}
