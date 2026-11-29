import { CONVENIOS } from '../../data/convenios';
import { resolveAgreement } from '../agreements';
import { emptyData } from '../factory';
import { isPeriod } from '../period';
import { projectLiquidity } from '../projection';
import type { AppData, Income, SalaryAgreement } from '../types';

const sueldo = (p: Partial<Income>): Income => ({
  id: 's', name: 'Sueldo', kind: 'fixed', amountCents: 1_000_000_00, currency: 'ARS', frequency: 'monthly',
  startPeriod: '2026-09', update: { type: 'agreement', agreementId: 'a' }, amountChanges: [], overrides: {}, ...p,
});
const convenio = (catalogId: string, patch: Partial<SalaryAgreement> = {}): SalaryAgreement => ({
  id: 'a', name: catalogId, catalogId, increases: [], futureEstimate: null, ...patch,
});
function ingresos(d: AppData, from = '2026-09', n = 6) {
  return projectLiquidity(d, from, n).months.map((m) => [m.period, m.totals.ARS.income]);
}

describe('catálogo de convenios', () => {
  test('cada convenio tiene fuentes y datos válidos', () => {
    expect(CONVENIOS.length).toBeGreaterThanOrEqual(10);
    expect(new Set(CONVENIOS.map((c) => c.id)).size).toBe(CONVENIOS.length);
    for (const c of CONVENIOS) {
      expect(c.sources.length).toBeGreaterThan(0);
      for (const s of c.sources) expect(s.url).toMatch(/^https?:\/\//);
      for (const i of c.increases) {
        expect(isPeriod(i.period)).toBe(true);
        expect(i.pct).toBeGreaterThan(0);
        expect(i.pct).toBeLessThan(30);
      }
      for (const b of c.bonuses) {
        expect(isPeriod(b.period)).toBe(true);
        expect(b.amountCents).toBeGreaterThan(0);
      }
      if (c.inflationIndexedFrom) expect(isPeriod(c.inflationIndexedFrom)).toBe(true);
    }
  });

  test('a mes vencido: el aumento de noviembre se cobra en diciembre (ej.: 1,6% → $100.000 pasa a $101.600)', () => {
    // Estatales nacionales: +1,6% en noviembre (mes trabajado). Sueldo cobrado en noviembre: $100.000.
    const d = { ...emptyData(), incomes: [sueldo({ amountCents: 100_000_00, startPeriod: '2026-11' })], agreements: [convenio('estatales-apn', { includeBonuses: false })] };
    expect(ingresos(d, '2026-11', 3)).toEqual([
      ['2026-11', 100_000_00], // lo cobrado en noviembre es lo trabajado en octubre
      ['2026-12', 101_600_00], // el 1,6% de noviembre se cobra en diciembre
      ['2027-01', 103_124_00], // el 1,5% de diciembre se cobra en enero
    ]);
  });

  test('Comercio (a mes vencido): 1,9% sobre la escala de septiembre y bonos de octubre y noviembre, cobrados el mes siguiente', () => {
    const d = { ...emptyData(), incomes: [sueldo({})], agreements: [convenio('comercio')] };
    expect(ingresos(d)).toEqual([
      ['2026-09', 1_000_000_00],
      ['2026-10', 1_000_000_00],
      ['2026-11', 1_019_000_00 + 25_000_00], // sueldo de octubre
      ['2026-12', 1_038_000_00 + 25_000_00], // sueldo de noviembre
      ['2027-01', 1_057_000_00], // sueldo de diciembre
      ['2027-02', 1_057_000_00], // sin acuerdo publicado: no sube
    ]);
  });

  test('si cobra en el mismo mes que trabaja, el aumento se aplica en ese mes', () => {
    const d = { ...emptyData(), incomes: [sueldo({ salaryLag: 0 })], agreements: [convenio('comercio')] };
    expect(ingresos(d)[1]).toEqual(['2026-10', 1_019_000_00 + 25_000_00]);
  });

  test('sin bonos si el usuario los desactiva', () => {
    const d = { ...emptyData(), incomes: [sueldo({})], agreements: [convenio('comercio', { includeBonuses: false })] };
    expect(ingresos(d)[2]).toEqual(['2026-11', 1_019_000_00]);
  });

  test('UOM: tramos y sumas no remunerativas, cobrados el mes siguiente', () => {
    const d = { ...emptyData(), incomes: [sueldo({ startPeriod: '2026-11' })], agreements: [convenio('uom-rama17')] };
    const inc = projectLiquidity(d, '2026-11', 3).months.map((m) => m.totals.ARS.income);
    // nov: suma de octubre ($30.000) · dic: suma de noviembre ($50.000) · ene: +4% de diciembre y suma de diciembre ($40.000)
    expect(inc).toEqual([1_000_000_00 + 30_000_00, 1_000_000_00 + 50_000_00, 1_040_000_00 + 40_000_00]);
  });

  test('los bonos no se suman a ingresos en dólares', () => {
    const d = { ...emptyData(), incomes: [sueldo({ startPeriod: '2026-11', currency: 'USD', amountCents: 1_000_00 })], agreements: [convenio('uom-rama17')] };
    d.fxQuotes = d.fxQuotes.map((q) => (q.casa === 'oficial' ? { ...q, current: { compra: 1000, venta: 1000 }, source: 'api' as const } : q));
    expect(projectLiquidity(d, '2026-11', 1).months[0].lines[0].originalCents).toBe(1_000_00);
  });

  test('Bancarios: el 2,2% de octubre se cobra en noviembre; desde el sueldo de noviembre, inflación estimada', () => {
    const d = { ...emptyData(), incomes: [sueldo({ startPeriod: '2026-10' })], agreements: [convenio('bancarios')] };
    d.settings = { ...d.settings, inflationSource: 'manual', inflationMonthlyPct: 2 };
    const lines = projectLiquidity(d, '2026-10', 3).months.map((m) => m.lines[0]);
    expect(lines.map((l) => l.amounts.ARS)).toEqual([1_000_000_00, 1_022_000_00, 1_042_440_00]);
    expect(lines.map((l) => l.status.ARS)).toEqual(['confirmed', 'confirmed', 'estimated']);
  });

  test('los aumentos propios se suman en los meses que el catálogo no cubre', () => {
    const r = resolveAgreement(convenio('uocra', { increases: [
      { id: 'x', period: '2026-11', percent: 99, status: 'estimated' }, // pisaría al catálogo: se ignora
      { id: 'y', period: '2027-01', percent: 2, status: 'estimated' },
    ] }));
    expect(r.increases.map((i) => [i.period, i.percent])).toEqual([['2026-09', 1.9], ['2026-10', 1.8], ['2026-11', 1.7], ['2027-01', 2]]);
  });
});
