/**
 * "¿Me lo puedo permitir?": suma una compra o gasto hipotético a los datos y
 * compara la proyección antes y después, sin guardar nada. Funciones puras.
 */
import { monthMargin } from './margin';
import { addMonths, comparePeriods } from './period';
import { normalizeRange, projectRange, type PeriodRangeSel } from './projection';
import type { AppData, CardInstallment, Cents, Currency, FixedExpense, Period, Projection } from './types';

export type HypoKind = 'cuotas' | 'unico' | 'mensual';

export interface Hypothetical {
  kind: HypoKind;
  name: string;
  currency: Currency;
  /** Cuotas: precio total. Único: importe. Mensual: importe por mes. */
  amountCents: Cents;
  /** Cuotas: cantidad de cuotas. Mensual: cantidad de meses (0 = sin fin). */
  count: number;
  /** Cuotas: mes de la primera cuota. Único: mes en que se paga. Mensual: primer mes. */
  firstPeriod: Period;
  /** Cuotas: tarjeta (se suma a su resumen). */
  cardId?: string;
}

export const SIM_ID = 'simulacion';

/** Cuánto se paga en cada mes. */
export function monthlyAmount(h: Hypothetical): Cents {
  return h.kind === 'cuotas' ? Math.round(h.amountCents / Math.max(1, h.count)) : h.amountCents;
}

/** Último mes con pago (undefined si es un gasto mensual sin fin). */
export function lastPaymentPeriod(h: Hypothetical): Period | undefined {
  if (h.kind === 'unico') return h.firstPeriod;
  if (h.kind === 'mensual' && h.count <= 0) return undefined;
  return addMonths(h.firstPeriod, Math.max(1, h.count) - 1);
}

/** El concepto real que se agregaría (cuota o gasto fijo), listo para guardar. */
export function toItem(h: Hypothetical, id: string): { collection: 'installments'; item: CardInstallment } | { collection: 'fixedExpenses'; item: FixedExpense } {
  if (h.kind === 'cuotas') {
    return {
      collection: 'installments',
      item: {
        id, description: h.name, installmentCents: monthlyAmount(h), currency: h.currency,
        totalInstallments: Math.max(1, h.count), paidInstallments: 0, nextPeriod: h.firstPeriod, cardId: h.cardId,
      },
    };
  }
  return {
    collection: 'fixedExpenses',
    item: {
      id, name: h.name, category: 'Otros', amountCents: h.amountCents, currency: h.currency, frequency: 'monthly',
      startPeriod: h.firstPeriod, endPeriod: lastPaymentPeriod(h), update: { type: 'fixed' }, amountChanges: [], overrides: {},
    },
  };
}

export function withHypothetical(data: AppData, h: Hypothetical): AppData {
  const x = toItem(h, SIM_ID);
  return x.collection === 'installments'
    ? { ...data, installments: [...data.installments, x.item] }
    : { ...data, fixedExpenses: [...data.fixedExpenses, x.item] };
}

export interface SimRow {
  period: Period;
  before: Cents;
  after: Cents;
  balanceBefore: Cents | null;
  balanceAfter: Cents | null;
  /** Margen de seguridad del mes (lo mínimo que se quiere que quede libre). */
  margin: Cents;
}

export interface SimResult {
  before: Projection;
  after: Projection;
  /** Meses con pagos de la compra (o todos, si es mensual sin fin). */
  rows: SimRow[];
  /** Meses que quedan en negativo con la compra. */
  negative: Period[];
  /** De esos, los que ya eran negativos antes. */
  alreadyNegative: Period[];
  /** Meses que quedan en positivo pero por debajo del margen de seguridad. */
  short: Period[];
  /** Peor mes después de sumar la compra. */
  worst: SimRow | null;
  /** Saldo acumulado más bajo después (si hay saldos cargados). */
  lowestBalance: { period: Period; cents: Cents } | null;
  /**
   * 'ok': todos los meses conservan el margen de seguridad · 'tight': ninguno queda en
   * negativo, pero alguno queda por debajo del margen · 'no': algún mes queda en negativo.
   */
  verdict: 'ok' | 'tight' | 'no';
}

/**
 * Compara la proyección con y sin la compra, desde el primer mes de pago (o el
 * rango elegido) hasta el último pago (como mínimo, el rango elegido).
 */
export function simulate(
  data: AppData, h: Hypothetical, range: PeriodRangeSel, todayPeriod: Period, todayDay: number | undefined, currency: Currency,
): SimResult {
  const last = lastPaymentPeriod(h);
  const from = comparePeriods(h.firstPeriod, range.from) < 0 ? h.firstPeriod : range.from;
  const to = last && comparePeriods(last, range.to) > 0 ? last : range.to;
  const r = normalizeRange({ from, to });
  const before = projectRange(data, r, todayPeriod, todayDay);
  const after = projectRange(withHypothetical(data, h), r, todayPeriod, todayDay);
  const rows: SimRow[] = after.months.map((m, i) => ({
    period: m.period,
    before: before.months[i].totals[currency].result,
    after: m.totals[currency].result,
    balanceBefore: before.months[i].totals[currency].balance,
    balanceAfter: m.totals[currency].balance,
    margin: monthMargin(data.settings, m, currency),
  })).filter((x) => x.before !== x.after);
  const negative = rows.filter((x) => x.after < 0).map((x) => x.period);
  const alreadyNegative = rows.filter((x) => x.before < 0).map((x) => x.period);
  const short = rows.filter((x) => x.after >= 0 && x.after < x.margin).map((x) => x.period);
  const worst = rows.length ? rows.reduce((a, b) => (b.after < a.after ? b : a)) : null;
  let lowestBalance: SimResult['lowestBalance'] = null;
  for (const m of after.months) {
    const b = m.totals[currency].balance;
    if (b !== null && (!lowestBalance || b < lowestBalance.cents)) lowestBalance = { period: m.period, cents: b };
  }
  const verdict = negative.length ? 'no' : short.length ? 'tight' : 'ok';
  return { before, after, rows, negative, alreadyNegative, short, worst, lowestBalance, verdict };
}
