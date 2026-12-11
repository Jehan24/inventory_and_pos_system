/** Prisma unique-constraint violation (P2002). Duck-typed so it works with any client version. */
export function isUniqueViolation(e: unknown): e is { code: 'P2002'; meta?: { target?: unknown } } {
  return typeof e === 'object' && e !== null && (e as { code?: string }).code === 'P2002';
}

/** Which unique index was hit, as a lowercase string (MySQL gives e.g. "products_barcode_key"). */
export function uniqueTarget(e: { meta?: { target?: unknown } }): string {
  const t = e.meta?.target;
  return (Array.isArray(t) ? t.join(',') : String(t ?? '')).toLowerCase();
}
