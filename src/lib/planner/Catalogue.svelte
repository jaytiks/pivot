<script>
  import { onMount } from 'svelte';
  import { isMarket, markets } from '#lib/ikea/markets.js';
  import LengthInput from './LengthInput.svelte';
  import { symbols } from './symbols.js';
  import { formatSize } from './units.js';

  /** @typedef {import('#lib/server/ikea.js').Found} Found */
  /** @typedef {import('#lib/ikea/measure.js').Size} Size */
  /** @typedef {{ id: string, name: string, ikeaKey: string, symbol: string }} Category */
  /** @type {{ planner: import('./planner.svelte.js').Planner, categories: Category[], country: string, drop: () => { x: number, y: number } | null, onadd?: () => void }} */
  let { planner, categories, country, drop, onadd } = $props();

  const unit = $derived(planner.plan.unit);
  let tab = $state('catalogue');

  // The catalogue is IKEA's own, asked for as people look: nothing of it is stored on this site.
  const PAGE = 24;
  const MOST = 96;
  const CHOICE = 'ikea-country';
  // svelte-ignore state_referenced_locally (only where it starts)
  let market = $state(country);
  let search = $state('');
  let category = $state('');
  const query = $derived(search.trim().length > 1 ? search.trim() : '');
  const looking = $derived(Boolean(query || category));
  const question = $derived(JSON.stringify([market, category, query]));
  let more = $state({ question: '', size: PAGE });
  const size = $derived(more.question === question ? more.size : PAGE);

  /** @type {{ market: string, total: number, items: Found[] }} */
  let results = $state.raw({ market: '', total: 0, items: [] });
  /** @type {'loading' | 'ready' | 'failed'} */
  let status = $state('ready');
  let attempt = $state(0);
  const drawnAs = $derived(categories.find((k) => k.ikeaKey === category)?.symbol ?? 'other');
  const symbolOf = (/** @type {Found} */ f) => (f.symbol === 'other' ? drawnAs : f.symbol);

  onMount(() => {
    try {
      const chosen = localStorage.getItem(CHOICE);
      if (isMarket(chosen)) market = /** @type {string} */ (chosen);
    } catch {
      // Storage is off: the site's own country it is.
    }
  });
  function keepCountry() {
    try {
      localStorage.setItem(CHOICE, market);
    } catch {
      // It is asked again next time.
    }
  }

  let lastQuery = '';
  $effect(() => {
    void attempt;
    if (!looking) return;
    const asked = market;
    const address = `/ikea/search?${new URLSearchParams({ market, category, q: query, size: String(size) })}`;
    const typing = query !== lastQuery;
    lastQuery = query;
    status = 'loading';
    const control = new AbortController();
    const timer = setTimeout(async () => {
      try {
        const response = await fetch(address, { signal: control.signal });
        if (!response.ok) throw new Error(String(response.status));
        results = { market: asked, ...(await response.json()) };
        status = 'ready';
      } catch {
        if (!control.signal.aborted) status = 'failed';
      }
    }, typing ? 400 : 0);
    return () => {
      clearTimeout(timer);
      control.abort();
    };
  });

  // A list says little about sizes, so each piece's own page is read when it comes into view.
  /** What is known, by country and product. `null`: IKEA gives no size. @type {Record<string, Size | null | 'failed'>} */
  const known = $state({});
  /** @type {Map<string, Promise<Size | null>>} */
  const asked = new Map();
  const keyOf = (/** @type {Found} */ f) => `${results.market} ${f.id}`;

  /** The size of a piece; null when IKEA gives none. Fails when IKEA cannot be reached. @param {Found} f @returns {Promise<Size | null>} */
  function measure(f) {
    const key = keyOf(f);
    const before = asked.get(key);
    if (before) return before;
    const address = `/ikea/pieces/${f.id}?${new URLSearchParams({ market: results.market, symbol: symbolOf(f), summary: f.summary, kind: f.kind })}`;
    const answer = fetch(address).then(async (response) => {
      if (!response.ok) throw new Error(String(response.status));
      /** @type {Size | null} */
      const found = (await response.json()).size;
      known[key] = found;
      return found;
    });
    asked.set(key, answer);
    answer.catch(() => {
      asked.delete(key);
      known[key] = 'failed';
    });
    return answer;
  }
  const inBackground = (/** @type {Found} */ f) => void measure(f).catch(() => {});

  /** @param {Found} f @returns {import('svelte/attachments').Attachment} */
  const whenSeen = (f) => (element) => {
    if (f.size) return;
    /** @type {ReturnType<typeof setTimeout> | undefined} */
    let timer;
    const observer = new IntersectionObserver(([entry]) => {
      clearTimeout(timer);
      // Not for what only flies past while scrolling.
      if (entry.isIntersecting) timer = setTimeout(() => (observer.disconnect(), inBackground(f)), 300);
    });
    observer.observe(element);
    return () => (clearTimeout(timer), observer.disconnect());
  };

  /** What is known of the size now: from its own page, or else from the list. @param {Found} f @returns {Size | null | undefined} */
  function sizeNow(f) {
    const own = known[keyOf(f)];
    if (own !== undefined && own !== 'failed') return own;
    return f.size ? { width: f.size[0], depth: f.size[1], height: f.size[2], symbol: symbolOf(f) } : undefined;
  }
  /** @param {Found} f */
  function sizeText(f) {
    const s = sizeNow(f);
    if (s) return formatSize([s.width, s.depth, s.height].filter(Boolean), unit);
    if (s === null) return 'IKEA gives no full size';
    return known[keyOf(f)] === 'failed' ? 'Size not available now' : f.summary || 'Reading the size…';
  }
  /** @param {Found} f @param {Size | null | undefined} s @returns {import('./planner.svelte.js').Product} */
  const product = (f, s) => ({ id: f.id, name: f.name, kind: f.kind, url: f.url, colour: f.colour, symbol: symbolOf(f), width: 0, depth: 0, height: 0, ...s });

  /** Pieces waiting for their size before they can be placed. @type {Record<string, boolean>} */
  let placing = $state({});
  /** @param {Found} f @param {{ x: number, y: number } | null} [at] */
  async function place(f, at) {
    const key = keyOf(f);
    if (placing[key]) return;
    placing[key] = true;
    /** @type {Size | null | undefined} */
    let found;
    try {
      found = await measure(f);
    } catch {
      found = sizeNow(f);
    }
    placing[key] = false;
    if (found) {
      planner.add(product(f, found), at ?? undefined);
      onadd?.();
    } else if (found === null) {
      own = { ...blank(), name: f.name, symbol: symbolOf(f), colour: f.colour, url: f.url };
      tab = 'own';
    } else planner.message = `IKEA did not answer, so the size of ${f.name} is not known. Try again in a moment.`;
  }
  /** @param {Found} f @param {Size} s */
  function placeExtended(f, s) {
    planner.add({ ...product(f, s), kind: `${f.kind}, extended`, width: s.extended ?? s.width });
    onadd?.();
  }

  // Pressing adds a piece; dragging with a mouse or pen places it. Touch keeps scrolling the list.
  let start = { x: 0, y: 0 };
  let dragged = false;
  /** @param {PointerEvent} e @param {Found} f */
  function down(e, f) {
    dragged = false;
    if (e.button !== 0 || e.pointerType === 'touch') return;
    inBackground(f);
    start = { x: e.clientX, y: e.clientY };
    /** @type {HTMLElement} */ (e.currentTarget).setPointerCapture(e.pointerId);
  }
  /** @param {PointerEvent} e @param {Found} f */
  function move(e, f) {
    if (!(/** @type {HTMLElement} */ (e.currentTarget).hasPointerCapture(e.pointerId))) return;
    if (!dragged && Math.hypot(e.clientX - start.x, e.clientY - start.y) < 6) return;
    dragged = true;
    planner.dragging = { product: product(f, sizeNow(f)), clientX: e.clientX, clientY: e.clientY };
  }
  /** @param {Found} f */
  function up(f) {
    if (!planner.dragging) return;
    const at = drop();
    planner.dragging = null;
    if (at) place(f, at);
  }
  /** @param {Found} f */
  function press(f) {
    if (dragged) dragged = false;
    else place(f);
  }

  const blank = () => ({ name: '', kind: '', symbol: 'other', width: 100, depth: 50, height: 75, colour: '#d5dcd4', url: '' });
  let own = $state(blank());
  const ownSymbols = symbols.filter((s) => !['chaise', 'corner-sofa', 'corner-wardrobe'].includes(s.value));
  /** @param {SubmitEvent} e */
  function addOwn(e) {
    e.preventDefault();
    const kind = symbols.find((s) => s.value === own.symbol)?.label ?? '';
    planner.add({ ...own, name: own.name.trim() || (own.symbol === 'other' ? 'Furniture' : kind.replace(/ \(.*/, '')), kind: 'Your own' });
    own = blank();
    onadd?.();
  }

  const tabs = [
    ['catalogue', 'Catalogue'],
    ['own', 'Your own'],
    ['openings', 'Doors & windows']
  ];
</script>

<div class="tabs" role="group" aria-label="What to add">
  {#each tabs as [value, text] (value)}
    <button type="button" aria-pressed={tab === value} onclick={() => (tab = value)}>{text}</button>
  {/each}
</div>

{#if tab === 'catalogue'}
  <div class="filters">
    <label class="sr-only" for="find">Search IKEA</label>
    <input id="find" type="search" maxlength="80" placeholder="Search IKEA, for example billy" bind:value={search} />
    <div class="choices">
      <div>
        <label class="sr-only" for="category">Category</label>
        <select id="category" bind:value={category}>
          <option value="">All of IKEA</option>
          {#each categories as c (c.id)}<option value={c.ikeaKey}>{c.name}</option>{/each}
        </select>
      </div>
      <div>
        <label class="sr-only" for="country">IKEA in which country</label>
        <select id="country" bind:value={market} onchange={keepCountry}>
          {#each markets as m (m.value)}<option value={m.value}>{m.label}</option>{/each}
        </select>
      </div>
    </div>
  </div>
  <div class="list" aria-busy={looking && status === 'loading'}>
    {#if !looking}
      <p class="empty">Straight from IKEA’s website, with today’s range and prices. Search, or start with a category.</p>
      <ul class="start">
        {#each categories as c (c.id)}<li><button type="button" onclick={() => (category = c.ikeaKey)}>{c.name}</button></li>{/each}
      </ul>
    {:else if status === 'failed'}
      <div class="empty" role="alert">
        <p>IKEA’s website did not answer, so its products cannot be shown right now. Your room is safe.</p>
        <p><button type="button" class="button" onclick={() => attempt++}>Try again</button></p>
        <p>You can also <button type="button" class="link" onclick={() => (tab = 'own')}>add furniture with your own sizes</button>.</p>
      </div>
    {:else if status === 'loading' && size === PAGE}
      <p class="empty" role="status">Asking IKEA…</p>
    {:else}
      <p class="count" role="status">{results.total === 1 ? '1 product' : `${results.total} products`}</p>
      <ul>
        {#each results.items as f (f.id)}
          {const s = $derived(sizeNow(f))}
          <li {@attach whenSeen(f)}>
            <button
              type="button"
              class="product"
              aria-disabled={placing[keyOf(f)]}
              onpointerdown={(e) => down(e, f)}
              onpointermove={(e) => move(e, f)}
              onpointerup={() => up(f)}
              onpointercancel={() => (planner.dragging = null)}
              onclick={() => press(f)}
            >
              {#if f.image}<img src={f.image} alt="" width="72" height="72" loading="lazy" draggable="false" referrerpolicy="no-referrer" />{:else}<span></span>{/if}
              <span class="words">
                <strong>{f.name}</strong>
                <span>{f.kind}</span>
                <span class="facts"><span>{placing[keyOf(f)] ? 'Reading the size…' : sizeText(f)}</span> <b>{f.price}</b></span>
              </span>
              <span class="sr-only">{s === null ? 'Add with your own sizes' : 'Add to the room'}</span>
            </button>
            {#if s?.extended}
              <button type="button" class="link extended" onclick={() => placeExtended(f, s)}>Add it extended, {formatSize([s.extended, s.depth], unit)}</button>
            {/if}
          </li>
        {:else}
          <li class="empty">
            {#if query && category}
              Nothing here matches “{query}”. <button type="button" class="link" onclick={() => (category = '')}>Search all of IKEA</button>
            {:else if query}
              IKEA finds nothing for “{query}”. Try another word, or <button type="button" class="link" onclick={() => (tab = 'own')}>add it with your own sizes</button>.
            {:else}
              IKEA has nothing in this category in this country.
            {/if}
          </li>
        {/each}
      </ul>
      {#if status === 'loading'}
        <p class="empty">Asking IKEA…</p>
      {:else if results.total > size && size < MOST}
        <button type="button" class="quiet" onclick={() => (more = { question, size: size * 2 })}>Show more</button>
      {:else if results.total > size}
        <p class="empty">These are the first {size}. Search to find the others.</p>
      {/if}
    {/if}
  </div>
{:else if tab === 'own'}
  <form class="list form" onsubmit={addOwn}>
    {#if own.url}
      <p>IKEA does not give this product’s full size. Look for it on <a href={own.url} target="_blank" rel="noopener noreferrer">its page<span class="sr-only"> (opens in a new tab)</span></a>, or measure it, and enter it here.</p>
    {:else}
      <p>For anything you already have, or that IKEA does not sell.</p>
    {/if}
    <div class="field">
      <label for="own-name">Name</label>
      <input id="own-name" type="text" maxlength="60" placeholder="Grandma’s piano" bind:value={own.name} />
    </div>
    <div class="field">
      <label for="own-symbol">Draw it as</label>
      <select id="own-symbol" bind:value={own.symbol}>
        {#each ownSymbols as s (s.value)}<option value={s.value}>{s.label}</option>{/each}
      </select>
    </div>
    <div class="three">
      <LengthInput label="Width" value={own.width} {unit} min={1} max={1000} onchange={(cm) => (own.width = cm)} />
      <LengthInput label="Depth" value={own.depth} {unit} min={1} max={1000} onchange={(cm) => (own.depth = cm)} />
      <LengthInput label="Height" value={own.height} {unit} min={1} max={1000} onchange={(cm) => (own.height = cm)} />
    </div>
    <div class="field">
      <label for="own-colour">Colour</label>
      <input id="own-colour" type="color" bind:value={own.colour} />
    </div>
    <button class="button">Add to the room</button>
  </form>
{:else}
  <div class="list form">
    <p>Add them first: a door shows the floor it needs to open. Drag one along any wall to move it.</p>
    <button type="button" class="button" onclick={() => (planner.addOpening('door'), onadd?.())}>Add a door</button>
    <button type="button" class="button" onclick={() => (planner.addOpening('window'), onadd?.())}>Add a window</button>
  </div>
{/if}

{#if planner.dragging}
  {const f = $derived(planner.dragging.product)}
  <div class="carried" style:left="{planner.dragging.clientX}px" style:top="{planner.dragging.clientY}px" aria-hidden="true">{f.name}</div>
{/if}

<style>
  .tabs {
    display: flex;
    gap: 0.25rem;
    padding: 0.5rem 0.75rem 0;
    border-block-end: 1px solid var(--line);
  }
  .tabs button {
    min-block-size: 2.75rem;
    padding-inline: 0.5rem;
    font: inherit;
    font-size: 0.9375rem;
    white-space: nowrap;
    color: var(--muted);
    background: none;
    border: 0;
    border-block-end: 3px solid transparent;
    cursor: pointer;
  }
  .tabs button[aria-pressed='true'] {
    font-weight: 600;
    color: var(--ink);
    border-color: var(--accent);
  }
  .filters {
    display: grid;
    gap: 0.5rem;
    padding: 0.75rem;
    border-block-end: 1px solid var(--line);
  }
  .list {
    position: relative;
    flex: 1;
    min-block-size: 0;
    padding: 0.75rem;
    overflow-y: auto;
  }
  .choices {
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(10.5rem, 1fr));
    gap: 0.5rem;
  }
  .choices select {
    inline-size: 100%;
  }
  .count {
    margin: 0 0 0.25rem;
    font-size: 0.875rem;
    color: var(--muted);
  }
  .start {
    margin-block-start: 0.75rem;
  }
  .start button {
    inline-size: 100%;
    min-block-size: 2.75rem;
    padding: 0.375rem 0.5rem;
    font: inherit;
    font-weight: 600;
    text-align: start;
    color: inherit;
    background: none;
    border: 0;
    border-block-end: 1px solid var(--line);
    cursor: pointer;
  }
  .start button:hover {
    background: var(--tint);
  }
  .extended {
    margin-inline-start: 5.625rem;
    margin-block-end: 0.5rem;
    font-size: 0.875rem;
    text-align: start;
  }
  ul {
    margin: 0 0 1rem;
    padding: 0;
    list-style: none;
  }
  .product {
    display: grid;
    grid-template-columns: 4.5rem minmax(0, 1fr);
    gap: 0.75rem;
    align-items: center;
    inline-size: 100%;
    padding: 0.375rem;
    font: inherit;
    text-align: start;
    color: inherit;
    background: none;
    border: 0;
    border-radius: var(--radius);
    cursor: grab;
  }
  .product:hover {
    background: var(--tint);
  }
  .product[aria-disabled='true'] {
    cursor: progress;
  }
  .product img {
    inline-size: 4.5rem;
    block-size: 4.5rem;
    object-fit: contain;
    pointer-events: none;
  }
  .words {
    display: grid;
    line-height: 1.3;
    font-size: 0.9375rem;
  }
  .facts {
    display: flex;
    flex-wrap: wrap;
    gap: 0 0.75rem;
    justify-content: space-between;
    color: var(--muted);
  }
  .facts b {
    font-weight: 600;
    color: var(--ink);
  }
  .empty,
  .form p {
    margin: 0;
    color: var(--muted);
  }
  .form {
    display: grid;
    gap: 1rem;
    align-content: start;
  }
  .three {
    display: grid;
    grid-template-columns: repeat(3, minmax(0, 1fr));
    gap: 0.5rem;
  }
  .carried {
    position: fixed;
    z-index: 10;
    padding: 0.25rem 0.5rem;
    font-size: 0.875rem;
    font-weight: 600;
    color: #fff;
    background: var(--ink);
    border-radius: var(--radius);
    translate: 0.75rem 0.75rem;
    pointer-events: none;
  }
</style>
