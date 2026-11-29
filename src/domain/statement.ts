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

export interface ParsedStatement {
  brand?: string;
  /** Mes de vencimiento del resumen, si se encontró. */
  duePeriod?: Period;
  items: StatementItem[];
}

const MONTHS: Record<string, number> = {
  ene: 1, feb: 2, mar: 3, abr: 4, may: 5, jun: 6, jul: 7, ago: 8, sep: 9, set: 9, oct: 10, nov: 11, dic: 12,
};

const AMOUNT_RE = /-?\$?\s?\d{1,3}(?:\.\d{3})*,\d{2}-?/g;
/** Marca explícita de cuota: C.05/12, CUOTA 05/12, CTA 5 DE 12, CUO 05/12. */
const EXPLICIT_RE = /\b(?:C|CUOTA|CTA|CUO|CUOT)\.?\s*(\d{1,2})\s*(?:\/|DE)\s*(\d{1,2})\b/i;
/** "05/12" suelto (no parte de una fecha dd/mm/aa). */
const BARE_RE = /(?<![\d/.,-])(\d{1,2})\/(\d{1,2})(?![\d/.,])/g;
const SKIP_RE = /SALDO|TOTAL|PAGO|IMPUESTO|I\.?V\.?A\b|INTERES|PERCEP|SELLOS|DB\.?\s?RG|COMISI|L[IÍ]MITE|CIERRE|VENCIMIENTO|M[IÍ]NIMO|TASA|T\.?N\.?A|T\.?E\.?M|C\.?F\.?T/i;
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

/** Posición horizontal de las columnas de pesos y dólares, si el resumen las tiene. */
function findCurrencyColumns(rows: TextRow[]): { ars?: number; usd?: number } {
  const cols: { ars?: number; usd?: number } = {};
  for (const r of rows) {
    for (const c of r.cells) {
      const s = c.str.trim().toUpperCase();
      if (cols.usd === undefined && /^(?:U\$S|USD|U\$D|D[OÓ]LARES)$/.test(s)) cols.usd = c.x;
      if (cols.ars === undefined && /^(?:\$|PESOS|ARS)$/.test(s)) cols.ars = c.x;
    }
  }
  return cols;
}

export function findDuePeriod(text: string): Period | undefined {
  const near = /(?:VENCIMIENTO|VTO\.?)(?:\s+ACTUAL)?[^0-9]{0,25}(\d{1,2})[./ -](\d{1,2}|[A-Za-z]{3,})[a-z]*[./ -](\d{2,4})/i.exec(text);
  if (!near) return undefined;
  const monthToken = near[2].toLowerCase();
  const month = /^\d+$/.test(monthToken) ? Number(monthToken) : MONTHS[monthToken.slice(0, 3)];
  let year = Number(near[3]);
  if (year < 100) year += 2000;
  if (!month || month > 12 || year < 2000 || year > 2100) return undefined;
  return makePeriod(year, month);
}

export function findBrand(text: string): string | undefined {
  const m = /\b(VISA|MASTERCARD|MASTER CARD|AMERICAN EXPRESS|AMEX|CABAL|NARANJA)\b/i.exec(text);
  if (!m) return undefined;
  const b = m[1].toUpperCase();
  return b === 'MASTER CARD' ? 'Mastercard' : b === 'AMEX' ? 'American Express' : prettyName(b);
}

export function parseStatement(rows: TextRow[]): ParsedStatement {
  const all = rows.map(rowText).join('\n');
  const cols = findCurrencyColumns(rows);
  const items: StatementItem[] = [];
  for (const row of rows) {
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
    if (cols.usd !== undefined) {
      const cell = [...row.cells].reverse().find((c) => c.str.includes(amountStr.replace(/^-|-$/g, '').replace('$', '').trim()));
      if (cell) {
        const dUsd = Math.abs(cell.x - cols.usd);
        const dArs = cols.ars !== undefined ? Math.abs(cell.x - cols.ars) : Infinity;
        currency = dUsd < dArs ? 'USD' : 'ARS';
      }
    }
    items.push({ description: prettyName(description), installment: inst.n, total: inst.total, amountCents, currency, raw: text });
  }
  return { brand: findBrand(all), duePeriod: findDuePeriod(all), items };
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
 * Convierte una línea del resumen en una compra en cuotas: la cuota que figura en
 * el resumen es la que se paga en el mes de vencimiento; las anteriores ya se pagaron.
 */
export function toInstallment(it: StatementItem, duePeriod: Period, card: string | undefined, id: string): CardInstallment {
  return {
    id,
    description: it.description,
    installmentCents: it.amountCents,
    currency: it.currency,
    totalInstallments: it.total,
    paidInstallments: it.installment - 1,
    nextPeriod: duePeriod,
    card: card?.trim() || undefined,
  };
}

/** Si el resumen no dice el vencimiento, se propone el mes que viene. */
export function defaultDuePeriod(parsed: ParsedStatement, todayPeriod: Period): Period {
  return parsed.duePeriod ?? addMonths(todayPeriod, 1);
}
