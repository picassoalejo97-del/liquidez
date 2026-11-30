/**
 * Lectura de PDFs en el navegador con pdf.js (Mozilla), servido como archivo
 * estático de la propia app (public/pdfjs). El archivo se procesa en el
 * dispositivo: no se sube a ningún servidor.
 */
import type { TextRow } from '../domain/statement';

export const PDF_IMPORT_AVAILABLE = true;

export class PdfPasswordError extends Error {
  constructor(public readonly incorrect: boolean) {
    super(incorrect ? 'Contraseña incorrecta.' : 'El PDF está protegido con contraseña.');
  }
}

interface PdfTextItem { str: string; transform: number[] }
interface PdfJs {
  GlobalWorkerOptions: { workerSrc: string };
  getDocument(opts: { data: Uint8Array; password?: string }): { promise: Promise<{
    numPages: number;
    getPage(n: number): Promise<{ getTextContent(): Promise<{ items: PdfTextItem[] }> }>;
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
