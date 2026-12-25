<script>
  // A length people type in their own unit. The value outside is always in centimetres.
  import { formatLength, parseLength } from './units.js';

  /** @type {{ label: string, value: number, unit: import('./units.js').Unit, min?: number, max?: number, onchange: (cm: number) => void, name?: string }} */
  let { label, value, unit, min = 0, max = 3000, onchange, name } = $props();
  const uid = $props.id();

  /** What is being typed; null when the field shows the value. @type {string | null} */
  let typed = $state(null);
  let error = $state('');

  function accept() {
    if (typed === null) return;
    const cm = parseLength(typed, unit);
    if (cm === null) {
      error = unit === 'ft' ? 'Type a length such as 11′ 10″.' : `Type a length such as ${formatLength(Math.min(360, max), unit)}.`;
    } else if (cm < min - 0.01 || cm > max + 0.01) {
      error = `Between ${formatLength(min, unit)} and ${formatLength(max, unit)}.`;
    } else {
      error = '';
      typed = null;
      if (Math.abs(cm - value) > 0.001) onchange(cm);
    }
  }
  // Another unit or a value set elsewhere replaces what was typed.
  $effect(() => {
    void [value, unit];
    typed = null;
    error = '';
  });
</script>

<div class="field">
  <label for={uid}>{label}</label>
  <input
    id={uid}
    {name}
    type="text"
    inputmode={unit === 'ft' ? 'text' : 'decimal'}
    autocomplete="off"
    value={typed ?? formatLength(value, unit)}
    aria-invalid={error ? 'true' : undefined}
    aria-describedby={error ? `${uid}-error` : undefined}
    onfocus={(e) => e.currentTarget.select()}
    oninput={(e) => (typed = e.currentTarget.value)}
    onchange={accept}
    onkeydown={(e) => e.key === 'Enter' && accept()}
  />
  {#if error}<p id="{uid}-error" class="error" role="alert">{error}</p>{/if}
</div>
