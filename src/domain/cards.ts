/**
 * Tarjetas de crédito: a qué resumen (mes de pago) entra cada consumo y cada
 * suscripción, cuánto suma cada resumen y cómo se concilia un resumen importado.
 * Funciones puras.
 */
import { CARD_FX_DEFAULT, inflationFactor, percentFactor, type FactorResult } from './assumptions';
import { effectiveInflationPct } from './inflation';
import { applyFactor } from './money';
import { addMonths, comparePeriods, diffMonths, makePeriod } from './period';
import type {
  AppData, CardCharge, CardInstallment, CardStatement, CardSubscription, Cents, CreditCard, Currency, FxChoice, Period,
} from './types';
import { toInstallment, type StatementItem } from './statement';

export const cardsOf = (d: AppData): CreditCard[] => d.cards ?? [];

/** Cotización con la que se paga en pesos la parte en dólares de esta tarjeta. */
export function cardUsdFx(card: CreditCard): FxChoice {
  return card.usdFx ?? CARD_FX_DEFAULT;
}

/**
 * Mes en que se paga un consumo hecho el día `day` del mes `period`: entra en el
 * resumen que cierra ese mes (o el siguiente, si fue después del cierre) y se paga
 * al vencimiento, que normalmente es el mes siguiente al cierre.
 */
export function paymentPeriodFor(card: CreditCard, period: Period, day: number): Period {
  const closing = day <= card.closingDay ? period : addMonths(period, 1);
  return card.dueDay <= card.closingDay ? addMonths(closing, 1) : closing;
}

export function chargePaymentPeriod(card: CreditCard, charge: CardCharge): Period {
  const [y, m, d] = charge.date.split('-').map(Number);
  return paymentPeriodFor(card, makePeriod(y, m), d);
}

/** ¿La suscripción se cobra en el mes `m`? */
function subscriptionChargesIn(sub: CardSubscription, m: Period): boolean {
  if (comparePeriods(m, sub.startPeriod) < 0) return false;
  if (sub.endPeriod && comparePeriods(m, sub.endPeriod) > 0) return false;
  return sub.frequency === 'monthly' || diffMonths(sub.startPeriod, m) % 12 === 0;
}

/** Meses de cobro de una suscripción que se pagan en el mes `p` (se buscan en los 2 meses previos). */
export function subscriptionChargesPaidIn(card: CreditCard, sub: CardSubscription, p: Period): Period[] {
  const out: Period[] = [];
  for (let k = 2; k >= 0; k--) {
    const m = addMonths(p, -k);
    if (subscriptionChargesIn(sub, m) && paymentPeriodFor(card, m, sub.chargeDay) === p) out.push(m);
  }
  return out;
}

/**
 * Importe de un cobro de la suscripción en el mes `m`, con su evolución de precio
 * (solo en pesos: importe fijo, ajuste % manual o inflación estimada).
 */
export function subscriptionAmount(d: AppData, sub: CardSubscription, m: Period): { cents: Cents; estimated: boolean } {
  const rule = sub.currency === 'ARS' ? sub.update : undefined;
  let f: FactorResult = { factor: 1, estimated: false, notes: [] };
  if (rule?.type === 'percent') f = percentFactor(rule, sub.startPeriod, m);
  else if (rule?.type === 'inflation') f = inflationFactor(effectiveInflationPct(d.settings), sub.startPeriod, m);
  return { cents: applyFactor(sub.amountCents, f.factor), estimated: f.estimated };
}

/** Cuota de una compra que se paga en `p` (con la misma lógica que las cuotas sueltas). */
export function installmentPaidIn(ins: CardInstallment, p: Period, todayPeriod: Period): { number: number; past: boolean } | null {
  const remaining = ins.totalInstallments - ins.paidInstallments;
  const k = diffMonths(ins.nextPeriod, p);
  if (k < -ins.paidInstallments || k >= remaining) return null;
  if (k < 0 && comparePeriods(p, todayPeriod) >= 0) return null; // ya pagada: está en los saldos
  return { number: ins.paidInstallments + k + 1, past: k < 0 };
}

export interface CardBillPart {
  kind: 'installment' | 'charge' | 'subscription';
  id: string;
  name: string;
  amountCents: Cents;
  currency: Currency;
  detail: string;
  /** Incluye una evolución de precio estimada. */
  estimated?: boolean;
}

export interface CardBill {
  period: Period;
  /** Resumen importado de ese mes (si lo hay, manda). */
  statement?: CardStatement;
  totals: Record<Currency, Cents>;
  /** Lo proyectado con lo cargado a mano (vacío si hay resumen importado). */
  parts: CardBillPart[];
}

export function findStatement(d: AppData, cardId: string, p: Period): CardStatement | undefined {
  return (d.cardStatements ?? []).find((s) => s.cardId === cardId && s.period === p);
}

/**
 * Resumen de una tarjeta para el mes de pago `p`. Si se importó el resumen de ese
 * mes, su total es la única fuente de verdad; si no, se suma lo cargado a mano:
 * cuotas, consumos en un pago y suscripciones.
 */
export function cardBill(d: AppData, card: CreditCard, p: Period, todayPeriod: Period): CardBill {
  const statement = findStatement(d, card.id, p);
  if (statement) {
    return { period: p, statement, totals: { ARS: statement.totalArsCents, USD: statement.totalUsdCents }, parts: [] };
  }
  const parts: CardBillPart[] = [];
  for (const ins of d.installments) {
    if (ins.cardId !== card.id) continue;
    const r = installmentPaidIn(ins, p, todayPeriod);
    if (r) parts.push({ kind: 'installment', id: ins.id, name: ins.description, amountCents: ins.installmentCents, currency: ins.currency, detail: `Cuota ${r.number} de ${ins.totalInstallments}` });
  }
  for (const c of d.cardCharges ?? []) {
    if (c.cardId === card.id && chargePaymentPeriod(card, c) === p) {
      parts.push({ kind: 'charge', id: c.id, name: c.description, amountCents: c.amountCents, currency: c.currency, detail: `Consumo del ${c.date.split('-').reverse().join('/')}` });
    }
  }
  for (const sub of d.cardSubscriptions ?? []) {
    if (sub.cardId !== card.id) continue;
    const months = subscriptionChargesPaidIn(card, sub, p);
    if (months.length === 0) continue;
    const amounts = months.map((m) => subscriptionAmount(d, sub, m));
    const estimated = amounts.some((a) => a.estimated);
    parts.push({
      kind: 'subscription', id: sub.id, name: sub.name, currency: sub.currency, estimated,
      amountCents: amounts.reduce((acc, a) => acc + a.cents, 0),
      detail: `${sub.frequency === 'annual' ? 'Suscripción anual' : 'Suscripción mensual'}${estimated ? ' (precio estimado)' : ''}`,
    });
  }
  const totals: Record<Currency, Cents> = { ARS: 0, USD: 0 };
  for (const x of parts) totals[x.currency] += x.amountCents;
  return { period: p, totals, parts };
}

/* ---------- Conciliación de un resumen importado ---------- */

function norm(s: string): string {
  return s.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9]/g, '');
}

export interface Reconciliation {
  /** Cuotas de la tarjeta después de importar. */
  next: CardInstallment[];
  updated: { before: CardInstallment; after: CardInstallment }[];
  created: CardInstallment[];
  /** Cuotas que ya no están (terminadas o cargadas a mano y reemplazadas por el resumen). */
  removed: CardInstallment[];
}

/**
 * El resumen es la única fuente de verdad de las cuotas de la tarjeta: cada compra
 * en cuotas del resumen actualiza la que tenga el mismo nombre y total de cuotas
 * (desde la primera importación, los nombres son los del resumen) o se agrega como
 * nueva. Las cuotas de la tarjeta que el resumen no trae se quitan.
 */
export function reconcileInstallments(
  existing: CardInstallment[], items: StatementItem[], cardId: string, duePeriod: Period,
  alreadyPaid: boolean, dueDay: number | undefined, newId: () => string,
): Reconciliation {
  const mine = existing.filter((i) => i.cardId === cardId);
  const used = new Set<string>();
  const next: CardInstallment[] = [];
  const updated: Reconciliation['updated'] = [];
  const created: CardInstallment[] = [];
  const removed: CardInstallment[] = [];
  for (const it of items) {
    const match = mine.find((e) => !used.has(e.id) && norm(e.description) === norm(it.description) && e.totalInstallments === it.total);
    const base = toInstallment(it, duePeriod, undefined, match?.id ?? newId(), alreadyPaid, dueDay);
    if (match) used.add(match.id);
    if (!base) { // con este resumen terminó de pagarse
      if (match) removed.push(match);
      continue;
    }
    const after: CardInstallment = { ...base, cardId, origin: 'statement', fx: match?.fx, card: undefined };
    next.push(after);
    if (match) updated.push({ before: match, after });
    else created.push(after);
  }
  for (const e of mine) if (!used.has(e.id)) removed.push(e);
  return { next, updated, created, removed };
}

/** Aplica un resumen importado: guarda su total y reemplaza las cuotas de la tarjeta. */
export function applyStatement(d: AppData, statement: CardStatement, rec: Reconciliation): AppData {
  const others = d.installments.filter((i) => i.cardId !== statement.cardId);
  const statements = (d.cardStatements ?? []).filter((s) => !(s.cardId === statement.cardId && s.period === statement.period));
  return { ...d, installments: [...others, ...rec.next], cardStatements: [...statements, statement] };
}

/** Deshace un resumen importado: vuelven las cuotas de antes y se quita el resumen. */
export function undoStatement(d: AppData, statementId: string): AppData {
  const st = (d.cardStatements ?? []).find((s) => s.id === statementId);
  if (!st) return d;
  const others = d.installments.filter((i) => i.cardId !== st.cardId);
  return {
    ...d,
    installments: [...others, ...st.undoInstallments],
    cardStatements: (d.cardStatements ?? []).filter((s) => s.id !== statementId),
  };
}

/** Resúmenes con algo para pagar desde `from` (incluido), hasta `count` meses. */
export function upcomingBills(d: AppData, card: CreditCard, from: Period, count = 3): CardBill[] {
  const out: CardBill[] = [];
  for (let k = 0; k < count; k++) {
    const p = addMonths(from, k);
    if ((d.paidItems?.[p] ?? []).includes(`card:${card.id}`)) continue; // ya pagado
    const b = cardBill(d, card, p, from);
    if (b.totals.ARS !== 0 || b.totals.USD !== 0) out.push(b);
  }
  return out;
}

/** Día de cierre sugerido a partir del vencimiento (unos 10 días antes). */
export function guessClosingDay(dueDay: number): number {
  const c = dueDay - 10;
  return c >= 1 ? c : c + 28;
}
