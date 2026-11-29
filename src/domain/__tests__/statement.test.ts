import { dueAlreadyPassed, findDuePeriod, findInstallment, markDuplicates, parseAmount, parseStatement, toInstallment, type TextRow } from '../statement';

/** Filas de una sola celda a partir de líneas de texto. */
const rows = (lines: string[]): TextRow[] => lines.map((str, i) => ({ y: 1000 - i * 10, cells: [{ x: 10, str }] }));

describe('lectura de resumen de tarjeta', () => {
  test('importes es-AR', () => {
    expect(parseAmount('25.432,10')).toBe(2543210);
    expect(parseAmount('$ 1.000,00')).toBe(100000);
    expect(parseAmount('100,00-')).toBe(-10000);
    expect(parseAmount('abc')).toBeNull();
  });

  test('marca de cuota: explícita, "de" y suelta; las fechas no cuentan', () => {
    expect(findInstallment('MERCADOLIBRE C.09/12 25.432,10')).toMatchObject({ n: 9, total: 12 });
    expect(findInstallment('MUSIMUNDO CUOTA 03 DE 06 1.000,00')).toMatchObject({ n: 3, total: 6 });
    expect(findInstallment('02/09/26 GARBARINO 03/12 30.000,00')).toMatchObject({ n: 3, total: 12 });
    expect(findInstallment('02/09/26 SUPERMERCADO 30.000,00')).toBeNull();
    expect(findInstallment('05/03 SUPERMERCADO 30.000,00')).toBeNull(); // fecha corta al inicio
    expect(findInstallment('COMPRA 13/12 1.000,00')).toBeNull(); // cuota 13 de 12: no es cuota
    expect(findInstallment('COMPRA C.01/01 1.000,00')).toBeNull(); // un pago: no es en cuotas
  });

  test('formato Visa (fecha, comprobante, C.NN/NN, importe)', () => {
    const p = parseStatement(rows([
      'VISA SIGNATURE',
      'CIERRE ACTUAL 26/11/26 VENCIMIENTO ACTUAL 10/12/26',
      'SALDO ANTERIOR 150.000,00',
      '12.03.26 004521 * MERCADOLIBRE*TIENDA C.09/12 25.432,10',
      '05.06.26 123456 K FRAVEGA SA C.06/18 45.000,00',
      '21.11.26 778899 NETFLIX.COM USD 9,99',
      '18.10.26 004422 * STEAM C.02/03 USD 15,00',
      'SU PAGO EN PESOS 100.000,00-',
      'IMPUESTO DE SELLOS C.01/02 1.234,00',
    ]));
    expect(p.brand).toBe('Visa');
    expect(p.due).toEqual({ period: '2026-12', day: 10 });
    expect(p.items.map(({ raw: _r, ...x }) => x)).toEqual([
      { description: 'Mercadolibre Tienda', installment: 9, total: 12, amountCents: 2543210, currency: 'ARS' },
      { description: 'Fravega Sa', installment: 6, total: 18, amountCents: 4500000, currency: 'ARS' },
      { description: 'Steam', installment: 2, total: 3, amountCents: 1500, currency: 'USD' },
    ]);
  });

  test('formato Mastercard (fecha con mes en letras, NN/NN suelto)', () => {
    const p = parseStatement(rows([
      'MASTERCARD BLACK   Vto. 08-Ene-27',
      '15-Ago-26 ZARA ARGENTINA 04/06 12.345,67',
      '02/09/26 GARBARINO 03/12 30.000,00',
      '20-Nov-26 FARMACITY 3.210,00',
    ]));
    expect(p.brand).toBe('Mastercard');
    expect(p.due).toEqual({ period: '2027-01', day: 8 });
    expect(p.items.map((i) => [i.description, i.installment, i.total, i.amountCents])).toEqual([
      ['Zara Argentina', 4, 6, 1234567],
      ['Garbarino', 3, 12, 3000000],
    ]);
  });

  test('columnas de pesos y dólares: la moneda sale de la columna del importe', () => {
    const r: TextRow[] = [
      { y: 100, cells: [{ x: 10, str: 'FECHA' }, { x: 60, str: 'DETALLE' }, { x: 400, str: 'PESOS' }, { x: 500, str: 'DÓLARES' }] },
      { y: 90, cells: [{ x: 10, str: '01.10.26' }, { x: 60, str: 'AMAZON C.02/06' }, { x: 505, str: '20,00' }] },
      { y: 80, cells: [{ x: 10, str: '01.10.26' }, { x: 60, str: 'COTO C.02/06' }, { x: 402, str: '8.000,00' }] },
    ];
    const p = parseStatement(r);
    expect(p.items.map((i) => [i.description, i.currency, i.amountCents])).toEqual([['Amazon', 'USD', 2000], ['Coto', 'ARS', 800000]]);
  });

  test('vencimiento en distintos formatos', () => {
    expect(findDuePeriod('Vencimiento: 10/12/2026')).toBe('2026-12');
    expect(findDuePeriod('VTO ACTUAL 05.01.27')).toBe('2027-01');
    expect(findDuePeriod('Vencimiento actual 3 Feb 27')).toBe('2027-02');
    expect(findDuePeriod('sin fecha')).toBeUndefined();
  });

  test('a compra en cuotas: la cuota del resumen se paga en el mes de vencimiento', () => {
    const [it] = parseStatement(rows(['12.03.26 004521 MERCADOLIBRE C.09/12 25.432,10'])).items;
    expect(toInstallment(it, '2026-12', 'Visa', 'x')!).toEqual({
      id: 'x', description: 'Mercadolibre', installmentCents: 2543210, currency: 'ARS',
      totalInstallments: 12, paidInstallments: 8, nextPeriod: '2026-12', card: 'Visa',
    });
  });

  test('marca posibles duplicados con lo ya cargado', () => {
    const items = parseStatement(rows(['12.03.26 MERCADOLIBRE C.09/12 25.432,10', '12.03.26 COTO C.01/03 1.000,00'])).items;
    const out = markDuplicates(items, [{ id: 'e1', description: 'MercadoLibre', installmentCents: 2543210, currency: 'ARS', totalInstallments: 12, paidInstallments: 7, nextPeriod: '2026-11' }]);
    expect(out.map((o) => o.duplicateOf)).toEqual(['e1', undefined]);
  });

  test('formato con columna "Cuota" (9 de 12), vencimiento en tabla y columnas "Monto en pesos/dólares"', () => {
    // Datos inventados con la estructura de un resumen real.
    const c = (x: number, str: string) => ({ x, str });
    const r: TextRow[] = [
      { y: 1, cells: [c(40, 'Resumen Visa')] },
      { y: 2, cells: [c(50, 'En pesos'), c(230, 'En dólares')] }, // recuadro de la primera página, en otras columnas
      { y: 3, cells: [c(67, 'Cierre'), c(140, 'Vencimiento'), c(241, 'Cierre'), c(313, 'Vencimiento'), c(407, 'Próximo'), c(482, 'Próximo')] },
      { y: 4, cells: [c(62, 'anterior'), c(150, 'anterior'), c(240, 'actual'), c(327, 'actual'), c(413, 'cierre'), c(473, 'vencimiento')] },
      { y: 5, cells: [c(60, '01/10/26'), c(148, '09/10/26'), c(234, '29/10/26'), c(320, '11/11/26'), c(406, '26/11/26'), c(481, '04/12/26')] },
      { y: 6, cells: [c(45, 'Fecha'), c(104, 'Descripción'), c(253, 'Cuota'), c(300, 'Comprobante'), c(380, 'Monto en pesos'), c(470, 'Monto en dólares')] },
      { y: 7, cells: [c(45, '05/10/26'), c(104, 'Su pago en pesos'), c(383, '-$ 500.000,00')] },
      { y: 8, cells: [c(45, '09/10/26'), c(104, 'Cr.rg 5617 30% m'), c(392, '-$ 1.000,00')] },
      { y: 9, cells: [c(45, '30/01/26'), c(104, 'Merpago*tiendaejemplo'), c(250, '9 de 12'), c(300, '111111'), c(404, '$ 62.000,50')] },
      { y: 10, cells: [c(45, '04/09/26'), c(104, 'Entradas ejemplo'), c(250, '2 de 3'), c(300, '222222'), c(404, '$ 26.000,00')] },
      { y: 11, cells: [c(45, '10/09/26'), c(104, 'Hosting ejemplo'), c(250, '3 de 3'), c(300, '333333'), c(504, 'U$S 15,00')] },
      { y: 12, cells: [c(45, '06/10/26'), c(104, 'Restaurante ejemplo'), c(300, '444444'), c(404, '$ 24.900,00')] },
      { y: 13, cells: [c(40, 'Copia fiel de carácter informativo'), c(526, '1 de 8')] },
    ];
    const p = parseStatement(r);
    expect(p.brand).toBe('Visa');
    expect(p.due).toEqual({ period: '2026-11', day: 11 }); // vencimiento ACTUAL, no el anterior ni el próximo
    expect(p.items.map((i) => [i.description, i.installment, i.total, i.amountCents, i.currency])).toEqual([
      ['Merpago Tiendaejemplo', 9, 12, 6200050, 'ARS'], // "Merpago" no se confunde con "pago"
      ['Entradas Ejemplo', 2, 3, 2600000, 'ARS'],
      ['Hosting Ejemplo', 3, 3, 1500, 'USD'],
    ]);
  });

  test('resumen ya pagado: la cuota del resumen cuenta como pagada y la próxima va al mes siguiente', () => {
    const it = { description: 'X', installment: 2, total: 3, amountCents: 100, currency: 'ARS' as const, raw: '' };
    expect(toInstallment(it, '2026-11', undefined, 'a', true)).toMatchObject({ paidInstallments: 2, nextPeriod: '2026-12' });
    expect(toInstallment(it, '2026-11', undefined, 'a', false)).toMatchObject({ paidInstallments: 1, nextPeriod: '2026-11' });
    expect(toInstallment({ ...it, installment: 3 }, '2026-11', undefined, 'a', true)).toBeNull(); // ya terminó
  });

  test('¿ya venció el resumen?', () => {
    const due = { period: '2026-11', day: 11 };
    expect(dueAlreadyPassed(due, new Date(2026, 10, 29))).toBe(true);
    expect(dueAlreadyPassed(due, new Date(2026, 10, 11, 12))).toBe(false); // el mismo día todavía no
    expect(dueAlreadyPassed(undefined, new Date())).toBe(false);
  });
});
