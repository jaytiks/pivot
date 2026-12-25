// Everything is stored in centimetres; these turn that into what people read and type.

/** @typedef {'cm' | 'm' | 'ft'} Unit */
/** @type {{ value: Unit, label: string }[]} */
export const units = [
  { value: 'cm', label: 'Centimetres' },
  { value: 'm', label: 'Metres' },
  { value: 'ft', label: 'Feet' }
];

const INCH = 2.54;
const trim = (/** @type {number} */ n, /** @type {number} */ digits) => String(Number(n.toFixed(digits)));

/** @param {number} cm @param {Unit} unit */
export function formatLength(cm, unit) {
  if (unit === 'm') return `${trim(cm / 100, 2)} m`;
  if (unit === 'cm') return `${trim(cm, 1)} cm`;
  const halves = Math.round((Math.abs(cm) / INCH) * 2) / 2;
  const feet = Math.floor(halves / 12);
  const inches = halves - feet * 12;
  const text = feet && inches ? `${feet}′ ${inches}″` : feet ? `${feet}′` : `${inches}″`;
  return cm < 0 && halves ? `−${text}` : text;
}

/** @param {number[]} sizes @param {Unit} unit */
export function formatSize(sizes, unit) {
  if (unit === 'ft') return sizes.map((s) => formatLength(s, unit)).join(' × ');
  return `${sizes.map((s) => formatLength(s, unit).split(' ')[0]).join(' × ')} ${unit}`;
}

/** @param {number} cm2 @param {Unit} unit */
export const formatArea = (cm2, unit) => (unit === 'ft' ? `${trim(cm2 / (INCH * 12) ** 2, 0)} sq ft` : `${trim(cm2 / 10000, 1)} m²`);

/**
 * Read a typed length: a number in the chosen unit, or with its own, such as "3.6 m", "360cm",
 * `11'10"` or "11 ft 10". Null when it is not a length.
 * @param {string} text @param {Unit} unit
 * @returns {number | null}
 */
export function parseLength(text, unit) {
  const t = text.trim().toLowerCase().replace(/,/g, '.').replace(/[′’]/g, "'").replace(/[″”]|''/g, '"');
  const metric = t.match(/^(\d*\.?\d+|\d+\.)\s*(mm|cm|m)$/);
  if (metric) return Number(metric[1]) * { mm: 0.1, cm: 1, m: 100 }[/** @type {'mm' | 'cm' | 'm'} */ (metric[2])];
  const inches = t.match(/^(\d*\.?\d+)\s*(?:"|in|inch|inches)$/);
  if (inches) return Number(inches[1]) * INCH;
  const feet = t.match(/^(\d*\.?\d+)\s*(?:'|ft|feet|foot)\s*(?:(\d*\.?\d+)\s*(?:"|in|inch|inches)?)?$/);
  if (feet) return (Number(feet[1]) * 12 + Number(feet[2] ?? 0)) * INCH;
  const pair = unit === 'ft' && t.match(/^(\d+)\s+(\d*\.?\d+)$/);
  if (pair) return (Number(pair[1]) * 12 + Number(pair[2])) * INCH;
  if (!/^(\d*\.?\d+|\d+\.)$/.test(t)) return null;
  return Number(t) * { cm: 1, m: 100, ft: 12 * INCH }[unit];
}
