// Looks things up on ikea.com, live. IKEA has no public API for this: these are the addresses its own
// website uses, so they can change without notice. Everything that depends on them is in this file and
// in ../ikea/measure.js. Visitors' browsers never call IKEA's search themselves, and what IKEA is sent
// is only the country, the words searched for and the product number.
import { parseSummary, symbolFor } from '../ikea/measure.js';

const SEARCH = 'https://sik.search.blue.cdtapps.com';
const SITE = 'https://www.ikea.com';
const TIMEOUT = 12_000;
/** Prices and ranges stay fresh; a product's size does not change. */
const KEEP = { search: 5 * 60_000, sizes: 24 * 60 * 60_000 };
/** Requests to IKEA at once, and how many may wait, for everyone together. */
const AT_ONCE = 5;
const MAX_WAITING = 100;

/** IKEA did not answer, or not in a way this file understands. */
export class IkeaError extends Error {}

/** @typedef {{ id: string, name: string, kind: string, price: string, image: string | null, url: string, colour: string, symbol: string, summary: string, size: [number, number, number] | null }} Found */

let running = 0;
/** @type {(() => void)[]} */
const waiting = [];
/** @template T @param {() => Promise<T>} job @returns {Promise<T>} */
async function inTurn(job) {
  if (running >= AT_ONCE) {
    if (waiting.length >= MAX_WAITING) throw new IkeaError('Too many lookups at once');
    await new Promise((resolve) => waiting.push(() => resolve(undefined)));
  } else running++;
  try {
    return await job();
  } finally {
    const next = waiting.shift();
    if (next) next(); // takes over this place
    else running--;
  }
}

/** Remembers answers for a while, and lets simultaneous questions share one. @param {number} time @param {number} max */
function memory(time, max) {
  /** @type {Map<string, { until: number, value: Promise<any> }>} */
  const kept = new Map();
  /** @template T @param {string} key @param {() => Promise<T>} load @returns {Promise<T>} */
  return (key, load) => {
    const hit = kept.get(key);
    if (hit && hit.until > Date.now()) return hit.value;
    const value = inTurn(load);
    kept.delete(key);
    kept.set(key, { until: Date.now() + time, value });
    if (kept.size > max) kept.delete(/** @type {string} */ (kept.keys().next().value));
    value.catch(() => kept.get(key)?.value === value && kept.delete(key)); // a failure is tried again
    return value;
  };
}
const searches = memory(KEEP.search, 300);
const sizes = memory(KEEP.sizes, 5000);

/** @param {string} url */
async function ask(url) {
  try {
    const response = await fetch(url, { signal: AbortSignal.timeout(TIMEOUT) });
    if (response.status !== 200 && response.status !== 404) throw new Error(`answered ${response.status}`);
    return { found: response.status === 200, text: await response.text() };
  } catch (cause) {
    console.warn(`IKEA lookup failed: ${url}: ${/** @type {Error} */ (cause).message}`);
    throw new IkeaError('IKEA did not answer', { cause });
  }
}

/** @param {string} market @param {any} price */
function priceText(market, price) {
  if (typeof price?.numeral !== 'number' || !price.currencyCode) return '';
  const [country, language] = market.split('/');
  const whole = Number.isInteger(price.numeral);
  return new Intl.NumberFormat(`${language}-${country.toUpperCase()}`, { style: 'currency', currency: price.currencyCode, ...(whole ? { maximumFractionDigits: 0 } : {}) }).format(price.numeral);
}

/** Only addresses on IKEA's own site are passed on. @param {any} url */
const onSite = (url) => (typeof url === 'string' && url.startsWith(`${SITE}/`) ? url : null);

/** @param {string} market @param {any} p @returns {Found | null} */
export function readProduct(market, p) {
  const url = onSite(p?.pipUrl);
  if (!url || !p.name || !/^s?\d{8}$/.test(p.id)) return null;
  const summary = String(p.itemMeasureReferenceText ?? '').replace(/[\u200e\u200f]/g, '');
  const hex = p.colors?.[0]?.hex;
  return {
    id: p.id,
    name: String(p.name),
    kind: [p.typeName, p.validDesignText].filter(Boolean).join(', '),
    price: priceText(market, p.salesPrice),
    image: onSite(p.mainImageUrl),
    url,
    colour: /^[0-9a-f]{6}$/i.test(hex) ? `#${hex}` : '#e4e2dc',
    symbol: symbolFor((p.categoryPath ?? []).map((/** @type {any} */ c) => c.key)),
    summary,
    size: parseSummary(summary)
  };
}

/**
 * Products in one category, or that match some words, or both.
 * @param {{ market: string, query: string, category: string, size: number }} what
 * @returns {Promise<{ total: number, items: Found[] }>}
 */
export function searchIkea({ market, query, category, size }) {
  const url = new URL(`${SEARCH}/${market}/${query ? 'search-result-page' : 'product-list-page'}`);
  if (query) {
    url.searchParams.set('q', query);
    url.searchParams.set('types', 'PRODUCT');
    if (category) url.searchParams.set('f-subcategories', category);
  } else url.searchParams.set('category', category);
  url.searchParams.set('size', String(size));

  return searches(url.href, async () => {
    const { found, text } = await ask(url.href);
    if (!found) return { total: 0, items: [] }; // a category this country does not have
    /** @type {any} */
    let data;
    try {
      data = JSON.parse(text);
    } catch {
      // Handled below, with every other answer that is not understood.
    }
    const main = query ? data?.searchResultPage?.products?.main : data?.productListPage;
    const list = query ? main?.items?.map((/** @type {any} */ i) => i.product) : main?.productWindow;
    // IKEA leaves the list out when nothing matches.
    if (!main && !data?.searchResultPage) {
      console.warn(`IKEA's answer has changed shape: ${url.href}`);
      throw new IkeaError('IKEA answered in an unknown way');
    }
    const items = (list ?? []).map((/** @type {any} */ p) => readProduct(market, p)).filter(Boolean);
    return { total: Number(main?.max ?? main?.productCount ?? items.length), items };
  });
}

/**
 * The measurements in a product page. A page's data can also hold another product, often the one
 * someone else just looked at, so they are taken only from beside this product's own number.
 * Null when the page does not have this product.
 * @param {string} html @param {string} id @returns {import('../ikea/measure.js').Measurement[] | null}
 */
export function readMeasurements(html, id) {
  const number = id.replace(/\D/g, '');
  for (const [, json] of html.matchAll(/<script type="text\/hydrate"[^>]*>([\s\S]*?)<\/script>/g)) {
    if (!json.includes('"measurementsProps"')) continue;
    /** @type {any[]} */
    let queue;
    try {
      queue = [JSON.parse(json)];
    } catch {
      continue;
    }
    while (queue.length) {
      const o = queue.pop();
      if (String(o.productDetailsProps?.productId) === number && o.measurementsProps) {
        const list = Array.isArray(o.measurementsProps.measurements) ? o.measurementsProps.measurements : [];
        return list.filter((/** @type {any} */ m) => typeof m?.type === 'string' && typeof m.measure === 'string').map((/** @type {any} */ m) => ({ type: m.type, measure: m.measure }));
      }
      for (const v of Object.values(o)) if (v && typeof v === 'object') queue.push(v);
    }
  }
  return null;
}

/** What IKEA publishes about one product's size; empty when that is nothing. @param {string} market @param {string} id */
export function measureIkea(market, id) {
  return sizes(`${market} ${id}`, async () => {
    const url = `${SITE}/${market}/p/-${id}/`; // IKEA sends this on to the full address
    const { found, text } = await ask(url);
    const measurements = found ? readMeasurements(text, id) : [];
    if (!measurements) console.warn(`No measurements for this product in ${url}`);
    return measurements ?? [];
  });
}
