/**
 * "Este mes" y lo que viene: cuánto te queda hasta el próximo cobro y los
 * próximos pagos. Funciones puras sobre la proyección del mes en curso y el
 * siguiente.
 */
import { lineKey } from './projection';
import type { Cents, Currency, MonthProjection, Period, Projection, ProjectionLine } from './types';

export interface DatedItem {
  key: string;
  line: ProjectionLine;
  period: Period;
  day?: number;
  /** Importe en la moneda de visualización. */
  amountCents: Cents;
}

const toItem = (m: MonthProjection, l: ProjectionLine, cur: Currency): DatedItem => ({
  key: lineKey(l), line: l, period: m.period, day: l.day, amountCents: l.amounts[cur],
});

const byDate = (a: DatedItem, b: DatedItem) =>
  a.period.localeCompare(b.period) || (a.day ?? 32) - (b.day ?? 32);

/** Conceptos de un mes (gastos o ingresos), con su estado de pagado. */
export function monthItems(m: MonthProjection, direction: 'in' | 'out', cur: Currency): DatedItem[] {
  return m.lines.filter((l) => l.direction === direction).map((l) => toItem(m, l, cur)).sort(byDate);
}

export interface NextIncome {
  period: Period;
  day?: number;
  names: string[];
  amountCents: Cents;
}

/**
 * Próximo cobro: el primer ingreso pendiente desde hoy (los ya cobrados este mes
 * no están en la proyección). Si hay varios el mismo día, se suman.
 */
export function nextIncome(months: MonthProjection[], todayPeriod: Period, todayDay: number, cur: Currency): NextIncome | null {
  const items = months
    .flatMap((m) => monthItems(m, 'in', cur))
    .filter((i) => !i.line.paid && (i.period > todayPeriod || (i.period === todayPeriod && (i.day === undefined || i.day >= todayDay))))
    .sort(byDate);
  const first = items[0];
  if (!first) return null;
  const same = items.filter((i) => i.period === first.period && i.day === first.day);
  return { period: first.period, day: first.day, names: same.map((i) => i.line.name), amountCents: same.reduce((s, i) => s + i.amountCents, 0) };
}

export interface UntilNextPay {
  next: NextIncome | null;
  /** Saldo de hoy (suma de saldos cargados); null si no hay saldos. */
  balance: Cents | null;
  /** Gastos que faltan pagar antes del próximo cobro. */
  pending: DatedItem[];
  pendingTotal: Cents;
  /** Saldo de hoy menos lo pendiente; null si no hay saldos. */
  available: Cents | null;
}

/**
 * Cuánto te queda hasta el próximo cobro: saldo de hoy menos los gastos de este
 * mes que todavía no marcaste como pagados, y los del mes siguiente que vencen
 * antes del cobro (si el cobro es el mes que viene y tienen día cargado).
 */
export function untilNextPay(near: Projection, todayDay: number, cur: Currency): UntilNextPay {
  const today = near.todayPeriod;
  const next = nextIncome(near.months, today, todayDay, cur);
  const pending: DatedItem[] = [];
  for (const m of near.months) {
    for (const i of monthItems(m, 'out', cur)) {
      if (i.line.paid) continue;
      if (m.period === today) pending.push(i);
      else if (next && m.period === next.period && next.period > today && i.day !== undefined && next.day !== undefined && i.day < next.day) {
        pending.push(i);
      }
    }
  }
  pending.sort(byDate);
  const pendingTotal = pending.reduce((s, i) => s + i.amountCents, 0);
  const balance = near.initialBalance ? near.initialBalance[cur] : null;
  return { next, balance, pending, pendingTotal, available: balance === null ? null : balance - pendingTotal };
}

/**
 * Próximos pagos grandes: los gastos pendientes de este mes y el siguiente con
 * mayor importe (los `limit` más grandes), ordenados por fecha.
 */
export function upcomingPayments(near: Projection, cur: Currency, limit = 5): DatedItem[] {
  const all = near.months.flatMap((m) => monthItems(m, 'out', cur)).filter((i) => !i.line.paid);
  return [...all].sort((a, b) => b.amountCents - a.amountCents).slice(0, limit).sort(byDate);
}

/** Días sin actualizar los saldos a partir de los que se avisa. */
export const STALE_BALANCE_DAYS = 15;

/**
 * Antigüedad de los saldos: días desde la actualización más vieja. null si no hay
 * saldos; Infinity si alguno nunca registró fecha (versiones anteriores).
 */
export function balancesAgeDays(balances: { updatedAt?: string }[], now: Date): number | null {
  if (balances.length === 0) return null;
  let oldest = Infinity;
  let anyMissing = false;
  for (const b of balances) {
    if (!b.updatedAt) { anyMissing = true; continue; }
    oldest = Math.min(oldest, new Date(b.updatedAt).getTime());
  }
  if (anyMissing) return Infinity;
  return Math.max(0, Math.floor((now.getTime() - oldest) / 86_400_000));
}

/**
 * Gastos de este mes que ya vencieron y no están marcados como pagados. Al
 * actualizar los saldos conviene marcarlos: si ya se pagaron, el saldo nuevo ya
 * los descontó y no hay que restarlos de nuevo.
 */
export function overdueUnpaid(near: Projection, todayDay: number, cur: Currency): DatedItem[] {
  const m = near.months.find((x) => x.period === near.todayPeriod);
  if (!m) return [];
  return monthItems(m, 'out', cur).filter((i) => !i.line.paid && i.day !== undefined && i.day < todayDay);
}
