/**
 * En la app de celular todavía no se leen PDFs: la importación de resúmenes está
 * disponible en la versión web. (La versión web usa readPdf.web.ts.)
 */
import type { TextRow } from '../domain/statement';

export const PDF_IMPORT_AVAILABLE = false;

export class PdfPasswordError extends Error {
  constructor(public readonly incorrect: boolean) {
    super(incorrect ? 'Contraseña incorrecta.' : 'El PDF está protegido con contraseña.');
  }
}

export async function readPdfRows(_data: ArrayBuffer, _password?: string): Promise<TextRow[]> {
  throw new Error('La importación de resúmenes en PDF por ahora está disponible en la versión web.');
}

export async function pickPdfFile(): Promise<{ name: string; data: ArrayBuffer } | null> {
  throw new Error('La importación de resúmenes en PDF por ahora está disponible en la versión web.');
}

export async function readPdfQrCodes(_data: ArrayBuffer): Promise<string[]> {
  throw new Error('Escanear facturas por ahora está disponible en la versión web.');
}

export async function readImageQr(_data: ArrayBuffer, _type: string): Promise<string | null> {
  throw new Error('Escanear facturas por ahora está disponible en la versión web.');
}

export async function pickInvoiceFile(): Promise<{ name: string; type: string; data: ArrayBuffer } | null> {
  throw new Error('Escanear facturas por ahora está disponible en la versión web.');
}
