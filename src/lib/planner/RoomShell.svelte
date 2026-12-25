<script>
  // The room itself: floor, walls, doors and windows, and its two sizes. Used by the planner and the
  // preview on the front page. `px` is how many centimetres one screen pixel covers.
  import { doorPoints } from './geometry.js';
  import { formatLength } from './units.js';

  /** @type {{ room: { width: number, length: number, height: number }, openings?: import('./plan.js').Opening[], unit: import('./units.js').Unit, px: number, wall?: number, children?: import('svelte').Snippet }} */
  let { room, openings = [], unit, px, wall = 12, children } = $props();
  const uid = $props.id();

  const w = $derived(room.width);
  const l = $derived(room.length);
  const step = $derived(unit === 'ft' ? 30.48 : 50);
  /** The hole a door or window makes in its wall. @param {import('./plan.js').Opening} o */
  const hole = (o) => {
    const from = o.at - o.width / 2;
    if (o.wall === 'top') return { x: from, y: -wall, width: o.width, height: wall };
    if (o.wall === 'bottom') return { x: from, y: l, width: o.width, height: wall };
    if (o.wall === 'left') return { x: -wall, y: from, width: wall, height: o.width };
    return { x: w, y: from, width: wall, height: o.width };
  };
  const out = $derived(wall + 20 * px);
</script>

<defs>
  <pattern id="{uid}-grid" width={step} height={step} patternUnits="userSpaceOnUse">
    <path class="grid" d="M{step} 0H0V{step}" />
  </pattern>
</defs>

<rect class="floor" width={w} height={l} />
<rect width={w} height={l} fill="url(#{uid}-grid)" />
<path class="wall" fill-rule="evenodd" d="M{-wall} {-wall}H{w + wall}V{l + wall}H{-wall}ZM0 0V{l}H{w}V0Z" />

{#each openings as o (o.id)}
  {const h = $derived(hole(o))}
  <rect class="hole" {...h} />
  {#if o.type === 'window'}
    <rect class="glass" {...h} />
    {#if h.width > h.height}<path class="line" d="M{h.x} {h.y + h.height / 2}h{h.width}" />{:else}<path class="line" d="M{h.x + h.width / 2} {h.y}v{h.height}" />{/if}
  {:else}
    {const p = $derived(doorPoints(o, room))}
    {const cross = $derived((p.closed.x - p.hinge.x) * (p.open.y - p.hinge.y) - (p.closed.y - p.hinge.y) * (p.open.x - p.hinge.x))}
    <path class="swing" d="M{p.closed.x} {p.closed.y}A{o.width} {o.width} 0 0 {cross > 0 ? 1 : 0} {p.open.x} {p.open.y}" />
    <path class="leaf" d="M{p.hinge.x} {p.hinge.y}L{p.open.x} {p.open.y}" />
  {/if}
{/each}

{@render children?.()}

<g class="size" style:font-size="{13 * px}px">
  <path d="M0 {-out}H{w}M0 {-out - 5 * px}v{10 * px}M{w} {-out - 5 * px}v{10 * px}" />
  <text x={w / 2} y={-out - 7 * px}>{formatLength(w, unit)}</text>
  <path d="M{-out} 0V{l}M{-out - 5 * px} 0h{10 * px}M{-out - 5 * px} {l}h{10 * px}" />
  <text transform="translate({-out - 7 * px} {l / 2}) rotate(-90)">{formatLength(l, unit)}</text>
</g>

<style>
  .floor {
    fill: #fff;
  }
  .grid {
    fill: none;
    stroke: var(--grid);
    stroke-width: 1px;
    vector-effect: non-scaling-stroke;
  }
  .wall {
    fill: var(--ink);
  }
  .hole {
    fill: #fff;
  }
  .glass,
  .line,
  .leaf,
  .swing {
    fill: none;
    stroke: var(--ink);
    stroke-width: 1.25px;
    vector-effect: non-scaling-stroke;
  }
  .glass {
    fill: #d5e6ea;
  }
  .leaf {
    stroke-width: 3px;
  }
  .swing {
    stroke-dasharray: 4 3;
  }
  .size {
    fill: var(--ink);
    font-weight: 600;
    text-anchor: middle;
  }
  .size path {
    fill: none;
    stroke: var(--muted);
    stroke-width: 1px;
    vector-effect: non-scaling-stroke;
  }
</style>
