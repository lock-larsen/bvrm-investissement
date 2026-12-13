import { connect, DatabaseUnavailableError } from '../../../lib/db';
import { bonds, indices, stocks, sessionDate } from '../../data';

export const dynamic = 'force-dynamic';

// no-store : les cotations changent à chaque enregistrement admin, il ne faut
// jamais servir une copie en cache (navigateur ou CDN).
const headers = { 'Cache-Control': 'no-store' };

type QuoteRow = {
  code: string;
  name: string;
  kind: string;
  price: string;
  variation_pct: string | null;
  quoted_at: string;
  country: string | null;
  sector: string | null;
  coupon_rate: string | null;
  maturity_date: string | null;
};

// Dernier cours de chaque instrument + variation, calculés par la base.
// Les listes statiques (app/data.ts) servent uniquement de repli : ordre
// d'affichage, identifiants de rendement (id) et variation de la séance de
// référence quand l'instrument n'a qu'un seul cours en base (la vue ne peut
// pas encore calculer de variation).
async function marketFromDatabase() {
  const client = await connect();
  try {
    const { rows: rawRows } = await client.query(`
      select i.code, i.name, i.kind, lq.price, lq.variation_pct, lq.quoted_at,
             c.name as country, s.name as sector,
             bt.coupon_rate, to_char(bt.maturity_date, 'YYYY-MM-DD') as maturity_date
        from bvrm.instrument i
        join bvrm.instrument_last_quote lq on lq.instrument_id = i.id
        left join bvrm.country c on c.code = i.country_code
        left join bvrm.sector s on s.id = i.sector_id
        left join bvrm.bond_terms bt on bt.instrument_id = i.id
    `);
    const rows = rawRows as unknown as QuoteRow[];
    const byCode = new Map(rows.map((r) => [r.code, r]));
    const day = (d: Date) =>
      d.toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' });
    const month = (iso: string) =>
      new Date(iso + 'T00:00:00Z').toLocaleDateString('fr-FR', { month: 'long', year: 'numeric', timeZone: 'UTC' });
    const changeOf = (r: QuoteRow, fallback: number) =>
      r.variation_pct != null ? Number(r.variation_pct) : fallback;
    const latest = rows.reduce<string | null>(
      (acc, r) => (!acc || r.quoted_at > acc ? r.quoted_at : acc), null);

    const stockRows = stocks.map((s) => {
      const r = byCode.get(s.code);
      return r ? { ...s, price: Number(r.price), change: changeOf(r, s.change) } : s;
    });
    const bondRows = bonds.map((b) => {
      const r = byCode.get(b.code);
      return r
        ? {
            ...b,
            price: Number(r.price),
            coupon: r.coupon_rate != null ? Number(r.coupon_rate) : b.coupon,
            maturity: r.maturity_date ? month(r.maturity_date) : b.maturity,
          }
        : b;
    });
    const indexRows = indices.map((i) => {
      const r = byCode.get(i.code);
      return r ? { ...i, price: Number(r.price), change: changeOf(r, i.change) } : i;
    });
    return {
      // id = position d'affichage, requis par le rendu des tableaux.
      stocks: stockRows.map((s, id) => ({ ...s, id })),
      bonds: bondRows,
      indices: indexRows,
      sessionDate: latest ? day(new Date(latest)) : sessionDate,
    };
  } finally {
    client.release();
  }
}

function staticMarket() {
  return {
    stocks: stocks.map((s, id) => ({ ...s, id })),
    bonds,
    indices,
    sessionDate,
  };
}

export async function GET() {
  try {
    return Response.json(await marketFromDatabase(), { headers });
  } catch (error) {
    // Repli : le site public reste affiché avec la séance statique si la base
    // est momentanément indisponible.
    console.error('[marche] Lecture des cotations impossible.', error);
    return Response.json(staticMarket(), { headers });
  }
}
