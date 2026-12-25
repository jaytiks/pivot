// Fills an empty database with the site's first content: `pnpm seed`.
// Everything goes through the Local API, so it is checked like an editor's work.
import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { createCMS } from 'gluon-cms';
import config from '../cms.config.js';
import { defaultLocale, localeCodes } from '../src/lib/locales.js';
import { rich } from './rich-text.js';

process.chdir(fileURLToPath(new URL('..', import.meta.url)));
if (existsSync('.env')) process.loadEnvFile('.env');

const { SEED_ADMIN_EMAIL: email, SEED_ADMIN_PASSWORD: password } = process.env;
if (!email || !password) {
  console.error('Set SEED_ADMIN_EMAIL and SEED_ADMIN_PASSWORD in .env: the first administrator.');
  process.exit(1);
}

const cms = await createCMS(config);
const all = { overrideAccess: true };

/**
 * Create an entry in the default language, then add and publish the others. A language without
 * words is left out, so it stays unpublished.
 * @param {string} collection
 * @param {Record<string, any>} shared  the fields that are not localized
 * @param {Record<string, Record<string, any>>} words  the localized fields, by language
 * @param {{ data: Uint8Array, name: string }} [file]  for `media`
 * @returns {Promise<string>} the entry's id
 */
async function entry(collection, shared, words, file) {
  const doc = await cms.create(/** @type {any} */ ({ collection, data: { ...shared, ...words[defaultLocale] }, locale: defaultLocale, ...(file ? { file } : {}), ...all }));
  await translate((locale) => cms.update(/** @type {any} */ ({ collection, id: doc.id, data: words[locale], locale, ...all })), words);
  return doc.id;
}

/** @param {string} slug @param {Record<string, Record<string, any>>} words */
async function global(slug, words) {
  const save = (/** @type {string} */ locale) => cms.updateGlobal(/** @type {any} */ ({ slug, data: words[locale], locale, ...all }));
  await save(defaultLocale);
  await translate(save, words);
}

/** @param {(locale: string) => Promise<unknown>} save @param {Record<string, any>} words */
async function translate(save, words) {
  for (const locale of localeCodes) if (locale !== defaultLocale && words[locale]) await save(locale);
}

/** What people browse: name, IKEA's code for it, and how its products are drawn when their kind is not recognised. */
const categories = [
  ['Sofas', 'fu003', 'sofa'],
  ['Armchairs', 'fu006', 'armchair'],
  ['Beds', 'bm003', 'bed'],
  ['Dining tables', '21825', 'table'],
  ['Dining chairs', '25219', 'chair'],
  ['Desks', '20649', 'desk'],
  ['Office chairs', '20652', 'office-chair'],
  ['Bookcases and shelving', 'st002', 'shelf'],
  ['Wardrobes', '19053', 'wardrobe'],
  ['Chests of drawers', 'st004', 'drawers'],
  ['Cabinets and sideboards', 'st003', 'drawers'],
  ['TV furniture', '10475', 'tv'],
  ['Coffee and side tables', '10705', 'table'],
  ['Rugs', '10653', 'rug'],
  ['Floor lamps', '10731', 'lamp']
];

async function seed() {
  const siteName = 'House Flipper';

  for (const [i, [name, ikeaKey, symbol]] of categories.entries()) await entry('categories', { ikeaKey, symbol, order: (i + 1) * 10 }, { [defaultLocale]: { name } });

  // Pages that others link to come first, so that their ids are known.
  const measuring = await entry('pages', { slug: 'measuring' }, {
    [defaultLocale]: {
      title: 'Measuring your room',
      seo: { description: 'What to measure before you plan a room, and what the sizes in the catalogue mean.' },
      layout: [
        {
          blockType: 'text',
          content: rich(`Ten minutes with a tape measure saves a sofa that stops at the door.
## What to measure
1. **Width and length**, wall to wall, just above the skirting board. Measure at both ends: old rooms are rarely square. Plan with the shorter number.
2. **Ceiling height**, if you want tall wardrobes or bookcases.
3. **Doors and windows**: how wide they are and how far they start from the corner. Note which way each door opens.
4. **The way in**: the narrowest door, corridor or stair the furniture has to pass. The planner does not check this.
## Leave space to live in
- About 90 cm for a route that people walk through often, and 60 cm for one that is used now and then.
- About 75 cm behind a dining chair, to pull it out and sit down.
- The full depth of a drawer or a wardrobe door, and somewhere to stand in front of it.
These are rules of thumb. The green lines around a selected piece show how much you have.
## About the IKEA catalogue
The products, prices and photos come from IKEA’s website at the moment you look. Choose your own country above the list: ranges, bed sizes and prices differ. A piece’s size is read from its own page when you add it, and your room keeps that size even if IKEA changes the product later.
Some sizes need care. IKEA does not say how wide a chaise longue is, so we draw it 100 cm wide. Some corner sofa beds have only an outer size, so they are drawn as a full rectangle. Where IKEA gives no size at all, you can enter it yourself. Check the product page before you buy: each piece links to it.
This site is not connected to IKEA.`)
        }
      ]
    }
  });
  await entry('pages', { slug: 'home' }, {
    [defaultLocale]: {
      title: 'Room planner',
      seo: { title: 'Plan your room to scale', description: 'Enter your room’s size, place IKEA furniture or your own in it, and see what fits before you buy.' },
      layout: [
        { blockType: 'roomStart', heading: 'See if it fits before you buy it', text: 'Enter your room’s size, then arrange furniture in it to scale.' },
        {
          blockType: 'features',
          heading: 'How it works',
          items: [
            { title: 'Draw the room', text: 'Give its width and length, then put the doors and windows where they are.' },
            { title: 'Furnish it', text: 'Pick from IKEA’s current range, or enter the sizes of what you already own.' },
            { title: 'Move things around', text: 'The space on every side is measured as you go, and anything that overlaps or blocks a door turns red.' }
          ]
        }
      ]
    }
  });

  const menu = {
    items: [
      { label: 'Planner', href: '/plan' },
      { label: 'Measuring', entry: { relationTo: 'pages', value: measuring } }
    ]
  };
  await global('navigation', { [defaultLocale]: menu });
  await global('footer', { [defaultLocale]: { text: 'Not connected to IKEA. Check sizes on the product page before you buy.', ...menu } });
  await global('site-settings', { [defaultLocale]: { siteName } });
}

// Last in the file, so that every helper above is ready.
try {
  const { totalDocs } = await cms.count({ collection: 'users', ...all });
  if (totalDocs) console.log('This database already has users, so nothing was added.');
  else {
    await seed();
    // Last: an administrator marks a finished seed.
    await cms.create({ collection: 'users', data: { email, password, name: 'Administrator', roles: ['admin'] }, ...all });
    console.log(`Added the first content. Sign in at /admin as ${email}; the password is in .env.`);
  }
} finally {
  await cms.close();
}
