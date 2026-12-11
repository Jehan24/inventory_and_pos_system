const peso = new Intl.NumberFormat('en-PH', { style: 'currency', currency: 'PHP' });

/** Money arrives from the API as strings like "25.00". */
export function formatPeso(value: string | number | null | undefined): string {
  if (value === null || value === undefined || value === '') return '—';
  return peso.format(Number(value));
}
