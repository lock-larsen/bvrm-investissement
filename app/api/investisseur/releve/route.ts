import { request } from 'node:https';
import { investor } from '../../../../lib/db';

function statement(url: string, secret: string, body: string) {
  return new Promise<Uint8Array<ArrayBuffer>>((resolve, reject) => {
    const target = new URL(url);
    if (target.protocol !== 'https:' || target.username || target.password) return reject(Error('Invalid function URL'));
    const outgoing = request(target, {
      method: 'POST', signal: AbortSignal.timeout(12000),
      headers: { Authorization: 'Bearer ' + secret, 'Content-Type': 'application/json', 'Content-Length': Buffer.byteLength(body) },
    }, response => {
      if (response.statusCode !== 200) {
        response.resume();
        reject(Error('Statement unavailable'));
        return;
      }
      const parts: Buffer[] = [];
      let size = 0;
      response.on('error', reject);
      response.on('data', (part: Buffer) => {
        size += part.length;
        if (size > 256 * 1024) response.destroy(Error('Statement too large'));
        else parts.push(part);
      });
      response.on('end', () => resolve(Uint8Array.from(Buffer.concat(parts))));
    });
    outgoing.on('error', reject);
    outgoing.end(body);
  });
}

export async function GET() {
  const account = await investor();
  if (!account) return new Response(null, { status: 401 });
  const url = process.env.NEON_FUNCTION_URL;
  const secret = process.env.NEON_FUNCTION_SECRET;
  if (!url || !secret) return new Response('Relevé temporairement indisponible.', { status: 503 });
  try {
    const [rows] = await account.run(db => [
      db`select i.code,o.side,o.quantity,o.unit_price,o.gross,o.fee,o.status,o.created_at from bvrm.trade_order o join bvrm.instrument i on i.id=o.instrument_id order by o.created_at desc limit 500`,
    ]);
    const csv = await statement(url, secret, JSON.stringify(rows));
    return new Response(csv, {
      headers: {
        'Content-Type': 'text/csv; charset=utf-8',
        'Content-Disposition': 'attachment; filename="releve-simulation.csv"',
        'Cache-Control': 'private, no-store',
      },
    });
  } catch {
    return new Response('Relevé temporairement indisponible.', { status: 503 });
  }
}
