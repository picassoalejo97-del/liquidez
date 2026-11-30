/**
 * Facturas: datos del QR de AFIP/ARCA (factura electrónica, formato oficial) y del
 * texto del PDF (vencimiento, total, proveedor), y cómo se aplican a un gasto fijo.
 * Funciones puras.
 */
import { makePeriod } from './period';
import { findDueInText, parseAmount, type DueDate, type TextRow } from './statement';
import type { AppData, Cents, Currency, FixedExpense, Period } from './types';

/** Datos del QR de la factura electrónica. */
export interface AfipQr {
  cuit: string;
  /** Fecha de emisión, 'YYYY-MM-DD'. */
  issueDate: string;
  amountCents: Cents;
  currency: Currency;
  pointOfSale?: number;
  type?: number;
  number?: number;
}

function decodeBase64(s: string): string {
  const b64 = s.replace(/-/g, '+').replace(/_/g, '/').replace(/\s/g, '');
  const padded = b64 + '='.repeat((4 - (b64.length % 4)) % 4);
  const bin = atob(padded);
  const bytes = Uint8Array.from(bin, (c) => c.charCodeAt(0));
  return new TextDecoder('utf-8').decode(bytes);
}

/**
 * Lee el QR de AFIP/ARCA: una URL `https://www.afip.gob.ar/fe/qr/?p=<base64 de un
 * JSON>` con importe, moneda, fecha de emisión y CUIT del emisor. null si no lo es.
 */
export function parseAfipQr(text: string): AfipQr | null {
  const m = /(?:afip|arca)\.gob\.ar\/fe\/qr\/?\?p=([A-Za-z0-9+/=_\-%]+)/i.exec(text.trim());
  if (!m) return null;
  let j: Record<string, unknown>;
  try {
    j = JSON.parse(decodeBase64(decodeURIComponent(m[1])));
  } catch {
    return null;
  }
  const importe = Number(j.importe);
  const cuit = String(j.cuit ?? '').replace(/\D/g, '');
  const fecha = String(j.fecha ?? '');
  if (!Number.isFinite(importe) || !cuit || !/^\d{4}-\d{2}-\d{2}/.test(fecha)) return null;
  const moneda = String(j.moneda ?? 'PES').toUpperCase();
  return {
    cuit,
    issueDate: fecha.slice(0, 10),
    amountCents: Math.round(importe * 100),
    currency: moneda === 'DOL' ? 'USD' : 'ARS',
    pointOfSale: j.ptoVta !== undefined ? Number(j.ptoVta) : undefined,
    type: j.tipoCmp !== undefined ? Number(j.tipoCmp) : undefined,
    number: j.nroCmp !== undefined ? Number(j.nroCmp) : undefined,
  };
}

/** Datos leídos del texto de la factura (PDF). */
export interface InvoiceText {
  due?: DueDate;
  /** Lo que dice "Total a pagar" (puede descontar créditos u otros comprobantes). */
  payCents?: Cents;
  /** Otro total encontrado (importe total de la factura). */
  totalCents?: Cents;
  cuit?: string;
  provider?: string;
}

const rowText = (r: TextRow) => [...r.cells].sort((a, b) => a.x - b.x).map((c) => c.str.trim()).filter(Boolean).join(' ');

/** Vencimiento, total, CUIT y nombre del proveedor en el texto de la factura. */
export function parseInvoiceText(rows: TextRow[]): InvoiceText {
  const lines = rows.map(rowText).filter(Boolean);
  const all = lines.join('\n');
  // Vencimiento del pago: "Vencimiento 15/12/2026", "1er. vencimiento", "Fecha de vto.: 15-12-26" o
  // "Hasta 14/12/2026". Con varios, el primero. El "Vto. C.A.E." es el de la autorización de AFIP: no cuenta.
  const forDue = lines.map((l) => l.replace(/(?:fecha\s+(?:de\s+)?)?v(?:encimiento|to)\.?\s*(?:del?\s+)?C\.?\s*A\.?\s*E\.?[^0-9]{0,12}\d{1,2}[./-]\d{1,2}[./-]\d{2,4}/gi, '')).join('\n');
  let due = findDueInText(forDue.replace(/1(?:er|°|º)\.?\s*/gi, ''));
  if (!due) {
    const m = /(?:fecha\s+de\s+)?v(?:encimiento|to)\.?[^0-9\n]{0,30}\n?\s*(\d{1,2})[./-](\d{1,2})[./-](\d{2,4})/i.exec(forDue)
      ?? /\bhasta\s+(?:el\s+)?(\d{1,2})[./-](\d{1,2})[./-](\d{2,4})/i.exec(forDue);
    if (m) due = findDueInText(`VENCIMIENTO ${m[1]}/${m[2]}/${m[3]}`);
  }
  // "Total a pagar": a veces partido en varias líneas ("Total a" / "pagar:" / "$ 114.561,08").
  // Se toma el primer importe desde la palabra "pagar" en adelante (hasta 4 líneas después).
  const AMT = /-?\$?\s?\d{1,3}(?:\.\d{3})*,\d{2}/;
  let payCents: Cents | undefined;
  const ti = lines.findIndex((l, i) => /total\s+a\s+pagar/i.test(l) || (/total\s+a\s*$/i.test(l) && /^\s*pagar/i.test(lines[i + 1] ?? '')));
  if (ti >= 0) {
    const tail = [lines[ti].slice(lines[ti].search(/total\s+a/i)), ...lines.slice(ti + 1, ti + 5)].join('\n');
    const after = tail.slice(tail.search(/pagar/i));
    const m = AMT.exec(after);
    if (m) payCents = parseAmount(m[0]) ?? undefined;
  }
  // Respaldo: "Hasta 14/12/2026 Importe $ 114.561,08" (importe al primer vencimiento).
  if (payCents === undefined) {
    const h = /\bhasta\s+\d{1,2}[./-]\d{1,2}[./-]\d{2,4}\s+importe\s*:?\s*(\$?\s?\d{1,3}(?:\.\d{3})*,\d{2})/i.exec(all);
    if (h) payCents = parseAmount(h[1]) ?? undefined;
  }
  // Total: la línea "Total a pagar" / "Importe total" / "Total" con su importe (o el de la línea siguiente).
  let totalCents: Cents | undefined;
  for (const re of [/total\s+a\s+pagar/i, /importe\s+total/i, /saldo\s+a\s+pagar/i, /\btotal\b/i]) {
    const i = lines.findIndex((l) => re.test(l));
    if (i < 0) continue;
    const pick = (l: string) => [...l.matchAll(/-?\$?\s?\d{1,3}(?:\.\d{3})*,\d{2}/g)].map((x) => parseAmount(x[0])).filter((v): v is number => v !== null && v > 0);
    const found = pick(lines[i].slice(lines[i].search(re)));
    const next = found.length ? found : lines[i + 1] ? pick(lines[i + 1]) : [];
    if (next.length) { totalCents = next[next.length - 1]; break; }
  }
  const cuitM = /C\.?U\.?I\.?T\.?\s*(?:N[°º.]?\s*)?:?\s*(\d{2})-?(\d{8})-?(\d)/i.exec(all);
  // Proveedor: primera línea con forma de razón social ("Empresa S.A.").
  const provider = lines.find((l) => /\b(?:S\.?A\.?U?|S\.?R\.?L|S\.?A\.?S)\.?\s*$/i.test(l) && l.length <= 60);
  return { due, payCents, totalCents, cuit: cuitM ? `${cuitM[1]}${cuitM[2]}${cuitM[3]}` : undefined, provider: provider?.replace(/\s+/g, ' ').trim() };
}

/** Todo lo leído de una factura, para revisar antes de aplicarlo. */
export interface InvoiceData {
  cuit?: string;
  provider?: string;
  /** Lo que se paga: el "Total a pagar" si la factura lo dice; si no, el importe del QR. */
  amountCents?: Cents;
  /** Importe de la factura según el QR, cuando difiere de lo que se paga. */
  invoiceCents?: Cents;
  currency: Currency;
  issueDate?: string;
  due?: DueDate;
}

/**
 * Combina el QR (importe oficial de la factura) con el texto (vencimiento, proveedor y
 * "Total a pagar"). Lo que se paga manda: puede ser menor que la factura si descuenta
 * créditos u otros comprobantes, o mayor si suma deudas anteriores.
 */
export function mergeInvoice(qr: AfipQr | null, text: InvoiceText | null): InvoiceData {
  const pay = text?.payCents;
  return {
    cuit: qr?.cuit ?? text?.cuit,
    provider: text?.provider,
    amountCents: pay ?? qr?.amountCents ?? text?.totalCents,
    invoiceCents: pay !== undefined && qr && qr.amountCents !== pay ? qr.amountCents : undefined,
    currency: qr?.currency ?? 'ARS',
    issueDate: qr?.issueDate,
    due: text?.due,
  };
}

/** Gasto fijo ya asociado a ese CUIT (la app lo recuerda de facturas anteriores). */
export function findExpenseByCuit(d: AppData, cuit: string | undefined): FixedExpense | undefined {
  return cuit ? d.fixedExpenses.find((e) => e.cuit === cuit) : undefined;
}

/** Mes desde el que rige el importe de la factura: el del vencimiento; si no, el de emisión. */
export function invoicePeriod(inv: { due?: DueDate; issueDate?: string }, fallback: Period): Period {
  if (inv.due) return inv.due.period;
  if (inv.issueDate) {
    const [y, m] = inv.issueDate.split('-').map(Number);
    return makePeriod(y, m);
  }
  return fallback;
}

/**
 * Actualiza un gasto con la factura: el importe nuevo queda "vigente desde" el mes de
 * la factura (sin perder la historia; la regla de aumento sigue desde ahí), el día de
 * vencimiento y el CUIT. Vigencia, frecuencia y regla de aumento no se tocan.
 */
export function applyInvoice(e: FixedExpense, amountCents: Cents, from: Period, dueDay: number | undefined, cuit: string | undefined): FixedExpense {
  const changes = e.amountChanges.filter((c) => c.from !== from);
  const startsHere = from <= e.startPeriod;
  return {
    ...e,
    // Si la factura es del primer mes (o anterior), cambia el importe base.
    amountCents: startsHere ? amountCents : e.amountCents,
    amountChanges: startsHere ? changes : [...changes, { from, amountCents }].sort((a, b) => a.from.localeCompare(b.from)),
    dueDay: dueDay ?? e.dueDay,
    cuit: cuit ?? e.cuit,
  };
}

/** Gasto nuevo a partir de la factura (el resto se completa en el formulario). */
export function expenseFromInvoice(id: string, name: string, amountCents: Cents, currency: Currency, from: Period, dueDay: number | undefined, cuit: string | undefined): FixedExpense {
  return {
    id, name, category: 'Servicios', amountCents, currency, frequency: 'monthly', dueDay,
    startPeriod: from, update: { type: 'inflation' }, amountChanges: [], overrides: {}, cuit,
  };
}
