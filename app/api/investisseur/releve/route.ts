import { investor, DatabaseUnavailableError } from '../../../../lib/db';
import { AuthUnavailableError } from '../../../../lib/auth';
import { statementCsv, statementXlsx, statementPdf, type StatementData, type StatementFormat } from '../../../../lib/statement';

const formats: Record<StatementFormat, { type: string; extension: string }> = {
  csv: { type: 'text/csv; charset=utf-8', extension: 'csv' },
  xlsx: { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', extension: 'xlsx' },
  pdf: { type: 'application/pdf', extension: 'pdf' },
};

export async function GET(request: Request) {
  let account: Awaited<ReturnType<typeof investor>>;
  try {
    account = await investor();
  } catch (error) {
    if (!(error instanceof AuthUnavailableError)) throw error;
    return new Response(null, { status: 503 });
  }
  if (!account) return new Response(null, { status: 401 });
  const formatParam = new URL(request.url).searchParams.get('format') ?? 'csv';
  if (formatParam !== 'csv' && formatParam !== 'xlsx' && formatParam !== 'pdf')
    return new Response('Format de relevé inconnu.', { status: 400 });
  const format: StatementFormat = formatParam;
  try {
    const [[profile], [wallet], positions, orders, operations] = await account.run(db => [
      db`select full_name from bvrm.account_status`,
      db`select available,reserved from bvrm.cash_account`,
      db`select i.code,h.available,h.reserved from bvrm.holding h join bvrm.instrument i on i.id=h.instrument_id where h.available+h.reserved>0 order by i.code`,
      db`select o.created_at,i.code,o.side,o.order_type,o.quantity,o.unit_price,o.gross,o.fee,o.status from bvrm.trade_order o join bvrm.instrument i on i.id=o.instrument_id order by o.created_at desc limit 500`,
      db`select kind,amount,channel,provider,status,serial_code,is_activation,created_at from bvrm.operation_request order by created_at desc limit 500`,
    ]);
    const statusLabel: Record<string, string> = {
      pending: 'En attente', processing: 'En traitement', completed: 'Crédité',
      executed: 'Exécuté', cancelled: 'Annulé',
    };
    const channelLabel = (channel: string | null) =>
      channel === 'mobile_money' ? 'Mobile Money' : channel === 'bank' ? 'Virement bancaire' : null;
    const data: StatementData = {
      holder: { name: profile?.full_name ?? account.user.name ?? account.user.email, email: account.user.email, generatedAt: new Date() },
      wallet: { available: Number(wallet?.available ?? 0), reserved: Number(wallet?.reserved ?? 0) },
      positions: positions.map(p => ({ code: p.code, available: Number(p.available), reserved: Number(p.reserved) })),
      operations: operations.map(o => ({
        date: o.created_at,
        label: o.kind === 'deposit' ? (o.is_activation ? 'Dépôt d’activation' : 'Dépôt') : o.kind === 'withdrawal' ? 'Retrait' : 'Attestation',
        channel: o.kind === 'certificate' ? null : channelLabel(o.channel),
        amount: o.amount === null ? null : Number(o.amount),
        serial: o.serial_code,
        status: o.kind === 'deposit' && o.status === 'pending' ? 'En attente de l’agent' : statusLabel[o.status] ?? o.status,
      })),
      orders: orders.map(o => ({
        date: o.created_at,
        code: o.code,
        side: o.side === 'buy' ? 'Achat' : 'Vente',
        orderType: o.order_type === 'limit' ? 'Cours limité' : 'Au marché',
        quantity: Number(o.quantity),
        unitPrice: o.unit_price === null ? null : Number(o.unit_price),
        gross: Number(o.gross),
        fee: Number(o.fee),
        status: statusLabel[o.status] ?? o.status,
      })),
    };
    const stamp = data.holder.generatedAt.toISOString().slice(0, 10);
    const filename = `releve-bvrm-${stamp}.${formats[format].extension}`;
    const body = format === 'csv' ? statementCsv(data) : format === 'xlsx' ? statementXlsx(data) : statementPdf(data);
    return new Response(body as BodyInit, {
      headers: {
        'Content-Type': formats[format].type,
        'Content-Disposition': `attachment; filename="${filename}"`,
        'Cache-Control': 'private, no-store',
      },
    });
  } catch (error) {
    console.error('Génération du relevé impossible.', error);
    const status = error instanceof DatabaseUnavailableError ? 503 : 500;
    return new Response('Relevé temporairement indisponible. Réessayez dans un instant.', { status });
  }
}
