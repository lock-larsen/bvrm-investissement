import { readBody, sameOrigin } from '../../../lib/body';
import { auth, sessionUser, AuthUnavailableError, type SessionUser } from '../../../lib/auth';
import { staffRun, runAsStaff, runAsStaffEmail } from '../../../lib/staff';
import { sendDepositCreditedEmail } from '../../../lib/email';
import { isStrongPassword } from '../../../lib/onboarding';
import { DatabaseUnavailableError } from '../../../lib/db';
type QuoteKind = 'stock' | 'bond' | 'index';
import {
  ordersListQuery, investorOrdersQuery, investorsListQuery, decideOrderQuery,
} from '../../../lib/backoffice-queries';

const headers = { 'Cache-Control': 'private, no-store' };
const reply = (body: unknown, status = 200, extra: Record<string, string> = {}) =>
  Response.json(body, { status, headers: { ...headers, ...extra } });
const uuid = (value: unknown) =>
  typeof value === 'string' && /^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i.test(value);
const message = (error: unknown) => (error instanceof Error ? error.message : '');
const EMAIL_PATTERN = /^[^@\s]+@[^@\s]+\.[^@\s]+$/;
const PHONE_PATTERN = /^\+[1-9][0-9]{7,14}$/;

type StaffAccount = { email: string; full_name: string; phone: string | null };

async function staffAccount(user: SessionUser): Promise<StaffAccount | null> {
  const email = user.email.trim().toLowerCase();
  const [[account]] = await staffRun(db =>
    [db`select email, full_name, phone from bvrm.staff where email = ${email}`]);
  return (account as StaffAccount | undefined) ?? null;
}

export async function GET(request: Request) {
  let me: StaffAccount;
  try {
    const user = await sessionUser();
    if (!user) return reply({ error: 'Connexion admin requise.' }, 401);
    me = await staffAccount(user);
    if (!me) return reply({ error: 'Ce compte n\u2019est pas administrateur du back-office.' }, 403);
  } catch (error) {
    console.error('[back-office] Vérification de session impossible.', error);
    return reply({ error: 'Back-office temporairement indisponible.' }, 503);
  }
  const investorId = new URL(request.url).searchParams.get('investor');
  if (investorId) {
    if (!uuid(investorId)) return reply({}, 400);
    try {
      const [[profile], operations, holdings, orders] = await staffRun(db => [
        db`select u.user_id, u.first_name, u.last_name, u.full_name, u.phone, u.country_code,
            u.created_at, u.activated_at, k.status as kyc_status, k.submitted_at, k.decided_at,
            c.available, c.reserved, c.opened_at,
            (select o.contact_email from bvrm.operation_request o
              where o.user_id = u.user_id and o.contact_email is not null
              order by o.created_at desc limit 1) as contact_email,
            (select coalesce(sum(h.available * q.price + h.reserved * q.price), 0)::numeric
              from bvrm.holding h
              join lateral (select price from bvrm.quote qq
                            where qq.instrument_id = h.instrument_id
                            order by qq.quoted_at desc limit 1) q on true
              where h.user_id = u.user_id) as portfolio_value
          from bvrm.users u
          left join bvrm.kyc_case k on k.user_id = u.user_id
          left join bvrm.cash_account c on c.user_id = u.user_id
          where u.user_id = ${investorId}`,
        db`select o.id, o.kind, o.amount, o.channel, p.name as provider_name, o.serial_code,
            o.is_activation, o.status, o.created_at, o.credited_at, o.contact_email
          from bvrm.operation_request o
          left join bvrm.payment_provider p on p.slug = o.provider
          where o.user_id = ${investorId} and o.kind in ('deposit', 'withdrawal')
          order by o.created_at desc limit 100`,
        db`select h.instrument_id, i.code, i.name, i.kind, h.available, h.reserved,
            bt.coupon_rate, bt.maturity_date,
            q.price as last_price,
            round((h.available + h.reserved) * coalesce(q.price, 0), 2)::numeric as valuation
          from bvrm.holding h
          join bvrm.instrument i on i.id = h.instrument_id
          left join bvrm.bond_terms bt on bt.instrument_id = i.id
          left join lateral (select price from bvrm.quote qq
                             where qq.instrument_id = h.instrument_id
                             order by qq.quoted_at desc limit 1) q on true
          where h.user_id = ${investorId} and h.available + h.reserved > 0
          order by i.kind, i.code`,
        investorOrdersQuery(investorId),
      ]);
      if (!profile) return reply({ error: 'Investisseur introuvable.' }, 404);
      return reply({ profile, operations, holdings, orders });
    } catch (error) {
      console.error('[back-office] Lecture de l\'investisseur impossible.', error);
      if (error instanceof DatabaseUnavailableError) return reply({ error: 'Base de données temporairement indisponible.' }, 503);
      return reply({ error: 'Back-office temporairement indisponible.' }, 503);
    }
  }
  try {
    const [requests, kycCases, admins] = await staffRun(db => [
      db`select o.id, o.kind, o.amount, o.channel, p.name as provider_name, o.serial_code,
        o.is_activation, o.status, o.created_at, o.credited_at, o.contact_email,
        u.first_name, u.last_name, k.status as kyc_status
      from bvrm.operation_request o
      join bvrm.users u on u.user_id = o.user_id
      left join bvrm.kyc_case k on k.user_id = o.user_id
      left join bvrm.payment_provider p on p.slug = o.provider
      where o.kind in ('deposit', 'withdrawal')
      order by (o.status = 'pending') desc, o.created_at desc
      limit 100`,
      db`select u.user_id, u.first_name, u.last_name, k.status, k.submitted_at, k.decided_at,
        (select count(*)::int from bvrm.document d where d.user_id = u.user_id) as document_count,
        (select o.contact_email from bvrm.operation_request o
          where o.user_id = u.user_id and o.contact_email is not null
          order by o.created_at desc limit 1) as contact_email
      from bvrm.kyc_case k
      join bvrm.users u on u.user_id = k.user_id
      where k.status <> 'draft'
      order by (k.status = 'submitted') desc, k.submitted_at desc nulls last
      limit 100`,
      db`select email, full_name, phone, created_at
        from bvrm.staff order by created_at desc, email limit 100`,
    ]);
    let orders: unknown[] = [];
    let investors: unknown[] = [];
    let degraded: { orders: boolean; investors: boolean; reason?: string } | undefined;
    try {
      [orders, investors] = await staffRun(() => [
        ordersListQuery(),
        investorsListQuery(),
      ]);
    } catch (error) {
      console.error('[back-office] Ordres et investisseurs indisponibles.', error);
      degraded = {
        orders: true,
        investors: true,
        reason: message(error).replace(/\s+/g, ' ').slice(0, 200) || 'Erreur inconnue.',
      };
    }
    return reply({ email: me.email, me, admins, requests, kycCases, orders, investors, degraded });
  } catch (error) {
    console.error('[back-office] Lecture des demandes impossible.', error);
    if (error instanceof DatabaseUnavailableError) return reply({ error: 'Base de données temporairement indisponible.' }, 503);
    return reply({ error: 'Back-office temporairement indisponible.' }, 503);
  }
}

export async function POST(request: Request) {
  if (!sameOrigin(request)) return reply({}, 403);
  if (!request.headers.get('content-type')?.startsWith('application/json')) return reply({}, 415);
  const bytes = await readBody(request, 8192);
  if (!bytes) return reply({}, 413);
  const body = await new Response(bytes).json().catch(() => null);
  if (!body || typeof body !== 'object' || Array.isArray(body)) return reply({}, 400);

  try {
    if (body.action === 'update-profile') {
      const user = await sessionUser();
      if (!user) return reply({ error: 'Connexion admin requise.' }, 401);
      const me = await staffAccount(user);
      if (!me) return reply({ error: 'Connexion admin requise.' }, 401);
      const fullName = typeof body.full_name === 'string' ? body.full_name.trim() : '';
      const phone = typeof body.phone === 'string' ? body.phone.trim() : '';
      if (fullName.length < 2 || fullName.length > 80)
        return reply({ error: 'Le nom complet doit compter entre 2 et 80 caractères.' }, 400);
      if (phone && !PHONE_PATTERN.test(phone))
        return reply({ error: 'Téléphone invalide (format international +XXXXXXXX attendu).' }, 400);
      const [[updated]] = await runAsStaffEmail(me.email, db =>
        [db`update bvrm.staff set full_name = ${fullName}, phone = ${phone || null}
          where email = ${me.email} returning email`]);
      if (!updated) return reply({ error: 'Profil introuvable.' }, 404);
      const provider = auth();
      if (provider) {
        const { error } = await provider.updateUser({ name: fullName });
        if (error) console.error('[back-office] Synchronisation du nom Neon Auth impossible.', error);
      }
      return reply({ ok: true, me: { email: me.email, full_name: fullName, phone: phone || null } });
    }

    if (body.action === 'create-admin') {
      const user = await sessionUser();
      if (!user) return reply({ error: 'Connexion admin requise.' }, 401);
      const me = await staffAccount(user);
      if (!me) return reply({ error: 'Connexion admin requise.' }, 401);
      const email = typeof body.email === 'string' ? body.email.trim().toLowerCase() : '';
      const fullName = typeof body.full_name === 'string' ? body.full_name.trim() : '';
      const phone = typeof body.phone === 'string' ? body.phone.trim() : '';
      const password = typeof body.password === 'string' ? body.password : '';
      if (!email || email.length > 254 || !EMAIL_PATTERN.test(email))
        return reply({ error: 'Adresse e-mail invalide.' }, 400);
      if (fullName.length < 2 || fullName.length > 80)
        return reply({ error: 'Le nom complet doit compter entre 2 et 80 caractères.' }, 400);
      if (!PHONE_PATTERN.test(phone))
        return reply({ error: 'Téléphone invalide (format international +XXXXXXXX attendu).' }, 400);
      if (!isStrongPassword(password))
        return reply({ error: 'Le mot de passe doit contenir au moins 8 caractères, une majuscule, une minuscule, un chiffre et un caractère spécial.' }, 400);
      const provider = auth();
      if (!provider) return reply({ error: 'Neon Auth indisponible.' }, 503);
      const { error } = await provider.admin.createUser({
        email, password, name: fullName, role: 'admin', data: { emailVerified: true },
      });
      if (error) {
        console.error('[back-office] Création Neon Auth impossible.', error);
        const detail = `${(error as { message?: string }).message ?? ''}`;
        const status = (error as { status?: number }).status ?? 0;
        if (status === 403)
          return reply({ error: 'Votre compte doit porter le rôle « admin » Neon Auth pour créer des administrateurs.' }, 403);
        if (/already exists/i.test(detail))
          return reply({ error: 'Un compte Neon Auth existe déjà avec cet e-mail.' }, 409);
        if (detail)
          return reply({ error: `Création du compte Neon Auth refusée (${status || 'réseau'}) : ${detail}` }, 502);
        return reply({ error: 'Création du compte Neon Auth impossible (erreur réseau vers Neon Auth).' }, 502);
      }
      try {
        await staffRun(db => [db`insert into bvrm.staff (email, full_name, phone)
          values (${email}, ${fullName}, ${phone})`]);
      } catch (error) {
        if ((error as { code?: string }).code === '23505')
          return reply({ error: 'Cet administrateur est déjà enregistré.' }, 409);
        throw error;
      }
      return reply({ ok: true });
    }

    const user = await sessionUser();
    if (!user) return reply({ error: 'Connexion admin requise.' }, 401);
    const me = await staffAccount(user);
    if (!me) return reply({ error: 'Connexion admin requise.' }, 401);

    if (body.action === 'credit') {
      if (!uuid(body.id)) return reply({}, 400);
      const [[demand]] = await staffRun(db => [db`select o.user_id, o.contact_email, o.serial_code,
          o.is_activation, u.first_name
        from bvrm.operation_request o join bvrm.users u on u.user_id = o.user_id
        where o.id = ${body.id}`]);
      if (!demand) return reply({ error: 'Demande introuvable.' }, 404);
      const [[credited]] = await runAsStaff(demand.user_id, db =>
        [db`select bvrm.credit_deposit(${body.id}::uuid) as amount`]);
      await sendDepositCreditedEmail({
        to: demand.contact_email, name: demand.first_name, serial: demand.serial_code,
        amount: Number(credited.amount), activation: demand.is_activation,
      });
      return reply({ ok: true, amount: credited.amount });
    }

    if (body.action === 'reject') {
      if (!uuid(body.id)) return reply({}, 400);
      const [[rejected]] = await staffRun(db => [db`update bvrm.operation_request set status='rejected'
        where id=${body.id} and kind='deposit' and status='pending' returning id`]);
      if (!rejected) return reply({ error: 'Dépôt introuvable ou déjà traité.' }, 409);
      return reply({ ok: true });
    }

    if (body.action === 'execute-order' || body.action === 'cancel-order') {
      if (!uuid(body.id)) return reply({}, 400);
      const [[order]] = await staffRun(db =>
        [db`select user_id, status from bvrm.trade_order where id = ${body.id}`]);
      if (!order) return reply({ error: 'Ordre introuvable.' }, 404);
      if (order.status !== 'pending') return reply({ error: 'Ordre déjà clôturé.' }, 409);
      await runAsStaff(order.user_id, () =>
        [decideOrderQuery(body.action, body.id)]);
      return reply({ ok: true });
    }

    if (body.action === 'update-quote') {
      if (!(['stock', 'bond', 'index'] as QuoteKind[]).includes(body.kind) ||
        typeof body.code !== 'string' || !/^[A-Z0-9.]{1,20}$/.test(body.code) ||
        !Number.isFinite(body.price) || body.price <= 0 || body.price > 100000000)
        return reply({ error: 'Cotation invalide.' }, 400);
      // Nouvelle ligne de cotation dans bvrm.quote : la variation affichée est
      // recalculée par la vue bvrm.instrument_last_quote par rapport au cours
      // précédent (source « prototype-demo », horodatage à l'horloge).
      const dbKind = body.kind === 'stock' ? 'equity' : body.kind;
      try {
        const [[inserted]] = await staffRun(db => [
          db`insert into bvrm.quote (instrument_id, source_id, quoted_at, price)
             select i.id,
                    (select id from bvrm.market_data_source where name = 'prototype-demo'),
                    clock_timestamp(),
                    ${Number(body.price)}
               from bvrm.instrument i
              where i.code = ${body.code} and i.kind = ${dbKind}
              returning instrument_id`,
        ]);
        if (!inserted) return reply({ error: 'Titre ou indice inconnu.' }, 404);
      } catch (error) {
        if ((error as { code?: string }).code === '42501')
          return reply({ error: 'Écriture des cotations non autorisée : exécutez le script db/013-quote-edit.sql dans la base (voir README de la PR).' }, 500);
        throw error;
      }
      return reply({ ok: true });
    }

    if (body.action === 'kyc') {
      if (!uuid(body.id) || !['approved', 'rejected'].includes(body.decision)) return reply({}, 400);
      const [[demand]] = await staffRun(db =>
        [db`select user_id from bvrm.operation_request where id=${body.id}`]);
      if (!demand) return reply({ error: 'Demande introuvable.' }, 404);
      const [[decided]] = await staffRun(db => [db`update bvrm.kyc_case set status=${body.decision}
        where user_id=${demand.user_id} and status='submitted' returning user_id`,
        db`update bvrm.document set status=${body.decision === 'approved' ? 'accepted' : 'rejected'}
          where user_id=${demand.user_id} and status in ('pending', 'quarantined')`]);
      if (!decided) return reply({ error: 'Dossier déjà décidé ou non soumis.' }, 409);
      return reply({ ok: true });
    }

    if (body.action === 'kyc-decision') {
      if (!uuid(body.userId) || !['approved', 'rejected'].includes(body.decision)) return reply({}, 400);
      const [[decided]] = await staffRun(db => [db`update bvrm.kyc_case set status=${body.decision}
        where user_id=${body.userId} and status='submitted' returning user_id`,
        db`update bvrm.document set status=${body.decision === 'approved' ? 'accepted' : 'rejected'}
          where user_id=${body.userId} and status in ('pending', 'quarantined')`]);
      if (!decided) return reply({ error: 'Dossier déjà décidé ou non soumis.' }, 409);
      return reply({ ok: true });
    }

    return reply({}, 400);
  } catch (error) {
    if (error instanceof AuthUnavailableError) return reply({ error: 'Back-office temporairement indisponible.' }, 503);
    console.error('[back-office] Action impossible.', error);
    const code = (error as { code?: string }).code;
    if (code === 'P0002' || code === '42501') return reply({ error: message(error) || 'Action refusée.' }, 409);
    if (code === '23514') return reply({ error: /titres|solde/.test(message(error))
      ? message(error) : 'Action refusée : l\'ordre ne peut pas être traité.' }, 409);
    if (code === '22023' && /titres|solde|cours/.test(message(error))) return reply({ error: message(error) }, 409);
    return reply({ error: 'Service temporairement indisponible.' }, 503);
  }
}
