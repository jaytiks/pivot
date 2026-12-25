import assert from 'node:assert/strict';
import { afterEach, test } from 'node:test';
import { measureIkea, readMeasurements, readProduct, searchIkea } from '../server/ikea.js';
import { parseMeasure, parseSummary, sizeFrom, symbolFor } from './measure.js';

// Measurements as IKEA published them in December 2026. No test here calls IKEA.
const m = (/** @type {Record<string, string>} */ codes) => Object.entries(codes).map(([type, measure]) => ({ type: type.slice(1), measure }));

test('reads lengths in every way IKEA writes them', () => {
  /** @type {[string, number | null][]} */
  const cases = [
    ['76.5 cm', 76.5], ['76,5 cm', 76.5], ['2.0 m', 200], ['18 mm', 1.8], ['82 cm (32 1/4 ")', 82],
    ['31 1/2 "', 80], ['63 "', 160], ['¾ "', 1.9], ['5¾ "', 14.6], ['5 \' 7 "', 170.2], ['7 \' 10 "', 238.8],
    ['13 kg', null], ['6.00 m²', null], ['Queen', null], ['', null]
  ];
  for (const [text, cm] of cases) assert.equal(parseMeasure(text), cm, text);
});

test('uses the one-line summary only when it has all three sizes', () => {
  assert.deepEqual(parseSummary('80x28x202 cm'), [80, 28, 202]);
  assert.deepEqual(parseSummary('31 1/2x11x79 1/2 "'), [80, 27.9, 201.9]);
  for (const text of ['77x147 cm', '120/170x80 cm', '110/110x201 cm', 'Standard Double', '5 \' 7 "x7 \' 10 "', '', null]) assert.equal(parseSummary(text), null, String(text));
});

test('turns measurements into width along the wall and depth into the room', () => {
  assert.deepEqual(sizeFrom(m({ _00047: '80 cm', _00044: '28 cm', _00041: '202 cm', _00011: '30 kg' }), 'shelf'), { width: 80, depth: 28, height: 202, symbol: 'shelf' });
  const bed = m({ _00001: '206 cm', _00047: '144 cm', _00110: '85 cm', _00104: '140 cm' });
  assert.deepEqual(sizeFrom(bed, 'bed'), { width: 144, depth: 206, height: 85, symbol: 'bed' });
  assert.deepEqual(sizeFrom(bed, 'daybed'), { width: 206, depth: 144, height: 85, symbol: 'daybed' });
  assert.deepEqual(sizeFrom(m({ _00042: '105 cm', _00041: '74 cm' }), 'table'), { width: 105, depth: 105, height: 74, symbol: 'round-table' });
  assert.deepEqual(sizeFrom(m({ _00001: '300 cm', _00047: '200 cm', _00035: '18 mm' }), 'rug'), { width: 300, depth: 200, height: 1, symbol: 'rug' });
  assert.deepEqual(sizeFrom(m({ _00041: '153 cm', _00201: '42 cm', _00028: '29 cm' }), 'lamp'), { width: 42, depth: 42, height: 153, symbol: 'lamp' });
});

test('an extendable table is closed, and knows how long it gets', () => {
  assert.deepEqual(sizeFrom(m({ _00001: '235 cm', _00003: '290 cm', _00002: '180 cm', _00047: '100 cm', _00041: '75 cm' }), 'table'), { width: 180, depth: 100, height: 75, symbol: 'table', extended: 290 });
});

test('L shapes get their empty corner from what IKEA gives', () => {
  assert.deepEqual(sizeFrom(m({ _00044: '88 cm', _00414: '88 cm', _00178: '243 cm', _00177: '243 cm' }), 'sofa')?.notch, { width: 155, depth: 155 });
  assert.equal(sizeFrom(m({ _00041: '201.2 cm', _00177: '110.2 cm', _00178: '110.2 cm' }), 'wardrobe')?.symbol, 'corner-wardrobe');
  const chaise = { width: 322, depth: 164, height: 83, symbol: 'chaise', notch: { width: 222, depth: 66 } };
  assert.deepEqual(sizeFrom(m({ _00414: '83 cm', _00371: '164 cm', _00047: '322 cm', _00044: '98 cm' }), 'sofa'), chaise);
  assert.deepEqual(sizeFrom(m({ _00041: '83 cm', _00081: '164 cm', _00046: '322 cm', _00043: '98 cm' }), 'sofa'), chaise);
  // Only the outer size: a full rectangle, never a guessed shape.
  assert.deepEqual(sizeFrom(m({ _00044: '151 cm', _00414: '86 cm', _00047: '230 cm' }), 'sofa'), { width: 230, depth: 151, height: 86, symbol: 'sofa' });
});

test('a sofa is never drawn smaller than it may be', () => {
  // A chaise longue at the end of the longer side leaves less of the corner empty.
  const corner = { _00371: '163 cm', _00044: '95 cm', _00177: '347 cm', _00178: '257 cm' };
  assert.deepEqual(sizeFrom(m(corner), 'sofa', '', 'Corner sofa, 5-seat w chaise longue')?.notch, { width: 94, depth: 252 });
  // Its size is not given: the full rectangle.
  const u = sizeFrom(m({ _00178: '310 cm', _00177: '380 cm', _00044: '95 cm' }), 'sofa', '', 'U-shaped sofa, 7-seat');
  assert.deepEqual([u?.width, u?.depth, u?.notch, u?.symbol], [310, 380, undefined, 'sofa']);
  assert.equal(sizeFrom(m({ _00371: '180 cm', _00047: '335 cm' }), 'sofa', '', 'U-shaped sofa')?.depth, 180);
  // Only the shallow end is given.
  assert.equal(sizeFrom(m({ _00047: '224 cm', _00044: '76 cm' }), 'sofa', '', '3-seat modular sofa w chaise longue'), null);
  assert.equal(sizeFrom(m({ _00047: '224 cm', _00044: '76 cm' }), 'sofa', '', '3-seat modular sofa')?.depth, 76);
});

test('never makes up a size', () => {
  assert.equal(sizeFrom([], 'sofa', ''), null);
  assert.equal(sizeFrom(m({ _00041: '90 cm' }), 'sofa', 'Queen'), null);
  assert.equal(sizeFrom(m({ _00047: '121 cm', _00044: '78 cm' }), 'sofa')?.height, 0);
});

test('draws a product by its most specific known category', () => {
  assert.equal(symbolFor(['bm001', 'bm003', '10663', '20874']), 'sofa');
  assert.equal(symbolFor(['fu002', '700676', 'fu006', '10687']), 'armchair');
  assert.equal(symbolFor(['xx001']), 'other');
});

const pageWith = (/** @type {[string, string][]} */ products) =>
  `<script type="text/hydrate" data-x="1">${JSON.stringify(products.map(([productId, measure]) => ({ section: { productDetailsProps: { productId }, measurementsProps: { measurements: [{ type: '00047', name: 'Width', measure }] } } })))}</script>`;

test("takes a page's own product, not another one left in it", () => {
  const html = pageWith([['00324518', '76.5 cm'], ['99641598', '318 cm']]);
  assert.deepEqual(readMeasurements(html, 's99641598'), [{ type: '00047', measure: '318 cm' }]);
  assert.equal(readMeasurements(html, '11111111'), null);
  assert.equal(readMeasurements('<html></html>', '11111111'), null);
});

const billy = {
  id: '00263850', name: 'BILLY', typeName: 'Bookcase', validDesignText: 'white', itemMeasureReferenceText: '80x28x202 cm',
  pipUrl: 'https://www.ikea.com/gb/en/p/billy-bookcase-white-00263850/', mainImageUrl: 'https://evil.example/x.jpg',
  colors: [{ hex: 'ffffff' }], categoryPath: [{ key: 'st001' }, { key: 'st002' }], salesPrice: { numeral: 39.5, currencyCode: 'GBP' }
};

test('reads a product, and leaves out addresses that are not IKEA’s', () => {
  assert.deepEqual(readProduct('gb/en', billy), {
    id: '00263850', name: 'BILLY', kind: 'Bookcase, white', price: '£39.50', image: null, url: billy.pipUrl,
    colour: '#ffffff', symbol: 'shelf', summary: '80x28x202 cm', size: [80, 28, 202]
  });
  assert.equal(readProduct('gb/en', { ...billy, pipUrl: 'javascript:alert(1)' }), null);
  assert.equal(readProduct('gb/en', undefined), null);
});

const real = { fetch: globalThis.fetch, warn: console.warn };
afterEach(() => Object.assign(globalThis, { fetch: real.fetch }) && (console.warn = real.warn));
/** @param {(url: string) => Response} answer */
function pretend(answer) {
  /** @type {string[]} */
  const calls = [];
  globalThis.fetch = async (url) => (calls.push(String(url)), answer(String(url)));
  console.warn = () => {};
  return calls;
}

test('asks IKEA once for the same search, and again after a failure', async () => {
  const what = { market: 'gb/en', query: 'billy & co', category: 'st002', size: 24 };
  let calls = pretend(() => new Response('busy', { status: 503 }));
  await assert.rejects(searchIkea(what), /did not answer/);
  calls = pretend(() => Response.json({ searchResultPage: { products: { main: { max: 7, items: [{ product: billy }, { type: 'ADVERT' }] } } } }));
  const [a, b] = await Promise.all([searchIkea(what), searchIkea(what)]);
  assert.equal(calls.length, 1);
  assert.match(calls[0], /\/gb\/en\/search-result-page\?q=billy\+%26\+co&types=PRODUCT&f-subcategories=st002&size=24$/);
  assert.equal(a.total, 7);
  assert.equal(a.items.length, 1);
  assert.equal(a, b);
});

test('says so when IKEA’s answer has changed shape, and copes with nothing found', async () => {
  pretend(() => Response.json({ hello: 1 }));
  await assert.rejects(searchIkea({ market: 'gb/en', query: '', category: 'aaa', size: 24 }), /unknown way/);
  pretend(() => new Response('<html>', { status: 200 }));
  await assert.rejects(searchIkea({ market: 'gb/en', query: '', category: 'bbb', size: 24 }), /unknown way/);
  pretend(() => new Response('{}', { status: 404 }));
  assert.deepEqual(await searchIkea({ market: 'gb/en', query: '', category: 'ccc', size: 24 }), { total: 0, items: [] });
  assert.deepEqual(await measureIkea('gb/en', '00000000'), []);
});

test('sends IKEA only a few requests at a time', async () => {
  let now = 0;
  let most = 0;
  globalThis.fetch = async () => {
    most = Math.max(most, ++now);
    await new Promise((r) => setTimeout(r, 5));
    now--;
    return new Response(pageWith([['1', '1 cm']]));
  };
  console.warn = () => {};
  await Promise.all(Array.from({ length: 30 }, (_, i) => measureIkea('gb/en', String(20000000 + i))));
  assert.equal(most, 5);
});
