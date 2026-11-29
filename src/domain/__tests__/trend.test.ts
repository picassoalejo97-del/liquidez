import { effectiveChange } from '../assumptions';
import { emptyData } from '../factory';
import { projectLiquidity } from '../projection';
import { applyTrends, computeTypicalTrend, median, minusMonths, type HistoryPoint } from '../trend';
import type { FxQuote, FxTrend } from '../types';

/** Puntos mensuales a partir de valores (compra = venta = valor). */
const series = (values: number[]): HistoryPoint[] =>
  values.map((v, i) => ({ fecha: `2026-${String(i + 1).padStart(2, '0')}-15`, compra: v, venta: v }));

const trend = (monthlyPct: number): FxTrend => ({
  method: 'median', monthlyPct, monthlyChanges: [], fromDate: 'a', fromValue: 1, toDate: 'b', toValue: 1,
});

describe('tendencia histórica (variación típica)', () => {
  test('mediana', () => {
    expect(median([3, 1, 2])).toBe(2);
    expect(median([4, 1, 3, 2])).toBe(2.5);
  });

  test('con subas parejas da esa suba', () => {
    const t = computeTypicalTrend(series([1000, 1020, 1040.4, 1061.21]))!;
    expect(t.monthlyPct).toBe(2);
    expect(t.monthlyChanges).toEqual([2, 2, 2]);
    expect(t).toMatchObject({ method: 'median', fromValue: 1000, toValue: 1061.21 });
  });

  test('una devaluación aislada no arrastra la tendencia', () => {
    // +2%, +2%, +50% (devaluación), +2%, +2%, +2%
    const v = [1000];
    for (const c of [2, 2, 50, 2, 2, 2]) v.push(v[v.length - 1] * (1 + c / 100));
    const t = computeTypicalTrend(series(v))!;
    expect(t.monthlyPct).toBe(2);
    expect(Math.max(...t.monthlyChanges)).toBe(50);
    // el promedio compuesto hubiera dado más del 8% mensual
    const compound = (Math.pow(v[6] / v[0], 1 / 6) - 1) * 100;
    expect(compound).toBeGreaterThan(8);
  });

  test('usa el promedio entre compra y venta', () => {
    const t = computeTypicalTrend([
      { fecha: '2026-01-15', compra: 990, venta: 1010 },
      { fecha: '2026-02-15', compra: 1090, venta: 1110 },
      { fecha: '2026-03-15', compra: 1200, venta: 1220 },
    ])!;
    expect(t.fromValue).toBe(1000);
    expect(t.monthlyChanges).toEqual([10, 10]);
  });

  test('sin datos suficientes no calcula', () => {
    expect(computeTypicalTrend(series([1000, 1010]))).toBeNull();
    expect(computeTypicalTrend(series([0, 1000, 1010]))).toBeNull();
  });

  test('restar meses respeta fin de mes', () => {
    expect(minusMonths('2026-11-29', 6)).toBe('2026-05-29');
    expect(minusMonths('2026-03-31', 1)).toBe('2026-02-28');
    expect(minusMonths('2026-01-15', 12)).toBe('2025-01-15');
  });

  const quote = (patch: Partial<FxQuote>): FxQuote => ({
    casa: 'blue', current: { compra: 1000, venta: 1000 }, source: 'api', monthlyChangePct: 1, overrides: {},
    trends: { 3: trend(3), 6: trend(2) },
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
    const trends = { oficial: { 6: trend(2) } };
    const a = applyTrends(d, trends, 'now')!;
    expect(a.fxQuotes[0].trends?.[6]?.monthlyPct).toBe(2);
    expect(applyTrends(a, trends, 'later')).toBeNull();
  });
});
