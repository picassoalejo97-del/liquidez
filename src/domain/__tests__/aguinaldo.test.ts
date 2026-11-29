import { emptyData } from '../factory';
import { lineKey, projectLiquidity } from '../projection';
import type { AppData, Income } from '../types';

function salary(over: Partial<Income> = {}): Income {
  return {
    id: 's', name: 'Sueldo', kind: 'fixed', amountCents: 1_000_000_00, currency: 'ARS', frequency: 'monthly', payDay: 5,
    aguinaldo: true, startPeriod: '2026-01', update: { type: 'none' }, amountChanges: [], overrides: {}, ...over,
  };
}

function data(inc: Income): AppData {
  const d = emptyData();
  d.fxQuotes = d.fxQuotes.map((q) => ({ ...q, current: { compra: 1000, venta: 1000 } }));
  d.incomes = [inc];
  return d;
}

const sac = (d: AppData, p: string, today = '2026-11', day?: number) =>
  projectLiquidity(d, p, 1, day, 0, today).months[0].lines.find((l) => l.itemType === 'aguinaldo');

describe('aguinaldo', () => {
  test('medio sueldo en junio (30) y diciembre (18), línea aparte', () => {
    const d = data(salary());
    const dec = sac(d, '2026-12')!;
    expect(dec).toMatchObject({ originalCents: 500_000_00, day: 18, name: 'Aguinaldo · Sueldo', direction: 'in' });
    expect(lineKey(dec)).toBe('aguinaldo:s');
    expect(sac(d, '2027-06')).toMatchObject({ originalCents: 500_000_00, day: 30 });
    expect(sac(d, '2027-01')).toBeUndefined();
  });

  test('sin aguinaldo o sin responder: no se suma', () => {
    expect(sac(data(salary({ aguinaldo: false })), '2026-12')).toBeUndefined();
    expect(sac(data(salary({ aguinaldo: undefined })), '2026-12')).toBeUndefined();
  });

  test('toma el mejor sueldo del semestre (con aumento), por mes trabajado', () => {
    // +10% en lo cobrado desde octubre: a mes vencido, octubre trabajado se cobra en noviembre.
    const d = data(salary({ update: { type: 'percent', percent: 10, everyMonths: 12, firstPeriod: '2026-10' } }));
    expect(sac(d, '2026-12')!.originalCents).toBe(550_000_00);
    expect(sac(d, '2026-12')!.explanation).toContain('50% del mejor sueldo del semestre');
  });

  test('no incluye importes cargados a mano de un mes', () => {
    const d = data(salary({ overrides: { '2026-09': { amountCents: 3_000_000_00 } } }));
    expect(sac(d, '2026-12')!.originalCents).toBe(500_000_00);
  });

  test('ya cobrado este mes: no se proyecta y figura como cobrado', () => {
    const d = data(salary());
    const m = projectLiquidity(d, '2026-12', 1, 20, 0, '2026-12').months[0];
    expect(m.lines.some((l) => l.itemType === 'aguinaldo')).toBe(false);
    expect(m.collected.map((c) => c.name)).toContain('Aguinaldo · Sueldo');
  });

  test('termina el trabajo antes: no hay aguinaldo después', () => {
    expect(sac(data(salary({ endPeriod: '2026-10' })), '2026-12')).toBeUndefined();
  });
});
