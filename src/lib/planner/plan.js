// A room plan: what it holds, where it is kept, and how it travels in a link. Plans stay in the
// visitor's browser. A link carries the whole plan after the #, which browsers never send to a server.
import { keepInside, keepOnWall } from './geometry.js';
import { notched, symbolValues } from './symbols.js';

/** @typedef {{ id: string, productId?: string, name: string, kind: string, symbol: string, w: number, d: number, h: number, notch?: { w: number, d: number }, colour: string, url?: string, x: number, y: number, r: number, flip?: boolean }} Item */
/** @typedef {{ id: string, type: 'door' | 'window', wall: 'top' | 'right' | 'bottom' | 'left', at: number, width: number, hinge: 'start' | 'end', inward: boolean }} Opening */
/** @typedef {{ v: 1, id: string, name: string, unit: import('./units.js').Unit, updated: number, room: { width: number, length: number, height: number }, items: Item[], openings: Opening[] }} Plan */

export const limits = { side: [50, 3000], height: [150, 1000], piece: [1, 1000], opening: [30, 600] };
const MAX_ITEMS = 300;

export const newId = () => Array.from(crypto.getRandomValues(new Uint8Array(8)), (b) => b.toString(16).padStart(2, '0')).join('');

/** @param {{ name?: string, unit: Plan['unit'], width: number, length: number, height: number }} room @returns {Plan} */
export const newPlan = ({ name, unit, width, length, height }) => ({
  v: 1,
  id: newId(),
  name: name?.trim() || 'My room',
  unit,
  updated: Date.now(),
  room: { width, length, height },
  items: [],
  openings: []
});

/**
 * A plan from a link or from storage, which anyone could have written: every value is checked,
 * and what cannot be used is left out. Null when it is not a plan.
 * @param {any} raw @returns {Plan | null}
 */
export function readPlan(raw) {
  if (raw?.v !== 1 || !raw.room) return null;
  const number = (/** @type {any} */ v, /** @type {number[]} */ [min, max], /** @type {number} */ otherwise) =>
    typeof v === 'number' && Number.isFinite(v) ? Math.min(Math.max(v, min), max) : otherwise;
  const text = (/** @type {any} */ v, /** @type {number} */ max, otherwise = '') => (typeof v === 'string' && v.trim() ? v.trim().slice(0, max) : otherwise);
  const id = (/** @type {any} */ v) => (typeof v === 'string' && /^[\w-]{1,64}$/.test(v) ? v : newId());
  const list = (/** @type {any} */ v) => (Array.isArray(v) ? v.slice(0, MAX_ITEMS).filter((e) => e && typeof e === 'object') : []);

  const room = {
    width: number(raw.room.width, limits.side, 400),
    length: number(raw.room.length, limits.side, 300),
    height: number(raw.room.height, limits.height, 240)
  };
  const seen = new Set();
  const unique = (/** @type {string} */ value) => {
    const result = seen.has(value) ? newId() : value;
    seen.add(result);
    return result;
  };
  const items = list(raw.items).map((i) => {
    const [w, d] = [number(i.w, limits.piece, 50), number(i.d, limits.piece, 50)];
    /** @type {Item} */
    const item = {
      id: unique(id(i.id)),
      name: text(i.name, 60, 'Furniture'),
      kind: text(i.kind, 80),
      symbol: symbolValues.includes(i.symbol) ? i.symbol : 'other',
      w,
      d,
      h: number(i.h, [0, limits.piece[1]], 0), // 0: not known
      colour: /^#[0-9a-f]{6}$/i.test(i.colour) ? i.colour : '#e4e2dc',
      x: number(i.x, [0, room.width], room.width / 2),
      y: number(i.y, [0, room.length], room.length / 2),
      r: ((Math.round(number(i.r, [-3600, 3600], 0)) % 360) + 360) % 360
    };
    if (typeof i.productId === 'string') item.productId = id(i.productId);
    if (typeof i.url === 'string' && /^https:\/\/\S{1,300}$/.test(i.url)) item.url = i.url;
    if (i.flip === true) item.flip = true;
    if (notched.includes(item.symbol) && i.notch) item.notch = { w: number(i.notch.w, [0, w], 0), d: number(i.notch.d, [0, d], 0) };
    return { ...item, ...keepInside(item, room) };
  });
  const openings = list(raw.openings).map((o) => {
    /** @type {Opening} */
    const opening = {
      id: unique(id(o.id)),
      type: o.type === 'window' ? 'window' : 'door',
      wall: ['top', 'right', 'bottom', 'left'].includes(o.wall) ? o.wall : 'bottom',
      at: number(o.at, [0, limits.side[1]], 0),
      width: number(o.width, limits.opening, 80),
      hinge: o.hinge === 'end' ? 'end' : 'start',
      inward: o.inward !== false
    };
    return { ...opening, ...keepOnWall(opening, room) };
  });
  return {
    v: 1,
    id: id(raw.id),
    name: text(raw.name, 60, 'My room'),
    unit: ['cm', 'm', 'ft'].includes(raw.unit) ? raw.unit : 'cm',
    updated: number(raw.updated, [0, 8e15], Date.now()),
    room,
    items,
    openings
  };
}

const PREFIX = 'room-plan:';

/** @param {string} id */
export function loadPlan(id) {
  try {
    return readPlan(JSON.parse(localStorage.getItem(PREFIX + id) ?? 'null'));
  } catch {
    return null;
  }
}

/** False when the browser has no room or does not allow it. @param {Plan} plan */
export function savePlan(plan) {
  try {
    localStorage.setItem(PREFIX + plan.id, JSON.stringify(plan));
    return true;
  } catch {
    return false;
  }
}

/** @param {string} id */
export function deletePlan(id) {
  try {
    localStorage.removeItem(PREFIX + id);
  } catch {
    // Storage is not allowed, so there was nothing to delete.
  }
}

/** Every saved plan, the last changed first. */
export function savedPlans() {
  try {
    return Object.keys(localStorage)
      .filter((key) => key.startsWith(PREFIX))
      .map((key) => loadPlan(key.slice(PREFIX.length)))
      .filter((plan) => plan !== null)
      .sort((a, b) => b.updated - a.updated);
  } catch {
    return [];
  }
}

/** @param {Uint8Array} bytes @param {CompressionStream | DecompressionStream} stream */
const through = async (bytes, stream) => new Uint8Array(await new Response(new Blob([/** @type {any} */ (bytes)]).stream().pipeThrough(stream)).arrayBuffer());

/** The part of a link that holds a plan. @param {Plan} plan */
export async function planToHash(plan) {
  const bytes = await through(new TextEncoder().encode(JSON.stringify(plan)), new CompressionStream('deflate-raw'));
  return btoa(String.fromCharCode(...bytes)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

/** The plan in a link, as a new plan of the visitor's own. Null when it cannot be read. @param {string} hash */
export async function planFromHash(hash) {
  try {
    const bytes = Uint8Array.from(atob(hash.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0));
    const plan = readPlan(JSON.parse(new TextDecoder().decode(await through(bytes, new DecompressionStream('deflate-raw')))));
    return plan && { ...plan, id: newId(), updated: Date.now() };
  } catch {
    return null;
  }
}
