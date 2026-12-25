// The open plan: its state, every change to it, and undo.
import { blocksDoor, fitsRoom, freeSpot, keepInside, keepOnWall, overlap, snap, wallLength } from './geometry.js';
import { newId } from './plan.js';
import { flat } from './symbols.js';

/** @typedef {import('./plan.js').Plan} Plan */
/** @typedef {import('./plan.js').Item} Item */
/** @typedef {import('./plan.js').Opening} Opening */
/** @typedef {{ id?: string, name: string, kind: string, width: number, depth: number, height: number, symbol: string, notch?: { width?: number | null, depth?: number | null } | null, colour: string, url?: string | null }} Product */

const HISTORY = 100;
/** Changes of the same kind within this time are undone together: held arrow keys, say. */
const TOGETHER = 700;

/** A piece for the plan. It keeps its own copy of the sizes, so later catalogue changes do not move it. @param {Product} product @returns {Item} */
export const toItem = (product) => ({
  id: newId(),
  ...(product.id ? { productId: product.id } : {}),
  name: product.name,
  kind: product.kind,
  symbol: product.symbol,
  w: product.width,
  d: product.depth,
  h: product.height,
  ...(product.notch?.width && product.notch?.depth ? { notch: { w: product.notch.width, d: product.notch.depth } } : {}),
  colour: product.colour,
  ...(product.url ? { url: product.url } : {}),
  x: 0,
  y: 0,
  r: 0
});

export class Planner {
  /** @type {Plan} */
  plan = $state(/** @type {any} */ (null));
  /** @type {string | null} */
  selectedId = $state(null);
  /** A catalogue piece being dragged onto the plan. @type {{ product: Product, clientX: number, clientY: number } | null} */
  dragging = $state(null);
  /** Read out by screen readers, and shown briefly. */
  message = $state('');

  /** @type {string[]} */
  #past = $state.raw([]);
  /** @type {string[]} */
  #future = $state.raw([]);
  #last = { key: '', time: 0 };
  /** The plan as it was when a drag began. @type {string | null} */
  #before = null;

  /** @param {Plan} plan */
  constructor(plan) {
    this.plan = plan;
  }

  item = $derived(this.plan?.items.find((i) => i.id === this.selectedId) ?? null);
  opening = $derived(this.plan?.openings.find((o) => o.id === this.selectedId) ?? null);
  canUndo = $derived(this.#past.length > 0);
  canRedo = $derived(this.#future.length > 0);

  /** What is wrong with each piece, by its id. @type {Record<string, string[]>} */
  problems = $derived.by(() => {
    const { items, openings, room } = this.plan;
    /** @type {Record<string, string[]>} */
    const found = {};
    for (const item of items) {
      const list = items.filter((o) => o.id !== item.id && overlap(item, o)).map((o) => `Overlaps ${o.name}`);
      if (openings.some((o) => blocksDoor(item, o, room))) list.push('Stands where a door opens');
      if (!fitsRoom(item, room)) list.push('Does not fit between the walls this way round');
      if (item.h > room.height) list.push('Is taller than the room');
      if (list.length) found[item.id] = [...new Set(list)];
    }
    return found;
  });

  #remember(/** @type {string} */ snapshot) {
    this.#past = [...this.#past, snapshot].slice(-HISTORY);
    this.#future = [];
  }

  /** Make one undoable change. Changes with the same key in quick succession count as one. @param {() => void} fn @param {string} [key] */
  change(fn, key = '') {
    const before = JSON.stringify(this.plan);
    fn();
    if (JSON.stringify(this.plan) === before) return;
    const now = Date.now();
    if (!key || key !== this.#last.key || now - this.#last.time > TOGETHER) this.#remember(before);
    this.#last = { key, time: now };
    this.plan.updated = now;
  }

  /** Where a piece goes when it is held at a point: inside the room, and pulled to what is closer than `reach`. @param {Item} item @param {{ x: number, y: number }} at @param {number} reach */
  settle(item, at, reach) {
    const { room } = this.plan;
    const wanted = { ...item, x: Math.round(at.x), y: Math.round(at.y) };
    const free = { ...wanted, ...keepInside(wanted, room) };
    if (!reach) return { x: free.x, y: free.y };
    const near = this.others(item.id).filter((o) => !flat.includes(o.symbol));
    return keepInside({ ...free, ...snap(free, room, near, reach) }, room);
  }

  /** A drag changes the plan many times, and is undone as one. */
  beginDrag() {
    this.#before = JSON.stringify(this.plan);
  }
  endDrag() {
    if (this.#before && JSON.stringify(this.plan) !== this.#before) {
      this.#remember(this.#before);
      this.#last = { key: '', time: 0 };
      this.plan.updated = Date.now();
    }
    this.#before = null;
  }

  undo() {
    const previous = this.#past.at(-1);
    if (!previous) return;
    this.#future = [...this.#future, JSON.stringify(this.plan)];
    this.#past = this.#past.slice(0, -1);
    this.#restore(previous);
    this.message = 'Undone';
  }
  redo() {
    const next = this.#future.at(-1);
    if (!next) return;
    this.#past = [...this.#past, JSON.stringify(this.plan)];
    this.#future = this.#future.slice(0, -1);
    this.#restore(next);
    this.message = 'Redone';
  }
  #restore(/** @type {string} */ snapshot) {
    this.plan = { ...JSON.parse(snapshot), updated: Date.now() };
    this.#last = { key: '', time: 0 };
    if (!this.item && !this.opening) this.selectedId = null;
  }

  /** The other pieces. @param {string} id */
  others(id) {
    return this.plan.items.filter((i) => i.id !== id);
  }

  /** Add a piece at a point in the room, or where there is space. @param {Product} product @param {{ x: number, y: number }} [at] */
  add(product, at) {
    const { room, items, openings } = this.plan;
    const item = toItem(product);
    if (at) Object.assign(item, at, keepInside({ ...item, ...at }, room));
    else Object.assign(item, freeSpot(item, room, items, openings));
    this.change(() => this.plan.items.push(item));
    this.selectedId = item.id;
    const wrong = this.problems[item.id];
    this.message = `${item.name} added${wrong ? `. ${wrong.join('. ')}` : ''}`;
  }

  /** @param {string} id @param {Partial<Item>} values @param {string} [key] */
  updateItem(id, values, key) {
    this.change(() => {
      const item = this.plan.items.find((i) => i.id === id);
      if (!item) return;
      Object.assign(item, values);
      Object.assign(item, keepInside(item, this.plan.room));
    }, key);
  }

  /** @param {string} id @param {number} by */
  rotate(id, by) {
    const item = this.plan.items.find((i) => i.id === id);
    if (item) this.updateItem(id, { r: (((item.r + by) % 360) + 360) % 360 });
  }

  /** @param {string} id */
  duplicate(id) {
    const { room, openings } = this.plan;
    const source = $state.snapshot(this.plan.items.find((i) => i.id === id));
    if (!source) return;
    const copy = { ...source, id: newId() };
    // Beside the first one if there is space, so that chairs line up; otherwise wherever it fits.
    const angle = (source.r * Math.PI) / 180;
    const beside = [1, -1]
      .map((side) => ({ ...copy, x: source.x + side * Math.cos(angle) * source.w, y: source.y + side * Math.sin(angle) * source.w }))
      .find((c) => {
        const inside = keepInside(c, room);
        const moved = Math.hypot(inside.x - c.x, inside.y - c.y) > 0.5;
        return !moved && !this.plan.items.some((i) => overlap(c, i)) && !openings.some((o) => blocksDoor(c, o, room));
      });
    Object.assign(copy, beside ?? freeSpot(copy, room, this.plan.items, openings));
    this.change(() => this.plan.items.push(copy));
    this.selectedId = copy.id;
    this.message = `${copy.name} duplicated`;
  }

  /** @param {Opening['type']} type */
  addOpening(type) {
    const { room, openings } = this.plan;
    const width = type === 'door' ? 80 : 120;
    /** @type {Opening['wall'][]} */
    const walls = type === 'door' ? ['bottom', 'right', 'left', 'top'] : ['top', 'right', 'left', 'bottom'];
    const places = walls.map((wall) => {
      /** @type {Opening} */
      const opening = { id: newId(), type, wall, at: wallLength(room, wall) / 2, width, hinge: 'start', inward: true };
      return { ...opening, ...keepOnWall(opening, room) };
    });
    const free = places.find((p) => !openings.some((o) => o.wall === p.wall && Math.abs(o.at - p.at) < (o.width + p.width) / 2)) ?? places[0];
    this.change(() => this.plan.openings.push(free));
    this.selectedId = free.id;
    this.message = `${type === 'door' ? 'Door' : 'Window'} added`;
  }

  /** @param {string} id @param {Partial<Opening>} values @param {string} [key] */
  updateOpening(id, values, key) {
    this.change(() => {
      const opening = this.plan.openings.find((o) => o.id === id);
      if (!opening) return;
      Object.assign(opening, values);
      Object.assign(opening, keepOnWall(opening, this.plan.room));
    }, key);
  }

  /** @param {Partial<Plan['room']>} values */
  updateRoom(values) {
    this.change(() => {
      Object.assign(this.plan.room, values);
      for (const item of this.plan.items) Object.assign(item, keepInside(item, this.plan.room));
      for (const opening of this.plan.openings) Object.assign(opening, keepOnWall(opening, this.plan.room));
    });
  }

  removeSelected() {
    const name = this.item?.name ?? (this.opening?.type === 'window' ? 'Window' : 'Door');
    const id = this.selectedId;
    if (!this.item && !this.opening) return;
    this.change(() => {
      this.plan.items = this.plan.items.filter((i) => i.id !== id);
      this.plan.openings = this.plan.openings.filter((o) => o.id !== id);
    });
    this.selectedId = null;
    this.message = `${name} removed`;
  }
}
