/**
 * "¿Por qué cambia?": qué conceptos explican la diferencia del resultado de un mes
 * con el anterior (empieza o termina algo, sube o baja un importe, el aguinaldo…).
 * Funciones puras sobre la proyección.
 */
import { cardBill, cardsOf, type CardBillPart } from './cards';
import { lineKey } from './projection';
import type { AppData, Cents, Currency, MonthProjection, Period, ProjectionLine } from './types';

export interface ChangeReason {
  key: string;
  text: string;
  /** Efecto en el resultado del mes, en la moneda de visualización (+ mejora, − empeora). */
  deltaCents: Cents;
}

export interface MonthChanges {
  /** Diferencia del resultado contra el mes anterior. */
  deltaCents: Cents;
  /** Motivos, del de mayor impacto al menor. */
  reasons: ChangeReason[];
  /** Lo que no explican los motivos listados (cambios menores sumados). */
  restCents: Cents;
}

const lineId = (l: ProjectionLine) => `${lineKey(l)}:${l.currency}`;
const sign = (l: ProjectionLine) => (l.direction === 'in' ? 1 : -1);

function pct(from: number, to: number): string {
  const p = ((to - from) / Math.abs(from)) * 100;
  const r = Math.abs(p) >= 10 ? Math.round(p) : Math.round(p * 10) / 10;
  return `${String(Math.abs(r)).replace('.', ',')}%`;
}

function appearText(l: ProjectionLine): string {
  switch (l.itemType) {
    case 'aguinaldo': return 'Cobrás aguinaldo';
    case 'income': return `Cobrás ${l.name}`;
    case 'installment': return `Empieza la cuota de ${l.name}`;
    case 'debt': return `Empieza a pagarse ${l.name}`;
    case 'card': return `Hay resumen de ${l.name}`;
    default: return `Se paga ${l.name}`;
  }
}

function goneText(l: ProjectionLine): string {
  switch (l.itemType) {
    case 'aguinaldo': return 'Sin aguinaldo este mes';
    case 'income': return `No cobrás ${l.name}`;
    case 'installment': return `Terminás de pagar ${l.name}`;
    case 'debt': return `Terminás de pagar ${l.name}`;
    case 'card': return `Sin resumen de ${l.name}`;
    default: return `No se paga ${l.name}`;
  }
}

function partKey(p: CardBillPart) { return `${p.kind}:${p.id}:${p.currency}`; }

/** Qué cambió dentro del resumen de una tarjeta (para explicar su línea). */
function cardDetail(data: AppData, cardId: string, prevP: Period, curP: Period, today: Period): string[] {
  const card = cardsOf(data).find((c) => c.id === cardId);
  if (!card) return [];
  const a = cardBill(data, card, prevP, today);
  const b = cardBill(data, card, curP, today);
  if (b.statement) return ['resumen importado'];
  if (a.statement) return ['se estima con lo cargado'];
  const before = new Map(a.parts.map((p) => [partKey(p), p]));
  const after = new Map(b.parts.map((p) => [partKey(p), p]));
  const out: { text: string; weight: number }[] = [];
  for (const [k, p] of after) {
    const q = before.get(k);
    if (!q) {
      out.push({ text: p.kind === 'installment' ? `empieza ${p.name}` : p.kind === 'charge' ? `consumo ${p.name}` : `se cobra ${p.name}`, weight: p.amountCents });
    } else if (q.amountCents !== p.amountCents) {
      out.push({ text: `${p.name} ${p.amountCents > q.amountCents ? 'sube' : 'baja'} ${pct(q.amountCents, p.amountCents)}`, weight: Math.abs(p.amountCents - q.amountCents) });
    }
  }
  for (const [k, q] of before) {
    if (!after.has(k)) out.push({ text: q.kind === 'installment' ? `termina ${q.name}` : q.kind === 'charge' ? `sin el consumo ${q.name}` : `sin ${q.name}`, weight: q.amountCents });
  }
  return out.sort((x, y) => y.weight - x.weight).map((x) => x.text);
}

/**
 * Motivos del cambio de `cur` respecto de `prev` (el mes anterior).
 * @param maxReasons motivos a listar; el resto se suma en `restCents`.
 */
export function explainChanges(
  data: AppData, prev: MonthProjection, cur: MonthProjection, currency: Currency, todayPeriod: Period, maxReasons = 6,
): MonthChanges {
  const before = new Map(prev.lines.map((l) => [lineId(l), l]));
  const after = new Map(cur.lines.map((l) => [lineId(l), l]));
  // Ingresos que el mes anterior ya se habían cobrado (mes en curso): no son "nuevos".
  const collectedPrev = new Set(prev.collected.map((c) => c.itemId));
  const all: ChangeReason[] = [];

  for (const [id, l] of after) {
    const q = before.get(id);
    if (!q) {
      if (l.direction === 'in' && collectedPrev.has(l.itemId) && l.itemType === 'income') continue;
      all.push({ key: id, text: appearText(l), deltaCents: sign(l) * l.amounts[currency] });
      continue;
    }
    const d = l.amounts[currency] - q.amounts[currency];
    if (d === 0 || l.originalCents === q.originalCents) continue;
    let text: string;
    if (l.itemType === 'card') {
      const detail = cardDetail(data, l.itemId, prev.period, cur.period, todayPeriod).slice(0, 2);
      text = `${l.name}: ${detail.length ? detail.join(' y ') : `${d > 0 ? 'sube' : 'baja'} el resumen`}`;
    } else {
      text = `${l.name} ${l.originalCents > q.originalCents ? 'sube' : 'baja'} ${pct(q.originalCents, l.originalCents)}`;
    }
    all.push({ key: id, text, deltaCents: sign(l) * d });
  }
  for (const [id, q] of before) {
    if (after.has(id)) continue;
    // Ingreso cobrado el mes anterior que este mes también se cobra pero aún no se proyecta: no aplica.
    all.push({ key: id, text: goneText(q), deltaCents: -sign(q) * q.amounts[currency] });
  }

  all.sort((a, b) => Math.abs(b.deltaCents) - Math.abs(a.deltaCents));
  const reasons = all.filter((r) => r.deltaCents !== 0).slice(0, maxReasons);
  const deltaCents = cur.totals[currency].result - prev.totals[currency].result;
  const listed = reasons.reduce((s, r) => s + r.deltaCents, 0);
  return { deltaCents, reasons, restCents: deltaCents - listed };
}
