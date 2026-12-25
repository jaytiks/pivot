import { json } from '@sveltejs/kit';
import { isMarket } from '#lib/ikea/markets.js';
import { sizeFrom } from '#lib/ikea/measure.js';
import { symbolValues } from '#lib/planner/symbols.js';
import { IkeaError, measureIkea } from '#lib/server/ikea.js';

/** The size of one product, from its own page: ?market=gb/en&symbol=sofa&summary=80x28x202 cm&kind=3-seat sofa */
export async function GET({ params, url }) {
  const market = url.searchParams.get('market') ?? '';
  const symbol = url.searchParams.get('symbol') ?? 'other';
  if (!isMarket(market) || !/^s?\d{8}$/.test(params.id) || !symbolValues.includes(symbol)) return json({ message: 'Unknown product' }, { status: 400 });
  try {
    const size = sizeFrom(await measureIkea(market, params.id), symbol, url.searchParams.get('summary')?.slice(0, 60), url.searchParams.get('kind')?.slice(0, 200));
    return json({ size }, { headers: { 'cache-control': 'private, max-age=3600' } });
  } catch (e) {
    if (e instanceof IkeaError) return json({ message: e.message }, { status: 502 });
    throw e;
  }
}
