import { strToU8, zipSync } from 'fflate';
import { excelDate, readCsv, readHtmlTable, readSheetFile, sheetToRows, UnsupportedSheetError, type Grid } from '../sheet';
import { parseStatement } from '../statement';

const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;');
const col = (j: number) => String.fromCharCode(65 + j);

/** Arma un .xlsx mínimo con texto en línea y números. */
function xlsx(grid: Grid): ArrayBuffer {
  const rows = grid.map((r, i) => `<row r="${i + 1}">${r.map((v, j) => {
    if (v === null) return '';
    const ref = `${col(j)}${i + 1}`;
    return typeof v === 'number' ? `<c r="${ref}"><v>${v}</v></c>` : `<c r="${ref}" t="inlineStr"><is><t>${esc(v)}</t></is></c>`;
  }).join('')}</row>`).join('');
  const zip = zipSync({ 'xl/worksheets/sheet1.xml': strToU8(`<?xml version="1.0"?><worksheet><sheetData>${rows}</sheetData></worksheet>`) });
  return zip.buffer.slice(zip.byteOffset, zip.byteOffset + zip.byteLength) as ArrayBuffer;
}

// Réplica del Excel de un resumen Visa (estructura real, montos de las capturas).
const VISA: Grid = [
  [null],
  ['Movimientos del resumen'],
  ['Tarjeta Visa Crédito terminada en 8925'],
  [null],
  ['Fecha de cierre', 'Fecha de vencimiento'],
  ['26/11/2026', '04/12/2026'],
  ['Total a pagar'],
  ['$1.189.764,02', 'U$S21,41'],
  ['Mínimo a pagar'],
  ['$1.189.764,02', 'U$S21,41'],
  [null],
  ['Tarjetas incluidas en el resumen', 'Tarjeta de', 'Total en pesos', 'Total en dólares'],
  ['Visa Crédito terminada en 4356', 'Alejo P. (Titular)', '$10.537,83', 'U$S0,00'],
  ['Cierres y vencimientos'],
  ['Resumen actual', 'Próximo resumen'],
  ['Cierre: 26/11/2026', 'Cierre: 30/12/2026'],
  ['Vencimiento: 04/12/2026', 'Vencimiento: 08/01/2027'],
  ['Pago de tarjeta y devoluciones'],
  ['Fecha', 'Descripción', 'Cuotas', 'Comprobante', 'Monto en pesos', 'Monto en dólares'],
  ['03/11/2026', 'Su pago en pesos', null, null, '-$900.000,00', null],
  ['Tarjeta de Alejo P. - Visa Crédito terminada en 4356'],
  ['Fecha', 'Descripción', 'Cuotas', 'Comprobante', 'Monto en pesos', 'Monto en dólares'],
  ['29/01/2026', 'Dlo*duvet home', '10 de 12', '005234*', '$10.537,83', null],
  ['Total de Visa Crédito terminada en 4356', null, null, null, '$10.537,83', 'U$S0,00'],
  ['Tarjeta de Alejo P. - Visa Crédito terminada en 8925'],
  ['Fecha', 'Descripción', 'Cuotas', 'Comprobante', 'Monto en pesos', 'Monto en dólares'],
  ['30/01/2026', 'Merpago*patrick', '10 de 12', '463519*', '$62.499,91', null],
  ['02/03/2026', 'Merpago*tiendadelhi', '9 de 9', '677638*', '$6.466,55', null],
  ['15/05/2026', 'Merpago*nuevashogar', '7 de 18', '373853*', '$15.300,84', null],
  ['13/06/2026', 'Merpago*solodepyurb', '6 de 6', '412892*', '$14.388,16', null],
  ['17/10/2026', 'Vcp rosario-vcp rosario', '2 de 6', '314669*', '$29.163,33', null],
  ['29/10/2026', 'Google *youtubep p1px', null, '506160K', null, 'U$S2,95'],
  ['30/10/2026', 'Ubr pendingub', null, '078033K', '$3.690,00', null],
  [null, 'Apple.com/bill', null, null, null, 'U$S5,99'],
  ['Total de Visa Crédito terminada en 8925', null, null, null, '$1.160.620,82', 'U$S21,41'],
];

describe('resumen en planilla', () => {
  test('Excel del resumen Visa: cuotas, vencimiento y total', () => {
    const grid = readSheetFile('Ultimo resumen - Visa 8925.xlsx', xlsx(VISA));
    const p = parseStatement(sheetToRows(grid));
    expect(p.due).toEqual({ period: '2026-12', day: 4 });
    expect(p.totals).toEqual({ ars: 118976402, usd: 2141 });
    expect(p.items.map((i) => [i.description, i.installment, i.total, i.amountCents, i.currency])).toEqual([
      ['Dlo Duvet Home', 10, 12, 1053783, 'ARS'],
      ['Merpago Patrick', 10, 12, 6249991, 'ARS'],
      ['Merpago Tiendadelhi', 9, 9, 646655, 'ARS'],
      ['Merpago Nuevashogar', 7, 18, 1530084, 'ARS'],
      ['Merpago Solodepyurb', 6, 6, 1438816, 'ARS'],
      ['Vcp Rosario-Vcp Rosario', 2, 6, 2916333, 'ARS'],
    ]);
  });

  test('cuota en dos columnas, fechas e importes numéricos de Excel', () => {
    const grid: Grid = [
      ['Fecha', 'Detalle', 'Cuota', 'Total cuotas', 'Importe $', 'Importe U$S'],
      [46100, 'Heladera', 3, 12, 45000.5, null],
      [46101, 'Software', 1, 6, null, 20],
    ];
    const rows = sheetToRows(grid);
    expect(rows[1].cells.map((c) => c.str)).toEqual([excelDate(46100), 'Heladera', 'C.03/12', '45.000,50']);
    const p = parseStatement(rows);
    expect(p.items.map((i) => [i.installment, i.total, i.amountCents, i.currency])).toEqual([[3, 12, 4500050, 'ARS'], [1, 6, 2000, 'USD']]);
  });

  test('CSV con punto y coma y .xls que en realidad es HTML', () => {
    const csv = 'Fecha;Descripción;Cuotas;Monto en pesos\n"01/10/2026";"Tienda; centro";"2 de 3";"$1.000,00"\n';
    expect(readCsv(csv)[1]).toEqual(['01/10/2026', 'Tienda; centro', '2 de 3', '$1.000,00']);
    expect(parseStatement(sheetToRows(readCsv(csv))).items[0]).toMatchObject({ installment: 2, total: 3, amountCents: 100000 });
    const html = '<table><tr><th>Fecha</th><th>Descripción</th></tr><tr><td>01/10/2026</td><td>Tienda &amp; Co</td></tr></table>';
    expect(readHtmlTable(html)[1]).toEqual(['01/10/2026', 'Tienda & Co']);
    const enc = new TextEncoder().encode(html);
    expect(readSheetFile('mov.xls', enc.buffer.slice(enc.byteOffset, enc.byteOffset + enc.byteLength) as ArrayBuffer)[0]).toEqual(['Fecha', 'Descripción']);
  });

  test('Excel antiguo (.xls binario): se pide guardarlo como .xlsx', () => {
    const bin = new Uint8Array([0xd0, 0xcf, 0x11, 0xe0, 0, 0]);
    expect(() => readSheetFile('viejo.xls', bin.buffer)).toThrow(UnsupportedSheetError);
  });
});
