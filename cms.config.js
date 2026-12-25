import { defineConfig, localDiskStorage, slugField } from 'gluon-cms';
import { sqliteAdapter } from '@gluon-cms/db-sqlite';
import { defaultLocale, locales } from './src/lib/locales.js';
import { defaultMarket, markets } from './src/lib/ikea/markets.js';
import { notched, symbols } from './src/lib/planner/symbols.js';

/** @param {{ user?: any }} args */
const isAdmin = ({ user }) => Boolean(user?.roles?.includes('admin'));
/** @param {{ user?: any }} args */
const isEditor = ({ user }) => Boolean(user?.roles?.some((/** @type {string} */ role) => role === 'admin' || role === 'editor'));
const anyone = () => true;

/** Content that visitors read and editors change. Only published entries reach visitors. */
const publicContent = { read: anyone, create: isEditor, update: isEditor, delete: isAdmin };

/** Deleted entries can be restored for 30 days. */
const trash = { retentionDays: 30 };

/** Media also holds PDF files; picture fields offer only what they can show. */
const pictures = { mimeType: { like: 'image/' } };

/** Collections with their own pages: what links can point to. Keep in step with `addresses` in src/lib/site.js. */
const linkable = ['pages'];

const prose = { headings: [2, 3], internalLinks: linkable, uploads: ['media'] };

/** Where an entry's page is, for the live preview. @param {(slug: string) => string} path */
const preview = (path) => ({
  url: (/** @type {any} */ { data, locale }) => `${locale === defaultLocale ? '' : `/${locale}`}${path(data.slug ?? '')}` || '/',
  breakpoints: [
    { label: 'Mobile', width: 375, height: 667 },
    { label: 'Tablet', width: 768, height: 1024 }
  ]
});

/** A path on this site or a web, email or phone address: keeps `javascript:` out of links. @param {unknown} value */
const isLink = (value) =>
  !value ||
  (typeof value === 'string' && /^(\/(?!\/)|https?:\/\/\S+$|mailto:\S+$|tel:\S+$)/.test(value.trim())) ||
  'Use a path such as /about, or an address that starts with https://.';

/** @param {unknown} value */
const isIkeaKey = (value) => (typeof value === 'string' && /^[a-z0-9]{1,12}$/.test(value)) || 'Use only the last part of the address, such as fu003.';

/** A link: to an entry, which keeps working when its slug changes, or to any address. */
const linkFields = [
  { name: 'label', type: 'text', maxLength: 40 },
  { name: 'entry', type: 'relationship', relationTo: linkable, label: 'Links to' },
  {
    name: 'href',
    type: 'text',
    label: 'Or an address',
    validate: isLink,
    admin: { placeholder: '/about', description: 'Used when no entry is chosen. Paths on this site have no language prefix.' }
  }
];

/** The links of a menu. Each language has its own. */
const menu = {
  name: 'items',
  type: 'array',
  localized: true,
  maxRows: 8,
  labels: { singular: 'Link', plural: 'Links' },
  fields: [...linkFields, { name: 'newTab', type: 'checkbox', label: 'Open in a new tab' }]
};

export default defineConfig(({ env }) => {
  const production = env.NODE_ENV === 'production';
  return {
    secret: env.GLUON_SECRET,
    // Development follows this file by itself; production applies the reviewed files in migrations/.
    db: sqliteAdapter({
      url: env.DATABASE_URL ?? 'file:.data/site.db',
      push: !production,
      ...(production ? { migrate: 'onStartup' } : {})
    }),
    localization: { locales, defaultLocale },
    upload: { storage: localDiskStorage({ dir: env.UPLOADS_DIR ?? '.data/uploads' }) },
    admin: { user: 'users' },

    collections: [
      {
        slug: 'pages',
        labels: { singular: 'Page', plural: 'Pages' },
        admin: {
          useAsTitle: 'title',
          defaultColumns: ['title', 'slug', 'updatedAt'],
          group: 'Website',
          description: 'Pages built from sections. The page with the slug “home” is the front page.',
          livePreview: preview((slug) => (slug === 'home' ? '' : `/${slug}`))
        },
        versions: { drafts: true, maxPerDoc: 50 },
        trash,
        access: publicContent,
        fields: [
          { name: 'title', type: 'text', required: true, localized: true, maxLength: 120 },
          slugField({ from: 'title' }),
          {
            type: 'tabs',
            tabs: [
              {
                label: 'Content',
                fields: [
                  {
                    // Each block needs a component in src/lib/blocks/Blocks.svelte.
                    name: 'layout',
                    type: 'blocks',
                    localized: true, // each language builds its own page
                    label: 'Sections',
                    labels: { singular: 'Section', plural: 'Sections' },
                    blocks: [
                      {
                        slug: 'roomStart',
                        labels: { singular: 'Room form', plural: 'Room forms' },
                        admin: { description: 'Where visitors enter their room’s size and start planning.' },
                        fields: [
                          { name: 'heading', type: 'text', required: true, maxLength: 80 },
                          { name: 'text', type: 'textarea', maxLength: 240 }
                        ]
                      },
                      {
                        slug: 'text',
                        labels: { singular: 'Text', plural: 'Texts' },
                        fields: [{ name: 'content', type: 'richText', required: true, features: prose }]
                      },
                      {
                        slug: 'features',
                        labels: { singular: 'Feature list', plural: 'Feature lists' },
                        fields: [
                          { name: 'heading', type: 'text', required: true, maxLength: 120 },
                          {
                            name: 'items',
                            type: 'array',
                            minRows: 1,
                            maxRows: 8,
                            labels: { singular: 'Feature', plural: 'Features' },
                            fields: [
                              { name: 'title', type: 'text', required: true, maxLength: 80 },
                              { name: 'text', type: 'textarea', required: true, maxLength: 300 }
                            ]
                          }
                        ]
                      }
                    ]
                  }
                ]
              },
              {
                label: 'Search engines',
                fields: [
                  {
                    name: 'seo',
                    type: 'group',
                    label: 'Search engines',
                    fields: [
                      { name: 'title', type: 'text', localized: true, maxLength: 70, admin: { description: 'Defaults to the page title.' } },
                      { name: 'description', type: 'textarea', localized: true, maxLength: 160 }
                    ]
                  }
                ]
              }
            ]
          }
        ]
      },
      {
        slug: 'categories',
        labels: { singular: 'Category', plural: 'Categories' },
        admin: { useAsTitle: 'name', defaultColumns: ['name', 'ikeaKey', 'order'], group: 'Catalogue', description: 'The parts of IKEA’s range that people can browse. The products come live from IKEA’s website.' },
        access: publicContent,
        defaultSort: 'order',
        fields: [
          { name: 'name', type: 'text', required: true, localized: true, maxLength: 40 },
          {
            name: 'ikeaKey',
            type: 'text',
            required: true,
            maxLength: 12,
            validate: isIkeaKey,
            label: 'IKEA’s code',
            admin: { placeholder: 'fu003', description: 'The last part of the category’s address on ikea.com: for …/cat/sofas-fu003/ it is fu003.' }
          },
          {
            name: 'symbol',
            type: 'select',
            required: true,
            defaultValue: 'other',
            options: symbols.filter((s) => !notched.includes(s.value)),
            label: 'Drawn as',
            admin: { description: 'For products whose kind the planner does not recognise by itself.' }
          },
          { name: 'order', type: 'number', integer: true, required: true, defaultValue: 100, admin: { description: 'Lower numbers come first.' } }
        ]
      },
      {
        slug: 'media',
        labels: { singular: 'Media', plural: 'Media' },
        admin: { useAsTitle: 'alt', listSearchableFields: ['alt', 'filename'], group: 'Website' },
        trash,
        access: publicContent,
        upload: {
          mimeTypes: ['image/*', 'application/pdf'],
          imageSizes: [
            { name: 'thumbnail', width: 400, height: 300 }, // cropped around the focal point
            { name: 'medium', width: 960 },
            { name: 'large', width: 1920 }
          ]
        },
        fields: [
          { name: 'alt', type: 'text', required: true, localized: true, label: 'Alternative text', admin: { description: 'Describe the image for people who cannot see it.' } }
        ]
      },
      {
        slug: 'users',
        labels: { singular: 'User', plural: 'Users' },
        auth: true,
        admin: { useAsTitle: 'name', defaultColumns: ['name', 'email', 'roles'], group: 'People' },
        access: {
          read: isEditor,
          create: isAdmin,
          update: (/** @type {any} */ { user }) => isAdmin({ user }) || (user ? { id: { equals: user.id } } : false),
          delete: isAdmin
        },
        fields: [
          { name: 'name', type: 'text', required: true },
          {
            name: 'roles',
            type: 'select',
            hasMany: true,
            options: ['admin', 'editor'],
            access: { create: isAdmin, update: isAdmin } // nobody can make themselves an administrator
          }
        ]
      }
    ],

    globals: [
      { slug: 'navigation', label: 'Navigation', access: { read: anyone, update: isEditor }, fields: [menu] },
      {
        slug: 'footer',
        label: 'Footer',
        access: { read: anyone, update: isEditor },
        fields: [{ name: 'text', type: 'textarea', localized: true, maxLength: 300 }, menu]
      },
      {
        slug: 'site-settings',
        label: 'Site settings',
        access: { read: anyone, update: isAdmin },
        fields: [
          { name: 'siteName', type: 'text', required: true, localized: true },
          { name: 'ikeaCountry', type: 'select', required: true, options: markets, defaultValue: defaultMarket, label: 'IKEA country', admin: { description: 'Whose range and prices the planner opens with. Visitors can choose another.' } },
          { name: 'description', type: 'textarea', localized: true, maxLength: 160, label: 'Default description for search engines' }
        ]
      }
    ]
  };
});
