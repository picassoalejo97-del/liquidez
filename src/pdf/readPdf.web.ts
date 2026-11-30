/**
 * Lectura de PDFs en el navegador con pdf.js (Mozilla), servido como archivo
 * estático de la propia app (public/pdfjs). El archivo se procesa en el
 * dispositivo: no se sube a ningún servidor.
 */
import jsQR from 'jsqr';
import type { TextRow } from '../domain/statement';

export const PDF_IMPORT_AVAILABLE = true;

export class PdfPasswordError extends Error {
  constructor(public readonly incorrect: boolean) {
    super(incorrect ? 'Contraseña incorrecta.' : 'El PDF está protegido con contraseña.');
  }
}

interface PdfTextItem { str: string; transform: number[] }
interface PdfViewport { width: number; height: number }
interface PdfPage {
  getTextContent(): Promise<{ items: PdfTextItem[] }>;
  getViewport(opts: { scale: number }): PdfViewport;
  render(opts: { canvasContext: CanvasRenderingContext2D; viewport: PdfViewport }): { promise: Promise<void> };
}
interface PdfJs {
  GlobalWorkerOptions: { workerSrc: string };
  getDocument(opts: { data: Uint8Array; password?: string }): { promise: Promise<{
    numPages: number;
    getPage(n: number): Promise<PdfPage>;
  }> };
}

let loading: Promise<PdfJs> | null = null;

function loadPdfJs(): Promise<PdfJs> {
  const w = window as unknown as { pdfjsLib?: PdfJs };
  if (w.pdfjsLib) return Promise.resolve(w.pdfjsLib);
  if (!loading) {
    loading = new Promise<PdfJs>((resolve, reject) => {
      const s = document.createElement('script');
      s.src = '/pdfjs/pdf.min.js';
      s.async = true;
      s.onload = () => {
        if (!w.pdfjsLib) return reject(new Error('No se pudo cargar el lector de PDF.'));
        w.pdfjsLib.GlobalWorkerOptions.workerSrc = '/pdfjs/pdf.worker.min.js';
        resolve(w.pdfjsLib);
      };
      s.onerror = () => { loading = null; reject(new Error('No se pudo cargar el lector de PDF.')); };
      document.head.appendChild(s);
    });
  }
  return loading;
}

/** Texto del PDF agrupado en líneas (fragmentos a la misma altura), de arriba hacia abajo. */
export async function readPdfRows(data: ArrayBuffer, password?: string): Promise<TextRow[]> {
  const pdfjs = await loadPdfJs();
  let doc;
  try {
    doc = await pdfjs.getDocument({ data: new Uint8Array(data), password }).promise;
  } catch (e) {
    const err = e as { name?: string; code?: number };
    // PasswordException: code 1 = necesita contraseña, 2 = contraseña incorrecta.
    if (err?.name === 'PasswordException') throw new PdfPasswordError(err.code === 2);
    throw new Error('No se pudo leer el PDF. ¿Es un resumen descargado del banco (no una foto o escaneo)?');
  }
  const rows: TextRow[] = [];
  for (let n = 1; n <= doc.numPages; n++) {
    const page = await doc.getPage(n);
    const content = await page.getTextContent();
    const byY = new Map<number, TextRow>();
    for (const it of content.items) {
      if (!it.str || !it.str.trim()) continue;
      const x = it.transform[4];
      const y = Math.round(it.transform[5] / 2) * 2; // tolerancia de 2 puntos
      const key = n * 100000 - y; // cada página después de la anterior
      const row = byY.get(key) ?? { y: key, cells: [] };
      row.cells.push({ x, str: it.str });
      byY.set(key, row);
    }
    rows.push(...[...byY.values()].sort((a, b) => a.y - b.y));
  }
  return rows;
}

/** Abre el selector de archivos del navegador y devuelve el resumen elegido (PDF, Excel o CSV). */
export function pickPdfFile(): Promise<{ name: string; data: ArrayBuffer } | null> {
  return new Promise((resolve) => {
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = 'application/pdf,.pdf,.xlsx,.xls,.csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,application/vnd.ms-excel,text/csv';
    input.onchange = async () => {
      const file = input.files?.[0];
      if (!file) return resolve(null);
      resolve({ name: file.name, data: await file.arrayBuffer() });
    };
    input.click();
  });
}

/**
 * Busca códigos QR en las primeras páginas del PDF (se dibuja cada página y se
 * analiza la imagen). Devuelve el texto de cada QR encontrado.
 */
export async function readPdfQrCodes(data: ArrayBuffer, maxPages = 3): Promise<string[]> {
  const pdfjs = await loadPdfJs();
  const doc = await pdfjs.getDocument({ data: new Uint8Array(data) }).promise;
  const found: string[] = [];
  for (let n = 1; n <= Math.min(doc.numPages, maxPages); n++) {
    const page = await doc.getPage(n);
    for (const scale of [2, 3.5]) {
      const viewport = page.getViewport({ scale });
      const canvas = document.createElement('canvas');
      canvas.width = Math.ceil(viewport.width);
      canvas.height = Math.ceil(viewport.height);
      const ctx = canvas.getContext('2d', { willReadFrequently: true });
      if (!ctx) break;
      await page.render({ canvasContext: ctx, viewport }).promise;
      const qr = findQrInCanvas(canvas);
      if (qr) { found.push(qr); break; }
    }
  }
  return found;
}

/** Decodifica un QR en una imagen (probando a distintos tamaños). */
export function findQrInCanvas(source: HTMLCanvasElement): string | null {
  for (const max of [0, 1600, 1000, 700]) {
    let canvas = source;
    if (max && Math.max(source.width, source.height) > max) {
      const k = max / Math.max(source.width, source.height);
      canvas = document.createElement('canvas');
      canvas.width = Math.round(source.width * k);
      canvas.height = Math.round(source.height * k);
      canvas.getContext('2d')!.drawImage(source, 0, 0, canvas.width, canvas.height);
    } else if (max) continue;
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    if (!ctx) continue;
    const img = ctx.getImageData(0, 0, canvas.width, canvas.height);
    const code = jsQR(img.data, img.width, img.height, { inversionAttempts: 'attemptBoth' });
    if (code?.data) return code.data;
  }
  return null;
}

/** QR en una foto (archivo de imagen). */
export async function readImageQr(data: ArrayBuffer, type: string): Promise<string | null> {
  const url = URL.createObjectURL(new Blob([data], { type: type || 'image/jpeg' }));
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error('No se pudo abrir la imagen.'));
      el.src = url;
    });
    const canvas = document.createElement('canvas');
    canvas.width = img.naturalWidth;
    canvas.height = img.naturalHeight;
    canvas.getContext('2d')!.drawImage(img, 0, 0);
    return findQrInCanvas(canvas);
  } finally {
    URL.revokeObjectURL(url);
  }
}

/** Selector de archivos para una factura: PDF o foto. */
export function pickInvoiceFile(): Promise<{ name: string; type: string; data: ArrayBuffer } | null> {
  return new Promise((resolve) => {
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = 'application/pdf,.pdf,image/*';
    input.onchange = async () => {
      const file = input.files?.[0];
      if (!file) return resolve(null);
      resolve({ name: file.name, type: file.type, data: await file.arrayBuffer() });
    };
    input.click();
  });
}
