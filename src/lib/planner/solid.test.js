import assert from 'node:assert/strict';
import { test } from 'node:test';
import { canStand, doorLeaf, lineEnd, parts, solidHeight, standingPlace, walk, wallBlocks } from './solid.js';
import { symbolValues } from './symbols.js';

const room = { width: 400, length: 300, height: 240 };
const near = (/** @type {number} */ a, /** @type {number} */ b) => assert.ok(Math.abs(a - b) < 0.01, `${a} is not ${b}`);
const opening = (/** @type {any} */ more) => ({ id: 'o', type: 'door', wall: 'bottom', at: 100, width: 80, hinge: 'start', inward: true, ...more });
const item = (/** @type {any} */ more) => ({ id: 'a', name: 'A', kind: '', symbol: 'sofa', w: 200, d: 90, h: 80, colour: '#ffffff', x: 200, y: 150, r: 0, ...more });

test('every kind of furniture fills its width and depth, and never goes beyond them', () => {
  const sizes = [[200, 90, 80], [45, 50, 85], [320, 240, 83], [30, 28, 202], [240, 40, 40], [1, 1, 1], [1000, 1000, 1000], [120, 60, 0]];
  for (const symbol of symbolValues) {
    for (const [w, d, h] of sizes) {
      const notch = ['chaise', 'corner-sofa', 'corner-wardrobe'].includes(symbol) ? { w: w * 0.6, d: d * 0.5 } : undefined;
      const list = parts({ symbol, w, d, h, notch });
      const what = `${symbol} ${w}x${d}x${h}`;
      assert.ok(list.length, what);
      for (const p of list) {
        assert.ok([p.x, p.y, p.z, p.w, p.h, p.d].every(Number.isFinite) && p.w > 0 && p.h > 0 && p.d > 0, what);
        assert.ok(Math.abs(p.x) + p.w / 2 <= w / 2 + 0.01, `${what}: too wide`);
        assert.ok(Math.abs(p.z) + p.d / 2 <= d / 2 + 0.01, `${what}: too deep`);
        assert.ok(p.y - p.h / 2 >= -0.01, `${what}: below the floor`);
        // A bed may get a mattress that IKEA does not count.
        const top = ['bed', 'daybed'].includes(symbol) ? Math.max(solidHeight({ symbol, h }), 60) : solidHeight({ symbol, h });
        assert.ok(p.y + p.h / 2 <= top + 0.01, `${what}: too tall`);
      }
      // An office chair stands on a round foot, which cannot fill an oblong.
      if (w >= 28 && w < 1000 && !(symbol === 'office-chair' && w > d)) near(Math.max(...list.map((p) => p.x + p.w / 2)) - Math.min(...list.map((p) => p.x - p.w / 2)), w);
    }
  }
});

test('the empty corner of an L stays empty, and follows a mirror', () => {
  for (const symbol of ['chaise', 'corner-sofa', 'corner-wardrobe']) {
    const l = { symbol, w: 300, d: 200, h: 80, notch: { w: 180, d: 100 } };
    const inCorner = (/** @type {any} */ p, /** @type {number} */ side) => side * p.x + p.w / 2 > 150 - 180 + 0.01 && p.z + p.d / 2 > 100 - 100 + 0.01;
    assert.ok(!parts(l).some((p) => inCorner(p, 1)), symbol);
    assert.ok(!parts({ ...l, flip: true }).some((p) => inCorner(p, -1)), `${symbol} mirrored`);
  }
});

test('a wall has a hole for a door and for a window', () => {
  const area = (/** @type {any[]} */ blocks) => blocks.reduce((sum, b) => sum + Math.max(b.w, b.d) * b.h, 0);
  near(area(wallBlocks(room, [], 'left', 12)), 300 * 240);
  const plain = area(wallBlocks(room, [], 'bottom', 12));
  near(plain - area(wallBlocks(room, [opening({})], 'bottom', 12)), 80 * 205);
  near(plain - area(wallBlocks(room, [opening({ type: 'window', width: 120 })], 'bottom', 12)), 120 * 120);
  // Another wall's door leaves this one whole; two in the same place are one hole.
  near(area(wallBlocks(room, [opening({})], 'top', 12)), plain);
  near(plain - area(wallBlocks(room, [opening({}), opening({ at: 120 })], 'bottom', 12)), 100 * 205);
});

test('a low room keeps its doors and windows below the ceiling', () => {
  const low = { ...room, height: 150 };
  for (const type of ['door', 'window']) for (const b of wallBlocks(low, [opening({ type })], 'bottom', 12)) assert.ok(b.y + b.h / 2 <= 150.01 && b.h > 0);
});

test('an open door stands at a right angle to its wall', () => {
  const inward = doorLeaf(opening({}), room);
  near(inward.x, 60);
  near(inward.z, 260);
  near(Math.abs(inward.turn), Math.PI / 2);
  near(doorLeaf(opening({ inward: false }), room).z, 340);
});

test('people stand on free floor, inside the door if they can', () => {
  assert.equal(canStand({ x: 200, y: 150 }, room, []), true);
  assert.equal(canStand({ x: 5, y: 150 }, room, []), false);
  assert.equal(canStand({ x: 200, y: 150 }, room, [item({ symbol: 'wardrobe', h: 200 })]), false);
  assert.equal(canStand({ x: 200, y: 150 }, room, [item({})]), true);
  assert.deepEqual(standingPlace(room, [opening({})], []), { x: 100, y: 265, look: { x: 200, y: 150 } });
  const blocked = standingPlace(room, [opening({})], [item({ symbol: 'wardrobe', h: 200, x: 100, y: 270, w: 80, d: 60 })]);
  assert.notEqual(blocked.x, 100);
});

test('a line of sight ends on the floor, or at the foot of a wall', () => {
  const above = { x: 200, y: 500, z: 150 };
  assert.deepEqual(lineEnd(above, { x: 0, y: -1, z: 0 }, room), { x: 200, y: 150 });
  assert.deepEqual(lineEnd({ x: 200, y: 160, z: 150 }, { x: 0, y: 0, z: -1 }, room), { x: 200, y: 0 });
  assert.equal(lineEnd({ x: 200, y: 160, z: 150 }, { x: 0, y: 1, z: 0 }, room), null);
  assert.equal(lineEnd(above, { x: 1, y: -0.1, z: 0 }, room), null);
  // Held at 100 cm, the same slanted line ends nearer to the eye.
  const slanted = { x: 0.2, y: -1, z: 0 };
  assert.deepEqual([lineEnd(above, slanted, room)?.x, lineEnd(above, slanted, room, 100)?.x], [300, 280]);
});

test('walking stops at tall furniture and walls', () => {
  assert.deepEqual(walk({ x: 100, y: 150 }, { x: 300, y: 150 }, room, []), { x: 300, y: 150 });
  const wardrobe = item({ symbol: 'wardrobe', h: 200, w: 60, d: 200 });
  assert.equal(walk({ x: 100, y: 150 }, { x: 300, y: 150 }, room, [wardrobe]).x, 150);
  assert.equal(walk({ x: 100, y: 150 }, { x: 100, y: 0 }, room, []).y, 20);
});
