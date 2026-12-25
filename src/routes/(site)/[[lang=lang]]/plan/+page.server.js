import { defaultMarket } from '#lib/ikea/markets.js';

/** The furniture itself comes from IKEA as people look for it: see src/lib/server/ikea.js. */
export async function load({ locals }) {
  const [categories, settings] = await Promise.all([
    locals.cms.find({ collection: 'categories', limit: 0, depth: 0 }),
    locals.cms.findGlobal({ slug: 'site-settings' })
  ]);
  return {
    country: settings.ikeaCountry ?? defaultMarket,
    categories: categories.docs.map((c) => ({ id: c.id, name: c.name, ikeaKey: c.ikeaKey, symbol: c.symbol }))
  };
}
