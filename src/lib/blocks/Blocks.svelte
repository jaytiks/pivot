<script>
  import Features from './Features.svelte';
  import RoomStart from './RoomStart.svelte';
  import Text from './Text.svelte';

  /** One component for each block in cms.config.js, by its slug. @type {Record<string, import('svelte').Component<any>>} */
  const components = { roomStart: RoomStart, text: Text, features: Features };

  /** @type {{ blocks: any[] | null | undefined, title: string, locale: string }} */
  let { blocks, title, locale } = $props();
  const sections = $derived((blocks ?? []).map((block) => ({ block, Block: components[block.blockType] })).filter((s) => s.Block));
</script>

<!-- Every page has exactly one h1: the heading of a room form that opens the page, or the page's title. -->
{#if sections[0]?.block.blockType !== 'roomStart'}<div class="wrap title"><h1>{title}</h1></div>{/if}
{#each sections as { block, Block }, i (block.id)}<Block {block} {locale} first={i === 0} />{/each}

<style>
  .title {
    padding-block-start: clamp(2.5rem, 7vw, 5rem);
  }
  .title + :global(.section) {
    padding-block-start: 0.75rem;
  }
</style>
