import { buildAlerts } from '../alerts';
import { emptyData } from '../factory';
import { projectRange } from '../projection';
import type { AppData } from '../types';

const money = (c: number) => `$ ${c / 100}`;

function data(): AppData {
  const d = emptyData();
  d.fxQuotes = d.fxQuotes.map((q) => ({ ...q, current: { compra: 1000, venta: 1000 } }));
  d.fixedExpenses = [
    { id: 'alq', name: 'Alquiler', category: 'Vivienda', amountCents: 500_00, currency: 'ARS', frequency: 'monthly', dueDay: 10, startPeriod: '2026-01', update: { type: 'fixed' }, amountChanges: [], overrides: {} },
    { id: 'luz', name: 'Luz', category: 'Servicios', amountCents: 50_00, currency: 'ARS', frequency: 'monthly', dueDay: 12, startPeriod: '2026-01', update: { type: 'fixed' }, amountChanges: [], overrides: {} },
    { id: 'gim', name: 'Gimnasio', category: 'Otros', amountCents: 30_00, currency: 'ARS', frequency: 'monthly', dueDay: 20, startPeriod: '2026-01', update: { type: 'fixed' }, amountChanges: [], overrides: {} },
  ];
  d.incomes = [{ id: 'sue', name: 'Sueldo', amountCents: 1000_00, currency: 'ARS', frequency: 'monthly', payDay: 11, startPeriod: '2026-01', update: { type: 'none' }, amountChanges: [], overrides: {} } as unknown as AppData['incomes'][number]];
  return d;
}

const run = (d: AppData, day: number) => buildAlerts(d, projectRange(d, { from: '2026-11', to: '2026-12' }, '2026-11', day), day, 'ARS', money);

describe('avisos', () => {
  test('vencidos sin marcar, cobro de hoy y lo que vence en 3 días', () => {
    const a = run(data(), 11);
    expect(a.map((x) => [x.kind, x.title])).toEqual([
      ['overdue', 'Alquiler · $ 500'],
      ['income', 'Hoy cobrás Sueldo'],
      ['due', 'Luz · $ 50'],
    ]);
    expect(a[2].detail).toBe('Vence mañana');
  });

  test('lo marcado como pagado no avisa', () => {
    const d = data();
    d.paidItems = { '2026-11': ['fixed:alq'] };
    expect(run(d, 11).some((x) => x.title.startsWith('Alquiler'))).toBe(false);
  });

  test('a fin de mes avisa lo del mes siguiente', () => {
    const d = data();
    d.fixedExpenses[0].dueDay = 1;
    const a = run(d, 29);
    expect(a.find((x) => x.title.startsWith('Alquiler') && x.kind === 'due')?.detail).toBe('Vence en 2 días (el 1)');
  });

  test('resumen de tarjeta cerrado sin importar, hasta el vencimiento', () => {
    const d = data();
    d.cards = [{ id: 'v', name: 'Visa', closingDay: 24, dueDay: 5, usdPayment: 'pesos' }];
    let a = run(d, 25);
    expect(a.find((x) => x.kind === 'cardClosed')).toMatchObject({ cardId: 'v', title: 'Cerró el resumen de Visa' });
    expect(run(d, 20).some((x) => x.kind === 'cardClosed')).toBe(false); // todavía no cerró
    d.cardStatements = [{ id: 's', cardId: 'v', period: '2026-12', totalArsCents: 1, totalUsdCents: 0, importedAt: '', undoInstallments: [] }];
    a = run(d, 25);
    expect(a.some((x) => x.kind === 'cardClosed')).toBe(false); // ya importado
  });
});
