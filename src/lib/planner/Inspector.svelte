<script>
  // The side panel: the selected piece, door or window; otherwise the room and what is in it.
  import { bounds, wallLength } from './geometry.js';
  import LengthInput from './LengthInput.svelte';
  import { limits } from './plan.js';
  import { flat } from './symbols.js';
  import { formatArea, formatLength, formatSize, units } from './units.js';

  /** @type {{ planner: import('./planner.svelte.js').Planner }} */
  let { planner } = $props();

  const plan = $derived(planner.plan);
  const room = $derived(plan.room);
  const unit = $derived(plan.unit);
  const item = $derived(planner.item);
  const opening = $derived(planner.opening);
  const area = $derived(room.width * room.length);
  const covered = $derived(plan.items.filter((i) => !flat.includes(i.symbol)).reduce((sum, i) => sum + i.w * i.d - (i.notch ? i.notch.w * i.notch.d : 0), 0));
  const wrongCount = $derived(Object.keys(planner.problems).length);
  const catalogued = $derived(Boolean(item?.productId));
  const walls = /** @type {const} */ (['top', 'right', 'bottom', 'left']);
</script>

{#if item}
  {const b = $derived(bounds(item))}
  {const wrong = $derived(planner.problems[item.id])}
  <div class="panel">
    <header>
      <h2>{item.name}</h2>
      <p>{item.kind}{#if catalogued}<br />{formatSize([item.w, item.d, item.h].filter(Boolean), unit)} (width, depth{item.h ? ', height' : ''}){/if}</p>
      {#if item.url}<p><a href={item.url} target="_blank" rel="noopener noreferrer">See it at IKEA<span class="sr-only"> (opens in a new tab)</span></a></p>{/if}
    </header>
    {#if wrong}
      <ul class="wrong">{#each wrong as text (text)}<li>{text}</li>{/each}</ul>
    {/if}
    {#if !catalogued}
      <div class="field">
        <label for="item-name">Name</label>
        <input id="item-name" type="text" maxlength="60" value={item.name} onchange={(e) => planner.updateItem(item.id, { name: e.currentTarget.value.trim() || 'Furniture' })} />
      </div>
      <div class="three">
        <LengthInput label="Width" value={item.w} {unit} min={1} max={1000} onchange={(w) => planner.updateItem(item.id, { w })} />
        <LengthInput label="Depth" value={item.d} {unit} min={1} max={1000} onchange={(d) => planner.updateItem(item.id, { d })} />
        <LengthInput label="Height" value={item.h} {unit} min={1} max={1000} onchange={(h) => planner.updateItem(item.id, { h })} />
      </div>
    {/if}
    <div class="two">
      <LengthInput label="From left wall" value={b.left} {unit} max={Math.max(0, room.width - (b.right - b.left))} onchange={(cm) => planner.updateItem(item.id, { x: item.x + cm - b.left })} />
      <LengthInput label="From top wall" value={b.top} {unit} max={Math.max(0, room.length - (b.bottom - b.top))} onchange={(cm) => planner.updateItem(item.id, { y: item.y + cm - b.top })} />
    </div>
    <div class="actions">
      <button type="button" class="quiet" onclick={() => planner.rotate(item.id, -90)}>Turn left</button>
      <button type="button" class="quiet" onclick={() => planner.rotate(item.id, 90)}>Turn right</button>
      {#if item.notch}<button type="button" class="quiet" onclick={() => planner.updateItem(item.id, { flip: !item.flip })}>Mirror</button>{/if}
      <button type="button" class="quiet" onclick={() => planner.duplicate(item.id)}>Duplicate</button>
      <button type="button" class="quiet remove" onclick={() => planner.removeSelected()}>Remove</button>
    </div>
    <p class="hint">Turned {item.r}°. On the plan, drag the round handle for other angles. Hold Alt while dragging to stop pieces snapping together.</p>
    <button type="button" class="link" onclick={() => (planner.selectedId = null)}>Back to the room</button>
  </div>
{:else if opening}
  <div class="panel">
    <h2>{opening.type === 'door' ? 'Door' : 'Window'}</h2>
    <div class="field">
      <label for="wall">Wall</label>
      <select id="wall" value={opening.wall} onchange={(e) => planner.updateOpening(opening.id, { wall: /** @type {any} */ (e.currentTarget.value) })}>
        {#each walls as wall (wall)}<option value={wall}>{wall[0].toUpperCase() + wall.slice(1)}</option>{/each}
      </select>
    </div>
    <div class="two">
      <LengthInput label="Width" value={opening.width} {unit} min={limits.opening[0]} max={Math.min(limits.opening[1], wallLength(room, opening.wall))} onchange={(width) => planner.updateOpening(opening.id, { width })} />
      <LengthInput
        label={opening.wall === 'top' || opening.wall === 'bottom' ? 'From left wall' : 'From top wall'}
        value={opening.at - opening.width / 2}
        {unit}
        max={wallLength(room, opening.wall) - opening.width}
        onchange={(cm) => planner.updateOpening(opening.id, { at: cm + opening.width / 2 })}
      />
    </div>
    {#if opening.type === 'door'}
      <div class="actions">
        <button type="button" class="quiet" onclick={() => planner.updateOpening(opening.id, { hinge: opening.hinge === 'start' ? 'end' : 'start' })}>Swap hinges</button>
        <button type="button" class="quiet" onclick={() => planner.updateOpening(opening.id, { inward: !opening.inward })}>{opening.inward ? 'Open outwards' : 'Open inwards'}</button>
      </div>
    {/if}
    <div class="actions"><button type="button" class="quiet remove" onclick={() => planner.removeSelected()}>Remove</button></div>
    <button type="button" class="link" onclick={() => (planner.selectedId = null)}>Back to the room</button>
  </div>
{:else}
  <div class="panel">
    <h2>Room</h2>
    <div class="two">
      <LengthInput label="Width" value={room.width} {unit} min={limits.side[0]} max={limits.side[1]} onchange={(width) => planner.updateRoom({ width })} />
      <LengthInput label="Length" value={room.length} {unit} min={limits.side[0]} max={limits.side[1]} onchange={(length) => planner.updateRoom({ length })} />
      <LengthInput label="Ceiling height" value={room.height} {unit} min={limits.height[0]} max={limits.height[1]} onchange={(height) => planner.updateRoom({ height })} />
      <div class="field">
        <label for="unit">Units</label>
        <select id="unit" value={unit} onchange={(e) => planner.change(() => (planner.plan.unit = /** @type {any} */ (e.currentTarget.value)))}>
          {#each units as u (u.value)}<option value={u.value}>{u.label}</option>{/each}
        </select>
      </div>
    </div>
    <dl>
      <div><dt>Floor</dt><dd>{formatArea(area, unit)}</dd></div>
      <div><dt>Under furniture</dt><dd>{Math.round((covered / area) * 100)}%</dd></div>
    </dl>
    {#if wrongCount}<p class="wrong">{wrongCount === 1 ? '1 piece needs' : `${wrongCount} pieces need`} a better place.</p>{/if}

    <h3>In this room</h3>
    {#if plan.items.length || plan.openings.length}
      <ul class="contents">
        {#each plan.items as i (i.id)}
          <li>
            <button type="button" class={planner.problems[i.id] && 'bad'} onclick={() => (planner.selectedId = i.id)}>
              <strong>{i.name}</strong> <span>{i.kind}</span>
              {#if planner.problems[i.id]}<em>{planner.problems[i.id][0]}</em>{/if}
            </button>
          </li>
        {/each}
        {#each plan.openings as o (o.id)}
          <li><button type="button" onclick={() => (planner.selectedId = o.id)}><strong>{o.type === 'door' ? 'Door' : 'Window'}</strong> <span>{o.wall} wall, {formatLength(o.width, unit)}</span></button></li>
        {/each}
      </ul>
    {:else}
      <p class="hint">Nothing yet. Choose a piece from the catalogue, or drag it to where you want it.</p>
    {/if}
  </div>
{/if}

<style>
  .panel {
    display: grid;
    gap: 1rem;
    align-content: start;
    padding: 1rem;
  }
  h2,
  h3,
  header p,
  .hint {
    margin: 0;
  }
  h2 {
    font-size: 1.375rem;
  }
  h3 {
    font-size: 1rem;
  }
  header p,
  .hint {
    font-size: 0.9375rem;
    line-height: 1.4;
    color: var(--muted);
  }
  header {
    display: grid;
    gap: 0.25rem;
  }
  .two {
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: 0.75rem;
  }
  .three {
    display: grid;
    grid-template-columns: repeat(3, minmax(0, 1fr));
    gap: 0.5rem;
  }
  .actions {
    display: flex;
    flex-wrap: wrap;
    gap: 0.5rem;
  }
  .remove {
    color: var(--alert);
  }
  .wrong {
    margin: 0;
    padding: 0.5rem 0.75rem;
    font-size: 0.9375rem;
    line-height: 1.4;
    list-style: none;
    color: var(--alert-ink);
    background: var(--alert-tint);
    border-radius: var(--radius);
  }
  dl {
    display: grid;
    gap: 0.25rem;
    margin: 0;
  }
  dl div {
    display: flex;
    justify-content: space-between;
  }
  dt {
    color: var(--muted);
  }
  dd {
    margin: 0;
    font-weight: 600;
  }
  .contents {
    margin: 0 -0.5rem;
    padding: 0;
    list-style: none;
  }
  .contents button {
    inline-size: 100%;
    min-block-size: 2.5rem;
    padding: 0.375rem 0.5rem;
    font: inherit;
    font-size: 0.9375rem;
    line-height: 1.35;
    text-align: start;
    color: inherit;
    background: none;
    border: 0;
    border-radius: var(--radius);
    cursor: pointer;
  }
  .contents button:hover {
    background: var(--tint);
  }
  .contents span {
    color: var(--muted);
  }
  .contents em {
    display: block;
    font-style: normal;
    color: var(--alert-ink);
  }
</style>
