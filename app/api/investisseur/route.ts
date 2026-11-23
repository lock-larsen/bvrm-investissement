import { investor, DatabaseUnavailableError } from '../../../lib/db';
import { readBody, sameOrigin } from '../../../lib/body';
import { countries } from '../../../lib/onboarding';

const headers = { 'Cache-Control': 'private, no-store' };
const reply = (body: unknown, status = 200) => Response.json(body, { status, headers });
const countryCodes = Object.keys(countries);
const uuid = (value: unknown) => typeof value === 'string' && /^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i.test(value);

export async function GET() {
  try {
    const account = await investor();
    if (!account) return reply({ error: 'Connexion requise.' }, 401);
    await account.run(db => [
      db`select bvrm.provision_user(${account.user.name}, ${account.user.email})`,
      db`select bvrm.open_demo_wallet()`,
    ]);
    const [[profile], [wallet], positions, orders, operations, documents, [kyc]] = await account.run(db => [
      db`select full_name,phone,country,onboarding_completed_at from bvrm.users`,
      db`select available,reserved from bvrm.demo_wallet`,
      db`select code,available,reserved from bvrm.demo_position where available+reserved>0 order by code`,
      db`select id,code,side,order_type,quantity,unit_price,gross,fee,status,created_at from bvrm.demo_order order by created_at desc limit 100`,
      db`select id,kind,amount,channel,status,created_at from bvrm.operation_request order by created_at desc limit 30`,
      db`select id,kind,mime_type,byte_size,status,created_at from bvrm.document order by created_at desc limit 30`,
      db`select status, submitted_at from bvrm.kyc_case`,
    ]);
    return reply({
      profile: profile ?? { full_name: '', phone: null, country: null, onboarding_completed_at: null },
      wallet: wallet ?? { available: '0', reserved: '0' },
      positions: positions ?? [],
      orders: orders ?? [],
      operations: operations ?? [],
      documents: documents ?? [],
      kyc: kyc ?? null,
      email: account.user.email,
      name: account.user.name,
    });
  } catch (error) {
    console.error("Chargement de l'espace investisseur impossible.", error);
    if (error instanceof DatabaseUnavailableError) {
      return reply({ error: 'Base de données temporairement indisponible.' }, 503);
    }
    return reply({ error: 'Espace temporairement indisponible.' }, 503);
  }
}

export async function POST(request: Request) {
  if (!sameOrigin(request)) return reply({}, 403);
  const account = await investor();
  if (!account) return reply({ error: 'Connexion requise.' }, 401);
  if (!request.headers.get('content-type')?.startsWith('application/json')) return reply({}, 415);
  const bytes = await readBody(request, 8192);
  if (!bytes) return reply({}, 413);
  const body = await new Response(bytes).json().catch(() => null);
  if (!body || typeof body !== 'object' || Array.isArray(body)) return reply({}, 400);
  try {
    if (body.action === 'profile') {
      const name = typeof body.name === 'string' ? body.name.trim() : '';
      if (name.length < 2 || name.length > 120 || !countryCodes.includes(body.country) ||
        typeof body.phone !== 'string' || (body.phone && !/^\+[1-9][0-9]{7,14}$/.test(body.phone))) {
        return reply({ error: 'Vérifiez le nom, le pays et le numéro au format international.' }, 400);
      }
      await account.run(db => [db`update bvrm.users set full_name=${name},country=${body.country},phone=${body.phone || null},updated_at=now()`]);
    } else if (body.action === 'order') {
      if (!uuid(body.requestId) || typeof body.code !== 'string' || !/^[A-Z0-9.]{1,20}$/.test(body.code) ||
        !['buy', 'sell'].includes(body.side) || !['market', 'limit'].includes(body.orderType) ||
        !Number.isInteger(body.quantity) || body.quantity < 1 || body.quantity > 100000 ||
        (body.orderType === 'limit' && (typeof body.limit !== 'number' || !Number.isFinite(body.limit) || body.limit <= 0 || body.limit > 100000000))) {
        return reply({ error: 'Ordre incomplet ou invalide.' }, 400);
      }
      const [[order]] = await account.run(db => [db`select id,status,unit_price,gross,fee from bvrm.place_demo_order(
        ${body.requestId}::uuid,${body.code},${body.side},${body.orderType},${body.quantity}::integer,${body.orderType === 'limit' ? body.limit : null}::numeric)`]);
      return reply(order);
    } else if (body.action === 'cancel') {
      if (!uuid(body.id)) return reply({}, 400);
      const [[result]] = await account.run(db => [db`select bvrm.cancel_demo_order(${body.id}::uuid) as cancelled`]);
      if (!result?.cancelled) return reply({ error: 'Ordre indisponible ou déjà traité.' }, 409);
    } else if (body.action === 'operation') {
      const { kind, amount, channel } = body;
      if (!['deposit', 'withdrawal', 'certificate'].includes(kind)) return reply({}, 400);
      if (kind !== 'certificate' && (!Number.isSafeInteger(amount) || amount < (kind === 'deposit' ? 10000 : 1)
        || amount > 100000000 || !['mobile_money', 'bank'].includes(channel))) return reply({ error: 'Montant ou canal invalide.' }, 400);
      const [, , rows] = await account.run(db => [
        db`select bvrm.open_demo_wallet()`,
        db`select 1 from bvrm.demo_wallet for update`,
        db`insert into bvrm.operation_request(user_id,kind,amount,channel)
          select current_setting('bvrm.user_id')::uuid, ${kind}, ${kind === 'certificate' ? null : amount}::numeric, ${kind === 'certificate' ? null : channel}
          from bvrm.demo_wallet where (${kind} <> 'withdrawal' or available >= ${kind === 'certificate' ? null : amount}::numeric)
            and (${kind} <> 'deposit' or ${kind === 'certificate' ? null : amount}::numeric >= 100000
              or exists (select 1 from bvrm.operation_request where kind='deposit'))
          returning id`,
      ]);
      if (!rows.length) return reply({ error: kind === 'deposit' ? 'Premier dépôt simulé : 100 000 FCFA minimum.' : 'Solde simulé insuffisant.' }, 409);
    } else if (body.action === 'kyc') {
      const [[submitted]] = await account.run(db => [db`update bvrm.kyc_case set status='submitted', submitted_at=now()
        where status='draft' and exists (
          select 1 from bvrm.document where kind in ('identity-card','passport','residence-card') and status in ('quarantined','accepted')
        ) returning status`]);
      if (!submitted) return reply({ error: 'Ajoutez une pièce d’identité ou vérifiez que le dossier n’est pas déjà soumis.' }, 409);
    } else if (body.action === 'support') {
      const message = typeof body.message === 'string' ? body.message.trim() : '';
      if (message.length < 10 || message.length > 3000) return reply({ error: 'Saisissez de 10 à 3 000 caractères.' }, 400);
      await account.run(db => [db`insert into bvrm.support_request(user_id,message) values(current_setting('bvrm.user_id')::uuid,${message})`]);
    } else return reply({}, 400);
    return reply({ ok: true });
  } catch (error) {
    if ((error as { code?: string }).code === '22023') return reply({ error: 'Vérifiez la cotation, la quantité, le solde et les titres disponibles.' }, 409);
    return reply({ error: 'Service temporairement indisponible.' }, 503);
  }
}
