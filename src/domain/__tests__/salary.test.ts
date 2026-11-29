import { emptyData } from '../factory';
import { projectLiquidity } from '../projection';
import { nextUsdPayments } from '../salary';
import type { Income } from '../types';

const income = (p: Partial<Income>): Income => ({
  id: 'i', name: 'Freelance', kind: 'fixed', amountCents: 80_000, currency: 'USD', frequency: 'monthly', startPeriod: '2026-11',
  fx: { casa: 'bolsa', side: 'buy' }, update: { type: 'none' }, amountChanges: [], overrides: {}, ...p,
});

function data(incomes: Income[]) {
  const d = emptyData();
  d.fxQuotes = d.fxQuotes.map((q) => (q.casa === 'bolsa' ? { ...q, current: { compra: 1600, venta: 1700 }, source: 'api', monthlyChangePct: 5 } : q));
  d.incomes = incomes;
  return d;
}

describe('próximo cobro en dólares', () => {
  test('se convierte con la cotización de hoy del dólar y valor elegidos', () => {
    const d = data([income({ payDay: 30 })]);
    const [n] = nextUsdPayments(d, projectLiquidity(d, '2026-11', 12, 29), new Date(2026, 10, 29));
    expect(n.period).toBe('2026-11');
    expect(n.fx?.rate).toBe(1600);
    expect(n.arsCents).toBe(800 * 1600 * 100);
  });

  test('si el día de cobro ya pasó, es el mes que viene, pero igual con la cotización de hoy', () => {
    const d = data([income({ payDay: 5, fx: { casa: 'bolsa', side: 'avg' } })]);
    const [n] = nextUsdPayments(d, projectLiquidity(d, '2026-11', 12, 29), new Date(2026, 10, 29));
    expect(n.period).toBe('2026-12');
    expect(n.fx?.rate).toBe(1650); // no 1650 × 1,05: el próximo sueldo usa el valor de hoy
    expect(n.arsCents).toBe(800 * 1650 * 100);
  });

  test('ingresos en pesos no aparecen; sin datos del dólar no se inventa el valor', () => {
    const d = data([income({ id: 'a', currency: 'ARS' }), income({ id: 'b', fx: { casa: 'cripto', side: 'sell' } })]);
    const out = nextUsdPayments(d, projectLiquidity(d, '2026-11', 12, 29), new Date(2026, 10, 29));
    expect(out.map((x) => x.income.id)).toEqual(['b']);
    expect(out[0].arsCents).toBeNull();
  });
});
