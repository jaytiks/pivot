import assert from 'node:assert/strict';
import { test } from 'node:test';
import { blocksDoor, bounds, fitsRoom, freeSpot, gaps, keepInside, nearestWall, overlap, snap } from './geometry.js';
import { newPlan, planFromHash, planToHash, readPlan } from './plan.js';
import { formatArea, formatLength, formatSize, parseLength } from './units.js';

const room = { width: 400, length: 300, height: 240 };
const piece = (/** @type {any} */ more = {}) => ({ id: 'a', name: 'A', kind: '', symbol: 'sofa', w: 200, d: 90, h: 80, colour: '#ffffff', x: 100, y: 45, r: 0, ...more });
const near = (/** @type {number} */ a, /** @type {number} */ b) => assert.ok(Math.abs(a - b) < 0.01, `${a} is not ${b}`);

test('a quarter turn swaps width and depth', () => {
  const b = bounds(piece({ x: 200, y: 150, r: 90 }));
  near(b.right - b.left, 90);
  near(b.bottom - b.top, 200);
});

test('touching pieces do not overlap; rugs never do', () => {
  assert.equal(overlap(piece(), piece({ x: 300 })), false);
  assert.equal(overlap(piece(), piece({ x: 290 })), true);
  assert.equal(overlap(piece(), piece({ x: 290, symbol: 'rug' })), false);
});

test('a turned piece overlaps by its shape, not the box around it', () => {
  const turned = piece({ x: 200, y: 150, r: 45, w: 200, d: 20 });
  const corner = piece({ x: 255, y: 95, w: 30, d: 30 });
  assert.equal(overlap(turned, corner), false);
  assert.equal(overlap(turned, { ...corner, y: 205 }), true);
});

test('the empty corner of an L is free, and follows flip and rotation', () => {
  const l = piece({ symbol: 'corner-sofa', w: 240, d: 240, notch: { w: 150, d: 150 }, x: 120, y: 120 });
  const table = (/** @type {number} */ x, /** @type {number} */ y) => piece({ symbol: 'table', w: 60, d: 60, x, y });
  assert.equal(overlap(l, table(200, 200)), false);
  assert.equal(overlap(l, table(40, 200)), true);
  assert.equal(overlap({ ...l, flip: true }, table(200, 200)), true);
  assert.equal(overlap({ ...l, flip: true }, table(40, 200)), false);
  assert.equal(overlap({ ...l, r: 90 }, table(40, 200)), false);
});

test('pieces stay inside, and too large ones are centred', () => {
  assert.deepEqual(keepInside(piece({ x: -50, y: 500 }), room), { x: 100, y: 255 });
  const large = piece({ w: 500, x: 0 });
  assert.equal(fitsRoom(large, room), false);
  assert.equal(keepInside(large, room).x, 200);
});

test('snaps to walls and neighbours within reach only', () => {
  assert.deepEqual(snap(piece({ x: 105, y: 50 }), room, [], 8), { x: 100, y: 45 });
  assert.deepEqual(snap(piece({ x: 120, y: 70 }), room, [], 8), { x: 120, y: 70 });
  assert.equal(snap(piece({ w: 80, x: 245 }), room, [piece()], 8).x, 240);
});

test('gaps measure to the next piece or the wall', () => {
  const size = Object.fromEntries(gaps(piece({ w: 80, d: 80, x: 300, y: 45 }), room, [piece()]).map((g) => [g.side, g.size]));
  assert.deepEqual(size, { left: 60, right: 60, top: 5, bottom: 215 });
});

test('no gap is shown through an overlapping piece, and rugs measure to the walls', () => {
  const sizes = (/** @type {any} */ item) => gaps(item, room, [piece()]).map((g) => g.size);
  assert.deepEqual(sizes(piece({ w: 80, d: 80, x: 220, y: 45 })), [0, 140, 5, 215]);
  assert.deepEqual(sizes(piece({ symbol: 'rug', w: 100, d: 100, x: 220, y: 100 })), [170, 130, 50, 150]);
});

test('a door needs its swing free, but not its outside corner', () => {
  const door = /** @type {const} */ ({ id: 'd', type: 'door', wall: 'bottom', at: 100, width: 80, hinge: 'start', inward: true });
  const box = piece({ w: 20, d: 20, x: 80, y: 260 });
  assert.equal(blocksDoor(box, door, room), true);
  assert.equal(blocksDoor(box, { ...door, inward: false }, room), false);
  assert.equal(blocksDoor({ ...box, x: 131, y: 229 }, door, room), false);
});

test('new pieces go to a free wall with their back to it', () => {
  assert.deepEqual(freeSpot(piece(), room, [], []), { x: 200, y: 45, r: 0 });
  const placed = [];
  for (let i = 0; i < 4; i++) {
    const next = { ...piece({ id: String(i), w: 180, d: 60 }), ...freeSpot(piece({ w: 180, d: 60 }), room, placed, []) };
    assert.ok(!placed.some((p) => overlap(p, next)), `piece ${i} overlaps`);
    assert.ok(fitsRoom(next, room));
    placed.push(next);
  }
});

test('an L goes into a corner, with both backs to a wall', () => {
  const l = piece({ symbol: 'corner-sofa', w: 160, d: 140, notch: { w: 80, d: 60 } });
  /** @type {any[]} */
  const placed = [];
  for (const [r, x, y] of [[0, 80, 70], [90, 330, 80], [180, 320, 230], [270, 70, 220]]) {
    const spot = freeSpot(l, room, placed, []);
    assert.deepEqual(spot, { x, y, r });
    placed.push({ ...l, ...spot });
  }
});

test('finds the nearest wall', () => {
  assert.deepEqual(nearestWall({ x: 390, y: 120 }, room), { wall: 'right', at: 120 });
});

test('reads lengths the way people type them', () => {
  near(/** @type {number} */ (parseLength('360', 'cm')), 360);
  near(/** @type {number} */ (parseLength('3,6', 'm')), 360);
  near(/** @type {number} */ (parseLength('3.6 m', 'cm')), 360);
  near(/** @type {number} */ (parseLength('11\'10"', 'cm')), 360.68);
  near(/** @type {number} */ (parseLength('11 ft 10', 'cm')), 360.68);
  near(/** @type {number} */ (parseLength('11 10', 'ft')), 360.68);
  near(/** @type {number} */ (parseLength('12', 'ft')), 365.76);
  for (const bad of ['', 'abc', '-3', '3 bananas', '1.2.3']) assert.equal(parseLength(bad, 'cm'), null, bad);
});

test('writes lengths, and reads its own writing', () => {
  assert.equal(formatLength(360, 'm'), '3.6 m');
  assert.equal(formatLength(41.5, 'cm'), '41.5 cm');
  assert.equal(formatLength(365.76, 'ft'), '12′');
  assert.equal(formatLength(365.7, 'ft'), '12′');
  assert.equal(formatSize([180, 88], 'cm'), '180 × 88 cm');
  assert.equal(formatArea(120000, 'cm'), '12 m²');
  for (const unit of /** @type {const} */ (['cm', 'm', 'ft'])) assert.ok(Math.abs(/** @type {number} */ (parseLength(formatLength(287, unit), unit)) - 287) < 1);
});

test('a plan survives its link, under a new id', async () => {
  const plan = { ...newPlan({ name: 'Käk & lounge', unit: 'cm', ...room }), items: [piece({ name: 'POÄNG', x: 100, y: 45 })] };
  const copy = await planFromHash(await planToHash(plan));
  assert.ok(copy);
  assert.notEqual(copy.id, plan.id);
  assert.equal(copy.name, plan.name);
  assert.deepEqual(copy.items, plan.items);
  assert.equal(await planFromHash('nonsense!'), null);
});

test('a plan from outside is cleaned', () => {
  assert.equal(readPlan({ v: 2 }), null);
  assert.equal(readPlan('x'), null);
  const plan = readPlan({
    v: 1,
    id: '../x',
    room: { width: 1e9, length: 'a', height: null },
    items: [{ symbol: '<script>', colour: 'red;}', url: 'javascript:alert(1)', w: -5, x: NaN, r: 450 }, null, 7],
    openings: [{ wall: 'roof', at: 9999, width: 80 }]
  });
  assert.ok(plan);
  assert.deepEqual(plan.room, { width: 3000, length: 300, height: 240 });
  assert.equal(plan.items.length, 1);
  assert.deepEqual([plan.items[0].symbol, plan.items[0].colour, plan.items[0].url, plan.items[0].w, plan.items[0].r], ['other', '#e4e2dc', undefined, 1, 90]);
  assert.equal(plan.openings[0].at, 2960);
});
