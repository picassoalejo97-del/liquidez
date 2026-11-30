import { explainChanges } from '../changes';
import { emptyData } from '../factory';
import { projectLiquidity } from '../projection';
import type { AppData } from '../types';

function data(): AppData {
  const d = emptyData();
  d.fxQuotes = d.fxQuotes.map((q) => ({ ...q, current: { compra: 1000, venta: 1000 } }));
  d.incomes = [{
    id: 's', name: 'Sueldo', kind: 'fixed', amountCents: 1_000_000_00, currency: 'ARS', frequency: 'monthly', payDay: 5,
    aguinaldo: true, startPeriod: '2026-01', update: { type: 'none' }, amountChanges: [], overrides: {},
  }];
  d.fixedExpenses = [{
    id: 'alq', name: 'Alquiler', category: 'Vivienda', amountCents: 300_000_00, currency: 'ARS', frequency: 'monthly', dueDay: 10,
    startPeriod: '2026-01', update: { type: 'percent', percent: 10, everyMonths: 12, firstPeriod: '2027-01' }, amountChanges: [], overrides: {},
  }];
  d.installments = [{ id: 'tv', description: 'Televisor', installmentCents: 50_000_00, currency: 'ARS', totalInstallments: 3, paidInstallments: 0, nextPeriod: '2026-11' }];
  return d;
}

const months = (d: AppData) => projectLiquidity(d, '2026-11', 3, undefined, 0, '2026-11').months;

describe('¿por qué cambia?', () => {
  test('diciembre: cobrás aguinaldo', () => {
    const [nov, dec] = months(data());
    const c = explainChanges(data(), nov, dec, 'ARS', '2026-11');
    expect(c.reasons[0]).toEqual({ key: 'aguinaldo:s:ARS', text: 'Cobrás aguinaldo', deltaCents: 500_000_00 });
    expect(c.deltaCents).toBe(500_000_00);
    expect(c.restCents).toBe(0);
  });

  test('enero: sin aguinaldo y sube el alquiler; febrero: termina la cuota', () => {
    const d = data();
    const [, dec, jan, feb] = projectLiquidity(d, '2026-11', 4, undefined, 0, '2026-11').months;
    const c = explainChanges(d, dec, jan, 'ARS', '2026-11');
    expect(c.reasons.map((r) => [r.text, r.deltaCents])).toEqual([
      ['Sin aguinaldo este mes', -500_000_00],
      ['Alquiler sube 10%', -30_000_00],
    ]);
    expect(c.deltaCents).toBe(-530_000_00);
    expect(explainChanges(d, jan, feb, 'ARS', '2026-11').reasons.map((r) => r.text)).toEqual(['Terminás de pagar Televisor']);
  });

  test('tarjeta: explica qué cambió dentro del resumen', () => {
    const d = data();
    d.cards = [{ id: 'v', name: 'Visa', closingDay: 25, dueDay: 5, usdPayment: 'pesos' }];
    d.installments = [{ ...d.installments[0], cardId: 'v', totalInstallments: 2 }];
    d.cardSubscriptions = [{ id: 'av', cardId: 'v', name: 'Antivirus', amountCents: 20_000_00, currency: 'ARS', frequency: 'annual', chargeDay: 1, startPeriod: '2026-12' }];
    const [, dec, jan] = months(d);
    const c = explainChanges(d, dec, jan, 'ARS', '2026-11');
    expect(c.reasons.find((r) => r.key === 'card:v:ARS')).toEqual({
      key: 'card:v:ARS', text: 'Visa: termina Televisor y se cobra Antivirus', deltaCents: 30_000_00,
    });
  });

  test('sin cambios: sin motivos', () => {
    const d = data();
    d.incomes[0].aguinaldo = false;
    d.installments = [];
    const [m1, m2] = projectLiquidity(d, '2027-02', 2, undefined, 0, '2026-11').months;
    expect(explainChanges(d, m1, m2, 'ARS', '2026-11')).toEqual({ deltaCents: 0, reasons: [], restCents: 0 });
  });
});
