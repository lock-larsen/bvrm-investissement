import { readBody, sameOrigin } from '../../../lib/body';
import {
  staffRun, runAsStaff, signStaffSession, clearStaffSession,
  staffEmailFromRequest, verifyStaffPassword,
} from '../../../lib/staff';
import { sendDepositCreditedEmail } from '../../../lib/email';
import { DatabaseUnavailableError } from '../../../lib/db';

const headers = { 'Cache-Control': 'private, no-store' };
const reply = (body: unknown, status = 200, extra: Record<string, string> = {}) =>
  Response.json(body, { status, headers: { ...headers, ...extra } });
const uuid = (value: unknown) =>
  typeof value === 'string' && /^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i.test(value);
const message = (error: unknown) => (error instanceof Error ? error.message : '');

const orderColumns = `
  t.id, t.user_id, t.side, t.order_type, t.quantity, t.unit_price, t.gross, t.fee,
  t.status, t.created_at, t.closed_at, i.code, i.name, i.kind,
  bt.coupon_rate, bt.maturity_date,
  u.first_name, u.last_name`;
const orderFrom = `
  from bvrm.trade_order t
  join bvrm.instrument i on i.id = t.instrument_id
  join bvrm.users u on u.user_id = t.user_id
  left join bvrm.bond_terms bt on bt.instrument_id = i.id`;

export async function GET(request: Request) {
  const email = staffEmailFromRequest(request);
  if (!email) return reply({ error: 'Connexion admin requise.' }, 401);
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
        db`select ${orderColumns} ${orderFrom}
          where t.user_id = ${investorId}
          order by t.created_at desc limit 200`,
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
    const [requests, kycCases] = await staffRun(db => [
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
    ]);
    let orders: unknown[] = [];
    let investors: unknown[] = [];
    let degraded: { orders: boolean; investors: boolean } | undefined;
    try {
      [orders, investors] = await staffRun(db => [
        db`select ${orderColumns} ${orderFrom}
          order by (t.status = 'pending') desc, t.created_at desc
          limit 200`,
        db`select u.user_id, u.first_name, u.last_name, u.phone, u.country_code,
          u.created_at, u.activated_at, k.status as kyc_status,
          (select o.contact_email from bvrm.operation_request o
            where o.user_id = u.user_id and o.contact_email is not null
            order by o.created_at desc limit 1) as contact_email,
          coalesce(c.available, 0) as cash_available, coalesce(c.reserved, 0) as cash_reserved,
          (select count(*)::int from bvrm.trade_order t where t.user_id = u.user_id) as order_count,
          (select coalesce(sum(h.available * q.price + h.reserved * q.price), 0)::numeric
            from bvrm.holding h
            join lateral (select price from bvrm.quote qq
                          where qq.instrument_id = h.instrument_id
                          order by qq.quoted_at desc limit 1) q on true
            where h.user_id = u.user_id) as portfolio_value
        from bvrm.users u
        left join bvrm.kyc_case k on k.user_id = u.user_id
        left join bvrm.cash_account c on c.user_id = u.user_id
        order by u.created_at desc
        limit 200`,
      ]);
    } catch (error) {
      console.error('[back-office] Ordres et investisseurs indisponibles (migration 010 appliquée sur cette base ?).', error);
      degraded = { orders: true, investors: true };
    }
    return reply({ email, requests, kycCases, orders, investors, degraded });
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
    if (body.action === 'login') {
      const email = typeof body.email === 'string' ? body.email.trim().toLowerCase() : '';
      const password = typeof body.password === 'string' ? body.password : '';
      if (!email || !password) return reply({ error: 'E-mail et mot de passe requis.' }, 400);
      const [[staff]] = await staffRun(db =>
        [db`select display_name, password_hash from bvrm.staff where email=${email}`]);
      if (!staff || !verifyStaffPassword(password, staff.password_hash))
        return reply({ error: 'Identifiants invalides.' }, 401);
      return reply({ ok: true, name: staff.display_name }, 200, { 'Set-Cookie': signStaffSession(email) });
    }

    if (body.action === 'logout') return reply({ ok: true }, 200, { 'Set-Cookie': clearStaffSession() });

    const email = staffEmailFromRequest(request);
    if (!email) return reply({ error: 'Connexion admin requise.' }, 401);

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
      await runAsStaff(order.user_id, db =>
        [db`select ${body.action === 'execute-order'
          ? `bvrm.execute_order(${body.id}::uuid)`
          : `bvrm.cancel_order(${body.id}::uuid)`} as done`]);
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
    console.error('[back-office] Action impossible.', error);
    const code = (error as { code?: string }).code;
    if (code === 'P0002' || code === '42501') return reply({ error: message(error) || 'Action refusée.' }, 409);
    if (code === '23514') return reply({ error: /titres|solde/.test(message(error))
      ? message(error) : 'Action refusée : l\'ordre ne peut pas être traité.' }, 409);
    if (code === '22023' && /titres|solde|cours/.test(message(error))) return reply({ error: message(error) }, 409);
    return reply({ error: 'Service temporairement indisponible.' }, 503);
  }
}
