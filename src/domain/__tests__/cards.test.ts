import { formatAmountInput, parseCents } from '../money';
import { applyStatement, cardBill, paymentPeriodFor, reconcileInstallments, undoStatement } from '../cards';
import { emptyData } from '../factory';
import { migrateCards } from '../migrate';
import { lineKey, projectLiquidity } from '../projection';
import { findStatementTotals, type StatementItem, type TextRow } from '../statement';
import type { AppData, CardInstallment, CardStatement, CreditCard } from '../types';

const visa: CreditCard = { id: 'v', name: 'Visa', closingDay: 25, dueDay: 5, usdPayment: 'pesos' };

function base(): AppData {
  const d = emptyData();
  d.fxQuotes = d.fxQuotes.map((q) => (q.casa === 'tarjeta' || q.casa === 'oficial' ? { ...q, current: { compra: 1000, venta: q.casa === 'tarjeta' ? 1500 : 1000 } } : q));
  d.cards = [visa];
  return d;
}

const ins = (over: Partial<CardInstallment>): CardInstallment => ({
  id: 'i1', description: 'Heladera', installmentCents: 100_00, currency: 'ARS', totalInstallments: 6, paidInstallments: 2, nextPeriod: '2026-12', cardId: 'v', ...over,
});

describe('tarjetas: a qué resumen va cada consumo', () => {
  test('antes o después del cierre', () => {
    expect(paymentPeriodFor(visa, '2026-11', 10)).toBe('2026-12'); // cierra 25/11, vence 5/12
    expect(paymentPeriodFor(visa, '2026-11', 25)).toBe('2026-12');
    expect(paymentPeriodFor(visa, '2026-11', 26)).toBe('2027-01');
    // Vence el mismo mes del cierre (cierre 5, vence 20).
    const late: CreditCard = { ...visa, closingDay: 5, dueDay: 20 };
    expect(paymentPeriodFor(late, '2026-11', 3)).toBe('2026-11');
    expect(paymentPeriodFor(late, '2026-11', 6)).toBe('2026-12');
  });

  test('resumen estimado: cuotas, consumos y suscripciones', () => {
    const d = base();
    d.installments = [ins({})];
    d.cardCharges = [{ id: 'c', cardId: 'v', description: 'Cena', amountCents: 50_00, currency: 'ARS', date: '2026-11-20' }];
    d.cardSubscriptions = [
      { id: 's', cardId: 'v', name: 'Música', amountCents: 10_00, currency: 'USD', frequency: 'monthly', chargeDay: 1, startPeriod: '2026-11' },
      { id: 'a', cardId: 'v', name: 'Antivirus', amountCents: 30_00, currency: 'USD', frequency: 'annual', chargeDay: 1, startPeriod: '2026-12' },
    ];
    const dec = cardBill(d, visa, '2026-12', '2026-11');
    expect(dec.totals).toEqual({ ARS: 150_00, USD: 10_00 });
    const jan = cardBill(d, visa, '2027-01', '2026-11');
    expect(jan.totals).toEqual({ ARS: 100_00, USD: 40_00 }); // cuota 4 + música + antivirus anual
    const feb = cardBill(d, visa, '2027-02', '2026-11');
    expect(feb.totals).toEqual({ ARS: 100_00, USD: 10_00 });
  });

  test('proyección: un solo pago por tarjeta, con los dólares a dólar tarjeta', () => {
    const d = base();
    d.installments = [ins({}), ins({ id: 'i2', installmentCents: 20_00, currency: 'USD' })];
    const pr = projectLiquidity(d, '2026-12', 2, undefined, 0, '2026-11');
    const lines = pr.months[0].lines;
    expect(lines).toHaveLength(1);
    expect(lineKey(lines[0])).toBe('card:v');
    expect(lines[0].amounts.ARS).toBe(100_00 + 20_00 * 1500);
    expect(lines[0].day).toBe(5);
  });

  test('pago con dólares: dos líneas, una por moneda', () => {
    const d = base();
    d.cards = [{ ...visa, usdPayment: 'dolares' }];
    d.installments = [ins({}), ins({ id: 'i2', installmentCents: 20_00, currency: 'USD' })];
    const lines = projectLiquidity(d, '2026-12', 1, undefined, 0, '2026-11').months[0].lines;
    expect(lines.map((l) => [l.currency, l.originalCents])).toEqual([['ARS', 100_00], ['USD', 20_00]]);
  });

  test('las cuotas sin tarjeta siguen como antes', () => {
    const d = base();
    d.installments = [ins({ cardId: undefined })];
    const lines = projectLiquidity(d, '2026-12', 1, undefined, 0, '2026-11').months[0].lines;
    expect(lines[0].itemType).toBe('installment');
  });
});

describe('tarjetas: resumen importado', () => {
  const item = (description: string, n: number, total: number, cents = 100_00): StatementItem => ({ description, installment: n, total, amountCents: cents, currency: 'ARS', raw: '' });
  let seq = 0;
  const newId = () => `n${++seq}`;

  test('el resumen reemplaza a lo cargado: actualiza, agrega y quita', () => {
    const existing = [
      ins({ id: 'a', description: 'Heladera', totalInstallments: 6, paidInstallments: 1 }),
      ins({ id: 'b', description: 'Zapatillas', totalInstallments: 3 }),
      ins({ id: 'other', cardId: 'otra' }),
    ];
    const rec = reconcileInstallments(existing, [item('HELADERA', 3, 6, 105_00), item('Celular', 1, 12)], 'v', '2026-12', false, 5, newId);
    expect(rec.updated.map((u) => u.after)).toEqual([expect.objectContaining({ id: 'a', paidInstallments: 2, installmentCents: 105_00, description: 'HELADERA', origin: 'statement' })]);
    expect(rec.created).toEqual([expect.objectContaining({ description: 'Celular', paidInstallments: 0, cardId: 'v' })]);
    expect(rec.removed.map((r) => r.id)).toEqual(['b']);
  });

  test('desde el resumen, los nombres quedan y solo avanza la cuota', () => {
    const first = reconcileInstallments([], [item('Celular', 1, 3)], 'v', '2026-12', false, 5, newId);
    const second = reconcileInstallments(first.next, [item('Celular', 2, 3), item('Notebook', 1, 6)], 'v', '2027-01', false, 5, newId);
    expect(second.updated[0].after).toMatchObject({ id: first.next[0].id, paidInstallments: 1, nextPeriod: '2027-01' });
    expect(second.created.map((c) => c.description)).toEqual(['Notebook']);
    // Última cuota ya pagada: se termina.
    const last = reconcileInstallments(second.next, [item('Celular', 3, 3), item('Notebook', 2, 6)], 'v', '2027-02', true, 5, newId);
    expect(last.removed.map((r) => r.description)).toEqual(['Celular']);
  });

  test('aplicar y deshacer; el total importado manda ese mes', () => {
    const d = base();
    d.installments = [ins({ id: 'a' })];
    d.cardCharges = [{ id: 'c', cardId: 'v', description: 'Cena', amountCents: 50_00, currency: 'ARS', date: '2026-11-20' }];
    const rec = reconcileInstallments(d.installments, [item('Heladera', 3, 6)], 'v', '2026-12', false, 5, newId);
    const st: CardStatement = { id: 'st', cardId: 'v', period: '2026-12', dueDay: 7, totalArsCents: 999_00, totalUsdCents: 0, importedAt: '', undoInstallments: d.installments };
    const after = applyStatement(d, st, rec);
    const bill = cardBill(after, visa, '2026-12', '2026-11');
    expect(bill.totals).toEqual({ ARS: 999_00, USD: 0 });
    const line = projectLiquidity(after, '2026-12', 1, undefined, 0, '2026-11').months[0].lines[0];
    expect(line).toMatchObject({ day: 7, originalCents: 999_00 });
    // El mes siguiente vuelve a estimarse con lo cargado (cuota 4).
    expect(cardBill(after, visa, '2027-01', '2026-11').totals.ARS).toBe(100_00);
    const undone = undoStatement(after, 'st');
    expect(undone.cardStatements).toEqual([]);
    expect(undone.installments).toEqual(d.installments);
  });

  test('total del resumen en el PDF', () => {
    const r = (str: string, y = 0): TextRow => ({ y, cells: [{ x: 10, str }] });
    expect(findStatementTotals([r('SALDO ACTUAL $ 1.234.567,89 U$S 12,34')])).toEqual({ ars: 123456789, usd: 1234 });
    expect(findStatementTotals([r('TOTAL A PAGAR 50.000,00')])).toEqual({ ars: 5000000, usd: 0 });
    expect(findStatementTotals([r('Sin totales')])).toBeUndefined();
  });
});

describe('tarjetas: migración', () => {
  test('crea una tarjeta por nombre y asigna sus cuotas', () => {
    const d = { ...emptyData(), cards: undefined, cardCharges: undefined, cardSubscriptions: undefined, cardStatements: undefined };
    d.installments = [ins({ id: '1', cardId: undefined, card: 'Visa' }), ins({ id: '2', cardId: undefined, card: 'visa ' }), ins({ id: '3', cardId: undefined, card: 'Master', dueDay: 12 }), ins({ id: '4', cardId: undefined })];
    const m = migrateCards(d);
    expect(m.cards!.map((c) => [c.name, c.dueDay, c.needsReview])).toEqual([['Visa', 5, true], ['Master', 12, true]]);
    expect(m.installments.map((i) => i.cardId)).toEqual([m.cards![0].id, m.cards![0].id, m.cards![1].id, undefined]);
    expect(migrateCards(m)).toBe(m);
  });
});

describe('tarjetas: suscripciones con evolución de precio', () => {
  const sub = (update?: import('../types').ExpenseUpdateRule, currency: 'ARS' | 'USD' = 'ARS') => ({
    id: 's', cardId: 'v', name: 'Streaming', amountCents: 1000_00, currency, frequency: 'monthly' as const, chargeDay: 1, startPeriod: '2026-11', update,
  });

  test('ajuste % manual: sube desde el primer ajuste', () => {
    const d = base();
    d.cardSubscriptions = [sub({ type: 'percent', percent: 10, everyMonths: 3, firstPeriod: '2027-01' })];
    expect(cardBill(d, visa, '2026-12', '2026-11').totals.ARS).toBe(1000_00); // cobro de nov
    expect(cardBill(d, visa, '2027-02', '2026-11').totals.ARS).toBe(1100_00); // cobro de ene
    expect(cardBill(d, visa, '2027-05', '2026-11').totals.ARS).toBe(1210_00); // cobro de abr
  });

  test('evolución estimada: sigue la inflación y la línea queda estimada', () => {
    const d = base();
    d.settings = { ...d.settings, inflationMonthlyPct: 2, inflationSource: 'manual' };
    d.cardSubscriptions = [sub({ type: 'inflation' })];
    const bill = cardBill(d, visa, '2027-01', '2026-11'); // cobro de dic: 1 mes de inflación
    expect(bill.totals.ARS).toBe(1020_00);
    expect(bill.parts[0].estimated).toBe(true);
    const line = projectLiquidity(d, '2027-01', 1, undefined, 0, '2026-11').months[0].lines[0];
    expect(line.status.ARS).toBe('estimated');
  });

  test('en dólares no se aplica evolución', () => {
    const d = base();
    d.cardSubscriptions = [sub({ type: 'inflation' }, 'USD')];
    expect(cardBill(d, visa, '2027-06', '2026-11').totals.USD).toBe(1000_00);
  });
});

describe('importe mientras se escribe', () => {
  test('separa miles y respeta decimales', () => {
    expect(formatAmountInput('1500000')).toBe('1.500.000');
    expect(formatAmountInput('1.500.0001')).toBe('15.000.001');
    expect(formatAmountInput('1500000,5')).toBe('1.500.000,5');
    expect(formatAmountInput('1500,555')).toBe('1.500,55');
    expect(formatAmountInput('1500.')).toBe('1.500,');
    expect(formatAmountInput(',5')).toBe('0,5');
    expect(formatAmountInput('$ 12a3')).toBe('123');
    expect(formatAmountInput('-1500', true)).toBe('-1.500');
    expect(formatAmountInput('-1500')).toBe('1.500');
    expect(formatAmountInput('')).toBe('');
    expect(parseCents(formatAmountInput('1500000,5'))).toBe(150000050);
    expect(parseCents(formatAmountInput('1500'))).toBe(150000);
  });
});
