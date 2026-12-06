import "server-only";
import { raw } from "./db";

export const orderColumns = `
  t.id, t.user_id, t.side, t.order_type, t.quantity, t.unit_price, t.gross, t.fee,
  t.status, t.created_at, t.closed_at, i.code, i.name, i.kind,
  bt.coupon_rate, bt.maturity_date,
  u.first_name, u.last_name`;
export const orderFrom = `
  from bvrm.trade_order t
  join bvrm.instrument i on i.id = t.instrument_id
  join bvrm.users u on u.user_id = t.user_id
  left join bvrm.bond_terms bt on bt.instrument_id = i.id`;

export const ordersListQuery = () =>
  raw(`select ${orderColumns} ${orderFrom}
    order by (t.status = 'pending') desc, t.created_at desc
    limit 200`);

export const investorOrdersQuery = (investorId: string) =>
  raw(`select ${orderColumns} ${orderFrom}
    where t.user_id = $1
    order by t.created_at desc limit 200`, [investorId]);

export const investorsListQuery = () =>
  raw(`select u.user_id, u.first_name, u.last_name, u.phone, u.country_code,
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
  limit 200`);

export const decideOrderQuery = (action: 'execute-order' | 'cancel-order', orderId: string) =>
  raw(`select ${action === 'execute-order'
    ? 'bvrm.execute_order($1::uuid)'
    : 'bvrm.cancel_order($1::uuid)'} as done`, [orderId]);
