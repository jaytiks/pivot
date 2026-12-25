import { json } from '@sveltejs/kit';
import { isMarket } from '#lib/ikea/markets.js';
import { IkeaError, searchIkea } from '#lib/server/ikea.js';

/** Live IKEA products for the planner's catalogue: ?market=gb/en&category=fu003&q=ektorp&size=24 */
export async function GET({ url }) {
  const market = url.searchParams.get('market') ?? '';
  const category = url.searchParams.get('category') ?? '';
  const query = (url.searchParams.get('q') ?? '').trim().slice(0, 80);
  const size = Number(url.searchParams.get('size') ?? 24);
  if (!isMarket(market) || !/^[a-z0-9]{0,12}$/.test(category) || !(query || category) || ![24, 48, 96].includes(size)) return json({ message: 'Unknown search' }, { status: 400 });
  try {
    return json(await searchIkea({ market, query, category, size }), { headers: { 'cache-control': 'private, max-age=60' } });
  } catch (e) {
    if (e instanceof IkeaError) return json({ message: e.message }, { status: 502 });
    throw e;
  }
}
