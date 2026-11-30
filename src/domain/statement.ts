/**
 * Lectura de resúmenes de tarjeta (texto ya extraído del PDF). Funciones puras.
 *
 * Detecta las compras en cuotas por su marca de cuota ("C.05/12", "CUOTA 05/12",
 * "CTA 5 DE 12" o "05/12" suelto) y toma el importe de la cuota al final de la
 * línea. Cada banco arma el resumen distinto: el resultado siempre se revisa
 * antes de guardar.
 */
import { addMonths, makePeriod } from './period';
import type { CardInstallment, Cents, Currency, Period } from './types';

/** Un fragmento de texto del PDF con su posición horizontal. */
export interface TextCell {
  x: number;
  str: string;
}

/** Una línea del PDF (fragmentos con la misma altura). */
export interface TextRow {
  y: number;
  cells: TextCell[];
}

export interface StatementItem {
  description: string;
  installment: number;
  total: number;
  amountCents: Cents;
  currency: Currency;
  /** Línea original, para mostrarla en la revisión. */
  raw: string;
}

export interface DueDate {
  period: Period;
  day: number;
}

export interface ParsedStatement {
  brand?: string;
  /** Vencimiento (actual) del resumen, si se encontró. */
  due?: DueDate;
  items: StatementItem[];
  /** Total a pagar del resumen (saldo actual), si se encontró. */
  totals?: { ars: Cents; usd: Cents };
}

const MONTHS: Record<string, number> = {
  ene: 1, feb: 2, mar: 3, abr: 4, may: 5, jun: 6, jul: 7, ago: 8, sep: 9, set: 9, oct: 10, nov: 11, dic: 12,
};

const AMOUNT_RE = /-?\$?\s?\d{1,3}(?:\.\d{3})*,\d{2}-?/g;
/** Marca explícita de cuota: C.05/12, CUOTA 05/12, CTA 5 DE 12, CUO 05/12. */
const EXPLICIT_RE = /\b(?:C|CUOTA|CTA|CUO|CUOT)\.?\s*(\d{1,2})\s*(?:\/|DE)\s*(\d{1,2})\b/i;
/** "9 de 12" (columna "Cuota" de algunos bancos). */
const DE_RE = /(?<![\d/.,])(\d{1,2})\s+de\s+(\d{1,2})(?![\d/.,])/gi;
/** "05/12" suelto (no parte de una fecha dd/mm/aa). */
const BARE_RE = /(?<![\d/.,-])(\d{1,2})\/(\d{1,2})(?![\d/.,])/g;
/** Líneas que no son compras. Palabras completas: "Merpago*tienda" no es "pago". */
const SKIP_RE = /\b(?:SALDO|TOTAL|SU PAGO|PAGO EN|PAGOS|IMPUESTOS?|I\.?V\.?A|INTERES(?:ES)?|PERCEP\w*|SELLOS|DB\.?\s?RG|CR\.?\s?RG|COMISI\w*|L[IÍ]MITE|CIERRE|VENCIMIENTO|M[IÍ]NIMO|TASA|T\.?N\.?A|T\.?E\.?M|C\.?F\.?T\w*)\b/i;
const DATE_PREFIX_RE = /^\s*(?:\d{1,2}[./-]\d{1,2}[./-]\d{2,4}|\d{1,2}[./ -](?:ene|feb|mar|abr|may|jun|jul|ago|sep|set|oct|nov|dic)[a-z]*\.?[./ -]?\d{0,4}|\d{1,2}[./]\d{1,2})\s*/i;

export function parseAmount(s: string): number | null {
  const neg = s.includes('-');
  const digits = s.replace(/[^\d,]/g, '');
  if (!/^\d+,\d{2}$/.test(digits)) return null;
  const [int, frac] = digits.split(',');
  const cents = Number(int) * 100 + Number(frac);
  return neg ? -cents : cents;
}

function rowText(row: TextRow): string {
  return [...row.cells].sort((a, b) => a.x - b.x).map((c) => c.str.trim()).filter(Boolean).join(' ').replace(/\s+/g, ' ');
}

/** Busca la marca de cuota en el texto. Devuelve número, total y posición. */
export function findInstallment(text: string): { n: number; total: number; index: number; length: number } | null {
  const ok = (n: number, total: number) => total >= 2 && total <= 60 && n >= 1 && n <= total;
  const m = EXPLICIT_RE.exec(text);
  if (m && ok(Number(m[1]), Number(m[2]))) return { n: Number(m[1]), total: Number(m[2]), index: m.index, length: m[0].length };
  // "9 de 12" después de la descripción.
  for (const d of text.matchAll(DE_RE)) {
    const n = Number(d[1]);
    const total = Number(d[2]);
    if ((d.index ?? 0) >= 6 && ok(n, total)) return { n, total, index: d.index ?? 0, length: d[0].length };
  }
  // "NN/NN" suelto: se descarta si está al principio de la línea (suele ser la fecha de la compra).
  let found: { n: number; total: number; index: number; length: number } | null = null;
  for (const b of text.matchAll(BARE_RE)) {
    if ((b.index ?? 0) < 6) continue;
    const n = Number(b[1]);
    const total = Number(b[2]);
    if (ok(n, total)) found = { n, total, index: b.index ?? 0, length: b[0].length };
  }
  return found;
}

function cleanDescription(s: string): string {
  return s
    .replace(DATE_PREFIX_RE, '')
    .replace(/\b\d{5,}\b/g, ' ') // comprobantes / cupones
    .replace(/[*#]/g, ' ')
    .replace(/\bK\b/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

/** "MERCADOLIBRE*SHOP" → "Mercadolibre Shop". */
export function prettyName(s: string): string {
  return s.toLowerCase().replace(/(^|[\s(/-])([a-záéíóúñ])/g, (_, a: string, b: string) => a + b.toUpperCase());
}

/**
 * Columnas de pesos y dólares de una fila de encabezado ("PESOS | DÓLARES",
 * "Monto en pesos | Monto en dólares"). Solo si la fila tiene las dos.
 */
function headerColumns(row: TextRow): { ars: number; usd: number } | null {
  let ars: number | undefined;
  let usd: number | undefined;
  for (const c of row.cells) {
    const s = c.str.trim().toUpperCase();
    if (s.length > 25) continue; // textos largos (condiciones legales) no son encabezados
    if (/^(?:(?:MONTO|IMPORTE)\s*(?:EN\s*)?)?(?:U\$S|USD|U\$D|D[OÓ]LARES)$/.test(s)) usd = c.x;
    if (/^(?:(?:MONTO|IMPORTE)\s*(?:EN\s*)?)?(?:\$|ARS|PESOS)$/.test(s)) ars = c.x;
  }
  return ars !== undefined && usd !== undefined ? { ars, usd } : null;
}

function parseDate(day: string, monthToken: string, yearToken: string): DueDate | undefined {
  const mt = monthToken.toLowerCase();
  const month = /^\d+$/.test(mt) ? Number(mt) : MONTHS[mt.slice(0, 3)];
  let year = Number(yearToken);
  if (year < 100) year += 2000;
  const d = Number(day);
  if (!month || month > 12 || year < 2000 || year > 2100 || d < 1 || d > 31) return undefined;
  return { period: makePeriod(year, month), day: d };
}

const DATE_RE = /^(\d{1,2})[./-](\d{1,2}|[A-Za-z]{3,})[./-](\d{2,4})$/;

/** Vencimiento escrito en una línea: "VENCIMIENTO ACTUAL 10/12/26", "Vto. 08-Ene-27". */
export function findDueInText(text: string): DueDate | undefined {
  const m = /(?:VENCIMIENTO|VTO\.?)(?:\s+ACTUAL)?[^0-9]{0,25}(\d{1,2})[./ -](\d{1,2}|[A-Za-z]{3,})[a-z]*[./ -](\d{2,4})/i.exec(text);
  return m ? parseDate(m[1], m[2], m[3]) : undefined;
}

/** Mantiene compatibilidad: solo el mes de vencimiento. */
export function findDuePeriod(text: string): Period | undefined {
  return findDueInText(text)?.period;
}

/**
 * Vencimiento en tabla: encabezados "Vencimiento" + "actual" (en la misma columna,
 * en la fila o en la de abajo) y la fecha debajo, en esa columna.
 */
export function findDueInTable(rows: TextRow[]): DueDate | undefined {
  for (let i = 0; i < rows.length; i++) {
    for (const head of rows[i].cells) {
      const h = head.str.trim();
      // "Fecha de vencimiento" (planillas): una sola fecha de vencimiento, la del resumen.
      const plain = /^fecha de vencimiento$/i.test(h);
      if (!plain && !/^vencimiento$/i.test(h) && !/^vencimiento actual$/i.test(h)) continue;
      const isActual = plain || /actual/i.test(h)
        || rows.slice(i, i + 2).some((r) => r.cells.some((c) => /^actual$/i.test(c.str.trim()) && Math.abs(c.x - head.x) < 30));
      if (!isActual) continue;
      for (const r of rows.slice(i + 1, i + 5)) {
        const cell = r.cells.filter((c) => DATE_RE.test(c.str.trim())).sort((a, b) => Math.abs(a.x - head.x) - Math.abs(b.x - head.x))[0];
        if (cell && Math.abs(cell.x - head.x) < 45) {
          const m = DATE_RE.exec(cell.str.trim())!;
          return parseDate(m[1], m[2], m[3]);
        }
      }
    }
  }
  return undefined;
}

export function findBrand(text: string): string | undefined {
  const m = /\b(VISA|MASTERCARD|MASTER CARD|AMERICAN EXPRESS|AMEX|CABAL|NARANJA)\b/i.exec(text);
  if (!m) return undefined;
  const b = m[1].toUpperCase();
  return b === 'MASTER CARD' ? 'Mastercard' : b === 'AMEX' ? 'American Express' : prettyName(b);
}

const TOTAL_RE = /\b(?:SALDO ACTUAL|TOTAL A PAGAR|SALDO A PAGAR|SALDO TOTAL)\b/i;

/**
 * Total del resumen: la fila "Saldo actual" / "Total a pagar" con sus importes. Un
 * importe precedido por U$S es en dólares; si no, el primero es en pesos y el segundo
 * en dólares (o según las columnas de moneda, si las hay).
 */
export function findStatementTotals(rows: TextRow[]): { ars: Cents; usd: Cents } | undefined {
  let cols: { ars: number; usd: number } | null = null;
  for (let i = 0; i < rows.length; i++) {
    const row = rows[i];
    cols = headerColumns(row) ?? cols;
    const text = rowText(row);
    const m = TOTAL_RE.exec(text);
    if (!m) continue;
    // Importes en la fila (o, si es un encabezado de tabla, en la de abajo).
    let source = row;
    let after = text.slice(m.index + m[0].length);
    if (!new RegExp(AMOUNT_RE.source).test(after) && rows[i + 1]) {
      source = rows[i + 1];
      after = rowText(source);
    }
    const found = [...after.matchAll(new RegExp(AMOUNT_RE.source, 'g'))];
    if (found.length === 0) continue;
    const out = { ars: 0, usd: 0 };
    let assigned = 0;
    for (const f of found) {
      const v = parseAmount(f[0]);
      if (v === null) continue;
      const before = after.slice(0, f.index).trimEnd();
      const pesoSign = f[0].includes('$') || /\$$/.test(before);
      let usd = /(?:U\$S|USD|U\$D)$/i.test(before);
      if (!usd && !pesoSign && cols) {
        const cell = source.cells.find((x) => x.str.includes(f[0].replace(/^-|-$/g, '').replace('$', '').trim()));
        if (cell) usd = Math.abs(cell.x - cols.usd) < Math.abs(cell.x - cols.ars);
      } else if (!usd && !pesoSign) {
        usd = assigned === 1;
      }
      if (usd) out.usd = v; else out.ars = v;
      assigned++;
      if (assigned === 2) break;
    }
    return out;
  }
  return undefined;
}

export function parseStatement(rows: TextRow[]): ParsedStatement {
  const all = rows.map(rowText).join('\n');
  // Columnas de moneda del encabezado más cercano arriba de cada línea.
  let cols: { ars: number; usd: number } | null = null;
  const items: StatementItem[] = [];
  for (const row of rows) {
    cols = headerColumns(row) ?? cols;
    const text = rowText(row);
    const inst = findInstallment(text);
    if (!inst) continue;
    const after = text.slice(inst.index + inst.length);
    const amounts = [...after.matchAll(AMOUNT_RE)];
    if (amounts.length === 0) continue;
    const amountStr = amounts[amounts.length - 1][0];
    const amountCents = parseAmount(amountStr);
    if (amountCents === null || amountCents <= 0) continue;
    const description = cleanDescription(text.slice(0, inst.index));
    if (!description || SKIP_RE.test(description)) continue;

    // Moneda: por la columna en que está el importe; si no hay columnas, por la línea.
    let currency: Currency = /\b(?:U\$S|USD|U\$D)\b/i.test(text) ? 'USD' : 'ARS';
    if (cols) {
      const c = cols;
      const cell = [...row.cells].reverse().find((x) => x.str.includes(amountStr.replace(/^-|-$/g, '').replace('$', '').trim()));
      if (cell) currency = Math.abs(cell.x - c.usd) < Math.abs(cell.x - c.ars) ? 'USD' : 'ARS';
    }
    items.push({ description: prettyName(description), installment: inst.n, total: inst.total, amountCents, currency, raw: text });
  }
  return { brand: findBrand(all), due: findDueInTable(rows) ?? findDueInText(all), items, totals: findStatementTotals(rows) };
}

export interface ImportCandidate extends StatementItem {
  /** Ya existe una compra parecida cargada. */
  duplicateOf?: string;
}

function norm(s: string): string {
  return s.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9]/g, '');
}

/** Marca como posibles duplicados las compras que ya están cargadas. */
export function markDuplicates(items: StatementItem[], existing: CardInstallment[]): ImportCandidate[] {
  return items.map((it) => {
    const dup = existing.find((e) => norm(e.description) === norm(it.description) && e.totalInstallments === it.total
      && e.installmentCents === it.amountCents && e.currency === it.currency);
    return dup ? { ...it, duplicateOf: dup.id } : it;
  });
}

/**
 * Convierte una línea del resumen en una compra en cuotas. La cuota que figura en
 * el resumen se paga en el mes de vencimiento:
 * - si el resumen todavía no se pagó, esa cuota es la próxima (vence ese mes);
 * - si ya se pagó, esa cuota cuenta como pagada y la próxima va al mes siguiente.
 * Devuelve null si con eso no queda ninguna cuota por pagar.
 */
export function toInstallment(
  it: StatementItem, duePeriod: Period, card: string | undefined, id: string, alreadyPaid = false, dueDay?: number,
): CardInstallment | null {
  const paid = alreadyPaid ? it.installment : it.installment - 1;
  if (paid >= it.total) return null;
  return {
    id,
    description: it.description,
    installmentCents: it.amountCents,
    currency: it.currency,
    totalInstallments: it.total,
    paidInstallments: paid,
    nextPeriod: alreadyPaid ? addMonths(duePeriod, 1) : duePeriod,
    card: card?.trim() || undefined,
    dueDay,
  };
}

/** Si el resumen no dice el vencimiento, se propone el mes que viene. */
export function defaultDuePeriod(parsed: ParsedStatement, todayPeriod: Period): Period {
  return parsed.due?.period ?? addMonths(todayPeriod, 1);
}

/** ¿El vencimiento del resumen ya pasó? (Entonces se asume pagado.) */
export function dueAlreadyPassed(due: DueDate | undefined, today: Date): boolean {
  if (!due) return false;
  const [y, m] = due.period.split('-').map(Number);
  const dueDate = new Date(y, m - 1, due.day, 23, 59);
  return dueDate.getTime() < today.getTime();
}
