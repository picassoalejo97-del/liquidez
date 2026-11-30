import { emptyData } from '../factory';
import { applyInvoice, expenseFromInvoice, findExpenseByCuit, invoicePeriod, mergeInvoice, parseAfipQr, parseInvoiceText } from '../invoice';
import type { TextRow } from '../statement';
import type { FixedExpense } from '../types';

const qrUrl = (o: object) => `https://www.afip.gob.ar/fe/qr/?p=${btoa(JSON.stringify(o))}`;
const rows = (lines: string[]): TextRow[] => lines.map((str, i) => ({ y: i, cells: [{ x: 10, str }] }));

const luz: FixedExpense = {
  id: 'luz', name: 'Luz', category: 'Servicios', amountCents: 40_000_00, currency: 'ARS', frequency: 'monthly', dueDay: 12,
  startPeriod: '2026-06', update: { type: 'inflation' }, amountChanges: [{ from: '2026-09', amountCents: 42_000_00 }], overrides: {},
};

describe('facturas', () => {
  test('QR de AFIP (y de ARCA)', () => {
    const data = { ver: 1, fecha: '2026-11-28', cuit: 30655116202, ptoVta: 12, tipoCmp: 6, nroCmp: 1234, importe: 45300.5, moneda: 'PES', ctz: 1 };
    expect(parseAfipQr(qrUrl(data))).toEqual({ cuit: '30655116202', issueDate: '2026-11-28', amountCents: 4530050, currency: 'ARS', pointOfSale: 12, type: 6, number: 1234 });
    expect(parseAfipQr(qrUrl({ ...data, moneda: 'DOL', importe: 10 }).replace('afip', 'arca'))?.currency).toBe('USD');
    expect(parseAfipQr('https://example.com/otra-cosa')).toBeNull();
    expect(parseAfipQr('https://www.afip.gob.ar/fe/qr/?p=no-es-json')).toBeNull();
  });

  test('texto de la factura: vencimiento, total, CUIT y proveedor', () => {
    const t = parseInvoiceText(rows([
      'EMPRESA DISTRIBUIDORA DE ENERGIA S.A.',
      'C.U.I.T.: 30-65511620-2',
      'Período facturado 10/2026',
      '1er. Vencimiento 15/12/2026',
      '2do. Vencimiento 22/12/2026',
      'Subtotal $ 38.000,00',
      'Total a pagar $ 45.300,50',
    ]));
    expect(t).toEqual({ due: { period: '2026-12', day: 15 }, payCents: 4530050, totalCents: 4530050, cuit: '30655116202', provider: 'EMPRESA DISTRIBUIDORA DE ENERGIA S.A.' });
  });

  test('factura con créditos: manda el "Total a pagar", no el importe de la factura; el Vto. C.A.E. no es el vencimiento', () => {
    // Estructura de una factura real de una prepaga (datos personales quitados).
    const t = parseInvoiceText(rows([
      'MUTUAL DE PRUEBA',
      'FECHA DE EMISION: 01/12/26',
      'C.U.I.T. N°: 30-54159260-8',
      '01/12/2026 CUOTA SOCIAL 2026/12 24.000,00',
      '01/12/2026 SERVICIO DE SALUD 2026/12 161.045,25',
      '01/12/2026 AJUSTE ADMINISTRATIVO POR BONIFICACIÓN DE CUOTA -36.969,54',
      'OTROS COMPROBANTES A PAGAR',
      'FL - 31 - 6456377 COMPROBANTE ACTUAL 148.075,71',
      '06/11/2026 CL - 86 - 457540 APORTE 10/26 -33.514,63',
      '¡Escaneá y pagá Total a',
      'pagar:',
      '$ 114.561,08',
      'C.A.E. Nro.: 86484603286417',
      'Fecha Vto. C.A.E.: 11/12/26 Hasta 14/12/2026 Importe $ 114.561,08',
      'Hasta 29/12/2026 Importe $ 117.277,91',
    ]));
    expect(t.payCents).toBe(11456108);
    expect(t.due).toEqual({ period: '2026-12', day: 14 });
    expect(t.cuit).toBe('30541592608');
    const inv = mergeInvoice({ cuit: '30541592608', issueDate: '2026-12-01', amountCents: 14807571, currency: 'ARS' }, t);
    expect(inv.amountCents).toBe(11456108);
    expect(inv.invoiceCents).toBe(14807571);
    // Sin la línea del total, sale del importe al primer vencimiento ("Hasta ... Importe").
    expect(parseInvoiceText(rows(['Hasta 14/12/2026 Importe $ 114.561,08', 'Hasta 29/12/2026 Importe $ 117.277,91'])).payCents).toBe(11456108);
  });

  test('QR + texto: importe del QR, vencimiento del texto', () => {
    const inv = mergeInvoice(
      { cuit: '1', issueDate: '2026-11-28', amountCents: 100, currency: 'ARS' },
      { due: { period: '2026-12', day: 15 }, totalCents: 999, provider: 'X S.A.' },
    );
    expect(inv).toEqual({ cuit: '1', provider: 'X S.A.', amountCents: 100, currency: 'ARS', issueDate: '2026-11-28', due: { period: '2026-12', day: 15 } });
    expect(invoicePeriod(inv, '2026-01')).toBe('2026-12');
    expect(invoicePeriod({ issueDate: '2026-11-28' }, '2026-01')).toBe('2026-11');
  });

  test('actualizar un gasto: importe vigente desde el mes de la factura, sin tocar lo demás', () => {
    const u = applyInvoice(luz, 45_300_50, '2026-12', 15, '30655116202');
    expect(u.amountChanges).toEqual([{ from: '2026-09', amountCents: 42_000_00 }, { from: '2026-12', amountCents: 45_300_50 }]);
    expect(u).toMatchObject({ amountCents: 40_000_00, dueDay: 15, cuit: '30655116202', update: { type: 'inflation' }, startPeriod: '2026-06' });
    // La misma factura de nuevo: reemplaza, no duplica.
    expect(applyInvoice(u, 46_000_00, '2026-12', undefined, undefined).amountChanges.filter((c) => c.from === '2026-12')).toEqual([{ from: '2026-12', amountCents: 46_000_00 }]);
    // Factura del primer mes: cambia el importe base.
    expect(applyInvoice(luz, 1, '2026-06', undefined, undefined).amountCents).toBe(1);
  });

  test('gasto nuevo y reconocimiento por CUIT', () => {
    const e = expenseFromInvoice('n', 'Internet', 30_000_00, 'ARS', '2026-12', 10, '30111');
    expect(e).toMatchObject({ name: 'Internet', category: 'Servicios', frequency: 'monthly', startPeriod: '2026-12', dueDay: 10, cuit: '30111' });
    const d = emptyData();
    d.fixedExpenses = [luz, e];
    expect(findExpenseByCuit(d, '30111')?.id).toBe('n');
    expect(findExpenseByCuit(d, '999')).toBeUndefined();
  });
});
