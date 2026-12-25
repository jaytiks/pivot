// The site's languages, for cms.config.js, the routes and the language switch. The default
// language has no prefix in addresses; the others do (/ar/about). Text direction follows the code.

/** @type {{ code: string, label: string }[]} */
export const locales = [
  { code: 'en', label: 'English' }
];

export const defaultLocale = 'en';

export const localeCodes = locales.map((l) => l.code);
