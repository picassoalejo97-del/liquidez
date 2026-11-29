import { addMonths } from './period';
import { FX_CASAS } from './assumptions';
import type { AppData, FxQuote, Period } from './types';

/** Las cuatro cotizaciones, sin datos (se completan al consultar DolarApi). */
export function emptyQuotes(): FxQuote[] {
  return FX_CASAS.map((casa) => ({ casa, current: null }));
}

let counter = 0;
export function newId(prefix: string): string {
  counter = (counter + 1) % 1_000_000;
  return `${prefix}-${Date.now().toString(36)}-${counter.toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
}

/** Estado inicial sin datos. */
export function emptyData(): AppData {
  return {
    schemaVersion: 2,
    incomes: [],
    fixedExpenses: [],
    installments: [],
    debts: [],
    variableExpenses: [],
    balances: [],
    fxQuotes: emptyQuotes(),
    agreements: [],
    cards: [],
    cardCharges: [],
    cardSubscriptions: [],
    cardStatements: [],
    settings: { displayCurrency: 'ARS', displayFx: { casa: 'oficial', side: 'sell' }, inflationMonthlyPct: 0 },
  };
}

/**
 * Datos de demostración FICTICIOS (no surgen de ninguna planilla real ni de
 * acuerdos salariales reales). Todo queda marcado con isDemo para poder borrarlo.
 */
export function demoData(start: Period): AppData {
  const p = (n: number) => addMonths(start, n);
  return {
    schemaVersion: 2,
    // Valores de respaldo (ficticios) por si no se pudieron obtener las cotizaciones reales.
    fxQuotes: [
      { casa: 'oficial', current: { compra: 1150, venta: 1200 }, source: 'manual' },
      { casa: 'blue', current: { compra: 1230, venta: 1250 }, source: 'manual' },
      { casa: 'bolsa', current: { compra: 1240, venta: 1255 }, source: 'manual' },
      { casa: 'cripto', current: { compra: 1260, venta: 1270 }, source: 'manual' },
      { casa: 'tarjeta', current: { compra: 1495, venta: 1560 }, source: 'manual' },
    ],
    agreements: [
      {
        id: 'demo-agr',
        name: 'Convenio ejemplo (ficticio)',
        source: 'Datos inventados para la demostración',
        increases: [
          { id: 'demo-inc-1', period: p(1), percent: 3, status: 'published' },
          { id: 'demo-inc-2', period: p(3), percent: 2.5, status: 'estimated' },
        ],
        futureEstimate: { percent: 2, everyMonths: 3 },
        isDemo: true,
      },
    ],
    incomes: [
      {
        id: 'demo-income-salary', name: 'Sueldo (demo)', kind: 'fixed', amountCents: 150_000_000, currency: 'ARS',
        frequency: 'monthly', payDay: 1, aguinaldo: true, startPeriod: start, update: { type: 'agreement', agreementId: 'demo-agr' },
        amountChanges: [], overrides: {}, isDemo: true,
      },
      {
        id: 'demo-income-usd', name: 'Trabajo freelance en USD (demo)', kind: 'fixed', amountCents: 80_000, currency: 'USD',
        frequency: 'monthly', payDay: 5, aguinaldo: false, startPeriod: start, fx: { casa: 'bolsa', side: 'buy' }, update: { type: 'none' },
        amountChanges: [], overrides: {}, isDemo: true,
      },
    ],
    fixedExpenses: [
      {
        id: 'demo-rent', name: 'Alquiler (demo)', category: 'Vivienda', amountCents: 60_000_000, currency: 'ARS',
        frequency: 'monthly', dueDay: 10, startPeriod: start,
        update: { type: 'percent', percent: 10, everyMonths: 4, firstPeriod: p(2) }, amountChanges: [], overrides: {}, isDemo: true,
      },
      {
        id: 'demo-services', name: 'Luz, gas e internet (demo)', category: 'Servicios', amountCents: 9_000_000, currency: 'ARS',
        frequency: 'monthly', dueDay: 15, startPeriod: start, update: { type: 'inflation' }, amountChanges: [], overrides: {}, isDemo: true,
      },
      {
        id: 'demo-tax', name: 'Impuesto municipal (demo)', category: 'Impuestos', amountCents: 4_500_000, currency: 'ARS',
        frequency: 'bimonthly', dueDay: 20, startPeriod: start, update: { type: 'fixed' }, amountChanges: [], overrides: {}, isDemo: true,
      },
    ],
    installments: [
      {
        id: 'demo-tv', description: 'Televisor (demo)', installmentCents: 8_000_000, currency: 'ARS',
        totalInstallments: 6, paidInstallments: 2, nextPeriod: start, cardId: 'demo-card-visa', isDemo: true,
      },
      {
        id: 'demo-flight', description: 'Pasajes (demo)', installmentCents: 15_000, currency: 'USD',
        totalInstallments: 3, paidInstallments: 0, nextPeriod: p(1), cardId: 'demo-card-master', isDemo: true,
      },
    ],
    debts: [
      { id: 'demo-loan', name: 'Préstamo personal (demo)', installmentCents: 18_000_000, currency: 'ARS', remainingInstallments: 9, nextPeriod: start, dueDay: 15, isDemo: true },
    ],
    variableExpenses: [
      { id: 'demo-var-market', name: 'Supermercado (demo)', currency: 'ARS', defaultCents: 40_000_000, overrides: {}, isDemo: true },
    ],
    balances: [
      { id: 'demo-bal-bank', name: 'Cuenta bancaria (demo)', kind: 'bank', currency: 'ARS', amountCents: 50_000_000, updatedAt: new Date().toISOString(), isDemo: true },
      { id: 'demo-bal-usd', name: 'Efectivo en dólares (demo)', kind: 'cash', currency: 'USD', amountCents: 50_000, updatedAt: new Date().toISOString(), isDemo: true },
    ],
    cards: [
      { id: 'demo-card-visa', name: 'Visa (demo)', closingDay: 24, dueDay: 5, usdPayment: 'pesos', isDemo: true },
      { id: 'demo-card-master', name: 'Mastercard (demo)', closingDay: 28, dueDay: 10, usdPayment: 'dolares', isDemo: true },
    ],
    cardCharges: [
      { id: 'demo-charge-dinner', cardId: 'demo-card-visa', description: 'Cena (demo)', amountCents: 9_000_000, currency: 'ARS', date: `${start}-10`, isDemo: true },
    ],
    cardSubscriptions: [
      { id: 'demo-sub-stream', cardId: 'demo-card-visa', name: 'Streaming (demo)', amountCents: 1_200_000, currency: 'ARS', frequency: 'monthly', chargeDay: 3, startPeriod: start, isDemo: true },
      { id: 'demo-sub-cloud', cardId: 'demo-card-master', name: 'Almacenamiento en la nube (demo)', amountCents: 1_000, currency: 'USD', frequency: 'monthly', chargeDay: 15, startPeriod: start, isDemo: true },
    ],
    cardStatements: [],
    settings: { displayCurrency: 'ARS', displayFx: { casa: 'oficial', side: 'sell' }, inflationMonthlyPct: 2.5 },
  };
}

const COLLECTIONS = [
  'incomes', 'fixedExpenses', 'installments', 'debts', 'variableExpenses', 'balances', 'agreements',
  'cards', 'cardCharges', 'cardSubscriptions',
] as const;

export function hasDemoData(data: AppData): boolean {
  return COLLECTIONS.some((k) => ((data[k] ?? []) as { isDemo?: boolean }[]).some((x) => x.isDemo));
}

/** Elimina todo lo marcado como demo, preservando lo que cargó el usuario. */
export function removeDemoData(data: AppData): AppData {
  const out = { ...data } as AppData;
  for (const k of COLLECTIONS) {
    (out as unknown as Record<string, unknown[]>)[k] = ((data[k] ?? []) as { isDemo?: boolean }[]).filter((x) => !x.isDemo);
  }
  const cardIds = new Set((out.cards ?? []).map((c) => c.id));
  out.cardStatements = (data.cardStatements ?? []).filter((s) => cardIds.has(s.cardId));
  const keepIds = new Set(out.agreements.map((a) => a.id));
  out.incomes = out.incomes.map((i) =>
    i.update.type === 'agreement' && !keepIds.has(i.update.agreementId) ? { ...i, update: { type: 'none' } } : i,
  );
  return out;
}
