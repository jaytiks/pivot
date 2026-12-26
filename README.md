# Pivot!

A room planner: enter a room's size, place IKEA furniture or your own in it to scale, and see what
fits. Built with SvelteKit and Gluon CMS. The site, the admin panel (`/admin`) and the REST API
(`/api`) are one app.

```bash
pnpm install
pnpm seed    # fill an empty database with the pages, the categories and the administrator
pnpm dev     # the site; sign in at /admin with SEED_ADMIN_EMAIL and SEED_ADMIN_PASSWORD from .env
pnpm test    # the planner's geometry, units and links, and reading IKEA's data
pnpm check   # type and Svelte checks
pnpm types   # after every change to cms.config.js
```

## Where things are

- `cms.config.js`: the content model and who may do what
- `src/lib/planner/`: the planner
  - `geometry.js`, `units.js`, `plan.js`: the rules, without any interface, tested in `planner.test.js`
  - `solid.js`: the room and furniture as solid shapes for 3D, tested in `solid.test.js`
  - `planner.svelte.js`: the open plan, its changes and undo
  - `Canvas.svelte`, `Catalogue.svelte`, `Inspector.svelte`: the three parts of the screen
  - `View3D.svelte`: the room in 3D, with three.js. It is only downloaded when someone opens it
  - `FurnitureSymbol.svelte`: how each kind of furniture is drawn. A new kind also goes in `symbols.js`, and
    gets its solid shape in `parts()` in `solid.js`
- `src/lib/Logo.svelte`: the logo in the header; `static/favicon.svg` is its small version. The name beside
  it is the site name, set in the admin panel under Site settings
- `src/lib/blocks/`: one component for each page section
- `src/lib/ikea/`: IKEA's countries, and how its measurements become a size and shape (`measure.js`)
- `src/lib/server/ikea.js`, `src/routes/ikea/`: the live lookups on IKEA's website
- `scripts/seed.js`: the first content

## Rooms and the catalogue

Rooms are kept in the visitor's browser (`localStorage`), not in the database. **Share** makes a link
that carries the whole plan after the `#`, which browsers do not send to the server. A room keeps its
own copy of each piece's size, so changing the catalogue does not alter rooms already planned.

## The room in 3D

**3D** shows the room from above and **Walk in** from eye height (160 cm). Both show the same plan as the
drawing, so a change in one is a change in all.

- Pieces have their real width, depth and height. What is in between is a likeness of that kind of
  furniture, not the product itself: IKEA's own 3D models are not used.
- Where a height is not known, the usual one for that kind of furniture is shown.
- A plan does not hold the height of doors and windows. Doors are drawn 205 cm high, and windows from 90 to
  210 cm, lower in a low room (`openingHeights` in `solid.js`).
- Bedding is drawn on beds, and a mattress may stand higher than the bed's own height.

## The live IKEA catalogue

No products are stored here. When someone browses or searches, this server asks IKEA's website and passes
the answer on; a piece's exact size is read from its product page when it comes into view or is added.

- **It is not an official API.** IKEA has none for this. These are the addresses its own website uses, so
  they can change or be blocked without notice. The planner then says that IKEA did not answer, and own
  furniture and saved rooms keep working. The server log says what failed. Check IKEA's terms before
  running this as a public or commercial site.
- Answers are kept in memory: searches for 5 minutes, sizes for a day. At most 5 requests go to IKEA at once.
- IKEA is sent the country, the search words and the product number. Photos load straight from ikea.com
  into the visitor's browser, so IKEA sees the visitor's IP address.
- A size is never guessed: where IKEA gives none, people are asked to enter it. Two shapes are drawn with
  an assumption: a chaise longue is 100 cm wide, and the sides of a corner wardrobe are 60 cm deep. Where
  the shape of a sofa is unclear, it is drawn as its full rectangle, never smaller than it may be.

In `/admin`, **Categories** decides what can be browsed (each has IKEA's code for it), and **Site settings**
has the country the planner opens with. Visitors can choose another.

In development the database follows `cms.config.js` by itself. Production uses migrations: run
`pnpm gluon migrate:create <name>`, then review and commit `migrations/`.
