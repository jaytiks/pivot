<script>
  import { goto } from '$app/navigation';
  import { onMount } from 'svelte';
  import LengthInput from '../planner/LengthInput.svelte';
  import { deletePlan, limits, newPlan, savedPlans, savePlan } from '../planner/plan.js';
  import RoomShell from '../planner/RoomShell.svelte';
  import FurnitureSymbol from '../planner/FurnitureSymbol.svelte';
  import { formatSize, units } from '../planner/units.js';
  import { localePath } from '../site.js';

  /** @type {{ block: import('../cms-types').RoomFormBlock, locale: string, first?: boolean }} */
  let { block, locale, first = false } = $props();

  let name = $state('');
  let unit = $state(/** @type {import('../planner/units.js').Unit} */ ('cm'));
  let room = $state({ width: 420, length: 360, height: 240 });
  let failed = $state(false);
  /** @type {import('../planner/plan.js').Plan[]} */
  let plans = $state.raw([]);
  onMount(() => {
    plans = savedPlans();
  });

  const address = (/** @type {string} */ id) => localePath(locale, `/plan?room=${id}`);
  /** @param {SubmitEvent} e */
  function start(e) {
    e.preventDefault();
    const form = /** @type {HTMLFormElement} */ (e.currentTarget);
    const wrong = /** @type {HTMLElement | null} */ (form.querySelector('[aria-invalid="true"]'));
    if (wrong) return wrong.focus();
    const plan = newPlan({ name, unit, ...room });
    failed = !savePlan(plan);
    if (!failed) goto(address(plan.id));
  }
  /** @param {import('../planner/plan.js').Plan} plan */
  function remove(plan) {
    if (!confirm(`Delete “${plan.name}”? This cannot be undone.`)) return;
    deletePlan(plan.id);
    plans = savedPlans();
  }

  // The preview: the room at its real proportions, with two pieces for scale.
  const MARGIN = 0.13;
  const longest = $derived(Math.max(room.width, room.length));
  const px = $derived(longest / 400);
  const box = $derived({ x: -longest * MARGIN, y: -longest * MARGIN, w: room.width + longest * MARGIN * 1.4, h: room.length + longest * MARGIN * 1.4 });
  const door = $derived(/** @type {const} */ ({ id: 'door', type: 'door', wall: 'bottom', at: Math.min(70, room.width / 2), width: Math.min(80, room.width * 0.8), hinge: 'start', inward: true }));
  const sofa = $derived(room.width >= 240 && room.length >= 200);
  const shelf = $derived(room.width >= 340 && room.length >= 280);
</script>

<section class="wrap">
  <div class="start">
    <svelte:element this={first ? 'h1' : 'h2'}>{block.heading}</svelte:element>
    {#if block.text}<p class="lead">{block.text}</p>{/if}
    <form onsubmit={start}>
      <div class="field wide">
        <label for="room-name">Room name (optional)</label>
        <input id="room-name" type="text" maxlength="60" placeholder="Living room" autocomplete="off" bind:value={name} />
      </div>
      <LengthInput label="Width" value={room.width} {unit} min={limits.side[0]} max={limits.side[1]} onchange={(cm) => (room.width = cm)} />
      <LengthInput label="Length" value={room.length} {unit} min={limits.side[0]} max={limits.side[1]} onchange={(cm) => (room.length = cm)} />
      <LengthInput label="Ceiling height" value={room.height} {unit} min={limits.height[0]} max={limits.height[1]} onchange={(cm) => (room.height = cm)} />
      <div class="field">
        <label for="room-unit">Units</label>
        <select id="room-unit" bind:value={unit}>
          {#each units as u (u.value)}<option value={u.value}>{u.label}</option>{/each}
        </select>
      </div>
      <button class="button wide">Plan this room</button>
      {#if failed}<p class="wide error" role="alert">This browser does not allow the site to store your plan. Turn on site data and try again.</p>{/if}
    </form>
  </div>

  <svg class="preview" viewBox="{box.x} {box.y} {box.w} {box.h}" role="img" aria-label="Your room, {formatSize([room.width, room.length], unit)}">
    <RoomShell {room} openings={[door]} {unit} {px} wall={longest * 0.022}>
      {#if sofa}
        <g transform="translate({room.width / 2 - 90} 0)"><FurnitureSymbol symbol="sofa" w={180} d={88} colour="#a9b8a3" /></g>
      {/if}
      {#if shelf}
        <g transform="translate({room.width} {room.length - 110}) rotate(90)"><FurnitureSymbol symbol="shelf" w={80} d={28} colour="#e3c899" /></g>
      {/if}
    </RoomShell>
  </svg>
</section>

{#if plans.length}
  <section class="wrap rooms">
    <h2>Your rooms</h2>
    <ul>
      {#each plans as plan (plan.id)}
        <li>
          <a href={address(plan.id)}><strong>{plan.name}</strong></a>
          <span>{formatSize([plan.room.width, plan.room.length], plan.unit)}, {plan.items.length === 1 ? '1 piece' : `${plan.items.length} pieces`}</span>
          <button type="button" class="link" onclick={() => remove(plan)}>Delete<span class="sr-only"> {plan.name}</span></button>
        </li>
      {/each}
    </ul>
    <p>Saved in this browser only.</p>
  </section>
{/if}

<style>
  section {
    padding-block: clamp(2rem, 5vw, 4rem);
  }
  section:first-of-type {
    display: grid;
    gap: 2.5rem clamp(2.5rem, 6vw, 5rem);
    align-items: center;
  }
  .lead {
    margin-block: 0 2rem;
  }
  form {
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: 1rem;
    max-inline-size: 28rem;
  }
  .wide {
    grid-column: 1 / -1;
  }
  .button {
    justify-content: center;
    min-block-size: 3.25rem;
    font-size: 1.125rem;
  }
  .preview {
    inline-size: 100%;
    max-block-size: min(36rem, 75vh);
  }
  @media (min-width: 56rem) {
    section:first-of-type {
      grid-template-columns: minmax(0, 5fr) minmax(0, 6fr);
    }
  }
  .rooms {
    padding-block-start: 0;
  }
  .rooms ul {
    margin: 0;
    padding: 0;
    list-style: none;
    border-block-start: 1px solid var(--line-strong);
  }
  .rooms li {
    display: flex;
    flex-wrap: wrap;
    gap: 0 1.5rem;
    align-items: center;
    padding-block: 0.5rem;
    border-block-end: 1px solid var(--line-strong);
  }
  .rooms a {
    display: inline-flex;
    align-items: center;
    min-block-size: 2.75rem;
  }
  .rooms span,
  .rooms p {
    color: var(--muted);
  }
  .rooms .link {
    margin-inline-start: auto;
  }
</style>
