import { timingSafeEqual } from 'node:crypto';

export default {
  async fetch(request) {
    if (request.method !== 'POST') return new Response(null, { status: 405 });
    const expected = process.env.NEON_FUNCTION_SECRET;
    const supplied = request.headers.get('authorization')?.replace(/^Bearer /, '') ?? '';
    const left = Buffer.from(supplied);
    const right = Buffer.from(expected ?? '');
    if (right.length < 32 || left.length !== right.length || !timingSafeEqual(left, right)) {
      return new Response(null, { status: 401 });
    }
    const body = await request.text();
    if (body.length > 128000) return new Response(null, { status: 413 });
    let rows;
    try { rows = JSON.parse(body); } catch { return new Response(null, { status: 400 }); }
    if (!Array.isArray(rows) || rows.length > 500) return new Response(null, { status: 400 });
    const lines = ['Date UTC;Titre;Sens;Quantité;Montant FCFA;Frais FCFA;État'];
    for (const row of rows) {
      if (!row || !/^[A-Z0-9.]{1,20}$/.test(row.code) || !['buy','sell'].includes(row.side)
        || !['pending','executed','cancelled'].includes(row.status) || !/^\d{1,6}$/.test(row.quantity)
        || !/^\d{1,16}(\.\d{1,2})?$/.test(row.gross) || !/^\d{1,16}(\.\d{1,2})?$/.test(row.fee)
        || typeof row.created_at !== 'string' || !Number.isFinite(Date.parse(row.created_at))) {
        return new Response(null, { status: 400 });
      }
      lines.push([new Date(row.created_at).toISOString(), row.code, row.side === 'buy' ? 'Achat' : 'Vente',
        row.quantity, row.gross, row.fee, { pending:'En attente', executed:'Exécuté', cancelled:'Annulé' }[row.status]].join(';'));
    }
    return new Response('\ufeff' + lines.join('\r\n') + '\r\n', {
      headers: {'Content-Type':'text/csv; charset=utf-8', 'Cache-Control':'private, no-store'},
    });
  },
};
