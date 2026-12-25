// IKEA's country sites, as "country/language". English where IKEA offers it, because this site is in
// English; elsewhere product names come in the country's own language. Shared by the CMS config,
// the server and the planner.

/** @type {{ value: string, label: string }[]} */
export const markets = [
  { value: 'au/en', label: 'Australia' },
  { value: 'at/de', label: 'Austria (German)' },
  { value: 'be/fr', label: 'Belgium (French)' },
  { value: 'be/nl', label: 'Belgium (Dutch)' },
  { value: 'ca/en', label: 'Canada' },
  { value: 'cl/es', label: 'Chile (Spanish)' },
  { value: 'hr/hr', label: 'Croatia (Croatian)' },
  { value: 'cz/cs', label: 'Czechia (Czech)' },
  { value: 'dk/da', label: 'Denmark (Danish)' },
  { value: 'fi/en', label: 'Finland' },
  { value: 'fr/fr', label: 'France (French)' },
  { value: 'de/en', label: 'Germany' },
  { value: 'hu/hu', label: 'Hungary (Hungarian)' },
  { value: 'in/en', label: 'India' },
  { value: 'ie/en', label: 'Ireland' },
  { value: 'it/it', label: 'Italy (Italian)' },
  { value: 'jp/en', label: 'Japan' },
  { value: 'my/en', label: 'Malaysia' },
  { value: 'mx/es', label: 'Mexico (Spanish)' },
  { value: 'nl/en', label: 'Netherlands' },
  { value: 'nz/en', label: 'New Zealand' },
  { value: 'no/no', label: 'Norway (Norwegian)' },
  { value: 'ph/en', label: 'Philippines' },
  { value: 'pl/pl', label: 'Poland (Polish)' },
  { value: 'pt/en', label: 'Portugal' },
  { value: 'ro/ro', label: 'Romania (Romanian)' },
  { value: 'sa/en', label: 'Saudi Arabia' },
  { value: 'rs/sr', label: 'Serbia (Serbian)' },
  { value: 'sg/en', label: 'Singapore' },
  { value: 'sk/sk', label: 'Slovakia (Slovak)' },
  { value: 'si/sl', label: 'Slovenia (Slovenian)' },
  { value: 'kr/en', label: 'South Korea' },
  { value: 'es/en', label: 'Spain' },
  { value: 'se/en', label: 'Sweden' },
  { value: 'ch/en', label: 'Switzerland' },
  { value: 'th/en', label: 'Thailand' },
  { value: 'ae/en', label: 'United Arab Emirates' },
  { value: 'gb/en', label: 'United Kingdom' },
  { value: 'us/en', label: 'United States' }
];

export const defaultMarket = 'gb/en';

/** @param {unknown} value */
export const isMarket = (value) => markets.some((m) => m.value === value);
