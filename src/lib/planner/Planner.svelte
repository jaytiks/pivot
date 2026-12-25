<script>
  import { onMount, tick } from 'svelte';
  import Canvas from './Canvas.svelte';
  import Catalogue from './Catalogue.svelte';
  import Inspector from './Inspector.svelte';
  import { planToHash, savePlan } from './plan.js';
  import PrintPlan from './PrintPlan.svelte';
  import { Planner } from './planner.svelte.js';

  /** @type {{ plan: import('./plan.js').Plan, categories: any[], country: string, home: string }} */
  let { plan: opened, categories, country, home } = $props();

  // svelte-ignore state_referenced_locally (the page makes a new Planner for another plan)
  const planner = new Planner(opened);
  const plan = $derived(planner.plan);

  /** Both ways to draw the room: from above, and in 3D. @type {{ zoom: (factor: number) => void, fit: () => void, dropPoint: () => { x: number, y: number } | null } | undefined} */
  let canvas = $state();
  /** @type {'plan' | 'above' | 'inside'} */
  let view = $state('plan');
  /** The 3D view is large, so it is fetched when someone first asks for it. @type {typeof import('./View3D.svelte').default | null} */
  let View3D = $state.raw(null);
  let fetching = $state(false);
  /** The latest choice, for when another button is pressed while the 3D view is still on its way. @type {'plan' | 'above' | 'inside'} */
  let wanted = 'plan';
  /** @param {'plan' | 'above' | 'inside'} next */
  async function look(next) {
    wanted = next;
    if (next !== 'plan' && !View3D) {
      if (fetching) return;
      fetching = true;
      try {
        View3D = (await import('./View3D.svelte')).default;
      } catch {
        planner.message = 'The 3D view could not be loaded. Check your connection and try again.';
        return;
      } finally {
        fetching = false;
      }
    }
    view = wanted;
  }
  const views = /** @type {const} */ ([['plan', 'Plan'], ['above', '3D'], ['inside', 'Walk in']]);
  /** On a narrow screen one panel shows at a time. */
  let panel = $state('add');
  let saved = $state(true);
  let shareLink = $state('');
  let shareState = $state('');

  // Keep the plan in the browser as it changes; a drag is saved once it rests.
  /** @type {ReturnType<typeof setTimeout> | undefined} */
  let timer;
  const save = () => {
    clearTimeout(timer);
    timer = undefined;
    saved = savePlan($state.snapshot(planner.plan));
  };
  $effect(() => {
    JSON.stringify(planner.plan);
    clearTimeout(timer);
    timer = setTimeout(save, 300);
  });
  onMount(() => () => timer && save());

  // Selecting something on the plan shows its details.
  $effect(() => {
    if (planner.selectedId) panel = 'details';
  });
  // But after adding from the list, the list stays, ready for the next piece.
  async function onadd() {
    await tick();
    panel = 'add';
  }
  $effect(() => {
    if (!planner.message) return;
    const t = setTimeout(() => (planner.message = ''), 4000);
    return () => clearTimeout(t);
  });

  async function share() {
    const url = new URL(location.href);
    url.search = '';
    url.hash = `plan=${await planToHash($state.snapshot(planner.plan))}`;
    shareLink = url.href;
    try {
      await navigator.clipboard.writeText(shareLink);
      shareState = 'Link copied. It holds the whole plan; whoever opens it gets their own copy.';
    } catch {
      shareState = 'Copy this link. It holds the whole plan; whoever opens it gets their own copy.';
    }
  }

  /** @param {KeyboardEvent} e */
  function keys(e) {
    const target = /** @type {HTMLElement} */ (e.target);
    if (target.closest('input, select, textarea, dialog')) return;
    const key = e.key.toLowerCase();
    const command = e.ctrlKey || e.metaKey;
    if (command && key === 'z') (e.shiftKey ? planner.redo() : planner.undo(), e.preventDefault());
    else if (command && key === 'y') (planner.redo(), e.preventDefault());
    else if (command && key === 'd' && planner.item) (planner.duplicate(planner.item.id), e.preventDefault());
    else if (command || e.altKey) return;
    else if (key === 'escape') planner.selectedId = null;
    else if (key === 'r' && planner.item) planner.rotate(planner.item.id, e.shiftKey ? -90 : 90);
    else if ((key === 'delete' || key === 'backspace') && planner.selectedId) (planner.removeSelected(), e.preventDefault());
  }
</script>

<svelte:window onkeydown={keys} onpagehide={save} />

<div class="planner">
  <div class="bar">
    <h1 class="sr-only">{plan.name}</h1>
    <label class="sr-only" for="plan-name">Room name</label>
    <input id="plan-name" class="title" maxlength="60" value={plan.name} onchange={(e) => planner.change(() => (planner.plan.name = e.currentTarget.value.trim() || 'My room'))} />
    <div class="tools">
      <a class="quiet" href={home}>All rooms</a>
      <button type="button" class="quiet" disabled={!planner.canUndo} onclick={() => planner.undo()}>Undo</button>
      <button type="button" class="quiet" disabled={!planner.canRedo} onclick={() => planner.redo()}>Redo</button>
      <button type="button" class="quiet" onclick={() => window.print()}>Print</button>
      <button type="button" class="quiet" onclick={share}>Share</button>
    </div>
  </div>

  <section class={['side', 'add', panel === 'add' && 'open']} aria-label="Add furniture">
    <Catalogue {planner} {categories} {country} drop={() => canvas?.dropPoint() ?? null} {onadd} />
  </section>

  <div class="stage">
    {#if view !== 'plan' && View3D}
      <View3D bind:this={canvas} {planner} inside={view === 'inside'} />
    {:else}
      <Canvas bind:this={canvas} {planner} />
    {/if}
    <div class="views" role="group" aria-label="How to see the room" aria-busy={fetching}>
      {#each views as [value, text] (value)}<button type="button" aria-pressed={view === value} onclick={() => look(value)}>{text}</button>{/each}
    </div>
    <div class="zoom">
      <button type="button" aria-label="Zoom in" onclick={() => canvas?.zoom(1.25)}>+</button>
      <button type="button" aria-label="Zoom out" onclick={() => canvas?.zoom(0.8)}>−</button>
      <button type="button" class="fit" onclick={() => canvas?.fit()}>Fit</button>
    </div>
    <p class={['message', planner.message && 'shown']} role="status">{planner.message}</p>
    {#if shareLink}
      <div class="share" role="dialog" aria-label="Share this plan">
        <p>{shareState}</p>
        <label class="sr-only" for="share-link">Link to this plan</label>
        <input id="share-link" readonly value={shareLink} onfocus={(e) => e.currentTarget.select()} />
        <button type="button" class="quiet" onclick={() => (shareLink = '')}>Close</button>
      </div>
    {/if}
    {#if !saved}<p class="unsaved" role="alert">This browser does not let the plan be saved. Use Share to keep a link to it.</p>{/if}
  </div>

  <div class="switch" role="group" aria-label="Panel">
    <button type="button" aria-pressed={panel === 'add'} onclick={() => (panel = 'add')}>Add</button>
    <button type="button" aria-pressed={panel === 'details'} onclick={() => (panel = 'details')}>Details</button>
  </div>

  <section class={['side', 'details', panel === 'details' && 'open']} aria-label="Details">
    <Inspector {planner} />
  </section>
</div>

<PrintPlan {plan} />

<style>
  .planner {
    display: grid;
    grid-template: auto minmax(0, 1fr) / 20rem minmax(0, 1fr) 19rem;
    block-size: 100%;
    min-block-size: 0;
  }
  .bar {
    grid-column: 1 / -1;
    display: flex;
    flex-wrap: wrap;
    gap: 0.5rem;
    align-items: center;
    padding: 0.5rem 0.75rem;
    background: #fff;
    border-block-end: 1px solid var(--line);
  }
  .title {
    flex: 1 1 12rem;
    max-inline-size: 28rem;
    font-size: 1.125rem;
    font-weight: 600;
    border-color: transparent;
  }
  .title:hover {
    border-color: var(--line-strong);
  }
  .tools {
    display: flex;
    gap: 0.5rem;
    margin-inline-start: auto;
  }
  .side {
    position: relative; /* keeps hidden labels inside, or they would lengthen the page */
    display: flex;
    flex-direction: column;
    min-block-size: 0;
    overflow-y: auto;
    background: #fff;
  }
  .add {
    border-inline-end: 1px solid var(--line);
  }
  .details {
    border-inline-start: 1px solid var(--line);
  }
  .stage {
    position: relative;
    min-inline-size: 0;
    min-block-size: 0;
  }
  .views {
    inset-block-end: 1rem;
    inset-inline-start: 1rem;
  }
  .views[aria-busy='true'] {
    cursor: progress;
  }
  .zoom {
    inset-block-end: 1rem;
    inset-inline-end: 1rem;
  }
  .views,
  .zoom {
    position: absolute;
    display: flex;
    background: #fff;
    border: 1px solid var(--line-strong);
    border-radius: var(--radius);
  }
  .views button,
  .zoom button {
    min-inline-size: 2.75rem;
    min-block-size: 2.75rem;
    padding: 0 0.75rem;
    font: inherit;
    font-weight: 600;
    color: var(--ink);
    background: none;
    border: 0;
    cursor: pointer;
  }
  .views button + button,
  .zoom button + button {
    border-inline-start: 1px solid var(--line);
  }
  .views button[aria-pressed='true'] {
    color: var(--on-accent);
    background: var(--accent);
  }
  .share,
  .unsaved {
    z-index: 1;
  }
  .message {
    position: absolute;
    inset-block-end: 4.5rem;
    inset-inline-start: 1rem;
    max-inline-size: calc(100% - 2rem);
    margin: 0;
  }
  .message.shown {
    padding: 0.5rem 0.75rem;
    font-size: 0.9375rem;
    color: #fff;
    background: var(--ink);
    border-radius: var(--radius);
  }
  .share,
  .unsaved {
    position: absolute;
    inset-block-start: 0.75rem;
    inset-inline: 0.75rem;
    display: grid;
    gap: 0.5rem;
    justify-items: start;
    max-inline-size: 30rem;
    margin: 0 auto;
    padding: 0.75rem;
    background: #fff;
    border: 1px solid var(--line-strong);
    border-radius: var(--radius);
  }
  .share p {
    margin: 0;
  }
  .switch {
    display: none;
  }
  @media (max-width: 64rem) {
    .planner {
      grid-template: auto minmax(0, 1fr) auto minmax(0, 0.85fr) / minmax(0, 1fr);
    }
    .switch {
      display: flex;
      background: #fff;
      border-block: 1px solid var(--line);
    }
    .switch button {
      flex: 1;
      min-block-size: 2.75rem;
      font: inherit;
      color: var(--muted);
      background: none;
      border: 0;
      border-block-end: 3px solid transparent;
    }
    .switch button[aria-pressed='true'] {
      font-weight: 600;
      color: var(--ink);
      border-color: var(--accent);
    }
    .side {
      grid-row: 4;
      grid-column: 1;
      border: 0;
    }
    .side:not(.open) {
      display: none;
    }
    .stage {
      grid-row: 2;
    }
    .switch {
      grid-row: 3;
    }
    .tools {
      gap: 0.25rem;
      margin-inline-start: 0;
    }
  }
  /* PrintPlan.svelte is what goes on paper. */
  @media print {
    .planner {
      display: none;
    }
  }
</style>
