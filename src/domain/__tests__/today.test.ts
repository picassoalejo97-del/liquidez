import { emptyData } from '../factory';
import { projectRange } from '../projection';
import { balancesAgeDays, nextIncome, untilNextPay, upcomingPayments } from '../today';
import type { AppData } from '../types';

const NOV = '2026-11';
function data(patch: Partial<AppData> = {}): AppData {
  return {
    ...emptyData(),
    incomes: [{ id: 's', name: 'Sueldo', kind: 'fixed', amountCents: 1_000_000_00, currency: 'ARS', frequency: 'monthly', startPeriod: NOV, payDay: 5, update: { type: 'none' }, amountChanges: [], overrides: {} }],
    fixedExpenses: [
      { id: 'alq', name: 'Alquiler', category: 'Vivienda', amountCents: 400_000_00, currency: 'ARS', frequency: 'monthly', dueDay: 10, startPeriod: NOV, update: { type: 'fixed' }, amountChanges: [], overrides: {} },
      { id: 'luz', name: 'Luz', category: 'Servicios', amountCents: 30_000_00, currency: 'ARS', frequency: 'monthly', dueDay: 2, startPeriod: NOV, update: { type: 'fixed' }, amountChanges: [], overrides: {} },
    ],
    debts: [{ id: 'pr', name: 'Préstamo', installmentCents: 100_000_00, currency: 'ARS', remainingInstallments: 6, nextPeriod: NOV, dueDay: 15 }],
    balances: [{ id: 'b', name: 'Banco', kind: 'bank', currency: 'ARS', amountCents: 900_000_00 }],
    ...patch,
  };
}
const near = (d: AppData, day = 29) => projectRange(d, { from: NOV, to: '2026-12' }, NOV, day);

describe('este mes y próximo cobro', () => {
  test('próximo cobro: el sueldo del 5 de diciembre (el de noviembre ya se cobró)', () => {
    const p = near(data());
    expect(nextIncome(p.months, NOV, 29, 'ARS')).toEqual({ period: '2026-12', day: 5, names: ['Sueldo'], amountCents: 1_000_000_00 });
  });

  test('te quedan: saldo − gastos sin pagar de este mes − los de diciembre que vencen antes del 5', () => {
    const r = untilNextPay(near(data()), 29, 'ARS');
    // pendiente: noviembre (alquiler 400.000, luz 30.000, préstamo 100.000) + luz de diciembre (vence el 2, antes del cobro)
    expect(r.pending.map((i) => `${i.line.name} ${i.period}`)).toEqual(['Luz 2026-11', 'Alquiler 2026-11', 'Préstamo 2026-11', 'Luz 2026-12']);
    expect(r.pendingTotal).toBe(560_000_00);
    expect(r.available).toBe(340_000_00);
  });

  test('lo marcado como pagado ya no se descuenta y queda como real', () => {
    const d = data({ paidItems: { [NOV]: ['fixed:alq', 'debt:pr'] } });
    const p = near(d);
    const r = untilNextPay(p, 29, 'ARS');
    expect(r.pendingTotal).toBe(60_000_00);
    expect(r.available).toBe(840_000_00);
    const alq = p.months[0].lines.find((l) => l.itemId === 'alq')!;
    expect(alq).toMatchObject({ paid: true, status: { ARS: 'real', USD: 'real' } });
    // y no se vuelve a restar del saldo proyectado
    expect(p.months[0].totals.ARS.balance).toBe(900_000_00 - 30_000_00);
  });

  test('sin saldos: muestra lo pendiente pero no inventa cuánto queda', () => {
    const r = untilNextPay(near(data({ balances: [] })), 29, 'ARS');
    expect(r.balance).toBeNull();
    expect(r.available).toBeNull();
    expect(r.pendingTotal).toBe(560_000_00);
  });

  test('próximos pagos grandes, ordenados por fecha', () => {
    const items = upcomingPayments(near(data()), 'ARS', 3);
    expect(items.map((i) => `${i.line.name} ${i.period}`)).toEqual(['Alquiler 2026-11', 'Préstamo 2026-11', 'Alquiler 2026-12']);
  });
});

describe('antigüedad de los saldos', () => {
  const now = new Date('2026-11-29T12:00:00Z');
  test('sin saldos, sin fecha y con fechas', () => {
    expect(balancesAgeDays([], now)).toBeNull();
    expect(balancesAgeDays([{ updatedAt: '2026-11-28T12:00:00Z' }, {}], now)).toBe(Infinity);
    expect(balancesAgeDays([{ updatedAt: '2026-11-28T12:00:00Z' }, { updatedAt: '2026-11-10T12:00:00Z' }], now)).toBe(19);
    expect(balancesAgeDays([{ updatedAt: '2026-11-29T08:00:00Z' }], now)).toBe(0);
  });
});
