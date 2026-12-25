<script>
  // The plan on paper: the whole room fitted to the page, whatever the zoom on screen, and a list.
  import FurnitureSymbol from './FurnitureSymbol.svelte';
  import { middle } from './geometry.js';
  import RoomShell from './RoomShell.svelte';
  import { flat } from './symbols.js';
  import { formatLength, formatSize } from './units.js';

  /** @type {{ plan: import('./plan.js').Plan }} */
  let { plan } = $props();
  const room = $derived(plan.room);
  const px = $derived(Math.max(room.width, room.length) / 640);
  const margin = $derived(12 + 45 * px);
  const drawn = $derived([...plan.items].sort((a, b) => Number(flat.includes(b.symbol)) - Number(flat.includes(a.symbol))));

  /** The same pieces together. */
  const list = $derived.by(() => {
    /** @type {Map<string, { count: number, item: import('./plan.js').Item }>} */
    const rows = new Map();
    for (const item of plan.items) {
      const key = [item.name, item.kind, item.w, item.d, item.h].join('|');
      const row = rows.get(key);
      if (row) row.count++;
      else rows.set(key, { count: 1, item });
    }
    return [...rows.values()];
  });
</script>

<div class="paper">
  <h1>{plan.name}</h1>
  <p>{formatSize([room.width, room.length], plan.unit)}, ceiling {formatLength(room.height, plan.unit)}</p>
  <svg viewBox="{-margin} {-margin} {room.width + margin + 14} {room.length + margin + 14}">
    <RoomShell {room} openings={plan.openings} unit={plan.unit} {px}>
      {#each drawn as item (item.id)}
        <g transform="translate({item.x} {item.y}) rotate({item.r}) scale({item.flip ? -1 : 1} 1) translate({-item.w / 2} {-item.d / 2})">
          <FurnitureSymbol symbol={item.symbol} w={item.w} d={item.d} notch={item.notch} colour={item.colour} />
        </g>
      {/each}
      {#each drawn as item (item.id)}
        {const at = $derived(middle(item))}
        <text x={at.x} y={at.y} dy="0.35em" font-size={11 * px} stroke-width={3 * px}>{item.name}</text>
      {/each}
    </RoomShell>
  </svg>
  {#if list.length}
    <table>
      <thead><tr><th>Number</th><th>Piece</th><th>Width × depth × height</th></tr></thead>
      <tbody>
        {#each list as { count, item } (item.id)}
          <tr><td>{count}</td><td>{item.name}, {item.kind}</td><td>{formatSize([item.w, item.d, item.h].filter(Boolean), plan.unit)}</td></tr>
        {/each}
      </tbody>
    </table>
  {/if}
</div>

<style>
  .paper {
    display: none;
  }
  @media print {
    .paper {
      display: block;
    }
    h1 {
      margin: 0;
      font-size: 1.75rem;
    }
    p {
      margin: 0 0 1rem;
    }
    svg {
      display: block;
      inline-size: 100%;
      max-block-size: 60vh;
      margin-block-end: 1.5rem;
    }
    text {
      font-weight: 600;
      text-anchor: middle;
      fill: var(--ink);
      stroke: #fff;
      paint-order: stroke;
    }
    table {
      inline-size: 100%;
      border-collapse: collapse;
    }
    tr {
      break-inside: avoid;
    }
    th,
    td {
      padding: 0.35rem 0.5rem 0.35rem 0;
      text-align: start;
      border-block-end: 1px solid var(--line-strong);
    }
  }
</style>
