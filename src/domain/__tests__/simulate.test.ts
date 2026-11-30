import { monthHealth, monthMargin } from '../margin';
import { projectLiquidity } from '../projection';
import { emptyData } from '../factory';
import { lastPaymentPeriod, monthlyAmount, simulate, toItem, type Hypothetical } from '../simulate';
import type { AppData } from '../types';

function data(): AppData {
  const d = emptyData();
  d.fxQuotes = d.fxQuotes.map((q) => ({ ...q, current: { compra: 1000, venta: 1000 } }));
  d.incomes = [{
    id: 's', name: 'Sueldo', kind: 'fixed', amountCents: 1_000_000_00, currency: 'ARS', frequency: 'monthly', payDay: 5,
    aguinaldo: false, startPeriod: '2026-01', update: { type: 'none' }, amountChanges: [], overrides: {},
  }];
  d.fixedExpenses = [{
    id: 'alq', name: 'Alquiler', category: 'Vivienda', amountCents: 800_000_00, currency: 'ARS', frequency: 'monthly',
    startPeriod: '2026-01', update: { type: 'fixed' }, amountChanges: [], overrides: {},
  }];
  return d;
}

const range = { from: '2026-12', to: '2027-11' };
const h = (over: Partial<Hypothetical>): Hypothetical => ({
  kind: 'cuotas', name: 'Heladera', currency: 'ARS', amountCents: 1_200_000_00, count: 12, firstPeriod: '2026-12', ...over,
});

describe('¿me lo puedo permitir?', () => {
  test('cuotas que entran: todos los meses siguen en positivo', () => {
    const r = simulate(data(), h({}), range, '2026-11', undefined, 'ARS');
    expect(monthlyAmount(h({}))).toBe(100_000_00);
    expect(r.rows).toHaveLength(12);
    expect(r.rows[0]).toMatchObject({ period: '2026-12', before: 200_000_00, after: 100_000_00 });
    expect(r.verdict).toBe('ok');
    expect(r.worst?.after).toBe(100_000_00);
  });

  test('cuotas que no entran: meses en negativo', () => {
    const r = simulate(data(), h({ count: 4 }), range, '2026-11', undefined, 'ARS');
    expect(r.verdict).toBe('no');
    expect(r.negative).toEqual(['2026-12', '2027-01', '2027-02', '2027-03']);
    expect(r.worst?.after).toBe(-100_000_00);
  });

  test('margen de seguridad: queda corto aunque no sea negativo', () => {
    // Ingresos 1.000.000, gastos 800.000: quedan 200.000. Un viaje de 150.000 deja 50.000,
    // menos que el 10% de los ingresos (100.000).
    const viaje = h({ kind: 'unico', amountCents: 150_000_00, firstPeriod: '2027-03' });
    const r = simulate(data(), viaje, range, '2026-11', undefined, 'ARS');
    expect(r.verdict).toBe('tight');
    expect(r.short).toEqual(['2027-03']);
    expect(r.rows[0].margin).toBe(100_000_00);
    // Con un margen fijo de 40.000, entra.
    const d = data();
    d.settings = { ...d.settings, safetyMargin: { type: 'amount', amountCents: 40_000_00 } };
    expect(simulate(d, viaje, range, '2026-11', undefined, 'ARS').verdict).toBe('ok');
    // Con 600.000 queda en negativo.
    expect(simulate(data(), { ...viaje, amountCents: 600_000_00 }, range, '2026-11', undefined, 'ARS').verdict).toBe('no');
  });

  test('pago único y gasto mensual', () => {
    expect(simulate(data(), h({ kind: 'unico', amountCents: 150_000_00, firstPeriod: '2027-03' }), range, '2026-11', undefined, 'ARS').rows)
      .toEqual([expect.objectContaining({ period: '2027-03', after: 50_000_00, margin: 100_000_00 })]);
    const mensual = h({ kind: 'mensual', amountCents: 50_000_00, count: 0, firstPeriod: '2027-01' });
    expect(lastPaymentPeriod(mensual)).toBeUndefined();
    const r = simulate(data(), mensual, range, '2026-11', undefined, 'ARS');
    expect(r.rows.map((x) => x.period)[0]).toBe('2027-01');
    expect(r.rows).toHaveLength(11);
  });

  test('extiende el rango hasta la última cuota', () => {
    const r = simulate(data(), h({ count: 24, amountCents: 2_400_000_00 }), range, '2026-11', undefined, 'ARS');
    expect(r.rows.at(-1)?.period).toBe('2028-11');
  });

  test('con tarjeta: se suma a su resumen', () => {
    const d = data();
    d.cards = [{ id: 'v', name: 'Visa', closingDay: 25, dueDay: 5, usdPayment: 'pesos' }];
    const x = toItem(h({ cardId: 'v' }), 'id1');
    expect(x).toMatchObject({ collection: 'installments', item: { cardId: 'v', installmentCents: 100_000_00, totalInstallments: 12, nextPeriod: '2026-12' } });
    const r = simulate(d, h({ cardId: 'v' }), range, '2026-11', undefined, 'ARS');
    expect(r.after.months[0].lines.find((l) => l.itemType === 'card')?.originalCents).toBe(100_000_00);
  });

  test('saldo acumulado más bajo', () => {
    const d = data();
    d.balances = [{ id: 'b', name: 'Banco', kind: 'bank', currency: 'ARS', amountCents: 50_000_00 }];
    const r = simulate(d, h({ count: 4 }), range, '2026-11', undefined, 'ARS');
    expect(r.lowestBalance).toBeTruthy();
  });
});

describe('margen de seguridad', () => {
  test('mes justo, negativo u holgado; monto fijo en USD', () => {
    const d = data();
    const m = projectLiquidity(d, '2026-12', 1, undefined, 0, '2026-11').months[0];
    expect(monthMargin(d.settings, m, 'ARS')).toBe(100_000_00);
    expect(monthHealth(d.settings, m, 'ARS')).toBe('ok'); // sobran 200.000
    d.settings = { ...d.settings, safetyMargin: { type: 'percent', percent: 25 } };
    expect(monthHealth(d.settings, m, 'ARS')).toBe('tight');
    d.settings = { ...d.settings, safetyMargin: { type: 'amount', amountCents: 100_000_00 } };
    expect(monthMargin(d.settings, m, 'USD')).toBe(100_00); // a $1000
  });
});
