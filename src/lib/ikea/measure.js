// Turns what IKEA publishes about a product into the size and shape the planner draws. IKEA marks
// each measurement with a code that is the same in every country, so no words are read here.

/** @typedef {{ type: string, name?: string, measure: string }} Measurement */
/** @typedef {{ width: number, depth: number, height: number, symbol: string, notch?: { width: number, depth: number }, extended?: number }} Size  height is 0 when IKEA does not give it */

const CODE = {
  width: '00047',
  maxWidth: '00046',
  frameWidth: '00116',
  widthLeft: '00178',
  widthRight: '00177',
  length: '00001',
  minLength: '00002',
  maxLength: '00003',
  depth: '00044',
  minDepth: '00043',
  maxDepth: '00081',
  chaiseDepth: '00371',
  frameDepth: '00117',
  height: '00041',
  cushionHeight: '00414',
  maxHeight: '00082',
  headboardHeight: '00110',
  frameHeight: '00118',
  diameter: '00042',
  baseDiameter: '00028',
  shadeDiameter: '00027',
  shadeWidth: '00201'
};

/** How wide the chaise longue of a sofa is drawn. IKEA gives its depth, but not its width. */
const CHAISE_WIDTH = 100;
/** The depth of a corner piece's sides, when IKEA leaves it out. */
const SIDE_DEPTH = { wardrobe: 60, sofa: 90 };

/** How IKEA's categories are drawn. The most specific one of a product that is listed here counts. @type {Record<string, string>} */
const DRAWN_AS = {
  fu003: 'sofa',
  10663: 'sofa', // sofa beds
  20874: 'sofa', // corner sofa beds
  57527: 'sofa', // chaise longues
  fu006: 'armchair',
  bm003: 'bed',
  19037: 'daybed', // guest beds and day beds
  700675: 'table',
  21825: 'table',
  10705: 'table', // coffee and side tables
  20862: 'table', // bar tables
  700676: 'chair',
  25219: 'chair',
  20864: 'chair', // bar stools
  20652: 'office-chair',
  20649: 'desk',
  st002: 'shelf',
  19053: 'wardrobe',
  19086: 'wardrobe', // PAX
  st003: 'drawers',
  st004: 'drawers',
  20656: 'drawers', // bedside tables
  30454: 'drawers', // sideboards
  10412: 'drawers',
  10475: 'tv',
  10810: 'tv',
  10653: 'rug',
  10731: 'lamp'
};

/** @param {string[]} path  a product's categories, the widest first @param {string} [otherwise] */
export const symbolFor = (path, otherwise = 'other') => DRAWN_AS[path.findLast((key) => key in DRAWN_AS) ?? ''] ?? otherwise;

/**
 * Names of sofas with a part that comes further forward: a chaise longue, or a U shape. IKEA does not
 * always give that part's size. A match by mistake does no harm: the piece is then drawn as its full
 * rectangle.
 */
const COMES_FORWARD = /chaise|\bu\b|méridienne|récami|sch[äe]slong|sjeselong|leżank/i;

/** "1/2", "79 1/2", "76.5" or "76,5" as a number. @param {string} text */
function amount(text) {
  const m = text.trim().match(/^(\d+(?:[.,]\d+)?)?(?:\s*(\d+)\/(\d+))?$/);
  if (!m || (!m[1] && !m[2])) return null;
  return Number((m[1] ?? '0').replace(',', '.')) + (m[2] ? Number(m[2]) / Number(m[3]) : 0);
}

/**
 * A length as IKEA writes it, in centimetres: "76.5 cm", "2.0 m", `31 1/2 "`, `5 ' 7 "`, or
 * `82 cm (32 1/4 ")`. Null when it is something else.
 * @param {string} text @returns {number | null}
 */
export function parseMeasure(text) {
  const t = text
    .replace(/[\u200e\u200f\u061c]/g, '')
    .replace(/[¼-¾⅐-⅞]/g, ' $&')
    .normalize('NFKC')
    .replace(/⁄/g, '/')
    .replace(/[’′]/g, "'")
    .replace(/[”″]/g, '"')
    .replace(/\(.*$/, '')
    .trim();
  const feet = t.match(/^(\d+)\s*'\s*(?:([\d\s./]+)\s*")?$/);
  if (feet) return round((Number(feet[1]) * 12 + ((feet[2] && amount(feet[2])) || 0)) * 2.54);
  const m = t.match(/^([\d\s.,/]*\d)\s*(mm|cm|m|")$/i);
  const n = m && amount(m[1]);
  if (!m || n === null) return null;
  return round(n * { mm: 0.1, cm: 1, m: 100, '"': 2.54 }[/** @type {'mm' | 'cm' | 'm' | '"'} */ (m[2].toLowerCase())]);
}
const round = (/** @type {number} */ n) => Math.round(n * 10) / 10;
const usable = (/** @type {number | null | undefined} */ n) => typeof n === 'number' && n >= 1 && n <= 1000;

/**
 * The size in IKEA's one-line summary, when it has all three: "80x28x202 cm". Shorter ones do not
 * say which side is missing, and "120/170x80 cm" is two sizes.
 * @param {string | null | undefined} text @returns {[number, number, number] | null}
 */
export function parseSummary(text) {
  const parts = (text ?? '').replace(/[\u200e\u200f\u061c]/g, '').split(/x/i);
  const unit = parts.at(-1)?.match(/(cm|")\s*$/)?.[1];
  if (parts.length !== 3 || !unit) return null;
  const size = parts.map((p) => parseMeasure(p.includes(unit) ? p : `${p} ${unit}`));
  return size.every(usable) ? /** @type {[number, number, number]} */ (size) : null;
}

/**
 * The size and shape to draw. Width runs along the wall, depth into the room. Null when IKEA does
 * not publish enough to draw the piece to scale: a size is never made up, and a piece is never drawn
 * smaller than it may be.
 * @param {Measurement[]} measurements @param {string} symbol @param {string | null} [summary] @param {string} [kind]  what IKEA calls it
 * @returns {Size | null}
 */
export function sizeFrom(measurements, symbol, summary, kind = '') {
  /** @type {Record<string, number | undefined>} */
  const found = {};
  for (const m of measurements) {
    const cm = parseMeasure(m.measure);
    if (usable(cm)) found[m.type] ??= /** @type {number} */ (cm);
  }
  const at = (/** @type {(keyof typeof CODE)[]} */ ...names) => names.map((n) => found[CODE[n]]).find((v) => v !== undefined);

  const height = at('height', 'cushionHeight', 'maxHeight', 'headboardHeight', 'frameHeight') ?? 0;
  const across = at('width', 'maxWidth', 'frameWidth');
  const length = at('minLength', 'length'); // an extendable table is placed closed
  const depth = at('depth', 'frameDepth', 'minDepth');
  const diameter = at('diameter');
  const [left, right] = [at('widthLeft'), at('widthRight')];
  const deepest = at('chaiseDepth', 'maxDepth');
  const forward = symbol === 'sofa' && COMES_FORWARD.test(kind);

  // An L with both sides given.
  if (left && right) {
    const wardrobe = symbol === 'wardrobe';
    const side = depth ?? (wardrobe ? SIDE_DEPTH.wardrobe : SIDE_DEPTH.sofa);
    const shape = wardrobe ? 'corner-wardrobe' : 'corner-sofa';
    // A chaise longue ends the longer side, and takes its place out of the empty corner.
    const chaise = symbol === 'sofa' && deepest && deepest > side ? deepest : side;
    const notch = { width: round(left - (right >= left ? chaise : side)), depth: round(right - (left >= right ? chaise : side)) };
    const unclear = forward && chaise === side;
    return { width: left, depth: right, height, ...(notch.width > 0 && notch.depth > 0 && !unclear ? { symbol: shape, notch } : { symbol }) };
  }
  // A sofa that is deeper at one end.
  if (symbol === 'sofa' && across && depth && deepest && deepest > depth + 10) {
    const size = { width: across, depth: deepest, height };
    return across >= CHAISE_WIDTH * 1.8 ? { ...size, symbol: 'chaise', notch: { width: round(across - CHAISE_WIDTH), depth: round(deepest - depth) } } : { ...size, symbol };
  }
  if (symbol === 'sofa' && across && !depth && deepest) return { width: across, depth: deepest, height, symbol };
  // Only the shallow end is given.
  if (forward && across && across >= CHAISE_WIDTH * 1.8 && depth && depth < 110) return null;
  if (diameter && !(across && (length || depth))) return { width: diameter, depth: diameter, height: symbol === 'rug' ? 1 : height, symbol: symbol === 'table' ? 'round-table' : symbol };
  if (symbol === 'bed' && across && length) return { width: across, depth: length, height, symbol };
  if (across && depth) return { width: across, depth, height, symbol };
  if (across && length) {
    const longest = at('maxLength');
    return {
      width: Math.max(length, across),
      depth: Math.min(length, across),
      height: symbol === 'rug' ? 1 : height,
      symbol,
      ...(longest && longest > length ? { extended: longest } : {})
    };
  }
  if (length && depth) return { width: length, depth, height, symbol };
  if (symbol === 'lamp') {
    const widest = Math.max(at('baseDiameter') ?? 0, at('shadeDiameter') ?? 0, at('shadeWidth') ?? 0);
    if (widest) return { width: widest, depth: widest, height, symbol };
  }
  const short = parseSummary(summary);
  return short && { width: short[0], depth: short[1], height: short[2], symbol };
}
