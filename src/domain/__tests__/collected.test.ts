import { emptyData } from '../factory';
import { projectLiquidity } from '../projection';
import { nextUsdPayments } from '../salary';
import type { AppData, Income } from '../types';

const NOV = '2026-11';
const income = (p: Partial<Income>): Income => ({
  id: 'sueldo', name: 'Sueldo', kind: 'fixed', amountCents: 100_000, currency: 'USD', frequency: 'monthly', startPeriod: NOV,
  payDay: 10, fx: { casa: 'bolsa', side: 'buy' }, update: { type: 'none' }, amountChanges: [], overrides: {}, ...p,
});

function data(incomes: Income[], extra: Partial<AppData> = {}): AppData {
  const d = emptyData();
  d.fxQuotes = d.fxQuotes.map((q) => (q.casa === 'bolsa' ? { ...q, current: { compra: 1600, venta: 1700 }, source: 'api' as const } : q));
  d.incomes = incomes;
  return { ...d, ...extra };
}

describe('sueldo ya cobrado este mes', () => {
  test('el 29 de noviembre, con cobro el 10: noviembre no se proyecta y la cotización de hoy va a diciembre', () => {
    const d = data([income({})]);
    const proj = projectLiquidity(d, NOV, 12, 29);
    const nov = proj.months[0];
    expect(nov.lines).toHaveLength(0);
    expect(nov.collected).toEqual([{ itemId: 'sueldo', name: 'Sueldo', payDay: 10, currency: 'USD' }]);
    const dic = proj.months[1].lines[0];
    expect(dic.fx).toMatchObject({ rate: 1600, source: 'current' }); // cotización de hoy
    expect(dic.amounts.ARS).toBe(1000 * 1600 * 100);
    expect(dic.status.ARS).toBe('confirmed');
    const ene = proj.months[2].lines[0];
    expect(ene.fx).toMatchObject({ rate: 1600, source: 'projected' }); // mismo valor de hoy
    expect(ene.status.ARS).toBe('estimated');
    // con simulación de +10%: enero = hoy × 1,10 (diciembre sigue con el valor de hoy)
    const sim = projectLiquidity(d, NOV, 12, 29, 10);
    expect(sim.months[1].lines[0].fx?.rate).toBe(1600);
    expect(sim.months[2].lines[0].fx?.rate).toBe(1760);
  });

  test('si el día de cobro todavía no llegó, noviembre se proyecta con la cotización de hoy', () => {
    const proj = projectLiquidity(data([income({ payDay: 30 })]), NOV, 12, 29);
    expect(proj.months[0].lines[0].fx?.rate).toBe(1600);
    expect(proj.months[1].lines[0].fx?.rate).toBe(1600);
    expect(proj.months[0].collected).toEqual([]);
  });

  test('lo ya cobrado no se suma al saldo (ya está en los saldos cargados)', () => {
    const d = data([income({})], { balances: [{ id: 'b', name: 'Banco', kind: 'bank', currency: 'ARS', amountCents: 500_000_00 }] });
    const proj = projectLiquidity(d, NOV, 12, 29);
    expect(proj.months[0].totals.ARS.balance).toBe(500_000_00);
    expect(proj.months[1].totals.ARS.balance).toBe(500_000_00 + 1000 * 1600 * 100);
  });

  test('el próximo sueldo en dólares es el de diciembre, a la cotización de hoy', () => {
    const d = data([income({})]);
    const [n] = nextUsdPayments(d, projectLiquidity(d, NOV, 12, 29), new Date(2026, 10, 29));
    expect(n.period).toBe('2026-12');
    expect(n.fx?.rate).toBe(1600);
    expect(n.arsCents).toBe(1000 * 1600 * 100);
  });

  test('sin día de hoy (o sin día de cobro) se comporta como antes', () => {
    expect(projectLiquidity(data([income({})]), NOV).months[0].lines).toHaveLength(1);
    expect(projectLiquidity(data([income({ payDay: undefined })]), NOV, 12, 29).months[0].lines).toHaveLength(1);
  });
});
