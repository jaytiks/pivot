// The plan as solid shapes for the 3D view: what stands where, without any drawing. A piece is made of
// boxes and cylinders in its own space: x runs along its back, z from the back into the room, y up, and
// (0, 0, 0) is the middle of its floor. IKEA publishes outer sizes only, so the shape in between is a
// likeness of that kind of furniture, never larger than the piece's own width and depth.
import { doorPoints, shapes, shapesOverlap, wallLength } from './geometry.js';

/** @typedef {import('./plan.js').Item} Item */
/** @typedef {import('./plan.js').Opening} Opening */
/** @typedef {import('./geometry.js').Room} Room */
/** @typedef {'body' | 'soft' | 'deep' | 'dark' | 'linen' | 'light'} Tone  body is the piece's colour, soft lighter, deep and dark darker */
/** @typedef {{ shape: 'box' | 'round', x: number, y: number, z: number, w: number, h: number, d: number, tone: Tone, soften?: number, taper?: number }} Part  x, y and z are its middle */

/** For pieces whose height is not known. @type {Record<string, number>} */
const USUAL_HEIGHT = {
  sofa: 80, chaise: 80, 'corner-sofa': 80, armchair: 85, bed: 90, daybed: 80, table: 74, 'round-table': 74, chair: 80, 'office-chair': 100,
  desk: 74, shelf: 180, wardrobe: 200, 'corner-wardrobe': 200, drawers: 80, tv: 45, rug: 1, lamp: 150, other: 75
};
/** @param {Pick<Item, 'symbol' | 'h'>} item */
export const solidHeight = (item) => (item.symbol === 'rug' ? 1 : item.h || USUAL_HEIGHT[item.symbol] || 75);

/** @param {number} n @param {number} low @param {number} high */
const within = (n, low, high) => Math.min(Math.max(n, low), high);

/** @param {Pick<Item, 'symbol' | 'w' | 'd' | 'h' | 'notch' | 'flip'>} item @returns {Part[]} */
export function parts(item) {
  const { w, d, symbol } = item;
  const h = solidHeight(item);
  const nw = Math.min(item.notch?.w ?? 0, w * 0.9);
  const nd = Math.min(item.notch?.d ?? 0, d * 0.9);
  /** @type {Part[]} */
  const list = [];
  // A mattress may rise above a low bed: it is not part of IKEA's height.
  const top = symbol === 'bed' || symbol === 'daybed' ? Infinity : h;

  /** From corner to corner, measured from the back left of the floor. @param {number[]} xs @param {number[]} ys @param {number[]} zs @param {Tone} tone @param {number} [soften] */
  const box = (xs, ys, zs, tone, soften) => {
    // Feet and handles have a size of their own, which a very small piece has no room for.
    const [y1, y2] = ys.map((v) => within(v, 0, top));
    const [x1, x2] = xs.map((v) => within(v, 0, w));
    const [z1, z2] = zs.map((v) => within(v, 0, d));
    if (Math.min(x2 - x1, y2 - y1, z2 - z1) < 0.01) return;
    list.push({ shape: 'box', x: (x1 + x2) / 2 - w / 2, y: (y1 + y2) / 2, z: (z1 + z2) / 2 - d / 2, w: x2 - x1, h: y2 - y1, d: z2 - z1, tone, ...(soften ? { soften } : {}) });
  };
  /** An upright cylinder; `taper` is how wide its top is, compared with its foot. @param {number} x @param {number} z @param {number[]} ys @param {number} wide @param {number} deep @param {Tone} tone @param {number} [taper] */
  const round = (x, z, ys, wide, deep, tone, taper) => {
    const [y1, y2] = ys.map((v) => within(v, 0, h));
    if (y2 - y1 < 0.01) return;
    list.push({ shape: 'round', x: x - w / 2, y: (y1 + y2) / 2, z: z - d / 2, w: Math.min(wide, w), h: y2 - y1, d: Math.min(deep, d), tone, ...(taper ? { taper } : {}) });
  };
  /** Equal pieces next to each other. @param {number} from @param {number} to @param {number} count @param {(from: number, to: number) => void} make @param {number} [space] */
  const row = (from, to, count, make, space = 0) => {
    const size = (to - from) / count;
    for (let i = 0; i < count; i++) make(from + i * size + space / 2, from + (i + 1) * size - space / 2);
  };
  /** @param {number} top @param {number} thick @param {number} [inset] */
  const legs = (top, thick, inset = 0) => {
    const t = Math.min(thick, w / 4, d / 4);
    for (const x of [inset, w - inset - t]) for (const z of [inset, d - inset - t]) box([x, x + t], [0, top], [z, z + t], 'deep');
  };
  /** Doors or drawers on the front. @param {number} columns @param {number} rows @param {number} from */
  const fronts = (columns, rows, from) => {
    row(0, w, columns, (x1, x2) => row(from, h, rows, (y1, y2) => {
      box([x1, x2], [y1, y2], [d - 2, d - 0.6], 'soft');
      // Handles: a bar across a drawer, or up a door.
      const tall = y2 - y1 > (x2 - x1) * 1.2;
      const [cx, cy] = [(x1 + x2) / 2, (y1 + y2) / 2];
      if (tall) box([x2 - 6, x2 - 4.5], [cy - 9, cy + 9], [d - 0.6, d], 'dark');
      else box([cx - Math.min(8, (x2 - x1) / 4), cx + Math.min(8, (x2 - x1) / 4)], [y2 - 5, y2 - 3.8], [d - 0.6, d], 'dark');
    }, 0.8), 0.8);
  };

  const seat = Math.min(45, h * 0.56);
  const back = Math.min(20, d * 0.25);
  const arm = Math.min(20, w * 0.13);
  const armTop = Math.min(seat + 18, h);
  const foot = Math.min(6, seat * 0.15);
  const under = seat - Math.min(15, seat * 0.35);

  switch (symbol) {
    case 'sofa':
    case 'armchair': {
      box([0, w], [foot, under], [0, d], 'body');
      box([0, w], [under, h - 3], [0, back], 'body', 4);
      for (const x of [0, w - arm]) box([x, x + arm], [under, armTop], [back * 0.5, d], 'body', 4);
      const seats = symbol === 'armchair' ? 1 : Math.max(1, Math.round((w - 2 * arm) / 65));
      row(arm, w - arm, seats, (x1, x2) => {
        box([x1, x2], [under, seat], [back, d], 'soft', 4);
        box([x1, x2], [seat, h], [back * 0.6, back + Math.min(14, d * 0.15)], 'soft', 5);
      }, 0.6);
      legs(foot, 5, 3);
      break;
    }
    case 'chaise': {
      const side = w - nw;
      const depth = d - nd;
      box([0, w], [foot, under], [0, depth], 'body');
      box([0, side], [foot, under], [depth, d], 'body');
      box([0, w], [under, h - 3], [0, back], 'body', 4);
      for (const x of [0, w - arm]) box([x, x + arm], [under, armTop], [back * 0.5, depth], 'body', 4);
      const cushion = (/** @type {number} */ x1, /** @type {number} */ x2, /** @type {number} */ front) => {
        box([x1, x2], [under, seat], [back, front], 'soft', 4);
        box([x1, x2], [seat, h], [back * 0.6, back + 13], 'soft', 5);
      };
      cushion(arm, side, depth);
      box([0, side], [under, seat], [depth, d], 'soft', 4);
      row(side, w - arm, Math.max(1, Math.round((nw - arm) / 75)), (x1, x2) => cushion(x1, x2, depth), 0.6);
      for (const [x, z] of [[4, 4], [w - 9, 4], [w - 9, depth - 9], [4, d - 9], [side - 9, d - 9]]) box([x, x + 5], [0, foot], [z, z + 5], 'dark');
      break;
    }
    case 'corner-sofa': {
      const side = w - nw;
      const depth = d - nd;
      const b = Math.min(20, side * 0.25, depth * 0.25);
      const a = Math.min(20, nw * 0.3, nd * 0.3);
      box([0, w], [foot, under], [0, depth], 'body');
      box([0, side], [foot, under], [depth, d], 'body');
      box([0, w], [under, h - 3], [0, b], 'body', 4);
      box([0, b], [under, h - 3], [b, d], 'body', 4);
      box([w - a, w], [under, armTop], [b * 0.5, depth], 'body', 4);
      box([b * 0.5, side], [under, armTop], [d - a, d], 'body', 4);
      box([b, side], [under, seat], [b, depth], 'soft', 4);
      row(side, w - a, Math.max(1, Math.round((nw - a) / 70)), (x1, x2) => {
        box([x1, x2], [under, seat], [b, depth], 'soft', 4);
        box([x1, x2], [seat, h], [b * 0.6, b + 13], 'soft', 5);
      }, 0.6);
      row(depth, d - a, Math.max(1, Math.round((nd - a) / 70)), (z1, z2) => {
        box([b, side], [under, seat], [z1, z2], 'soft', 4);
        box([b * 0.6, b + 13], [seat, h], [z1, z2], 'soft', 5);
      }, 0.6);
      for (const [x, z] of [[4, 4], [w - 9, 4], [w - 9, depth - 9], [4, d - 9], [side - 9, d - 9]]) box([x, x + 5], [0, foot], [z, z + 5], 'dark');
      break;
    }
    case 'bed': {
      const frame = within(h * 0.4, 12, 32);
      const top = frame + 16;
      box([0, w], [0, h], [0, 5], 'body');
      box([0, w], [8, frame], [5, d], 'body');
      box([3, w - 3], [frame - 4, top], [6, d - 3], 'linen', 4);
      row(w * 0.07, w * 0.93, w > 125 ? 2 : 1, (x1, x2) => box([x1, x2], [top - 1, top + 9], [9, 50], 'linen', 5), w * 0.06);
      box([1.5, w - 1.5], [frame, top + 3], [d * 0.38, d - 1.5], 'soft', 4);
      legs(8, 6, 4);
      break;
    }
    case 'daybed': {
      const frame = within(h * 0.4, 12, 32);
      const top = Math.max(frame + 14, 0);
      box([0, w], [0, h], [0, 4], 'body');
      for (const x of [0, w - 4]) box([x, x + 4], [0, h], [4, d], 'body');
      box([4, w - 4], [6, frame], [4, d], 'body');
      box([5, w - 5], [frame - 3, top], [5, d - 1], 'linen', 4);
      box([8, 46], [top - 1, top + 9], [9, d - 8], 'soft', 5);
      break;
    }
    case 'table':
    case 'desk':
      box([0, w], [h - Math.min(4, h * 0.1), h], [0, d], 'body', 1);
      legs(h - Math.min(4, h * 0.1), 6, symbol === 'desk' ? 0 : 2);
      if (symbol === 'desk') box([6, w - 6], [h * 0.55, h - 4], [3, 5], 'deep');
      break;
    case 'round-table':
      round(w / 2, d / 2, [h - 4, h], w, d, 'body');
      round(w / 2, d / 2, [2, h - 4], Math.min(10, w / 5), Math.min(10, d / 5), 'deep');
      round(w / 2, d / 2, [0, 2.5], w * 0.55, d * 0.55, 'deep');
      break;
    case 'chair':
      box([0, w], [seat - 4, seat], [d * 0.08, d], 'body', 1.5);
      box([w * 0.04, w * 0.96], [seat + (h - seat) * 0.35, h], [0, Math.min(4, d * 0.1)], 'body', 1.5);
      for (const x of [w * 0.06, w * 0.94 - 3.5]) {
        box([x, x + 3.5], [0, h - 2], [0.5, 4], 'deep');
        box([x, x + 3.5], [0, seat - 4], [d - 5, d - 1.5], 'deep');
      }
      break;
    case 'office-chair': {
      const r = Math.min(w, d);
      round(w / 2, d / 2, [0, 6], r, r, 'dark', 0.3);
      round(w / 2, d / 2, [6, seat - 7], 5, 5, 'dark');
      box([w * 0.14, w * 0.86], [seat - 7, seat], [d * 0.18, d * 0.92], 'body', 3);
      box([w * 0.18, w * 0.82], [seat + 8, h], [d * 0.08, d * 0.08 + 6], 'body', 3);
      box([w / 2 - 3, w / 2 + 3], [seat - 6, seat + 12], [d * 0.06, d * 0.06 + 3], 'dark');
      break;
    }
    case 'shelf': {
      const t = Math.min(2.5, w / 12);
      box([0, w], [0, h], [0, 0.8], 'deep');
      for (const x of [0, w - t]) box([x, x + t], [0, h], [0.8, d], 'body');
      const rows = Math.max(1, Math.round(h / 36));
      for (let i = 0; i <= rows; i++) box([t, w - t], [(i * (h - t)) / rows, (i * (h - t)) / rows + t], [0.8, d - 0.3], 'body');
      const columns = Math.max(1, Math.round(w / 80));
      for (let i = 1; i < columns; i++) box([(i * w) / columns - t / 2, (i * w) / columns + t / 2], [0, h], [0.8, d - 0.2], 'body');
      break;
    }
    case 'wardrobe':
      box([0, w], [0, h], [0, d - 2], 'body');
      fronts(Math.max(1, Math.round(w / 50)), 1, 6);
      break;
    case 'corner-wardrobe': {
      const side = w - nw;
      const depth = d - nd;
      box([0, w], [0, h], [0, depth - 2], 'body');
      box([0, side - 2], [0, h], [depth - 2, d], 'body');
      row(side, w, Math.max(1, Math.round(nw / 50)), (x1, x2) => box([x1, x2], [6, h], [depth - 2, depth], 'soft'), 0.8);
      row(depth, d, Math.max(1, Math.round(nd / 50)), (z1, z2) => box([side - 2, side], [6, h], [z1, z2], 'soft'), 0.8);
      break;
    }
    case 'drawers':
    case 'tv': {
      const plinth = Math.min(5, h * 0.12);
      box([0, w], [plinth, h], [0, d - 2], 'body');
      box([3, w - 3], [0, plinth], [3, d - 5], 'dark');
      fronts(Math.max(1, Math.round(w / (symbol === 'tv' ? 60 : 75))), symbol === 'tv' ? 1 : within(Math.round(h / 23), 1, 6), plinth);
      break;
    }
    case 'rug':
      box([0, w], [0, 0.8], [0, d], 'body');
      if (Math.min(w, d) > 30) box([7, w - 7], [0, 1], [7, d - 7], 'soft');
      break;
    case 'lamp': {
      const shade = Math.min(28, h * 0.25);
      round(w / 2, d / 2, [0, 2.5], w * 0.62, d * 0.62, 'dark');
      round(w / 2, d / 2, [2.5, h - shade * 0.5], 2.4, 2.4, 'dark');
      round(w / 2, d / 2, [h - shade, h], w, d, 'light', 0.72);
      break;
    }
    default:
      box([0, w], [0, h], [0, d], 'body', 1.5);
  }
  // Something too small for doors and handles is a plain block.
  if (!list.length) box([0, w], [0, h], [0, d], 'body');
  return item.flip ? list.map((p) => ({ ...p, x: -p.x })) : list;
}

/** The usual heights of a door, and of the bottom and top of a window: a plan does not hold these. @param {Room} room @param {Opening['type']} type */
export function openingHeights(room, type) {
  if (type === 'door') return { from: 0, to: Math.min(205, room.height - 5) };
  return { from: Math.min(90, room.height * 0.4), to: Math.min(210, room.height - 15) };
}

/** @typedef {{ x: number, y: number, z: number, w: number, h: number, d: number }} Block  its middle and its size, in the room */

/**
 * One wall, with holes for its doors and windows.
 * @param {Room} room @param {Opening[]} openings @param {Opening['wall']} wall @param {number} thick
 * @returns {Block[]}
 */
export function wallBlocks(room, openings, wall, thick) {
  const across = wall === 'top' || wall === 'bottom';
  const size = wallLength(room, wall);
  const here = openings.filter((o) => o.wall === wall).map((o) => ({ start: Math.max(0, o.at - o.width / 2), end: Math.min(size, o.at + o.width / 2), ...openingHeights(room, o.type) }));
  // The walls above and below also fill the corners.
  const ends = across ? [-thick, size + thick] : [0, size];
  const cuts = [...new Set([...ends, ...here.flatMap((o) => [o.start, o.end])])].sort((a, b) => a - b);
  /** @type {Block[]} */
  const blocks = [];
  const add = (/** @type {number} */ a, /** @type {number} */ b, /** @type {number} */ low, /** @type {number} */ high) => {
    if (b - a < 0.1 || high - low < 0.1) return;
    const line = wall === 'top' || wall === 'left' ? -thick / 2 : (across ? room.length : room.width) + thick / 2;
    const along = (a + b) / 2;
    blocks.push({ x: across ? along : line, y: (low + high) / 2, z: across ? line : along, w: across ? b - a : thick, h: high - low, d: across ? thick : b - a });
  };
  for (let i = 0; i < cuts.length - 1; i++) {
    const [a, b] = [cuts[i], cuts[i + 1]];
    const open = here.filter((o) => o.start < b - 0.01 && o.end > a + 0.01);
    if (!open.length) add(a, b, 0, room.height);
    else {
      add(a, b, 0, Math.min(...open.map((o) => o.from)));
      add(a, b, Math.max(...open.map((o) => o.to)), room.height);
    }
  }
  return blocks;
}

/** A door standing open: its middle, and its turn around the upright axis in radians. @param {Opening} o @param {Room} room */
export function doorLeaf(o, room) {
  const { hinge, open } = doorPoints(o, room);
  return { x: (hinge.x + open.x) / 2, z: (hinge.y + open.y) / 2, turn: -Math.atan2(open.y - hinge.y, open.x - hinge.x) };
}

const EYES = 160;
/** How high someone standing in the room looks from. @param {Room} room */
export const eyeHeight = (room) => Math.min(EYES, room.height - 15);

/** Can someone stand here and see? Low furniture may be walked over; tall pieces and walls not. @param {{ x: number, y: number }} at @param {Room} room @param {Item[]} items */
export function canStand(at, room, items) {
  const r = 20;
  if (at.x < r || at.y < r || at.x > room.width - r || at.y > room.length - r) return false;
  const body = [{ x: at.x - r, y: at.y - r }, { x: at.x + r, y: at.y - r }, { x: at.x + r, y: at.y + r }, { x: at.x - r, y: at.y + r }];
  return !items.some((i) => solidHeight(i) > eyeHeight(room) - 25 && shapes(i).some((s) => shapesOverlap(s, body)));
}

/** Where to start looking around: just inside the first door, or else where most of the room is in view. @param {Room} room @param {Opening[]} openings @param {Item[]} items */
export function standingPlace(room, openings, items) {
  const middle = { x: room.width / 2, y: room.length / 2 };
  const inside = (/** @type {Opening} */ o) => ({ top: { x: o.at, y: 35 }, bottom: { x: o.at, y: room.length - 35 }, left: { x: 35, y: o.at }, right: { x: room.width - 35, y: o.at } })[o.wall];
  const corners = [[35, room.length - 35], [room.width - 35, room.length - 35], [35, 35], [room.width - 35, 35]].map(([x, y]) => ({ x, y }));
  const at = [...openings.filter((o) => o.type === 'door').map(inside), ...corners, middle].find((p) => canStand(p, room, items)) ?? middle;
  // Towards the middle; from the middle itself, towards the top wall.
  const near = Math.hypot(middle.x - at.x, middle.y - at.y) < 5;
  return { ...at, look: near ? { x: middle.x, y: 0 } : middle };
}

/**
 * Where a line of sight ends in the room: on the floor, or at the foot of the wall it meets first.
 * Null when it misses the room or ends at the ceiling.
 * @param {{ x: number, y: number, z: number }} eye @param {{ x: number, y: number, z: number }} towards @param {Room} room
 * @param {number} [floor]  a height to use as the floor, for something held above it
 * @returns {{ x: number, y: number } | null}
 */
export function lineEnd(eye, towards, room, floor = 0) {
  let enter = 0;
  let leave = Infinity;
  let last = '';
  for (const [axis, low, high] of /** @type {['x' | 'y' | 'z', number, number][]} */ ([['x', 0, room.width], ['y', floor, Math.max(room.height, floor + 1)], ['z', 0, room.length]])) {
    if (Math.abs(towards[axis]) < 1e-9) {
      if (eye[axis] < low || eye[axis] > high) return null;
      continue;
    }
    const [a, b] = [(low - eye[axis]) / towards[axis], (high - eye[axis]) / towards[axis]];
    enter = Math.max(enter, Math.min(a, b));
    if (Math.max(a, b) < leave) [leave, last] = [Math.max(a, b), axis];
  }
  if (leave <= enter || !Number.isFinite(leave) || (last === 'y' && towards.y > 0)) return null;
  return { x: within(eye.x + towards.x * leave, 0, room.width), y: within(eye.z + towards.z * leave, 0, room.length) };
}

/** Walk in a straight line, up to what is in the way. @param {{ x: number, y: number }} from @param {{ x: number, y: number }} to @param {Room} room @param {Item[]} items */
export function walk(from, to, room, items) {
  const far = Math.hypot(to.x - from.x, to.y - from.y);
  let at = from;
  for (let gone = 5; ; gone += 5) {
    const share = far ? Math.min(1, gone / far) : 1;
    const next = { x: from.x + (to.x - from.x) * share, y: from.y + (to.y - from.y) * share };
    if (!canStand(next, room, items)) return at;
    at = next;
    if (share === 1) return at;
  }
}
