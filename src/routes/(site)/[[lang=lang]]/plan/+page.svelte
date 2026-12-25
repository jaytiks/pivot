<script>
  import { goto } from '$app/navigation';
  import { page } from '$app/state';
  import { onMount } from 'svelte';
  import { loadPlan, planFromHash, savedPlans, savePlan } from '#lib/planner/plan.js';
  import Planner from '#lib/planner/Planner.svelte';
  import Seo from '#lib/Seo.svelte';
  import { localePath } from '#lib/site.js';

  let { data } = $props();

  /** The plan lives in the browser, so it is only known there. @type {import('#lib/planner/plan.js').Plan | null} */
  let plan = $state.raw(null);
  let problem = $state('');

  const home = $derived(localePath(data.locale, '/'));
  /** @param {string} id */
  const open = (id) => goto(localePath(data.locale, `/plan?room=${id}`), { replaceState: true });

  async function find() {
    problem = '';
    const shared = location.hash.match(/^#plan=(.+)$/)?.[1];
    if (shared) {
      const copy = await planFromHash(shared);
      if (!copy) problem = 'This link does not hold a complete plan. Ask for it to be sent again.';
      else if (savePlan(copy)) await open(copy.id);
      else plan = copy; // Storage is off: it can still be looked at.
      return;
    }
    const id = page.url.searchParams.get('room');
    if (id) {
      plan = loadPlan(id);
      if (!plan) problem = 'This room is not saved in this browser. Rooms stay where they were made, unless you share their link.';
      return;
    }
    const latest = savedPlans()[0];
    await (latest ? open(latest.id) : goto(home, { replaceState: true }));
  }
  onMount(() => {
    /** @type {string | null} */
    let current = null;
    // Runs again when the address changes to another room.
    return $effect.root(() => {
      $effect(() => {
        const key = page.url.search + page.url.hash;
        if (key === current) return;
        current = key;
        find();
      });
    });
  });
</script>

<Seo title={plan?.name ?? 'Room planner'} />

{#if plan}
  {#key plan.id}<Planner {plan} categories={data.categories} country={data.country} {home} />{/key}
{:else if problem}
  <div class="wrap section">
    <h1>Room not found</h1>
    <p class="lead">{problem}</p>
    <p><a class="button" href={home}>Start a new room</a></p>
  </div>
{:else}
  <p class="wrap section">Opening your room…</p>
{/if}
