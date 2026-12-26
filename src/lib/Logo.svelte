<!--
  The mark: a sofa caught mid-pivot. It stands beside the site's name, so it has no words of its own.
  static/favicon.svg is a simpler drawing of the same sofa, for small sizes.
-->
<svg viewBox="0 0 66 56" aria-hidden="true">
  <path class="swing" d="M56 52.5a40 40 0 0 0-.8-6.5M63 52.5a47 47 0 0 0-1.5-11" />
  <g class="sofa">
    <path class="legs" d="M16 46v6M50 46v6" />
    <rect class="back" x="11" y="15" width="44" height="28" rx="9" />
    <path class="cushions" d="M14 35h18.25v9H14zM33.75 35H52v9H33.75z" />
    <path class="frame" d="M11 27a5.5 5.5 0 0 1 5.5 5.5V42h33v-9.5a5.5 5.5 0 0 1 11 0V44a4 4 0 0 1-4 4h-47a4 4 0 0 1-4-4V32.5A5.5 5.5 0 0 1 11 27ZM32.25 35h1.5v8h-1.5z" />
    <circle class="eye" cx="26.5" cy="22.5" r="2.3" />
    <circle class="eye" cx="39.5" cy="22.5" r="2.3" />
    <path class="smile" d="M29.5 27a3.6 3.6 0 0 0 7 0" />
  </g>
</svg>

<style>
  svg {
    flex: none;
    block-size: 2.5rem;
    inline-size: auto;
    aspect-ratio: 66 / 56;
    overflow: visible;
  }
  .sofa {
    transform: rotate(-15deg);
    transform-origin: 16px 52px; /* the foot it turns on */
  }
  .swing,
  .legs,
  .smile {
    fill: none;
    stroke: var(--ink);
    stroke-linecap: round;
  }
  .swing {
    stroke-width: 2.8;
  }
  .legs {
    stroke-width: 4;
  }
  .smile {
    stroke: #fff;
    stroke-width: 2.2;
  }
  .eye {
    fill: #fff;
  }
  .back {
    fill: var(--accent);
  }
  .frame {
    fill: var(--accent-strong);
  }
  .cushions {
    fill: #e3bd7c;
  }
  /* Pointing at the link around it makes the sofa pivot. */
  @media (prefers-reduced-motion: no-preference) {
    :global(a:hover) .sofa {
      animation: pivot 0.7s ease-in-out;
    }
  }
  @keyframes pivot {
    30% {
      transform: rotate(3deg);
    }
    60% {
      transform: rotate(-22deg);
    }
    80% {
      transform: rotate(-11deg);
    }
  }
</style>
