<script>
  import { bounds, gaps, keepInside, middle, nearestWall, snap } from './geometry.js';
  import RoomShell from './RoomShell.svelte';
  import FurnitureSymbol from './FurnitureSymbol.svelte';
  import { toItem } from './planner.svelte.js';
  import { flat } from './symbols.js';
  import { formatLength, formatSize } from './units.js';

  /** @type {{ planner: import('./planner.svelte.js').Planner }} */
  let { planner } = $props();

  const WALL = 12;
  const plan = $derived(planner.plan);
  const room = $derived(plan.room);
  const unit = $derived(plan.unit);
  const uid = $props.id();

  let cw = $state(0);
  let ch = $state(0);
  /** @type {SVGSVGElement | undefined} */
  let svg = $state();

  // The view: pixels per centimetre, and the room point in the middle. Null follows the room's size.
  /** @type {{ scale: number, x: number, y: number } | null} */
  let view = $state(null);
  /** Pixels below the room for the zoom buttons. */
  const strip = 44;
  const fitted = $derived.by(() => {
    const scale = Math.max(0.02, Math.min((cw - 96) / (room.width + 2 * WALL), (ch - 96 - strip) / (room.length + 2 * WALL)));
    return { scale, x: room.width / 2 - 10 / scale, y: room.length / 2 + (strip / 2 - 10) / scale };
  });
  const v = $derived(view ?? fitted);
  const px = $derived(1 / v.scale);
  const origin = $derived({ x: v.x - cw / 2 / v.scale, y: v.y - ch / 2 / v.scale });

  /** Screen to room. @param {number} clientX @param {number} clientY */
  function toRoom(clientX, clientY) {
    const box = /** @type {SVGSVGElement} */ (svg).getBoundingClientRect();
    return { x: origin.x + (clientX - box.left) / v.scale, y: origin.y + (clientY - box.top) / v.scale };
  }

  /** @param {number} factor @param {{ x: number, y: number }} [about] the room point that stays in place */
  export function zoom(factor, about = { x: v.x, y: v.y }) {
    const scale = Math.min(Math.max(v.scale * factor, fitted.scale * 0.5), Math.max(8, fitted.scale));
    const ratio = v.scale / scale;
    view = { scale, x: about.x + (v.x - about.x) * ratio, y: about.y + (v.y - about.y) * ratio };
  }
  export function fit() {
    view = null;
  }

  // Rugs lie under everything else.
  const drawn = $derived([...plan.items].sort((a, b) => Number(flat.includes(b.symbol)) - Number(flat.includes(a.symbol))));

  /** @typedef {{ kind: 'pan', x: number, y: number, view: { scale: number, x: number, y: number } } | { kind: 'item' | 'rotate' | 'opening', id: string, dx: number, dy: number } | { kind: 'pinch', distance: number }} Action */
  /** @type {Action | null} */
  let action = null;
  /** @type {Map<number, { x: number, y: number }>} */
  const pointers = new Map();
  let moving = $state(false);

  /** @param {PointerEvent} e @param {'item' | 'rotate' | 'opening'} kind @param {string} id */
  function grab(e, kind, id) {
    if (e.button !== 0 || pointers.size) return;
    e.stopPropagation();
    const at = toRoom(e.clientX, e.clientY);
    const item = plan.items.find((i) => i.id === id);
    planner.selectedId = id;
    planner.beginDrag();
    action = { kind, id, dx: item ? item.x - at.x : 0, dy: item ? item.y - at.y : 0 };
    pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    svg?.setPointerCapture(e.pointerId);
  }

  /** @param {PointerEvent} e */
  function down(e) {
    if (e.button !== 0) return;
    pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    svg?.setPointerCapture(e.pointerId);
    if (pointers.size === 2) {
      if (action && action.kind !== 'pan' && action.kind !== 'pinch') planner.endDrag();
      const [a, b] = [...pointers.values()];
      action = { kind: 'pinch', distance: Math.hypot(a.x - b.x, a.y - b.y) };
      return;
    }
    planner.selectedId = null;
    action = { kind: 'pan', x: e.clientX, y: e.clientY, view: { ...v } };
  }

  /** @param {PointerEvent} e */
  function move(e) {
    if (!action || !pointers.has(e.pointerId)) return;
    pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    const current = action;
    if (current.kind === 'pinch') {
      const [a, b] = [...pointers.values()];
      const distance = Math.hypot(a.x - b.x, a.y - b.y);
      if (distance > 0 && current.distance > 0) zoom(distance / current.distance, toRoom((a.x + b.x) / 2, (a.y + b.y) / 2));
      current.distance = distance;
      return;
    }
    if (current.kind === 'pan') {
      const [mx, my] = [e.clientX - current.x, e.clientY - current.y];
      if (!moving && Math.hypot(mx, my) < 4) return;
      moving = true;
      view = { scale: current.view.scale, x: current.view.x - mx / current.view.scale, y: current.view.y - my / current.view.scale };
      return;
    }
    const at = toRoom(e.clientX, e.clientY);
    if (current.kind === 'opening') {
      const opening = plan.openings.find((o) => o.id === current.id);
      if (!opening) return;
      const { wall, at: along } = nearestWall(at, room);
      const size = wall === 'top' || wall === 'bottom' ? room.width : room.length;
      opening.wall = wall;
      opening.at = Math.round(Math.min(Math.max(along, opening.width / 2), Math.max(opening.width / 2, size - opening.width / 2)));
      moving = true;
      return;
    }
    const item = plan.items.find((i) => i.id === current.id);
    if (!item) return;
    if (current.kind === 'rotate') {
      const degrees = (Math.atan2(at.y - item.y, at.x - item.x) * 180) / Math.PI - 90;
      const step = e.altKey ? 1 : 15;
      item.r = ((Math.round(degrees / step) * step) % 360 + 360) % 360;
      Object.assign(item, keepInside(item, room));
    } else {
      const wanted = { ...item, x: Math.round(at.x + current.dx), y: Math.round(at.y + current.dy) };
      const free = { ...wanted, ...keepInside(wanted, room) };
      const placed = e.altKey ? free : { ...free, ...snap(free, room, planner.others(item.id).filter((o) => !flat.includes(o.symbol)), 9 * px) };
      Object.assign(item, keepInside(placed, room));
    }
    moving = true;
  }

  /** @param {PointerEvent} e */
  function up(e) {
    if (!pointers.delete(e.pointerId)) return;
    if (action && action.kind !== 'pan' && action.kind !== 'pinch') planner.endDrag();
    action = null;
    moving = false;
  }

  /** @param {HTMLElement} node */
  function wheelZoom(node) {
    // Added here because a wheel listener must not be passive to keep the page still.
    const onwheel = (/** @type {WheelEvent} */ e) => {
      e.preventDefault();
      zoom(Math.exp(-e.deltaY * (e.deltaMode === 1 ? 0.05 : e.ctrlKey ? 0.01 : 0.0015)), toRoom(e.clientX, e.clientY));
    };
    node.addEventListener('wheel', onwheel, { passive: false });
    return () => node.removeEventListener('wheel', onwheel);
  }

  /** Move the focused piece with the arrow keys. @param {KeyboardEvent} e @param {string} id */
  function itemKey(e, id) {
    const by = e.shiftKey ? 10 : 1;
    const [dx, dy] = { ArrowLeft: [-by, 0], ArrowRight: [by, 0], ArrowUp: [0, -by], ArrowDown: [0, by] }[e.key] ?? [0, 0];
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      planner.selectedId = id;
      return;
    }
    if (!dx && !dy) return;
    e.preventDefault();
    planner.selectedId = id;
    const item = plan.items.find((i) => i.id === id);
    if (item) planner.updateItem(id, { x: item.x + dx, y: item.y + dy }, `nudge-${id}`);
    const opening = plan.openings.find((o) => o.id === id);
    if (opening) planner.updateOpening(id, { at: opening.at + (opening.wall === 'top' || opening.wall === 'bottom' ? dx : dy) }, `nudge-${id}`);
  }

  /** Is a colour too dark for dark words on it? @param {string} hex */
  const dark = (hex) => [1, 3, 5].reduce((sum, i, n) => sum + parseInt(hex.slice(i, i + 2), 16) * [0.299, 0.587, 0.114][n], 0) < 140;

  /** @param {import('./plan.js').Item} item */
  function describe(item) {
    const b = bounds(item);
    const wrong = planner.problems[item.id];
    return `${item.name}, ${item.kind}, ${formatSize([item.w, item.d], unit)}. ${formatLength(b.left, unit)} from the left wall, ${formatLength(b.top, unit)} from the top wall.${wrong ? ` ${wrong.join('. ')}.` : ''}`;
  }

  // A catalogue piece on its way to the plan.
  const ghost = $derived.by(() => {
    const drag = planner.dragging;
    if (!drag?.product.width || !svg) return null;
    const at = toRoom(drag.clientX, drag.clientY);
    if (at.x < 0 || at.y < 0 || at.x > room.width || at.y > room.length) return null;
    const item = { ...toItem(drag.product), x: Math.round(at.x), y: Math.round(at.y) };
    const inside = { ...item, ...keepInside(item, room) };
    return { ...inside, ...snap(inside, room, plan.items.filter((o) => !flat.includes(o.symbol)), 9 * px) };
  });
  /** Where the dragged piece would land, or null when it is not over the room. */
  export const dropPoint = () => {
    if (ghost) return { x: ghost.x, y: ghost.y };
    // Its size is still being read, so it cannot be drawn yet, but where it is let go is known.
    const drag = planner.dragging;
    const at = drag && svg ? toRoom(drag.clientX, drag.clientY) : null;
    return at && at.x >= 0 && at.y >= 0 && at.x <= room.width && at.y <= room.length ? { x: Math.round(at.x), y: Math.round(at.y) } : null;
  };

  const selected = $derived(planner.item);
  const measures = $derived(selected ? gaps(selected, room, planner.others(selected.id)).filter((g) => g.size > 0.5) : []);
</script>

{#snippet label(/** @type {import('./plan.js').Item} */ item)}
  {const b = $derived(bounds(item))}
  {const upright = $derived(item.r % 180 === 0 || (b.right - b.left) * v.scale > 7 * item.name.length + 8)}
  {const at = $derived(middle(item))}
  {const space = $derived((upright ? (item.r % 90 ? item.d : b.right - b.left) : b.bottom - b.top) * v.scale)}
  {#if space > 6.6 * item.name.length + 6 && Math.min(item.w, item.d - (item.notch?.d ?? 0)) * v.scale > 16}
    <text class={['name', dark(item.colour) && 'light']} style:--behind={item.colour} font-size={11 * px} stroke-width={3 * px} transform="translate({at.x} {at.y}) rotate({upright ? 0 : -90})" dy="0.35em">{item.name}</text>
  {/if}
{/snippet}

<div class="canvas" bind:clientWidth={cw} bind:clientHeight={ch} {@attach wheelZoom}>
  {#if cw && ch}
    <!-- The pieces inside are the controls; the drawing itself only pans and clears the selection. -->
    <svg
      bind:this={svg}
      class={{ moving }}
      viewBox="{origin.x} {origin.y} {cw * px} {ch * px}"
      width={cw}
      height={ch}
      role="group"
      aria-label="Plan of {plan.name}, {formatSize([room.width, room.length], unit)}"
      onpointerdown={down}
      onpointermove={move}
      onpointerup={up}
      onpointercancel={up}
    >
      <defs>
        <pattern id="{uid}-hatch" width={7 * px} height={7 * px} patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
          <path d="M0 0V{7 * px}" stroke="var(--alert)" stroke-width={2.5 * px} opacity="0.55" />
        </pattern>
      </defs>
      <RoomShell {room} openings={plan.openings} {unit} {px} wall={WALL}>
        {#each drawn as item (item.id)}
          {const wrong = $derived(planner.problems[item.id])}
          <g
            class={['piece', item.id === planner.selectedId && 'selected', wrong && 'wrong']}
            role="button"
            tabindex="0"
            aria-label={describe(item)}
            aria-pressed={item.id === planner.selectedId}
            onpointerdown={(e) => grab(e, 'item', item.id)}
            onkeydown={(e) => itemKey(e, item.id)}
          >
            <g transform="translate({item.x} {item.y}) rotate({item.r}) scale({item.flip ? -1 : 1} 1) translate({-item.w / 2} {-item.d / 2})">
              <FurnitureSymbol symbol={item.symbol} w={item.w} d={item.d} notch={item.notch} colour={item.colour} />
              {#if item.notch}
                <path class="edge" fill={wrong ? `url(#${uid}-hatch)` : 'none'} d="M0 0H{item.w}V{item.d - item.notch.d}H{item.w - item.notch.w}V{item.d}H0Z" />
              {:else}
                <rect class="edge" fill={wrong ? `url(#${uid}-hatch)` : 'transparent'} width={item.w} height={item.d} />
              {/if}
            </g>
            {@render label(item)}
          </g>
        {/each}
        {#if ghost}
          <g class="ghost" transform="translate({ghost.x - ghost.w / 2} {ghost.y - ghost.d / 2})">
            <FurnitureSymbol symbol={ghost.symbol} w={ghost.w} d={ghost.d} notch={ghost.notch} colour={ghost.colour} />
          </g>
        {/if}
      </RoomShell>

      {#each plan.openings as o (o.id)}
        {const across = $derived(o.wall === 'top' || o.wall === 'bottom')}
        {const line = $derived(o.wall === 'top' ? -WALL / 2 : o.wall === 'bottom' ? room.length + WALL / 2 : o.wall === 'left' ? -WALL / 2 : room.width + WALL / 2)}
        {const thick = $derived(Math.max(WALL, 26 * px))}
        <rect
          class={['opening', o.id === planner.selectedId && 'selected']}
          x={across ? o.at - o.width / 2 : line - thick / 2}
          y={across ? line - thick / 2 : o.at - o.width / 2}
          width={across ? o.width : thick}
          height={across ? thick : o.width}
          role="button"
          tabindex="0"
          aria-label="{o.type === 'door' ? 'Door' : 'Window'}, {formatLength(o.width, unit)} wide, in the {o.wall} wall"
          aria-pressed={o.id === planner.selectedId}
          onpointerdown={(e) => grab(e, 'opening', o.id)}
          onkeydown={(e) => itemKey(e, o.id)}
        />
      {/each}

      {#if selected}
        <g class="measures" aria-hidden="true">
          {#each measures as gap (gap.side)}
            {const text = $derived(formatLength(gap.size, unit))}
            {const width = $derived((text.length * 6.6 + 10) * px)}
            <path d="M{gap.from.x} {gap.from.y}L{gap.to.x} {gap.to.y}" />
            {#if gap.size * v.scale > 14}
              <g transform="translate({(gap.from.x + gap.to.x) / 2} {(gap.from.y + gap.to.y) / 2})">
                <rect x={-width / 2} y={-9 * px} {width} height={18 * px} rx={3 * px} />
                <text font-size={12 * px} dy="0.35em">{text}</text>
              </g>
            {/if}
          {/each}
        </g>
        <!-- A pointer shortcut: the same is done with the Turn buttons and the R key. -->
        <g class="turn" transform="translate({selected.x} {selected.y}) rotate({selected.r})" aria-hidden="true">
          <path d="M0 {selected.d / 2}v{20 * px}" />
          <circle cy={selected.d / 2 + 26 * px} r={7 * px} />
          <circle class="hit" role="presentation" cy={selected.d / 2 + 26 * px} r={18 * px} onpointerdown={(e) => grab(e, 'rotate', selected.id)} />
        </g>
      {/if}
    </svg>
  {/if}
</div>

<style>
  .canvas {
    position: relative;
    inline-size: 100%;
    block-size: 100%;
    overflow: hidden;
  }
  svg {
    position: absolute;
    inset: 0;
    touch-action: none;
    user-select: none;
    cursor: grab;
  }
  svg.moving {
    cursor: grabbing;
  }
  .piece {
    cursor: move;
    outline: none;
  }
  .edge {
    stroke: transparent;
    stroke-width: 2.5px;
    vector-effect: non-scaling-stroke;
  }
  .piece:hover .edge {
    stroke: var(--line-strong);
  }
  .piece.wrong .edge {
    stroke: var(--alert);
  }
  .piece.selected .edge {
    stroke: var(--accent);
  }
  .piece.selected.wrong .edge {
    stroke: var(--alert);
  }
  .piece:focus-visible .edge {
    stroke: var(--accent);
    stroke-width: 4px;
  }
  .name {
    font-weight: 600;
    text-anchor: middle;
    fill: var(--ink);
    stroke: var(--behind);
    paint-order: stroke;
    pointer-events: none;
  }
  .name.light {
    fill: #fff;
  }
  .ghost {
    opacity: 0.75;
    pointer-events: none;
  }
  .opening {
    fill: transparent;
    stroke: transparent;
    stroke-width: 2.5px;
    vector-effect: non-scaling-stroke;
    cursor: move;
    outline: none;
  }
  .opening:hover {
    stroke: var(--line-strong);
  }
  .opening:is(.selected, :focus-visible) {
    stroke: var(--accent);
    fill: color-mix(in srgb, var(--accent) 18%, transparent);
  }
  .measures {
    pointer-events: none;
  }
  .measures path {
    stroke: var(--accent);
    stroke-width: 1.5px;
    vector-effect: non-scaling-stroke;
  }
  .measures rect {
    fill: var(--accent);
  }
  .measures text {
    font-weight: 600;
    text-anchor: middle;
    fill: #fff;
  }
  .turn path,
  .turn circle {
    fill: #fff;
    stroke: var(--accent);
    stroke-width: 2px;
    vector-effect: non-scaling-stroke;
  }
  .turn .hit {
    fill: transparent;
    stroke: none;
    cursor: grab;
  }
</style>
