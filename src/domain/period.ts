import type { Period } from './types';

const MONTHS_SHORT = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'];
const MONTHS_LONG = [
  'enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio',
  'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre',
];

export function makePeriod(year: number, month1: number): Period {
  return `${year}-${String(month1).padStart(2, '0')}`;
}

export function parsePeriod(p: Period): { year: number; month: number } {
  const [y, m] = p.split('-').map(Number);
  return { year: y, month: m };
}

export function isPeriod(p: unknown): p is Period {
  return typeof p === 'string' && /^\d{4}-(0[1-9]|1[0-2])$/.test(p);
}

export function periodFromDate(d: Date): Period {
  return makePeriod(d.getFullYear(), d.getMonth() + 1);
}

export function currentPeriod(): Period {
  return periodFromDate(new Date());
}

export function addMonths(p: Period, n: number): Period {
  const { year, month } = parsePeriod(p);
  const idx = year * 12 + (month - 1) + n;
  return makePeriod(Math.floor(idx / 12), (idx % 12) + 1);
}

/** Cantidad de meses de a hasta b (b - a). */
export function diffMonths(a: Period, b: Period): number {
  const pa = parsePeriod(a);
  const pb = parsePeriod(b);
  return (pb.year - pa.year) * 12 + (pb.month - pa.month);
}

export function comparePeriods(a: Period, b: Period): number {
  return a < b ? -1 : a > b ? 1 : 0;
}

export function periodRange(start: Period, count: number): Period[] {
  return Array.from({ length: count }, (_, i) => addMonths(start, i));
}

export function formatPeriodShort(p: Period): string {
  const { year, month } = parsePeriod(p);
  return `${MONTHS_SHORT[month - 1]} ${String(year).slice(2)}`;
}

export function formatPeriodLong(p: Period): string {
  const { year, month } = parsePeriod(p);
  return `${MONTHS_LONG[month - 1]} ${year}`;
}

export function capitalize(s: string): string {
  return s.charAt(0).toUpperCase() + s.slice(1);
}

export function monthInitial(p: Period): string {
  return MONTHS_SHORT[parsePeriod(p).month - 1];
}
