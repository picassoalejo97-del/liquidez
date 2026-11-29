import { emptyData } from '../factory';
import { annualToMonthly, applyInflationRef, computeInflationDefault, effectiveInflationPct } from '../inflation';
import { projectLiquidity } from '../projection';

// Inflación interanual INDEC, nov-2025 a oct-2026 (más un dato viejo que no debe contar).
const SERIE = [
  ['2025-10-31', 31.3], ['2025-11-30', 31.4], ['2025-12-31', 31.5], ['2026-01-31', 32.4], ['2026-02-28', 33.1],
  ['2026-03-31', 32.6], ['2026-04-30', 32.4], ['2026-05-31', 33.2], ['2026-06-30', 33.5], ['2026-07-31', 33.8],
  ['2026-08-31', 33.5], ['2026-09-30', 33.4], ['2026-10-31', 33.1],
].map(([fecha, valor]) => ({ fecha: fecha as string, valor: valor as number }));

describe('inflación por defecto', () => {
  test('interanual → mensual compuesto', () => {
    expect(annualToMonthly(12.68)).toBeCloseTo(1, 2);
    expect(annualToMonthly(0)).toBe(0);
  });

  test('promedio de la interanual de los últimos 12 meses y su equivalente mensual', () => {
    const ref = computeInflationDefault(SERIE, 'hoy')!;
    expect(ref).toEqual({ annualAvgPct: 32.83, monthlyPct: 2.39, fromPeriod: '2025-11', toPeriod: '2026-10', computedAt: 'hoy' });
  });

  test('con menos de 12 datos no calcula', () => {
    expect(computeInflationDefault(SERIE.slice(0, 5), 'hoy')).toBeNull();
  });

  test('por defecto se usa la automática; "a mano" usa el valor cargado', () => {
    const d = emptyData();
    d.settings.inflationMonthlyPct = 5;
    expect(effectiveInflationPct(d.settings)).toBe(5); // todavía sin dato automático
    const withRef = applyInflationRef(d, computeInflationDefault(SERIE, 'hoy')!)!;
    expect(effectiveInflationPct(withRef.settings)).toBe(2.39);
    expect(effectiveInflationPct({ ...withRef.settings, inflationSource: 'manual' })).toBe(5);
    expect(applyInflationRef(withRef, computeInflationDefault(SERIE, 'mañana')!)).toBeNull(); // sin cambios
  });

  test('la proyección de gastos con evolución estimada usa la inflación automática', () => {
    const d = applyInflationRef(emptyData(), computeInflationDefault(SERIE, 'hoy')!)!;
    d.fixedExpenses = [{
      id: 'e', name: 'Servicios', category: 'Servicios', amountCents: 100_000_00, currency: 'ARS', frequency: 'monthly',
      startPeriod: '2026-11', update: { type: 'inflation' }, amountChanges: [], overrides: {},
    }];
    const exp = projectLiquidity(d, '2026-11').months.map((m) => m.totals.ARS.expense);
    expect(exp.slice(0, 3)).toEqual([100_000_00, 102_390_00, 104_837_12]);
  });
});
