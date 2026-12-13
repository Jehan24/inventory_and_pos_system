/** The store runs in the Philippines: day boundaries and numbering years use Asia/Manila (UTC+8, no DST). */
const TZ = 'Asia/Manila';

/** "YYYY-MM-DD" for the given instant in Manila time. */
export function manilaDateString(d: Date = new Date()): string {
  return new Intl.DateTimeFormat('en-CA', { timeZone: TZ, year: 'numeric', month: '2-digit', day: '2-digit' }).format(d);
}

export const manilaYear = (d: Date = new Date()): number => Number(manilaDateString(d).slice(0, 4));

export function isValidDateString(s: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(s)) return false;
  const d = new Date(`${s}T00:00:00Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === s;
}

/** Start of that Manila day as a UTC instant. */
export const manilaDayStart = (s: string): Date => new Date(`${s}T00:00:00+08:00`);
/** Start of the NEXT Manila day (use as an exclusive upper bound). */
export const manilaDayEndExclusive = (s: string): Date => new Date(manilaDayStart(s).getTime() + 86_400_000);
/** For @db.Date columns. */
export const dateOnly = (s: string): Date => new Date(`${s}T00:00:00.000Z`);
