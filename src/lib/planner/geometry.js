// The plan's geometry, in centimetres. The room's inside is (0, 0) to (width, length), with y
// pointing down the screen. A piece's x and y are its centre, r its rotation in degrees clockwise.
// Unrotated, its back is at the top.
import { flat, freestanding, notched } from './symbols.js';

/** @typedef {{ x: number, y: number }} Point */
/** @typedef {{ left: number, top: number, right: number, bottom: number }} Box */
/** @typedef {import('./plan.js').Item} Item */
/** @typedef {import('./plan.js').Opening} Opening */
/** @typedef {{ width: number, length: number, height: number }} Room */

/** Two pieces may touch, and sizes are rounded, so less than this is not an overlap. */
const TOUCHING = 0.5;

/** @param {Point} p @param {number} degrees */
function turn({ x, y }, degrees) {
  const a = (degrees * Math.PI) / 180;
  return { x: x * Math.cos(a) - y * Math.sin(a), y: x * Math.sin(a) + y * Math.cos(a) };
}

/** The convex shapes a piece covers in the room: one rectangle, or two for an L. @param {Item} item @returns {Point[][]} */
export function shapes(item) {
  const { w, d, notch } = item;
  const boxes =
    notched.includes(item.symbol) && notch && notch.w > 0 && notch.d > 0 && notch.w < w && notch.d < d
      ? [[0, 0, w, d - notch.d], [0, 0, w - notch.w, d]]
      : [[0, 0, w, d]];
  return boxes.map(([left, top, right, bottom]) =>
    [[left, top], [right, top], [right, bottom], [left, bottom]].map(([px, py]) => {
      const p = turn({ x: (px - w / 2) * (item.flip ? -1 : 1), y: py - d / 2 }, item.r);
      return { x: p.x + item.x, y: p.y + item.y };
    })
  );
}

/** The middle of a piece's long side, where its name goes: the centre of an L is empty floor. @param {Item} item @returns {Point} */
export function middle(item) {
  const [[a, , c]] = shapes(item);
  return { x: (a.x + c.x) / 2, y: (a.y + c.y) / 2 };
}

/** @param {Point[]} points @returns {Box} */
const boxOf = (points) => ({
  left: Math.min(...points.map((p) => p.x)),
  top: Math.min(...points.map((p) => p.y)),
  right: Math.max(...points.map((p) => p.x)),
  bottom: Math.max(...points.map((p) => p.y))
});

/** The upright rectangle around a piece. @param {Item} item */
export const bounds = (item) => boxOf(shapes(item).flat());

/** Do two convex shapes overlap? Looks for a line that separates them. @param {Point[]} a @param {Point[]} b */
export function shapesOverlap(a, b) {
  for (const shape of [a, b]) {
    for (let i = 0; i < shape.length; i++) {
      const p = shape[i];
      const q = shape[(i + 1) % shape.length];
      const size = Math.hypot(q.x - p.x, q.y - p.y);
      if (size < 1e-6) continue;
      const nx = (p.y - q.y) / size;
      const ny = (q.x - p.x) / size;
      const on = (/** @type {Point[]} */ s) => s.map((v) => v.x * nx + v.y * ny);
      const [pa, pb] = [on(a), on(b)];
      if (Math.min(Math.max(...pa), Math.max(...pb)) - Math.max(Math.min(...pa), Math.min(...pb)) <= TOUCHING) return false;
    }
  }
  return true;
}

/** @param {Item} a @param {Item} b */
export function overlap(a, b) {
  if (flat.includes(a.symbol) || flat.includes(b.symbol)) return false;
  const others = shapes(b);
  return shapes(a).some((s) => others.some((o) => shapesOverlap(s, o)));
}

/** The length of a wall. @param {Room} room @param {Opening['wall']} wall */
export const wallLength = (room, wall) => (wall === 'top' || wall === 'bottom' ? room.width : room.length);

/**
 * A door seen from its wall: the hinge, the free end when closed, and the free end when open.
 * @param {Opening} o @param {Room} room
 */
export function doorPoints(o, room) {
  const across = o.wall === 'top' || o.wall === 'bottom';
  const line = o.wall === 'top' || o.wall === 'left' ? 0 : across ? room.length : room.width;
  const into = (o.wall === 'top' || o.wall === 'left' ? 1 : -1) * (o.inward ? 1 : -1);
  const [from, to] = o.hinge === 'start' ? [o.at - o.width / 2, o.at + o.width / 2] : [o.at + o.width / 2, o.at - o.width / 2];
  const point = (/** @type {number} */ along, /** @type {number} */ out) => (across ? { x: along, y: line + out } : { x: line + out, y: along });
  return { hinge: point(from, 0), closed: point(to, 0), open: point(from, into * o.width) };
}

/** The floor a door needs to open, or null when it opens outwards. @param {Opening} o @param {Room} room */
export function doorSwing(o, room) {
  if (o.type !== 'door' || !o.inward) return null;
  const { hinge, closed, open } = doorPoints(o, room);
  const arc = [];
  for (let i = 0; i <= 8; i++) {
    const a = (i / 8) * (Math.PI / 2);
    arc.push({
      x: hinge.x + (closed.x - hinge.x) * Math.cos(a) + (open.x - hinge.x) * Math.sin(a),
      y: hinge.y + (closed.y - hinge.y) * Math.cos(a) + (open.y - hinge.y) * Math.sin(a)
    });
  }
  return [hinge, ...arc];
}

/** Rugs do not stop a door on the plan. @param {Item} item @param {Opening} opening @param {Room} room */
export function blocksDoor(item, opening, room) {
  const swing = doorSwing(opening, room);
  return Boolean(swing) && !flat.includes(item.symbol) && shapes(item).some((s) => shapesOverlap(s, /** @type {Point[]} */ (swing)));
}

/** The nearest centre that keeps a piece inside the room; centred when it does not fit. @param {Item} item @param {Room} room @returns {Point} */
export function keepInside(item, room) {
  const b = bounds(item);
  const axis = (/** @type {number} */ low, /** @type {number} */ high, /** @type {number} */ size, /** @type {number} */ at) => {
    if (high - low > size) return at + size / 2 - (low + high) / 2;
    return at + (low < 0 ? -low : high > size ? size - high : 0);
  };
  return { x: axis(b.left, b.right, room.width, item.x), y: axis(b.top, b.bottom, room.length, item.y) };
}

/** Does a piece fit between the walls as it is turned now? @param {Item} item @param {Room} room */
export function fitsRoom(item, room) {
  const b = bounds(item);
  return b.right - b.left <= room.width + TOUCHING && b.bottom - b.top <= room.length + TOUCHING;
}

/**
 * Pull a piece onto a wall or a neighbour's edge when it is closer than `reach`.
 * @param {Item} item @param {Room} room @param {Item[]} others @param {number} reach
 * @returns {Point}
 */
export function snap(item, room, others, reach) {
  const b = bounds(item);
  const near = others.map(bounds);
  const NEARBY = 60;
  const beside = (/** @type {number} */ a1, /** @type {number} */ a2, /** @type {number} */ b1, /** @type {number} */ b2) => a1 < b2 + NEARBY && b1 < a2 + NEARBY;
  const xs = [0, room.width, ...near.filter((n) => beside(b.top, b.bottom, n.top, n.bottom)).flatMap((n) => [n.left, n.right])];
  const ys = [0, room.length, ...near.filter((n) => beside(b.left, b.right, n.left, n.right)).flatMap((n) => [n.top, n.bottom])];
  const closest = (/** @type {number[]} */ lines, /** @type {number[]} */ edges) => {
    let best = 0;
    let distance = reach;
    for (const line of lines) for (const edge of edges) if (Math.abs(line - edge) < distance) [best, distance] = [line - edge, Math.abs(line - edge)];
    return best;
  };
  return { x: item.x + closest(xs, [b.left, b.right]), y: item.y + closest(ys, [b.top, b.bottom]) };
}

/**
 * Free floor on each side of a piece, up to the next piece or the wall. None on a side where another
 * piece overlaps it. Furniture may stand on a rug, so a rug is measured to the walls.
 * @param {Item} item @param {Room} room @param {Item[]} others
 */
export function gaps(item, room, others) {
  const b = bounds(item);
  const cx = (b.left + b.right) / 2;
  const cy = (b.top + b.bottom) / 2;
  let [left, right, top, bottom] = [0, room.width, 0, room.length];
  for (const other of others) {
    if (flat.includes(other.symbol) || flat.includes(item.symbol)) continue;
    const o = bounds(other);
    if (o.top < cy && o.bottom > cy) {
      if (o.right <= b.left + TOUCHING) left = Math.max(left, o.right);
      if (o.left >= b.right - TOUCHING) right = Math.min(right, o.left);
      if (o.left < b.left && o.right > b.left) left = b.left;
      if (o.right > b.right && o.left < b.right) right = b.right;
    }
    if (o.left < cx && o.right > cx) {
      if (o.bottom <= b.top + TOUCHING) top = Math.max(top, o.bottom);
      if (o.top >= b.bottom - TOUCHING) bottom = Math.min(bottom, o.top);
      if (o.top < b.top && o.bottom > b.top) top = b.top;
      if (o.bottom > b.bottom && o.top < b.bottom) bottom = b.bottom;
    }
  }
  return [
    { side: 'left', from: { x: left, y: cy }, to: { x: b.left, y: cy }, size: b.left - left },
    { side: 'right', from: { x: b.right, y: cy }, to: { x: right, y: cy }, size: right - b.right },
    { side: 'top', from: { x: cx, y: top }, to: { x: cx, y: b.top }, size: b.top - top },
    { side: 'bottom', from: { x: cx, y: b.bottom }, to: { x: cx, y: bottom }, size: bottom - b.bottom }
  ];
}

/**
 * A place for a new piece: against a free stretch of wall, or in the open for tables and chairs.
 * Falls back to the middle of the room when nothing is free.
 * @param {Item} item @param {Room} room @param {Item[]} others @param {Opening[]} openings
 * @returns {{ x: number, y: number, r: number }}
 */
export function freeSpot(item, room, others, openings) {
  const middle = { x: room.width / 2, y: room.length / 2, r: 0 };
  const isFree = (/** @type {{ x: number, y: number, r: number }} */ place) => {
    const moved = { ...item, ...place };
    if (!fitsRoom(moved, room)) return false;
    return !others.some((o) => overlap(moved, o)) && !openings.some((o) => blocksDoor(moved, o, room));
  };
  const STEP = 10;
  /** @type {{ x: number, y: number, r: number }[]} */
  const places = [];
  if (freestanding.includes(item.symbol)) {
    for (let y = item.d / 2; y <= room.length - item.d / 2; y += STEP) for (let x = item.w / 2; x <= room.width - item.w / 2; x += STEP) places.push({ x, y, r: 0 });
    const away = (/** @type {Point} */ p) => Math.hypot(p.x - middle.x, p.y - middle.y);
    places.sort((a, b) => away(a) - away(b));
    places.unshift(middle);
  } else {
    // Rotations that put the back on the top, right, bottom and left wall.
    for (const r of [0, 90, 180, 270]) {
      const size = r % 180 ? room.length : room.width;
      const along = [];
      for (let at = item.w / 2; at <= size - item.w / 2; at += STEP) along.push(at);
      along.push(size - item.w / 2);
      // An L belongs in a corner, with its short side along the other wall: the start of the top and
      // right walls, the end of the bottom and left ones. Anything else starts from the middle.
      if (notched.includes(item.symbol)) along.sort((a, b) => (r === 0 || r === 90 ? a - b : b - a));
      else along.sort((a, b) => Math.abs(a - size / 2) - Math.abs(b - size / 2));
      const back = item.d / 2;
      for (const at of along) {
        if (r === 0) places.push({ x: at, y: back, r });
        if (r === 90) places.push({ x: room.width - back, y: at, r });
        if (r === 180) places.push({ x: at, y: room.length - back, r });
        if (r === 270) places.push({ x: back, y: at, r });
      }
    }
    if (notched.includes(item.symbol)) {
      // Every corner first, and only then along the walls.
      const corners = new Set([0, 90, 180, 270].map((r) => places.find((p) => p.r === r)));
      places.sort((a, b) => Number(corners.has(b)) - Number(corners.has(a)));
    }
  }
  return places.find(isFree) ?? { ...middle, ...keepInside({ ...item, ...middle }, room) };
}

/** The wall position closest to a point, for dragging doors and windows. @param {Point} p @param {Room} room */
export function nearestWall(p, room) {
  const walls = /** @type {const} */ ([
    ['top', Math.abs(p.y), p.x],
    ['bottom', Math.abs(room.length - p.y), p.x],
    ['left', Math.abs(p.x), p.y],
    ['right', Math.abs(room.width - p.x), p.y]
  ]);
  const [wall, , at] = walls.reduce((best, w) => (w[1] < best[1] ? w : best), walls[0]);
  return { wall, at };
}

/** Keep a door or window within its wall. @param {Opening} o @param {Room} room */
export function keepOnWall(o, room) {
  const size = wallLength(room, o.wall);
  const width = Math.min(o.width, size);
  return { width, at: Math.min(Math.max(o.at, width / 2), size - width / 2) };
}
