// Single source of truth for how prices render — in pages and in email alike.
// Whole euros only: the tablón deals in round numbers, and decimals are just
// noise for someone reading on a phone at arm's length.
const eurFormatter = new Intl.NumberFormat('es-ES', {
  style: 'currency',
  currency: 'EUR',
  maximumFractionDigits: 0,
});

export function formatPriceEur(cents: number): string {
  return eurFormatter.format(cents / 100);
}
