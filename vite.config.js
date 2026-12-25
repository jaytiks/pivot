import { existsSync } from 'node:fs';
import { sveltekit } from '@sveltejs/kit/vite';
import adapter from '@sveltejs/adapter-node';

export default ({ command }) => {
  // The CMS reads its settings from the environment; `pnpm seed` and `gluon` load .env too.
  if (command === 'serve' && existsSync('.env')) process.loadEnvFile('.env');
  return {
    plugins: [sveltekit({ adapter: adapter() })],
    // Loaded on demand; when Vite first meets it in a running page, it would reload that page.
    optimizeDeps: {
      include: ['three', 'three/addons/controls/OrbitControls.js', 'three/addons/geometries/RoundedBoxGeometry.js', 'three/addons/lines/LineMaterial.js', 'three/addons/lines/LineSegments2.js', 'three/addons/lines/LineSegmentsGeometry.js']
    }
  };
};
