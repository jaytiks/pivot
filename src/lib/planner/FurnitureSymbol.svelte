<script>
  // One piece of furniture seen from above, drawn from (0, 0) to (w, d) with its back at the top.
  /** @type {{ symbol: string, w: number, d: number, notch?: { w: number, d: number } | null, colour: string }} */
  let { symbol, w, d, notch, colour } = $props();

  const nw = $derived(Math.min(notch?.w ?? 0, w * 0.9));
  const nd = $derived(Math.min(notch?.d ?? 0, d * 0.9));
  const outline = $derived(`M0 0H${w}V${d - nd}H${w - nw}V${d}H0Z`);
  const back = $derived(Math.min(20, d * 0.25));
  const arm = $derived(Math.min(20, w * 0.12));
  const seats = $derived(Math.max(1, Math.round((w - 2 * arm) / 61)));
  const between = (/** @type {number} */ count, /** @type {number} */ from, /** @type {number} */ to) =>
    Array.from({ length: Math.max(0, count - 1) }, (_, i) => from + ((i + 1) * (to - from)) / count);
</script>

<g class="symbol" style:--fill={colour}>
  {#if symbol === 'sofa' || symbol === 'armchair'}
    <rect class="body" width={w} height={d} rx={Math.min(8, d * 0.1)} />
    <path d="M{arm} {d}V{back}H{w - arm}V{d}" />
    {#each between(symbol === 'armchair' ? 1 : seats, arm, w - arm) as x (x)}<path d="M{x} {back}V{d}" />{/each}
  {:else if symbol === 'chaise'}
    <path class="body" d={outline} />
    <path d="M{arm} {d}V{back}H{w - arm}V{d - nd}M{w - nw} {back}V{d - nd}" />
    {#each between(Math.max(1, Math.round((nw - arm) / 75)), w - nw, w - arm) as x (x)}<path d="M{x} {back}V{d - nd}" />{/each}
  {:else if symbol === 'corner-sofa'}
    <path class="body" d={outline} />
    <path d="M{back} {d - arm}V{back}H{w - arm}M{w - arm} 0V{d - nd}M0 {d - arm}H{w - nw}M{w - nw} {back}V{d - nd}H{back}" />
  {:else if symbol === 'bed'}
    <rect class="body" width={w} height={d} rx="2" />
    <path d="M0 6H{w}" />
    {#if w > 125}
      <rect class="soft" x={w * 0.07} y="14" width={w * 0.4} height="38" rx="7" />
      <rect class="soft" x={w * 0.53} y="14" width={w * 0.4} height="38" rx="7" />
    {:else}
      <rect class="soft" x={w * 0.14} y="14" width={w * 0.72} height="38" rx="7" />
    {/if}
    <path d="M0 {d * 0.36}H{w}M0 {d * 0.44}H{w}" />
  {:else if symbol === 'daybed'}
    <rect class="body" width={w} height={d} rx="2" />
    <path d="M6 {d}V6H{w - 6}V{d}" />
    <rect class="soft" x="14" y={d * 0.18} width="36" height={d * 0.66} rx="7" />
    <path d="M{w * 0.36} 6V{d}" />
  {:else if symbol === 'round-table'}
    <ellipse class="body" cx={w / 2} cy={d / 2} rx={w / 2} ry={d / 2} />
    <ellipse cx={w / 2} cy={d / 2} rx={w / 2 - 4} ry={d / 2 - 4} />
  {:else if symbol === 'chair'}
    <rect class="body" y={d * 0.08} width={w} height={d * 0.92} rx={w * 0.16} />
    <path class="heavy" d="M{w * 0.06} {d * 0.1}Q{w / 2} {-d * 0.02} {w * 0.94} {d * 0.1}" />
  {:else if symbol === 'office-chair'}
    <circle cx={w / 2} cy={d / 2} r={Math.min(w, d) / 2 - 0.5} class="faint" />
    <rect class="body" x={w * 0.14} y={d * 0.2} width={w * 0.72} height={d * 0.68} rx={w * 0.16} />
    <path class="heavy" d="M{w * 0.18} {d * 0.18}Q{w / 2} {d * 0.02} {w * 0.82} {d * 0.18}" />
  {:else if symbol === 'desk'}
    <rect class="body" width={w} height={d} rx="1.5" />
    <rect x={w / 2 - Math.min(24, w * 0.25)} y={d * 0.16} width={Math.min(48, w * 0.5)} height="4" />
    <rect x={w / 2 - Math.min(20, w * 0.2)} y={d * 0.55} width={Math.min(40, w * 0.4)} height="12" rx="1.5" />
  {:else if symbol === 'shelf'}
    <rect class="body" width={w} height={d} />
    <path d="M0 {Math.min(4, d * 0.12)}H{w}" />
    {#each between(Math.max(1, Math.round(w / 38)), 0, w) as x (x)}<path d="M{x} 0V{d}" />{/each}
  {:else if symbol === 'wardrobe'}
    <rect class="body" width={w} height={d} />
    <path d="M3 {d * 0.45}H{w - 3}" />
    {#each between(Math.max(2, Math.round(w / 14)), 0, w) as x (x)}<path class="faint" d="M{x - 2} {d * 0.18}L{x + 2} {d * 0.72}" />{/each}
    <path d="M0 {d - 4}H{w}" />
  {:else if symbol === 'corner-wardrobe'}
    <path class="body" d={outline} />
    <path d="M{(w - nw) * 0.45} {d - 3}V{(d - nd) * 0.45}H{w - 3}" />
  {:else if symbol === 'drawers'}
    <rect class="body" width={w} height={d} />
    <path d="M0 {d - 4}H{w}" />
    {#each between(Math.max(1, Math.round(w / 80)), 0, w) as x (x)}<path d="M{x} {d - 4}V{d}" />{/each}
  {:else if symbol === 'tv'}
    <rect class="body" width={w} height={d} />
    <rect class="dark" x={w * 0.14} y={d * 0.3} width={w * 0.72} height={Math.min(6, d * 0.16)} rx="1" />
  {:else if symbol === 'rug'}
    <rect class="body" width={w} height={d} />
    <rect class="faint" x="8" y="8" width={Math.max(1, w - 16)} height={Math.max(1, d - 16)} />
  {:else if symbol === 'lamp'}
    <ellipse class="body" cx={w / 2} cy={d / 2} rx={w / 2} ry={d / 2} />
    <path d="M{w / 2} {d * 0.2}V{d * 0.8}M{w * 0.2} {d / 2}H{w * 0.8}" />
  {:else}
    <rect class="body" width={w} height={d} rx="1.5" />
    {#if symbol === 'table'}
      <rect class="faint" x="4" y="4" width={Math.max(1, w - 8)} height={Math.max(1, d - 8)} rx="1" />
    {:else}
      <path class="faint" d="M0 0L{w} {d}M{w} 0L0 {d}" />
    {/if}
  {/if}
</g>

<style>
  .symbol {
    --edge: color-mix(in oklab, var(--fill), #17251f 62%);
    fill: none;
    stroke: var(--edge);
    stroke-width: 1px;
    stroke-linejoin: round;
  }
  .symbol :global(*) {
    vector-effect: non-scaling-stroke;
  }
  .body {
    fill: var(--fill);
    stroke-width: 1.5px;
  }
  .soft {
    fill: color-mix(in oklab, var(--fill), #fff 55%);
  }
  .dark {
    fill: var(--edge);
  }
  .heavy {
    stroke-width: 3.5px;
    stroke-linecap: round;
  }
  .faint {
    stroke: color-mix(in oklab, var(--fill), #17251f 35%);
  }
</style>
