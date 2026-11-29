import { emptyData } from '../factory';
import { defaultRange, firstDataPeriod, normalizeRange, projectRange } from '../projection';
import type { AppData, Income } from '../types';

const NOV = '2026-11';
const sueldo = (p: Partial<Income>): Income => ({
  id: 's', name: 'Sueldo', kind: 'fixed', amountCents: 100_000_00, currency: 'ARS', frequency: 'monthly', startPeriod: '2026-01',
  payDay: 5, update: { type: 'none' }, amountChanges: [], overrides: {}, ...p,
});
const data = (patch: Partial<AppData> = {}): AppData => ({ ...emptyData(), ...patch });

describe('rango de meses', () => {
  test('primer mes con datos: el más temprano, contando cuotas ya pagadas', () => {
    expect(firstDataPeriod(data())).toBeNull();
    const d = data({
      incomes: [sueldo({ startPeriod: '2026-03' })],
      installments: [{ id: 'c', description: 'TV', installmentCents: 1, currency: 'ARS', totalInstallments: 6, paidInstallments: 4, nextPeriod: '2026-05' }],
    });
    expect(firstDataPeriod(d)).toBe('2026-01'); // 4 cuotas pagadas antes de mayo
  });

  test('hoy noviembre, datos desde enero: el inicio arranca en enero', () => {
    expect(defaultRange(data({ incomes: [sueldo({})] }), NOV)).toEqual({ from: '2026-01', to: '2027-10' });
  });

  test('sin datos anteriores, arranca hoy y muestra 12 meses', () => {
    expect(defaultRange(data({ incomes: [sueldo({ startPeriod: '2027-02' })] }), NOV)).toEqual({ from: NOV, to: '2027-10' });
    expect(defaultRange(data(), NOV)).toEqual({ from: NOV, to: '2027-10' });
  });

  test('el rango se ajusta: desde ≤ hasta y como máximo 36 meses', () => {
    expect(normalizeRange({ from: '2027-05', to: '2027-01' })).toEqual({ from: '2027-05', to: '2027-05' });
    expect(normalizeRange({ from: '2026-01', to: '2030-01' })).toEqual({ from: '2026-01', to: '2028-12' });
  });

  test('los meses pasados se muestran sin saldo acumulado; el saldo arranca hoy', () => {
    const d = data({
      incomes: [sueldo({})],
      balances: [{ id: 'b', name: 'Banco', kind: 'bank', currency: 'ARS', amountCents: 50_000_00 }],
    });
    const proj = projectRange(d, { from: '2026-01', to: '2027-01' }, NOV, 29);
    expect(proj.months[0].period).toBe('2026-01');
    expect(proj.months[0].totals.ARS.income).toBe(100_000_00);
    expect(proj.months[0].totals.ARS.balance).toBeNull();
    const nov = proj.months.find((m) => m.period === NOV)!;
    expect(nov.collected.map((c) => c.itemId)).toEqual(['s']); // ya cobrado el 5
    expect(nov.totals.ARS.balance).toBe(50_000_00);
    expect(proj.months.find((m) => m.period === '2026-12')!.totals.ARS.balance).toBe(150_000_00);
  });

  test('un rango que empieza después de hoy mantiene el saldo correcto', () => {
    const d = data({
      incomes: [sueldo({})],
      balances: [{ id: 'b', name: 'Banco', kind: 'bank', currency: 'ARS', amountCents: 50_000_00 }],
    });
    const proj = projectRange(d, { from: '2027-02', to: '2027-03' }, NOV, 29);
    expect(proj.months.map((m) => m.period)).toEqual(['2027-02', '2027-03']);
    // nov (ya cobrado) + dic + ene + feb = 50.000 + 3 × 100.000
    expect(proj.months[0].totals.ARS.balance).toBe(350_000_00);
  });

  test('las cuotas ya pagadas aparecen en los meses pasados como reales', () => {
    const d = data({ installments: [{ id: 'c', description: 'TV', installmentCents: 10_00, currency: 'ARS', totalInstallments: 6, paidInstallments: 3, nextPeriod: '2026-12' }] });
    const proj = projectRange(d, { from: '2026-09', to: '2027-03' }, NOV, 29);
    const exp = proj.months.map((m) => [m.period, m.totals.ARS.expense, m.lines[0]?.status.ARS]);
    expect(exp).toEqual([
      ['2026-09', 10_00, 'real'], ['2026-10', 10_00, 'real'],
      ['2026-11', 0, undefined], // pagada este mes: ya está en los saldos
      ['2026-12', 10_00, 'confirmed'], ['2027-01', 10_00, 'confirmed'], ['2027-02', 10_00, 'confirmed'], ['2027-03', 0, undefined],
    ]);
  });
});
