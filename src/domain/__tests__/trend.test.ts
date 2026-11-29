import { effectiveChange } from '../assumptions';
import { emptyData } from '../factory';
import { projectLiquidity } from '../projection';
import { applyTrends, computeTrend, minusMonths } from '../trend';
import type { FxQuote } from '../types';

describe('tendencia histórica', () => {
  test('variación mensual compuesta sobre el promedio de compra y venta', () => {
    // promedio 1000 → 1210 en 60 días (1,97 meses)
    const t = computeTrend({ fecha: '2026-01-01', compra: 990, venta: 1010 }, { fecha: '2026-03-02', compra: 1200, venta: 1220 })!;
    expect(t.fromValue).toBe(1000);
    expect(t.toValue).toBe(1210);
    expect(t.monthlyPct).toBe(10.15); // 60 días = 1,97 meses
  });

  test('sin datos suficientes no calcula', () => {
    expect(computeTrend({ fecha: '2026-01-01', compra: 1, venta: 1 }, { fecha: '2026-01-05', compra: 2, venta: 2 })).toBeNull();
    expect(computeTrend({ fecha: '2026-01-01', compra: 0, venta: 0 }, { fecha: '2026-06-01', compra: 2, venta: 2 })).toBeNull();
  });

  test('restar meses respeta fin de mes', () => {
    expect(minusMonths('2026-11-29', 6)).toBe('2026-05-29');
    expect(minusMonths('2026-03-31', 1)).toBe('2026-02-28');
    expect(minusMonths('2026-01-15', 12)).toBe('2025-01-15');
  });

  const quote = (patch: Partial<FxQuote>): FxQuote => ({
    casa: 'blue', current: { compra: 1000, venta: 1000 }, source: 'api', monthlyChangePct: 1, overrides: {},
    trends: {
      3: { monthlyPct: 3, fromDate: 'a', fromValue: 1, toDate: 'b', toValue: 1 },
      6: { monthlyPct: 2, fromDate: 'a', fromValue: 1, toDate: 'b', toValue: 1 },
    },
    ...patch,
  });

  test('por defecto se usa la tendencia de la ventana elegida; a mano usa el porcentaje propio', () => {
    expect(effectiveChange(quote({}), 6)).toEqual({ pct: 2, fromTrend: true });
    expect(effectiveChange(quote({}), 3)).toEqual({ pct: 3, fromTrend: true });
    expect(effectiveChange(quote({}), 12)).toEqual({ pct: 1, fromTrend: false }); // no hay tendencia de 12
    expect(effectiveChange(quote({ changeMode: 'manual' }), 6)).toEqual({ pct: 1, fromTrend: false });
  });

  test('la proyección usa la tendencia de cada dólar', () => {
    const d = emptyData();
    d.fxQuotes = d.fxQuotes.map((q) => (q.casa === 'blue' ? quote({}) : q));
    d.settings.fxTrendMonths = 6;
    d.incomes = [{
      id: 'i', name: 'USD', kind: 'fixed', amountCents: 10_000, currency: 'USD', frequency: 'monthly', startPeriod: '2027-01',
      fx: { casa: 'blue', side: 'sell' }, update: { type: 'none' }, amountChanges: [], overrides: {},
    }];
    const ars = projectLiquidity(d, '2027-01').months.map((m) => m.lines[0].amounts.ARS);
    expect(ars.slice(0, 3)).toEqual([100_000_00, 102_000_00, 104_040_00]);
  });

  test('guardar tendencias solo cambia los datos si hay algo nuevo', () => {
    const d = emptyData();
    const trends = { oficial: { 6: { monthlyPct: 2, fromDate: 'a', fromValue: 1, toDate: 'b', toValue: 2 } } };
    const a = applyTrends(d, trends, 'now')!;
    expect(a.fxQuotes[0].trends?.[6]?.monthlyPct).toBe(2);
    expect(applyTrends(a, trends, 'later')).toBeNull();
  });
});
