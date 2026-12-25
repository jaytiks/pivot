// How a piece of furniture is drawn on the plan. Shared by the CMS config, the seed and the planner.

/** @type {{ value: string, label: string }[]} */
export const symbols = [
  { value: 'sofa', label: 'Sofa' },
  { value: 'chaise', label: 'Sofa with chaise longue' },
  { value: 'corner-sofa', label: 'Corner sofa' },
  { value: 'armchair', label: 'Armchair' },
  { value: 'bed', label: 'Bed' },
  { value: 'daybed', label: 'Day bed (long side to the wall)' },
  { value: 'table', label: 'Table' },
  { value: 'round-table', label: 'Round table' },
  { value: 'chair', label: 'Chair' },
  { value: 'office-chair', label: 'Office chair' },
  { value: 'desk', label: 'Desk' },
  { value: 'shelf', label: 'Bookcase or shelving' },
  { value: 'wardrobe', label: 'Wardrobe' },
  { value: 'corner-wardrobe', label: 'Corner wardrobe' },
  { value: 'drawers', label: 'Drawers or cabinet' },
  { value: 'tv', label: 'TV bench' },
  { value: 'rug', label: 'Rug' },
  { value: 'lamp', label: 'Floor lamp' },
  { value: 'other', label: 'Something else' }
];

export const symbolValues = symbols.map((s) => s.value);

/** L-shaped pieces: they have a notch, the empty corner at the front right. */
export const notched = ['chaise', 'corner-sofa', 'corner-wardrobe'];

/** Pieces that usually stand in the room; everything else starts against a wall. */
export const freestanding = ['table', 'round-table', 'chair', 'office-chair', 'rug'];

/** Pieces that lie flat, so others may stand on them. */
export const flat = ['rug'];
