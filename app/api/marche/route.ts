import { getMarket } from '../../../lib/market-store';

const headers = { 'Cache-Control': 'public, max-age=0, must-revalidate' };

export async function GET() {
  return Response.json(getMarket(), { headers });
}
