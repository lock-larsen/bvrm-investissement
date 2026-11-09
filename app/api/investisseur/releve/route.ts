import { investor } from '../../../../lib/db';

export async function GET() {
  const account = await investor();
  if (!account) return new Response(null,{status:401});
  const url = process.env.NEON_FUNCTION_URL;
  const secret = process.env.NEON_FUNCTION_SECRET;
  if (!url || !secret) return new Response('Relevé temporairement indisponible.',{status:503});
  try {
    const [rows] = await account.run(db => [
      db`select code,side,quantity,gross,fee,status,created_at from bvrm.demo_order order by created_at desc limit 500`,
    ]);
    const response = await fetch(url,{
      method:'POST', redirect:'error', cache:'no-store', signal:AbortSignal.timeout(10000),
      headers:{Authorization:'Bearer ' + secret,'Content-Type':'application/json'},
      body:JSON.stringify(rows),
    });
    if (!response.ok) throw Error();
    return new Response(response.body,{
      headers:{'Content-Type':'text/csv; charset=utf-8','Content-Disposition':'attachment; filename="releve-simulation.csv"','Cache-Control':'private, no-store'},
    });
  } catch { return new Response('Relevé temporairement indisponible.',{status:503}); }
}
