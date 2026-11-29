import { migrateData } from '../migrate';
import { applyMarketQuotes } from '../quotes';
import { emptyData, removeDemoData, demoData } from '../factory';
import { convert, formatMoney, parseCents } from '../money';
import { addMonths } from '../period';
import { negativeMonths, projectLiquidity } from '../projection';
import type { AppData, FixedExpense, FxQuote, Income } from '../types';

const START = '2027-01';
const p = (n: number) => addMonths(START, n);
const $ = (pesos: number) => pesos * 100;
const OFICIAL = { casa: 'oficial', side: 'sell' } as const;
const setOficial = (d: AppData, patch: Partial<FxQuote>) => {
  d.fxQuotes = d.fxQuotes.map((q) => (q.casa === 'oficial' ? { ...q, ...patch } : q));
};

function base(overrides: Partial<AppData> = {}): AppData {
  const d = emptyData();
  // Oficial con compra = venta = 1000 para que las cuentas sean simples.
  d.fxQuotes = d.fxQuotes.map((q) => (q.casa === 'oficial' ? { ...q, current: { compra: 1000, venta: 1000 }, source: 'api' } : q));
  d.settings.displayFx = OFICIAL;
  return { ...d, ...overrides };
}

function income(partial: Partial<Income>): Income {
  return {
    id: 'inc', name: 'Sueldo', kind: 'fixed', amountCents: $(1000), currency: 'ARS', frequency: 'monthly',
    // salaryLag 0: estas pruebas verifican la cuenta de los aumentos, no el mes de cobro (ver convenios.test.ts).
    startPeriod: START, update: { type: 'none' }, amountChanges: [], overrides: {}, salaryLag: 0, ...partial,
  };
}

function fixed(partial: Partial<FixedExpense>): FixedExpense {
  return {
    id: 'exp', name: 'Alquiler', category: 'Vivienda', amountCents: $(400), currency: 'ARS', frequency: 'monthly',
    startPeriod: START, update: { type: 'fixed' }, amountChanges: [], overrides: {}, ...partial,
  };
}

const ars = (proj: ReturnType<typeof projectLiquidity>, key: 'income' | 'expense' | 'result' | 'balance') =>
  proj.months.map((m) => m.totals.ARS[key]);

describe('proyección de liquidez', () => {
  test('ingreso mensual fijo y gasto mensual fijo', () => {
    const proj = projectLiquidity(base({ incomes: [income({})], fixedExpenses: [fixed({})] }), START);
    expect(proj.months).toHaveLength(12);
    expect(ars(proj, 'income')).toEqual(Array(12).fill($(1000)));
    expect(ars(proj, 'expense')).toEqual(Array(12).fill($(400)));
    expect(ars(proj, 'result')).toEqual(Array(12).fill($(600)));
    expect(proj.months[0].lines.every((l) => l.status.ARS === 'confirmed')).toBe(true);
  });

  test('ingreso en USD: todos los meses con la cotización actual (el dólar no se proyecta)', () => {
    const d = base({ incomes: [income({ currency: 'USD', amountCents: $(500), fx: OFICIAL })] });
    const proj = projectLiquidity(d, START);
    const line = (i: number) => proj.months[i].lines[0];
    expect(proj.months.map((m) => m.lines[0].originalCents)).toEqual(Array(12).fill($(500)));
    expect(proj.months.map((m) => m.lines[0].amounts.ARS)).toEqual(Array(12).fill($(500_000)));
    expect(line(0).fx).toMatchObject({ rate: 1000, source: 'current' });
    expect(line(5).fx).toMatchObject({ rate: 1000, source: 'projected' });
    // en USD se muestra el original; en ARS, los meses futuros son estimados (no se sabe la cotización de ese momento)
    expect(line(1).amounts.USD).toBe($(500));
    expect(line(0).status).toEqual({ ARS: 'confirmed', USD: 'confirmed' });
    expect(line(1).status).toEqual({ ARS: 'estimated', USD: 'confirmed' });
  });

  test('si cambia la cotización actual, se recalculan todos los meses', () => {
    const d = base({ incomes: [income({ currency: 'USD', amountCents: $(100), fx: OFICIAL })] });
    setOficial(d, { current: { compra: 1500, venta: 1500 } });
    expect(ars(projectLiquidity(d, START), 'income')).toEqual(Array(12).fill($(150_000)));
  });

  test('simulación: suba mensual del dólar desde el mes siguiente', () => {
    const d = base({ incomes: [income({ currency: 'USD', amountCents: $(100), fx: OFICIAL })] });
    const sim = ars(projectLiquidity(d, START, 12, undefined, 10), 'income');
    expect(sim.slice(0, 3)).toEqual([$(100_000), $(110_000), $(121_000)]);
    // sin simulación, nada cambia
    expect(ars(projectLiquidity(d, START), 'income').slice(0, 3)).toEqual([$(100_000), $(100_000), $(100_000)]);
  });

  test('gastos en USD usan el dólar y la medida elegidos en el gasto', () => {
    const d = base({
      fixedExpenses: [fixed({ currency: 'USD', amountCents: $(10), fx: { casa: 'bolsa', side: 'avg' } })],
      installments: [{ id: 'c', description: 'Pasaje', installmentCents: $(10), currency: 'USD', totalInstallments: 3, paidInstallments: 0, nextPeriod: START, fx: { casa: 'bolsa', side: 'sell' } }],
    });
    d.fxQuotes = d.fxQuotes.map((q) => (q.casa === 'bolsa' ? { ...q, current: { compra: 1200, venta: 1300 }, source: 'api' } : q));
    const lines = projectLiquidity(d, START).months[0].lines;
    expect(lines.find((l) => l.itemType === 'fixed')!.amounts.ARS).toBe($(12_500));
    expect(lines.find((l) => l.itemType === 'installment')!.amounts.ARS).toBe($(13_000));
  });

  test('el ingreso en USD usa su propia cotización y valor (compra / promedio / venta)', () => {
    const d = base({});
    d.fxQuotes = d.fxQuotes.map((q) => (q.casa === 'bolsa' ? { ...q, current: { compra: 1200, venta: 1300 }, source: 'api' } : q));
    const make = (side: 'buy' | 'avg' | 'sell') => {
      d.incomes = [income({ currency: 'USD', amountCents: $(100), fx: { casa: 'bolsa', side } })];
      return projectLiquidity(d, START).months[0];
    };
    expect(make('buy').lines[0].amounts.ARS).toBe($(120_000));
    expect(make('avg').lines[0].amounts.ARS).toBe($(125_000));
    const m0 = make('sell');
    expect(m0.lines[0].amounts.ARS).toBe($(130_000));
    expect(m0.lines[0].fx?.referenceName).toBe('MEP · venta');
    expect(m0.displayFx?.referenceName).toBe('Oficial · venta');
  });

  test('sin datos de la cotización elegida se advierte', () => {
    const d = base({ incomes: [income({ currency: 'USD', amountCents: $(100), fx: { casa: 'cripto', side: 'sell' } })] });
    const proj = projectLiquidity(d, START);
    expect(proj.warnings.some((w) => w.includes('Cripto'))).toBe(true);
  });

  test('ingreso salarial con aumento de convenio desde un mes determinado', () => {
    const d = base({
      agreements: [{
        id: 'ag', name: 'Comercio', increases: [
          { id: 'a', period: p(3), percent: 10, status: 'published' },
          { id: 'b', period: p(6), percent: 5, status: 'estimated' },
        ], futureEstimate: null,
      }],
      incomes: [income({ update: { type: 'agreement', agreementId: 'ag' } })],
    });
    const proj = projectLiquidity(d, START);
    expect(ars(proj, 'income')).toEqual([
      $(1000), $(1000), $(1000), $(1100), $(1100), $(1100), $(1155), $(1155), $(1155), $(1155), $(1155), $(1155),
    ]);
    const status = proj.months.map((m) => m.lines[0].status.ARS);
    expect(status.slice(0, 6)).toEqual(Array(6).fill('confirmed')); // publicado = confirmado
    expect(status.slice(6)).toEqual(Array(6).fill('estimated'));
    expect(proj.months[3].lines[0].explanation).toContain('publicado');
  });

  test('convenio con aumento futuro estimado periódico después del último cargado', () => {
    const d = base({
      agreements: [{ id: 'ag', name: 'X', increases: [{ id: 'a', period: p(1), percent: 10, status: 'published' }], futureEstimate: { percent: 10, everyMonths: 4 } }],
      incomes: [income({ update: { type: 'agreement', agreementId: 'ag' } })],
    });
    const inc = ars(projectLiquidity(d, START), 'income');
    expect(inc[0]).toBe($(1000));
    expect(inc[1]).toBe($(1100));
    expect(inc[4]).toBe($(1100));
    expect(inc[5]).toBe($(1210)); // p(1)+4
    expect(inc[9]).toBe($(1331)); // p(1)+8
  });

  test('gasto recurrente cuyo importe cambia a partir de un mes', () => {
    const d = base({ fixedExpenses: [fixed({ amountChanges: [{ from: p(4), amountCents: $(550) }] })] });
    const exp = ars(projectLiquidity(d, START), 'expense');
    expect(exp.slice(0, 4)).toEqual(Array(4).fill($(400)));
    expect(exp.slice(4)).toEqual(Array(8).fill($(550)));
  });

  test('gasto con ajuste porcentual se reinicia desde el cambio de importe y un mes puntual no altera la regla', () => {
    const d = base({
      fixedExpenses: [fixed({
        update: { type: 'percent', percent: 10, everyMonths: 3, firstPeriod: p(3) },
        overrides: { [p(1)]: { amountCents: $(999) } },
      })],
    });
    const exp = ars(projectLiquidity(d, START), 'expense');
    expect(exp[0]).toBe($(400));
    expect(exp[1]).toBe($(999)); // sólo ese mes
    expect(exp[2]).toBe($(400));
    expect(exp[3]).toBe($(440));
    expect(exp[6]).toBe($(484));
  });

  test('gasto bimestral sólo aparece cada dos meses', () => {
    const d = base({ fixedExpenses: [fixed({ frequency: 'bimonthly' })] });
    expect(ars(projectLiquidity(d, START), 'expense')).toEqual([400, 0, 400, 0, 400, 0, 400, 0, 400, 0, 400, 0].map($));
  });

  test('compra en cuotas que termina antes de completar los 12 meses', () => {
    const d = base({
      installments: [{ id: 'tv', description: 'TV', installmentCents: $(100), currency: 'ARS', totalInstallments: 6, paidInstallments: 2, nextPeriod: p(1) }],
    });
    const proj = projectLiquidity(d, START);
    expect(ars(proj, 'expense')).toEqual([0, 100, 100, 100, 100, 0, 0, 0, 0, 0, 0, 0].map($));
    expect(proj.months[1].lines[0].explanation).toBe('Cuota 3 de 6');
    expect(proj.months[4].lines[0].explanation).toBe('Cuota 6 de 6');
  });

  test('deuda con cuotas pendientes', () => {
    const d = base({ debts: [{ id: 'l', name: 'Préstamo', installmentCents: $(250), currency: 'ARS', remainingInstallments: 3, nextPeriod: START }] });
    const proj = projectLiquidity(d, START);
    expect(ars(proj, 'expense')).toEqual([250, 250, 250, 0, 0, 0, 0, 0, 0, 0, 0, 0].map($));
    expect(proj.months[0].lines[0].status.ARS).toBe('confirmed');
  });

  test('deuda respeta la fecha de finalización si es anterior', () => {
    const d = base({ debts: [{ id: 'l', name: 'P', installmentCents: $(10), currency: 'ARS', remainingInstallments: 10, nextPeriod: START, endPeriod: p(1) }] });
    expect(ars(projectLiquidity(d, START), 'expense').filter((x) => (x ?? 0) > 0)).toHaveLength(2);
  });

  test('gastos variables con importes distintos por mes', () => {
    const d = base({
      variableExpenses: [{ id: 'v', name: 'Tarjeta', currency: 'ARS', defaultCents: $(200), overrides: { [p(2)]: { amountCents: $(350) }, [p(5)]: { amountCents: 0 } } }],
    });
    const proj = projectLiquidity(d, START);
    const exp = ars(proj, 'expense');
    expect(exp[0]).toBe($(200));
    expect(exp[2]).toBe($(350));
    expect(exp[5]).toBe(0);
    expect(proj.months[0].lines[0].status.ARS).toBe('estimated');
  });

  test('proyección con saldo inicial (incluye saldo en USD convertido)', () => {
    const d = base({
      incomes: [income({})],
      fixedExpenses: [fixed({})],
      balances: [
        { id: 'b1', name: 'Banco', kind: 'bank', currency: 'ARS', amountCents: $(5000) },
        { id: 'b2', name: 'Dólares', kind: 'cash', currency: 'USD', amountCents: $(2) },
      ],
    });
    const proj = projectLiquidity(d, START);
    expect(proj.hasInitialBalance).toBe(true);
    expect(proj.initialBalance).toEqual({ ARS: $(7000), USD: $(7) });
    expect(ars(proj, 'balance').slice(0, 3)).toEqual([$(7600), $(8200), $(8800)]);
    expect(proj.months[11].totals.ARS.balance).toBe($(7000 + 600 * 12));
  });

  test('proyección sin saldo inicial: muestra resultado y no inventa saldo', () => {
    const proj = projectLiquidity(base({ incomes: [income({})] }), START);
    expect(proj.hasInitialBalance).toBe(false);
    expect(proj.initialBalance).toBeNull();
    expect(ars(proj, 'balance')).toEqual(Array(12).fill(null));
    expect(ars(proj, 'result')[0]).toBe($(1000));
  });

  test('movimientos reales ya están en el saldo actual: no se suman dos veces', () => {
    const d = base({
      incomes: [income({ overrides: { [START]: { amountCents: $(1000), actual: true } } })],
      fixedExpenses: [fixed({})],
      balances: [{ id: 'b', name: 'Banco', kind: 'bank', currency: 'ARS', amountCents: $(2000) }],
    });
    const m0 = projectLiquidity(d, START).months[0];
    expect(m0.totals.ARS.result).toBe($(600));
    expect(m0.totals.ARS.incomeByStatus.real).toBe($(1000));
    expect(m0.totals.ARS.balance).toBe($(1600)); // 2000 - 400 pendiente
  });

  test('visualización y conversión entre ARS y USD sin doble conversión', () => {
    const d = base({
      incomes: [income({ currency: 'USD', amountCents: $(1000), fx: OFICIAL })],
      fixedExpenses: [fixed({ amountCents: $(300_000) })],
    });
    const m0 = projectLiquidity(d, START).months[0];
    expect(m0.totals.ARS).toMatchObject({ income: $(1_000_000), expense: $(300_000), result: $(700_000) });
    expect(m0.totals.USD).toMatchObject({ income: $(1000), expense: $(300), result: $(700) });
    expect(convert($(1), 'USD', 'ARS', 1234.56)).toBe(123456);
    expect(convert(123456, 'ARS', 'USD', 1234.56)).toBe(100);
  });

  test('mes con resultado negativo', () => {
    const d = base({
      incomes: [income({})],
      variableExpenses: [{ id: 'v', name: 'Extra', currency: 'ARS', defaultCents: 0, overrides: { [p(3)]: { amountCents: $(1500) } } }],
      balances: [{ id: 'b', name: 'Banco', kind: 'bank', currency: 'ARS', amountCents: $(100) }],
    });
    const proj = projectLiquidity(d, START);
    expect(proj.months[3].totals.ARS.result).toBe($(-500));
    expect(negativeMonths(proj, 'ARS').result).toEqual([p(3)]);
    expect(negativeMonths(proj, 'ARS').balance).toEqual([]); // 100+3000-500 > 0
  });

  test('modificación manual de una estimación recalcula sólo los meses afectados', () => {
    // cambio del % de aumento estimado de un convenio
    const d2 = base({
      agreements: [{ id: 'ag', name: 'X', increases: [{ id: 'a', period: p(4), percent: 5, status: 'estimated' }], futureEstimate: null }],
      incomes: [income({ update: { type: 'agreement', agreementId: 'ag' } })],
    });
    const b2 = ars(projectLiquidity(d2, START), 'income');
    d2.agreements[0].increases[0].percent = 20;
    const a2 = ars(projectLiquidity(d2, START), 'income');
    expect(a2.slice(0, 4)).toEqual(b2.slice(0, 4));
    expect(a2[4]).toBe($(1200));
  });

  test('gasto con inflación estimada', () => {
    const d = base({ fixedExpenses: [fixed({ update: { type: 'inflation' } })] });
    d.settings.inflationMonthlyPct = 10;
    const proj = projectLiquidity(d, START);
    expect(ars(proj, 'expense').slice(0, 3)).toEqual([$(400), $(440), $(484)]);
    expect(proj.months[1].lines.every((l) => l.status.ARS === 'estimated')).toBe(true);
  });

  test('ingreso único sólo cuenta en su mes', () => {
    const d = base({ incomes: [income({ frequency: 'once', startPeriod: p(2), kind: 'variable' })] });
    expect(ars(projectLiquidity(d, START), 'income').filter((x) => (x ?? 0) > 0)).toEqual([$(1000)]);
  });

  test('sin cotización configurada se advierte y no se rompe', () => {
    const d = emptyData();
    d.incomes = [income({})];
    const proj = projectLiquidity(d, START);
    expect(proj.warnings.length).toBeGreaterThan(0);
    expect(proj.months[0].totals.ARS.income).toBe($(1000));
  });
});

describe('datos de demostración', () => {
  test('se pueden eliminar sin afectar datos propios', () => {
    const d = demoData(START);
    d.incomes.push(income({ id: 'mine', update: { type: 'agreement', agreementId: 'demo-agr' } }));
    const clean = removeDemoData(d);
    expect(clean.incomes.map((i) => i.id)).toEqual(['mine']);
    expect(clean.incomes[0].update.type).toBe('none');
    expect(clean.fixedExpenses).toHaveLength(0);
    expect(clean.fxQuotes).toHaveLength(5);
  });

  test('la demo produce una proyección completa', () => {
    const proj = projectLiquidity(demoData(START), START);
    expect(proj.months).toHaveLength(12);
    expect(proj.warnings).toEqual([]);
  });
});

describe('importes', () => {
  test('parseo y formato es-AR', () => {
    expect(parseCents('1.234,56')).toBe(123456);
    expect(parseCents('1234.5')).toBe(123450);
    expect(parseCents('1.500')).toBe(150000);
    expect(parseCents('0,1')).toBe(10);
    expect(parseCents('abc')).toBeNull();
    expect(formatMoney(123456, 'ARS')).toBe('$ 1.234,56');
    expect(formatMoney(-100000050, 'USD')).toBe('-US$ 1.000.000,50');
  });

  test('sumas sin errores de punto flotante', () => {
    const d = base({ fixedExpenses: Array.from({ length: 10 }, (_, i) => fixed({ id: `e${i}`, amountCents: 10 })) });
    expect(projectLiquidity(d, START).months[0].totals.ARS.expense).toBe(100); // 10 × $0,10 = $1,00 exacto
  });
});

describe('migración de datos v1', () => {
  test('las cotizaciones creadas a mano pasan a las cuatro fijas', () => {
    const v1 = {
      schemaVersion: 1,
      incomes: [{ id: 'i', name: 'Freelance', kind: 'fixed', amountCents: 100, currency: 'USD', frequency: 'monthly', startPeriod: START, fxReferenceId: 'r2', update: { type: 'none' }, amountChanges: [], overrides: {} }],
      fixedExpenses: [], installments: [], debts: [], variableExpenses: [], balances: [], agreements: [],
      fxReferences: [
        { id: 'r1', name: 'Dólar oficial', currentRate: 1000, monthlyChangePct: 2, overrides: {} },
        { id: 'r2', name: 'MEP', currentRate: 1200, monthlyChangePct: 3, overrides: { [p(2)]: 1500 } },
      ],
      settings: { displayCurrency: 'ARS', displayFxReferenceId: 'r1', inflationMonthlyPct: 0 },
    };
    const d = migrateData(v1);
    expect(d.schemaVersion).toBe(2);
    expect(d.fxQuotes.map((q) => q.casa)).toEqual(['oficial', 'blue', 'bolsa', 'cripto', 'tarjeta']);
    expect(d.incomes[0].fx).toEqual({ casa: 'bolsa', side: 'sell' });
    expect(d.settings.displayFx).toEqual({ casa: 'oficial', side: 'sell' });
    const mep = d.fxQuotes.find((q) => q.casa === 'bolsa')!;
    expect(mep).toEqual({ casa: 'bolsa', current: { compra: 1200, venta: 1200 }, source: 'manual', quotedAt: undefined, fetchedAt: undefined });
    expect('fxReferences' in d).toBe(false);
    expect(projectLiquidity(d, START).months[0].lines[0].amounts.ARS).toBe(120000);
  });

  test('se descartan datos de versiones anteriores (tendencia, porcentajes por dólar, "sigue al dólar")', () => {
    const d = emptyData() as unknown as Record<string, any>;
    d.fxQuotes[0] = { ...d.fxQuotes[0], changeMode: 'trend', trends: { 6: { monthlyPct: 2 } }, trendsComputedAt: 'x', monthlyChangePct: 1.5, overrides: { x: 1 } };
    d.settings.fxTrendMonths = 6;
    d.incomes = [{ id: 'i', name: 'X', kind: 'fixed', amountCents: 1, currency: 'ARS', frequency: 'monthly', startPeriod: START, update: { type: 'fx' }, amountChanges: [], overrides: {} }];
    const m = migrateData(d);
    for (const k of ['trends', 'changeMode', 'monthlyChangePct', 'overrides']) expect(m.fxQuotes[0]).not.toHaveProperty(k);
    expect(m.settings).not.toHaveProperty('fxTrendMonths');
    expect(m.incomes[0].update).toEqual({ type: 'none' });
  });

  test('datos guardados con cuatro cotizaciones suman el dólar tarjeta (sin valor hasta consultar la fuente)', () => {
    const d = emptyData() as unknown as Record<string, any>;
    d.fxQuotes = d.fxQuotes.filter((q: { casa: string }) => q.casa !== 'tarjeta');
    const m = migrateData(d);
    expect(m.fxQuotes.map((q) => q.casa)).toEqual(['oficial', 'blue', 'bolsa', 'cripto', 'tarjeta']);
    expect(m.fxQuotes[4].current).toBeNull();
    const withMarket = applyMarketQuotes(m, { tarjeta: { compra: 2047.5, venta: 2112.5, quotedAt: 'x' } }, 'now')!;
    expect(withMarket.fxQuotes[4]).toMatchObject({ casa: 'tarjeta', current: { compra: 2047.5, venta: 2112.5 }, source: 'api' });
  });

  test('aplicar cotizaciones de mercado solo cambia si hay valores nuevos', () => {
    const d = emptyData();
    const m = { oficial: { compra: 10, venta: 11, quotedAt: '2026-11-29T10:00:00Z' } };
    const a = applyMarketQuotes(d, m, 'now')!;
    expect(a.fxQuotes[0]).toMatchObject({ current: { compra: 10, venta: 11 }, source: 'api' });
    expect(applyMarketQuotes(a, m, 'later')).toBeNull();
  });
});
