import { investor, DatabaseUnavailableError } from '../../../lib/db';
import { AuthUnavailableError } from '../../../lib/auth';
import { readBody, sameOrigin } from '../../../lib/body';
import { countries } from '../../../lib/onboarding';

const headers = { 'Cache-Control': 'private, no-store' };
const reply = (body: unknown, status = 200) => Response.json(body, { status, headers });
const uuid = (value: unknown) => typeof value === 'string' && /^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i.test(value);

export async function GET() {
  try {
    const account = await investor();
    if (!account) return reply({ error: 'Connexion requise.' }, 401);
    const [[profile], documents, [wallet], positions, orders, operations, providers] = await account.run(db => [
      db`select * from bvrm.account_status`,
      db`select id,kind,mime_type,byte_size,status,created_at from bvrm.document order by created_at desc limit 30`,
      db`select available,reserved from bvrm.cash_account`,
      db`select i.code,h.available,h.reserved from bvrm.holding h join bvrm.instrument i on i.id=h.instrument_id where h.available+h.reserved>0 order by i.code`,
      db`select o.id,i.code,o.side,o.order_type,o.quantity,o.unit_price,o.gross,o.fee,o.status,o.created_at from bvrm.trade_order o join bvrm.instrument i on i.id=o.instrument_id order by o.created_at desc limit 100`,
      db`select id,kind,amount,channel,provider,status,serial_code,is_activation,credited_at,created_at from bvrm.operation_request order by created_at desc limit 30`,
      db`select slug,kind,name,logo_url,countries from bvrm.payment_provider where active order by kind, position, name`,
    ]);
    return reply({
      profile: profile ?? null,
      wallet: wallet ?? { available: '0', reserved: '0' },
      positions,
      orders,
      operations,
      documents,
      providers,
      activated: !!profile?.activated_at,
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
  let account: Awaited<ReturnType<typeof investor>>;
  try {
    account = await investor();
  } catch (error) {
    if (!(error instanceof AuthUnavailableError)) throw error;
    return reply({ error: 'Espace temporairement indisponible. Réessayez dans quelques instants.' }, 503);
  }
  if (!account) return reply({ error: 'Connexion requise.' }, 401);
  if (!request.headers.get('content-type')?.startsWith('application/json')) return reply({}, 415);
  const bytes = await readBody(request, 8192);
  if (!bytes) return reply({}, 413);
  const body = await new Response(bytes).json().catch(() => null);
  if (!body || typeof body !== 'object' || Array.isArray(body)) return reply({}, 400);
  try {
    if (body.action === 'profile') {
      const firstName = typeof body.firstName === 'string' ? body.firstName.trim() : '';
      const lastName = typeof body.lastName === 'string' ? body.lastName.trim() : '';
      if (firstName.length < 1 || firstName.length > 80 || lastName.length < 1 || lastName.length > 80 ||
        `${firstName} ${lastName}`.trim().length > 120 || !countries[body.country as keyof typeof countries] ||
        typeof body.phone !== 'string' || !/^\+[1-9][0-9]{7,14}$/.test(body.phone)) {
        return reply({ error: 'Vérifiez le prénom, le nom, le pays et le numéro au format international.' }, 400);
      }
      const [[current]] = await account.run(db => [db`select first_name,last_name from bvrm.users`]);
      const namesChanged = !!current && (current.first_name !== firstName || current.last_name !== lastName);
      if (namesChanged) {
        const [[kyc]] = await account.run(db => [db`select status from bvrm.kyc_case`]);
        if (kyc && (kyc.status === 'submitted' || kyc.status === 'approved'))
          return reply({ error: 'Le nom légal est verrouillé : votre dossier a été soumis. Téléphone et pays restent modifiables.' }, 409);
      }
      if (!current)
        await account.run(db => [db`insert into bvrm.users (user_id,first_name,last_name,phone,country_code)
          values(current_setting('bvrm.user_id')::uuid,${firstName},${lastName},${body.phone},${body.country})`]);
      else if (namesChanged)
        await account.run(db => [db`update bvrm.users set first_name=${firstName},last_name=${lastName},country_code=${body.country},phone=${body.phone}`]);
      else
        await account.run(db => [db`update bvrm.users set country_code=${body.country},phone=${body.phone}`]);
    } else if (body.action === 'order') {
      if (!uuid(body.requestId) || typeof body.code !== 'string' || !/^[A-Z0-9.]{1,20}$/.test(body.code) ||
        !['buy', 'sell'].includes(body.side) || !['market', 'limit'].includes(body.orderType) ||
        !Number.isInteger(body.quantity) || body.quantity < 1 || body.quantity > 100000 ||
        (body.orderType === 'limit' && (typeof body.limit !== 'number' || !Number.isFinite(body.limit) || body.limit <= 0 || body.limit > 100000000))) {
        return reply({ error: 'Ordre incomplet ou invalide.' }, 400);
      }
      const [[gate]] = await account.run(db => [db`select activated_at from bvrm.users`]);
      if (!gate?.activated_at)
        return reply({ error: 'Activez votre compte : déposez au moins 100 000 FCFA depuis « Dépôt et retrait ».' }, 403);
      const [[instrument]] = await account.run(db => [db`select id from bvrm.instrument where code=${body.code}`]);
      if (!instrument) return reply({ error: 'Titre inconnu.' }, 400);
      await account.run(db => [db`select bvrm.place_order(${body.requestId}::uuid,${instrument.id},${body.side},${body.orderType},${body.quantity}::integer,${body.orderType === 'limit' ? body.limit : null}::numeric)`]);
    } else if (body.action === 'cancel') {
      if (!uuid(body.id)) return reply({}, 400);
      await account.run(db => [db`select bvrm.cancel_order(${body.id}::uuid)`]);
    } else if (body.action === 'operation') {
      const { kind, amount, channel } = body;
      if (!['deposit', 'withdrawal', 'certificate'].includes(kind)) return reply({}, 400);
      if (kind !== 'certificate' && (!Number.isSafeInteger(amount) || amount < 1
        || amount > 100000000 || !['mobile_money', 'bank'].includes(channel)
        || typeof body.provider !== 'string' || !/^[a-z0-9-]{1,60}$/.test(body.provider))) return reply({ error: 'Montant, canal ou moyen de paiement invalide.' }, 400);
      if (kind === 'deposit') {
        const [[row]] = await account.run(db =>
          [db`select bvrm.request_deposit(${amount}::numeric,${channel},${account.user.email},${body.provider}) as serial_code`]);
        return reply({ ok: true, serialCode: row.serial_code });
      }
      await account.run(db => [db`insert into bvrm.operation_request(user_id,kind,amount,channel,provider)
        values(current_setting('bvrm.user_id')::uuid,${kind},${kind === 'certificate' ? null : amount}::numeric,${kind === 'certificate' ? null : channel},${kind === 'certificate' ? null : body.provider})`]);
    } else if (body.action === 'kyc') {
      const [[submitted]] = await account.run(db => [db`update bvrm.kyc_case set status='submitted'
        where status in ('draft','rejected') returning status`]);
      if (!submitted) return reply({ error: 'Dossier déjà soumis ou en cours de validation.' }, 409);
    } else if (body.action === 'support') {
      const message = typeof body.message === 'string' ? body.message.trim() : '';
      if (message.length < 10 || message.length > 3000) return reply({ error: 'Saisissez de 10 à 3 000 caractères.' }, 400);
      await account.run(db => [db`insert into bvrm.support_request(user_id,message) values(current_setting('bvrm.user_id')::uuid,${message})`]);
    } else return reply({}, 400);
    return reply({ ok: true });
  } catch (error) {
    const code = (error as { code?: string }).code;
    const message = error instanceof Error ? error.message : '';
    if (code === 'P0002') return reply({ error: /dépôt/.test(message) ? 'Dépôt introuvable ou déjà traité.' : 'Ordre indisponible ou déjà traité.' }, 409);
    if (code === '42501') return reply({ error: 'Dossier KYC non approuvé : créditure impossible.' }, 403);
    if (code === '22023') return reply({ error: /FCFA/.test(message)
      ? message
      : 'Vérifiez la cotation, la quantité, le solde et les titres disponibles.' }, 409);
    if (code === '23514') return reply({ error: /solde insuffisant/.test(message)
      ? 'Solde insuffisant : créditez votre compte depuis « Dépôt et retrait ».'
      : /titres insuffisants/.test(message)
      ? 'Titres insuffisants : vous ne détenez pas assez de titres pour cette vente.'
      : /nom légal/.test(message)
      ? 'Action refusée par la base : le nom légal ne peut plus être modifié une fois le dossier soumis.'
      : 'Action refusée par la base.' }, 409);
    return reply({ error: 'Service temporairement indisponible.' }, 503);
  }
}
