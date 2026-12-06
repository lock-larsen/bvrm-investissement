import { randomUUID } from 'node:crypto';
import { PutObjectCommand, S3Client } from '@aws-sdk/client-s3';
import { accountState, registerNewUser, sessionAccount } from '../../../../lib/db';
import { AuthUnavailableError } from '../../../../lib/auth';
import { readBody, sameOrigin } from '../../../../lib/body';
import { accountIdentity, identityTypes, maxDocumentSize } from '../../../../lib/onboarding';

const buckets = new Set(['identity-card', 'passport', 'residence-card', 'selfie', 'address-proof', 'bank-statement', 'payment-proof']);
const identityKinds: ReadonlySet<string> = new Set(Object.values(identityTypes));
const reply = (body: unknown, status: number) => Response.json(body, { status, headers: { 'Cache-Control': 'private, no-store' } });

function mime(bytes: Buffer) {
  if (bytes.subarray(0, 5).toString() === '%PDF-') return 'application/pdf';
  if (bytes.subarray(0, 3).equals(Buffer.from([0xff, 0xd8, 0xff]))) return 'image/jpeg';
  if (bytes.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]))) return 'image/png';
  return null;
}

export async function POST(request: Request) {
  if (!sameOrigin(request)) return reply({}, 403);
  let account: Awaited<ReturnType<typeof sessionAccount>>;
  try {
    account = await sessionAccount();
  } catch (error) {
    if (!(error instanceof AuthUnavailableError)) throw error;
    return reply({ error: 'Vérification de session temporairement indisponible. Réessayez dans quelques instants.' }, 503);
  }
  if (!account) {
    console.error(`[documents] session absente au depot (cookie ${request.headers.has('cookie') ? 'present' : 'absent'})`);
    return reply({ error: 'Session de verification inaccessible. Reconnectez-vous.' }, 401);
  }
  const state = await accountState(account).catch(() => 'incomplete');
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
    if (typeof kind !== 'string' || !buckets.has(kind)) return reply({ error: 'Type de pièce invalide.' }, 400);
    let identity = null;
    let requiresBack = false;
    if (onboarding) {
      identity = accountIdentity({
        firstName: form.get('firstName'),
        lastName: form.get('lastName'),
        phone: form.get('phone'),
        country: form.get('country'),
      });
      requiresBack = kind !== 'passport';
      if (!identity || !identityKinds.has(kind) || form.get('backFile') instanceof File !== requiresBack) {
        return reply({ error: 'Vérifiez vos noms, le téléphone, le pays et le type de pièce.' }, 400);
      }
    }
    const frontFile = onboarding ? form.get('frontFile') : form.get('file');
    const backFile = requiresBack ? form.get('backFile') : null;
    const files = [frontFile, backFile].filter((f): f is File => f instanceof File);
    if (files.length !== (requiresBack ? 2 : 1) ||
      files.some(f => !f.size || f.size > maxDocumentSize || !['image/jpeg', 'image/png', 'application/pdf'].includes(f.type))) {
      return reply({ error: 'Fichier invalide.' }, 400);
    }
    const bytes = await Promise.all(files.map(async (file) => {
      const buffer = Buffer.from(await file.arrayBuffer());
      const sniffed = mime(buffer);
      if (!sniffed || sniffed !== file.type) return null;
      return { file, buffer, sniffed };
    }));
    if (bytes.some(item => item === null)) return reply({ error: 'Format de fichier invalide.' }, 415);

    if (onboarding && identity) {
      try {
        await registerNewUser(account.user.id, identity);
        await account.run(db => [db`update bvrm.users set first_name=${identity.firstName},last_name=${identity.lastName},phone=${identity.phone},country_code=${identity.country}`]);
      } catch (error) {
        console.error(`[documents] [${account.user.id}] enregistrement des données de compte impossible`, error);
        return reply({ error: 'Vérifiez vos noms, le téléphone et le pays.' }, 400);
      }
    }
    const uploads = bytes.map((item) => ({ key: randomUUID(), ...item }) as { key: string; file: File; buffer: Buffer; sniffed: string });
    const client = new S3Client({ endpoint, region, credentials: { accessKeyId, secretAccessKey }, forcePathStyle: true });
    try {
      await Promise.all(uploads.map(upload => client.send(new PutObjectCommand({
        Bucket: kind,
        Key: `${account.user.id}/${upload.key}`,
        Body: upload.buffer,
        ContentType: upload.sniffed,
        ContentDisposition: 'attachment',
        CacheControl: 'private, no-store',
      }))));
    } catch (error) {
      console.error(`[documents] [${account.user.id}] échec du dépôt S3 (objets ${uploads.map(u => u.key).join(', ')} non enregistrés en base)`, error);
      return reply({ error: 'Le dépôt n’a pas pu être confirmé.' }, 503);
    } finally {
      client.destroy();
    }
    const saved = await account.run(db => uploads.map(upload => db`insert into bvrm.document(user_id,kind,object_key,mime_type,byte_size)
      select current_setting('bvrm.user_id')::uuid,${kind},${upload.key},${upload.sniffed},${upload.file.size}
      where (select count(*) from bvrm.document where user_id=current_setting('bvrm.user_id')::uuid) < 30
      returning id`));
    if (saved.some(rows => !rows[0])) {
      console.error(`[documents] [${account.user.id}] pièce non enregistrée en base (limite de 30 atteinte ?), objets S3 orphelins ${uploads.map(u => u.key).join(', ')}`);
      return reply({ error: 'Limite de pièces atteinte.' }, 409);
    }
    if (onboarding) {
      const [[submitted]] = await account.run(db => [
        db`update bvrm.kyc_case set status='submitted' where status in ('draft','rejected') returning status`,
      ]);
      if (!submitted) {
        console.error(`[documents] [${account.user.id}] dossier KYC non soumis (déjà en cours ?) après dépôt de la pièce`);
      }
    }
    return reply(onboarding
      ? { id: saved[0][0].id, backId: saved[1]?.[0]?.id, onboardingComplete: true }
      : { id: saved[0][0].id }, 201);
  } catch (error) {
    console.error('[documents] échec de traitement du dépôt', error);
    return reply({ error: 'Le dépôt n’a pas pu être confirmé.' }, 503);
  }
}
