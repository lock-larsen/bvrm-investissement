import { randomUUID } from 'node:crypto';
import { PutObjectCommand, S3Client } from '@aws-sdk/client-s3';
import { accountState, sessionAccount } from '../../../../lib/db';
import { readBody, sameOrigin } from '../../../../lib/body';
import { countries, identityTypes, maxDocumentSize } from '../../../../lib/onboarding';

const buckets = new Set(['identity-card', 'passport', 'residence-card', 'selfie', 'address-proof', 'bank-statement', 'payment-proof']);
const reply = (body: unknown, status: number) => Response.json(body, { status, headers: { 'Cache-Control': 'private, no-store' } });

function mime(bytes: Buffer) {
  if (bytes.subarray(0, 5).toString() === '%PDF-') return 'application/pdf';
  if (bytes.subarray(0, 3).equals(Buffer.from([0xff, 0xd8, 0xff]))) return 'image/jpeg';
  if (bytes.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]))) return 'image/png';
  return null;
}

export async function POST(request: Request) {
  if (!sameOrigin(request)) return reply({}, 403);
  const account = await sessionAccount();
  if (!account) {
    console.error(`[documents] session absente au depot (cookie ${request.headers.has('cookie') ? 'present' : 'absent'})`);
    return reply({ error: 'Session de verification inaccessible. Reconnectez-vous.' }, 401);
  }
  const state = await accountState(account);
  if (state === 'admin') return reply({}, 403);
  const { AWS_ENDPOINT_URL_S3: endpoint, AWS_REGION: region, AWS_ACCESS_KEY_ID: accessKeyId, AWS_SECRET_ACCESS_KEY: secretAccessKey } = process.env;
  if (!endpoint || !region || !accessKeyId || !secretAccessKey) return reply({ error: 'Le dépôt de pièces est indisponible.' }, 503);
  const type = request.headers.get('content-type') ?? '';
  if (!type.startsWith('multipart/form-data;') || !request.body) return reply({}, 415);
  try {
    const body = await readBody(request, maxDocumentSize * 2 + 32768);
    if (!body) return reply({ error: 'Fichier trop volumineux.' }, 413);
    const form = await new Response(body, { headers: { 'Content-Type': type } }).formData();
    const onboarding = form.get('action') === 'onboarding';
    if (onboarding && state === 'complete') return reply({ ok: true, onboardingComplete: true }, 200);
    const kind = form.get('kind');
    const rawFirstName=form.get('firstName'), rawLastName=form.get('lastName'), rawPhone=form.get('phone'), country=form.get('country');
    const firstName=typeof rawFirstName==='string'?rawFirstName.trim():'';
    const lastName=typeof rawLastName==='string'?rawLastName.trim():'';
    const phone=typeof rawPhone==='string'?rawPhone.trim():'';
    const name=`${firstName} ${lastName}`;
    if (onboarding && (firstName.length < 1 || firstName.length > 80 || lastName.length < 1 || lastName.length > 80 || name.length > 120 ||
      !/^\+[1-9][0-9]{7,14}$/.test(phone) || typeof country !== 'string' ||
      !Object.hasOwn(countries, country) || !Object.values(identityTypes).some(v => v === kind))) {
      return reply({ error: 'Vérifiez vos noms, le téléphone, le pays et le type de pièce.' }, 400);
    }
    const requiresBack=onboarding && kind!=='passport';
    const frontFile=onboarding?form.get('frontFile'):form.get('file');
    const backFile=requiresBack?form.get('backFile'):null;
    const backFileType=backFile instanceof File?backFile.type:null;
    if (typeof kind !== 'string' || !buckets.has(kind) || !(frontFile instanceof File) ||
      (requiresBack && !(backFile instanceof File)) || !frontFile.size || frontFile.size>maxDocumentSize ||
      (requiresBack && (!(backFile instanceof File) || !backFile.size || backFile.size>maxDocumentSize)) ||
      !['image/jpeg','image/png','application/pdf'].includes(frontFile.type) || (onboarding && !['image/jpeg','image/png'].includes(frontFile.type)) ||
      (requiresBack && (!(backFile instanceof File) || !['image/jpeg','image/png'].includes(backFile.type)))) {
      return reply({ error: 'Type de pièce ou fichier invalide.' }, 400);
    }
    const frontBytes=Buffer.from(await frontFile.arrayBuffer());
    const backBytes=requiresBack && backFile instanceof File ? Buffer.from(await backFile.arrayBuffer()) : null;
    const frontType=mime(frontBytes), backType=backBytes?mime(backBytes):null;
    if (!frontType || frontType!==frontFile.type || (backBytes && (!backType || backType!==backFileType))) {
      return reply({ error: 'Format de fichier invalide.' }, 415);
    }
    const frontKey=randomUUID(), backKey=requiresBack?randomUUID():null;
    const bucket = kind;
    let stage = 'ecriture postgres (donnees de compte)';
    if (onboarding) await account.run(db => [
      db`insert into bvrm.users(user_id,full_name,first_name,last_name,phone,email) values(${account.user.id}::uuid,${name},${firstName},${lastName},${phone},${account.user.email})
        on conflict (user_id) do update set email=excluded.email, full_name=excluded.full_name,
          first_name=excluded.first_name, last_name=excluded.last_name, phone=excluded.phone
        where bvrm.users.user_type='standard' and bvrm.users.onboarding_completed_at is null`,
    ]);
    stage = 'ecriture postgres (documents)';
    const savedDocs = await account.run(db => onboarding ? [
      db`insert into bvrm.kyc_case(user_id) values(current_setting('bvrm.user_id')::uuid) on conflict do nothing`,
      db`insert into bvrm.document(user_id,kind,object_key,mime_type,byte_size)
        select current_setting('bvrm.user_id')::uuid,${kind},${frontKey},${frontType},${frontFile.size}
        where (select count(*) from bvrm.document where user_id=current_setting('bvrm.user_id')::uuid) < 30 returning id`,
      ...(requiresBack && backKey && backFile instanceof File && backType ? [db`insert into bvrm.document(user_id,kind,object_key,mime_type,byte_size)
        select current_setting('bvrm.user_id')::uuid,${kind},${backKey},${backType},${backFile.size}
        where (select count(*) from bvrm.document where user_id=current_setting('bvrm.user_id')::uuid) < 30 returning id`] : []),
    ] : [
      db`insert into bvrm.kyc_case(user_id) values(current_setting('bvrm.user_id')::uuid) on conflict do nothing`,
      db`insert into bvrm.document(user_id,kind,object_key,mime_type,byte_size)
        select current_setting('bvrm.user_id')::uuid,${kind},${frontKey},${frontType},${frontFile.size}
        where (select count(*) from bvrm.document where user_id=current_setting('bvrm.user_id')::uuid) < 30 returning id`,
    ]);
    const frontDoc=savedDocs[1]?.[0], backDoc=requiresBack?savedDocs[2]?.[0]:null;
    if (!frontDoc || (requiresBack && !backDoc)) return reply({ error: 'Limite de pièces atteinte.' }, 409);
    const client = new S3Client({ endpoint, region, credentials: { accessKeyId, secretAccessKey }, forcePathStyle: true });
    stage = 'stockage S3';
    try {
      const uploads=[client.send(new PutObjectCommand({ Bucket: bucket, Key: frontKey, Body: frontBytes, ContentType: frontType, ContentDisposition: 'attachment', CacheControl: 'private, no-store' }))];
      if(requiresBack && backKey && backBytes && backType) uploads.push(client.send(new PutObjectCommand({ Bucket: bucket, Key: backKey, Body: backBytes, ContentType: backType, ContentDisposition: 'attachment', CacheControl: 'private, no-store' })));
      await Promise.all(uploads);
      stage = 'confirmation en base';
      const results = await account.run(db => onboarding ? [
        requiresBack && backDoc ? db`update bvrm.document set status='quarantined' where id in (${frontDoc.id}::uuid,${backDoc.id}::uuid)` : db`update bvrm.document set status='quarantined' where id=${frontDoc.id}::uuid`,
        db`select bvrm.complete_onboarding(${firstName},${lastName},${phone},${country},${kind},${frontDoc.id}::uuid,${backDoc?.id ?? null}::uuid) as complete`,
      ] : [db`update bvrm.document set status='quarantined' where id=${frontDoc.id}::uuid`]);
      const result=onboarding?results[1]:null;
      if (onboarding && !result?.[0]?.complete) throw Error('Onboarding incomplete');
    } catch (error) {
      console.error(`[documents] [${account.user.id}] échec pendant ${stage}`, error);
      await account.run(db => [db`update bvrm.document set status='rejected' where id in (${frontDoc.id}::uuid,${backDoc?.id ?? frontDoc.id}::uuid) and status='pending'`]).catch(() => {});
      return reply({ error: 'Le dépôt n’a pas pu être confirmé.' }, 503);
    } finally {
      client.destroy();
    }
    return reply(onboarding ? { id: frontDoc.id, onboardingComplete: true } : { id: frontDoc.id }, 201);
  } catch (error) {
    console.error('[documents] échec de traitement du dépôt', error);
    return reply({ error: 'Le dépôt n’a pas pu être confirmé.' }, 503);
  }
}
