/**
 * Resúmenes de tarjeta en planilla (Excel .xlsx, .xls de los bancos —que suelen ser
 * tablas HTML—, o .csv). Se leen en el dispositivo y cada fila se convierte al mismo
 * formato de filas que el lector de PDF, así se reutiliza todo el reconocimiento de
 * cuotas, monedas, vencimiento y total (statement.ts). Funciones puras.
 */
import { unzipSync, strFromU8 } from 'fflate';
import type { TextRow } from './statement';

export type Cell = string | number | null;
export type Grid = Cell[][];

export class UnsupportedSheetError extends Error {}

/* ---------- Lectura de archivos ---------- */

const XML_ENTITIES: Record<string, string> = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ' };
function decodeXml(s: string): string {
  return s
    .replace(/&#x([0-9a-f]+);/gi, (_, h) => String.fromCodePoint(parseInt(h, 16)))
    .replace(/&#(\d+);/g, (_, d) => String.fromCodePoint(Number(d)))
    .replace(/&([a-z]+);/gi, (m, n) => XML_ENTITIES[n.toLowerCase()] ?? m);
}

const colIndex = (ref: string) => {
  const letters = /^[A-Z]+/.exec(ref)?.[0] ?? 'A';
  let n = 0;
  for (const ch of letters) n = n * 26 + (ch.charCodeAt(0) - 64);
  return n - 1;
};

/** Primera hoja de un .xlsx (zip con XML). */
export function readXlsx(data: Uint8Array): Grid {
  let files: Record<string, Uint8Array>;
  try {
    files = unzipSync(data);
  } catch {
    throw new UnsupportedSheetError('No se pudo abrir el archivo de Excel.');
  }
  const text = (p: string) => (files[p] ? strFromU8(files[p]) : '');
  // Hoja: la primera del libro (según workbook.xml y sus relaciones).
  let sheetPath = 'xl/worksheets/sheet1.xml';
  const wb = text('xl/workbook.xml');
  const rid = /<sheet\b[^>]*r:id="([^"]+)"/.exec(wb)?.[1];
  const rels = text('xl/_rels/workbook.xml.rels');
  if (rid && rels) {
    const target = new RegExp(`<Relationship\\b[^>]*Id="${rid}"[^>]*Target="([^"]+)"`).exec(rels)?.[1]
      ?? new RegExp(`<Relationship\\b[^>]*Target="([^"]+)"[^>]*Id="${rid}"`).exec(rels)?.[1];
    if (target) sheetPath = target.startsWith('/') ? target.slice(1) : `xl/${target.replace(/^\.\//, '')}`;
  }
  const sheet = text(sheetPath);
  if (!sheet) throw new UnsupportedSheetError('El archivo de Excel no tiene hojas con datos.');
  const shared = [...text('xl/sharedStrings.xml').matchAll(/<si>([\s\S]*?)<\/si>/g)].map((m) =>
    decodeXml([...m[1].matchAll(/<t[^>]*>([\s\S]*?)<\/t>/g)].map((t) => t[1]).join('')));
  const grid: Grid = [];
  for (const row of sheet.matchAll(/<row\b([^>]*)>([\s\S]*?)<\/row>/g)) {
    const r = Number(/\br="(\d+)"/.exec(row[1])?.[1] ?? grid.length + 1) - 1;
    const cells: Cell[] = [];
    for (const c of row[2].matchAll(/<c\b([^>]*?)(?:\/>|>([\s\S]*?)<\/c>)/g)) {
      const attrs = c[1];
      const ref = /\br="([A-Z]+\d+)"/.exec(attrs)?.[1];
      const t = /\bt="([^"]+)"/.exec(attrs)?.[1];
      const body = c[2] ?? '';
      const v = /<v>([\s\S]*?)<\/v>/.exec(body)?.[1];
      let value: Cell = null;
      if (t === 's' && v !== undefined) value = shared[Number(v)] ?? '';
      else if (t === 'inlineStr') value = decodeXml([...body.matchAll(/<t[^>]*>([\s\S]*?)<\/t>/g)].map((x) => x[1]).join(''));
      else if (t === 'str' || t === 'e') value = v !== undefined ? decodeXml(v) : null;
      else if (t === 'b') value = v === '1' ? 'VERDADERO' : 'FALSO';
      else if (v !== undefined) value = Number(v);
      cells[ref ? colIndex(ref) : cells.length] = value;
    }
    grid[r] = Array.from(cells, (x) => x ?? null);
  }
  return Array.from(grid, (x) => x ?? []);
}

/** Tablas HTML (los ".xls" que exportan muchos bancos). */
export function readHtmlTable(html: string): Grid {
  const strip = (s: string) => decodeXml(s.replace(/<br\s*\/?>/gi, ' ').replace(/<[^>]+>/g, '')).replace(/\s+/g, ' ').trim();
  return [...html.matchAll(/<tr\b[^>]*>([\s\S]*?)<\/tr>/gi)].map((tr) =>
    [...tr[1].matchAll(/<t[dh]\b[^>]*>([\s\S]*?)<\/t[dh]>/gi)].map((td) => strip(td[1]) || null));
}

/** CSV con separador `;`, `,` o tabulación (se detecta solo) y comillas. */
export function readCsv(text: string): Grid {
  const src = text.replace(/^﻿/, '');
  const sample = src.split(/\r?\n/).slice(0, 10).join('\n');
  const delim = [';', '\t', ','].map((d) => ({ d, n: sample.split(d).length })).sort((a, b) => b.n - a.n)[0].d;
  const grid: Grid = [];
  let row: Cell[] = [];
  let cur = '';
  let quoted = false;
  for (let i = 0; i < src.length; i++) {
    const ch = src[i];
    if (quoted) {
      if (ch === '"' && src[i + 1] === '"') { cur += '"'; i++; } else if (ch === '"') quoted = false; else cur += ch;
    } else if (ch === '"') quoted = true;
    else if (ch === delim) { row.push(cur.trim() || null); cur = ''; }
    else if (ch === '\n' || ch === '\r') {
      if (ch === '\r' && src[i + 1] === '\n') i++;
      row.push(cur.trim() || null); grid.push(row); row = []; cur = '';
    } else cur += ch;
  }
  if (cur || row.length) { row.push(cur.trim() || null); grid.push(row); }
  return grid;
}

/** Lee el archivo según su contenido (no solo la extensión). */
export function readSheetFile(name: string, data: ArrayBuffer): Grid {
  const bytes = new Uint8Array(data);
  if (bytes[0] === 0x50 && bytes[1] === 0x4b) return readXlsx(bytes); // zip: .xlsx
  if (bytes[0] === 0xd0 && bytes[1] === 0xcf) {
    throw new UnsupportedSheetError('Es un Excel antiguo (.xls) que todavía no se puede leer. Abrilo en Excel y guardalo como .xlsx o .csv.');
  }
  const text = new TextDecoder('utf-8').decode(bytes);
  if (/^\s*</.test(text.replace(/^﻿/, '')) && /<t[dr]\b/i.test(text)) return readHtmlTable(text);
  if (/\.(csv|txt)$/i.test(name) || /[;,\t]/.test(text.slice(0, 2000))) return readCsv(text);
  throw new UnsupportedSheetError('No se reconoce el formato del archivo. Probá con .xlsx, .xls o .csv.');
}

/* ---------- De la planilla a filas como las del PDF ---------- */

const pad = (n: number) => String(n).padStart(2, '0');

/** Fecha de Excel (días desde 30/12/1899) → "dd/mm/aa". */
export function excelDate(serial: number): string {
  const d = new Date(Date.UTC(1899, 11, 30) + Math.round(serial) * 86_400_000);
  return `${pad(d.getUTCDate())}/${pad(d.getUTCMonth() + 1)}/${String(d.getUTCFullYear()).slice(2)}`;
}

/** Importe con formato argentino ("1.234,56"), como en los resúmenes en PDF. */
export function arsFormat(n: number): string {
  const [i, d] = Math.abs(n).toFixed(2).split('.');
  return `${n < 0 ? '-' : ''}${i.replace(/\B(?=(\d{3})+(?!\d))/g, '.')},${d}`;
}

const norm = (s: string) => s.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').trim();
const HEADER_RE = /fecha|descripcion|detalle|concepto|comercio|establecimiento|movimiento/;
const DATE_COL_RE = /fecha/;
const INST_COL_RE = /^(?:n(?:ro|°|º)?\.?\s*(?:de\s*)?)?cuota(?:\s*(?:actual|n(?:ro|°|º)?\.?))?$/;
const TOTAL_COL_RE = /^(?:total|cant(?:idad)?\.?)\s*(?:de\s*)?cuotas$|^cuotas\s*(?:totales|total)$|^de$|^plan$/;
const AMOUNT_COL_RE = /importe|monto|pesos|dolares|u\$s|usd|\$|saldo|total/;

/**
 * Convierte la planilla en filas de texto: cada celda en su columna (x), fechas e
 * importes con el formato de los resúmenes, y la cuota armada como "C.05/12" cuando
 * viene en dos columnas (número de cuota y total).
 */
export function sheetToRows(grid: Grid): TextRow[] {
  // Una hoja puede tener varias tablas (p. ej. una por tarjeta): cada fila de
  // encabezados redefine qué es cada columna para las filas que siguen.
  let dateCols = new Set<number>();
  let instCol = -1;
  let totalCol = -1;
  let amountCols = new Set<number>();
  const isHeaderRow = (row: Cell[]) => {
    const filled = row.filter((c) => c !== null && c !== '');
    return filled.length >= 2 && filled.every((c) => typeof c === 'string' && !/\d[.,]\d{2}\b|\d{1,2}\/\d{1,2}\/\d{2,4}/.test(c))
      && filled.some((c) => HEADER_RE.test(norm(c as string)) || /cuota|monto|importe|comprobante/.test(norm(c as string)));
  };

  const text = (v: Cell, j: number): string => {
    if (v === null || v === undefined) return '';
    if (typeof v === 'number') {
      if (dateCols.has(j) && v > 20000 && v < 80000) return excelDate(v);
      if ((j === instCol || j === totalCol) && Number.isInteger(v)) return String(v);
      return arsFormat(v);
    }
    const s = v.trim();
    // Importe escrito con punto decimal ("1234.56"): al formato argentino.
    if (amountCols.has(j) && /^-?\d+\.\d{1,2}$/.test(s)) return arsFormat(Number(s));
    return s;
  };

  const out: TextRow[] = [];
  grid.forEach((row, i) => {
    if (isHeaderRow(row)) {
      const header = row.map((c) => (typeof c === 'string' ? norm(c) : ''));
      dateCols = new Set(header.map((h, j) => (DATE_COL_RE.test(h) ? j : -1)).filter((j) => j >= 0));
      instCol = header.findIndex((h) => INST_COL_RE.test(h));
      totalCol = header.findIndex((h) => TOTAL_COL_RE.test(h));
      amountCols = new Set(header.map((h, j) => (AMOUNT_COL_RE.test(h) && !dateCols.has(j) && j !== instCol && j !== totalCol ? j : -1)).filter((j) => j >= 0));
      const cells = row.map((c, j) => ({ x: j * 100 + 10, str: typeof c === 'string' ? c.trim() : '' })).filter((c) => c.str);
      out.push({ y: i, cells });
      return;
    }
    const cells = row.map((v, j) => ({ x: j * 100 + 10, str: text(v, j) }));
    if (instCol >= 0 && totalCol >= 0) {
      const n = Number(row[instCol]);
      const t = Number(row[totalCol]);
      if (Number.isInteger(n) && Number.isInteger(t) && n >= 1 && t >= 2 && n <= t) {
        cells[instCol] = { x: instCol * 100 + 10, str: `C.${pad(n)}/${pad(t)}` };
        cells[totalCol] = { x: totalCol * 100 + 10, str: '' };
      }
    }
    const kept = cells.filter((c) => c.str !== '');
    if (kept.length) out.push({ y: i, cells: kept });
  });
  return out;
}
