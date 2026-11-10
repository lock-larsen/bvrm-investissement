import { randomUUID } from 'node:crypto';
import { PutObjectCommand, S3Client } from '@aws-sdk/client-s3';
import { accountState, sessionAccount } from '../../../../lib/db';
import { readBody, sameOrigin } from '../../../../lib/body';
import { countries, identityTypes, maxDocumentSize } from '../../../../lib/onboarding';

const buckets = new Set(['identity-card','passport','residence-card','selfie','address-proof','bank-statement','payment-proof']);
const maxSize = maxDocumentSize;
const reply = (body: unknown, status: number) => Response.json(body, { status, headers: { 'Cache-Control': 'private, no-store' } });

function mime(bytes: Buffer) {
  if (bytes.subarray(0,5).toString() === '%PDF-') return 'application/pdf';
  if (bytes.subarray(0,3).equals(Buffer.from([0xff,0xd8,0xff]))) return 'image/jpeg';
  if (bytes.subarray(0,8).equals(Buffer.from([137,80,78,71,13,10,26,10]))) return 'image/png';
  return null;
}

export async function POST(request: Request) {
  if (!sameOrigin(request)) return reply({},403);
  const account = await sessionAccount();
  if (!account) return reply({ error:'Connexion requise.' },401);
  const state = await accountState(account);
  if (state === 'admin') return reply({},403);
  const { AWS_ENDPOINT_URL_S3: endpoint, AWS_REGION: region, AWS_ACCESS_KEY_ID: accessKeyId, AWS_SECRET_ACCESS_KEY: secretAccessKey } = process.env;
  if (!endpoint || !region || !accessKeyId || !secretAccessKey) return reply({error:'Le dépôt de pièces est indisponible.'},503);
  const type = request.headers.get('content-type') ?? '';
  if (!type.startsWith('multipart/form-data;') || !request.body) return reply({},415);
  try {
    const body = await readBody(request,maxSize+16384);
    if (!body) return reply({error:'Fichier trop volumineux.'},413);
    const form = await new Response(body, {headers:{'Content-Type':type}}).formData();
    const onboarding = form.get('action') === 'onboarding';
    if (onboarding && state === 'complete') return reply({ok:true,onboardingComplete:true},200);
    if (!onboarding && state !== 'complete') return reply({error:'Terminez l’ouverture du compte.'},403);
    const kind = form.get('kind'), file = form.get('file');
    const rawName = form.get('name'), country = form.get('country');
    const name = typeof rawName === 'string' ? rawName.trim() : '';
    if (onboarding && (name.length < 2 || name.length > 120 || typeof country !== 'string' ||
      !Object.hasOwn(countries,country) || !Object.values(identityTypes).some(v=>v===kind) || form.get('consent') !== 'true')) {
      return reply({error:'Vérifiez le nom, le pays, le type de pièce et votre accord.'},400);
    }
    if (typeof kind !== 'string' || !buckets.has(kind) || !(file instanceof File) || !file.size || file.size > maxSize) return reply({error:'Type de pièce ou fichier invalide.'},400);
    const bytes = Buffer.from(await file.arrayBuffer());
    const contentType = mime(bytes);
    if (!contentType || contentType !== file.type || (kind === 'selfie' && contentType === 'application/pdf')) return reply({error:'Format de fichier invalide.'},415);
    const key = randomUUID();
    if (onboarding) await account.run(db => [
      db`insert into bvrm.users(user_id,full_name,email) values(${account.user.id},${name},${account.user.email})
        on conflict (user_id) do update set email=excluded.email
        where bvrm.users.user_type='standard' and bvrm.users.onboarding_completed_at is null`,
    ]);
    const [,, [doc]] = await account.run(db => [
      db`insert into bvrm.kyc_case(user_id) values(current_setting('bvrm.user_id')) on conflict do nothing`,
      db`select 1 from bvrm.kyc_case for update`,
      db`insert into bvrm.document(user_id,kind,object_key,mime_type,byte_size)
        select current_setting('bvrm.user_id'),${kind},${key},${contentType},${file.size}
        where (select count(*) from bvrm.document) < 30 returning id`,
    ]);
    if (!doc) return reply({error:'Limite de pièces atteinte.'},409);
    const client = new S3Client({ endpoint, region, credentials:{accessKeyId,secretAccessKey}, forcePathStyle:true });
    let stage = 'stockage';
    try {
      await client.send(new PutObjectCommand({Bucket:kind,Key:key,Body:bytes,ContentType:contentType,ContentDisposition:'attachment',CacheControl:'private, no-store'}));
      stage = 'confirmation en base';
      const [, result] = await account.run(db => [
        db`update bvrm.document set status='quarantined' where id=${doc.id}::uuid`,
        ...(onboarding ? [db`select bvrm.complete_onboarding(${name},${country},${kind},${doc.id}::uuid) as complete`] : []),
      ]);
      if (onboarding && !result?.[0]?.complete) throw Error('Onboarding incomplete');
    } catch (error) {
      const failure = error as (NodeJS.ErrnoException & { $metadata?: { httpStatusCode?: number } }) | undefined;
      const code = failure?.code ?? failure?.name;
      console.warn('Échec du dépôt de pièce', {
        stage,
        code: typeof code === 'string' && /^[a-zA-Z0-9_]{1,60}$/.test(code) ? code : undefined,
        status: failure?.$metadata?.httpStatusCode,
      });
      await account.run(db => [db`update bvrm.document set status='rejected' where id=${doc.id}::uuid and status='pending'`]).catch(()=>{});
      return reply({error:'Le dépôt n’a pas pu être confirmé.'},503);
    } finally { client.destroy(); }
    return reply(onboarding ? {id:doc.id,onboardingComplete:true} : {id:doc.id},201);
  } catch {
    return reply({error:'Le dépôt n’a pas pu être confirmé.'},503);
  }
}
