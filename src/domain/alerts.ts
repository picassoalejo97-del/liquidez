/**
 * Avisos: lo que vence en los próximos días, lo que ya venció sin marcar, el cobro
 * de hoy y los resúmenes de tarjeta que cerraron y conviene importar.
 * Funciones puras.
 */
import { cardBill, cardsOf, findStatement, paymentPeriodFor } from './cards';
import { addMonths } from './period';
import { monthItems, type DatedItem } from './today';
import type { AppData, Currency, Period, Projection } from './types';

export type AlertKind = 'overdue' | 'due' | 'income' | 'cardClosed';

export interface Alert {
  id: string;
  kind: AlertKind;
  title: string;
  detail: string;
  /** Concepto de la proyección (para marcarlo pagado/cobrado). */
  item?: DatedItem;
  /** Tarjeta cuyo resumen hay que importar. */
  cardId?: string;
  /** Días hasta el vencimiento (negativo: ya venció). */
  inDays?: number;
}

/** Días que se avisa antes de un vencimiento. */
export const DUE_SOON_DAYS = 3;

function daysBetween(fromPeriod: Period, fromDay: number, toPeriod: Period, toDay: number): number {
  const [fy, fm] = fromPeriod.split('-').map(Number);
  const [ty, tm] = toPeriod.split('-').map(Number);
  const a = Date.UTC(fy, fm - 1, fromDay);
  const b = Date.UTC(ty, tm - 1, toDay);
  return Math.round((b - a) / 86_400_000);
}

const whenText = (n: number, day: number) =>
  n === 0 ? 'Vence hoy' : n === 1 ? 'Vence mañana' : n < 0 ? `Venció el ${day}` : `Vence en ${n} días (el ${day})`;

/**
 * @param near proyección del mes en curso y el siguiente.
 * @param todayDay día de hoy.
 */
export function buildAlerts(data: AppData, near: Projection, todayDay: number, cur: Currency, money: (c: number) => string): Alert[] {
  const today = near.todayPeriod;
  const out: Alert[] = [];
  for (const m of near.months) {
    for (const i of monthItems(m, 'out', cur)) {
      if (i.line.paid || i.day === undefined) continue;
      const n = daysBetween(today, todayDay, m.period, i.day);
      if (n < 0 && m.period !== today) continue;
      if (n > DUE_SOON_DAYS) continue;
      out.push({
        id: `${n < 0 ? 'overdue' : 'due'}:${m.period}:${i.key}:${i.line.currency}`,
        kind: n < 0 ? 'overdue' : 'due', item: i, inDays: n,
        title: `${i.line.name} · ${money(i.amountCents)}`,
        detail: n < 0 ? `${whenText(n, i.day)}. ¿Ya lo pagaste?` : whenText(n, i.day),
      });
    }
    for (const i of monthItems(m, 'in', cur)) {
      if (i.line.paid || i.day === undefined || m.period !== today || i.day !== todayDay) continue;
      out.push({ id: `income:${m.period}:${i.key}`, kind: 'income', item: i, inDays: 0, title: `Hoy cobrás ${i.line.name}`, detail: money(i.amountCents) });
    }
  }
  // Resúmenes cerrados sin importar: desde el cierre hasta el vencimiento.
  for (const card of cardsOf(data)) {
    for (const closing of [addMonths(today, -1), today]) {
      if (closing === today && todayDay <= card.closingDay) continue;
      const pay = paymentPeriodFor(card, closing, card.closingDay);
      const untilDue = daysBetween(today, todayDay, pay, card.dueDay);
      if (untilDue < 0) continue;
      if (findStatement(data, card.id, pay)) continue;
      if ((data.paidItems?.[pay] ?? []).includes(`card:${card.id}`)) continue;
      const bill = cardBill(data, card, pay, today);
      out.push({
        id: `cardClosed:${card.id}:${pay}`, kind: 'cardClosed', cardId: card.id, inDays: untilDue,
        title: `Cerró el resumen de ${card.name}`,
        detail: `Importalo para tener el total real (vence el ${card.dueDay}).${bill.totals.ARS || bill.totals.USD ? ' Hasta entonces se usa lo estimado.' : ''}`,
      });
    }
  }
  const order: Record<AlertKind, number> = { overdue: 0, income: 1, due: 2, cardClosed: 3 };
  return out.sort((a, b) => order[a.kind] - order[b.kind] || (a.inDays ?? 0) - (b.inDays ?? 0));
}
