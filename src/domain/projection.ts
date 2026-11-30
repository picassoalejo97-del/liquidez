/**
 * Motor de proyección de liquidez. Funciones puras: reciben los datos y el mes
 * inicial y devuelven la proyección. No dependen de la interfaz ni del almacenamiento.
 */
import { agreementFactor, FX_CASA_LABEL, fxRateFor, inflationFactor, percentFactor, type FactorResult } from './assumptions';
import { effectiveInflationPct } from './inflation';
import { bonusesFor, resolveAgreement, toPaymentSchedule } from './agreements';
import { applyFactor, convert, formatMoney, sum } from './money';
import { addMonths, comparePeriods, diffMonths, formatPeriodShort, makePeriod, parsePeriod, periodRange } from './period';
import { cardBill, cardsOf, cardUsdFx } from './cards';
import type {
  AmountChange, AppData, Cents, Currency, FixedExpense, FxChoice, FxInfo, FxQuote, Income, MonthOverride,
  MonthProjection, MonthTotals, Period, Projection, ProjectionLine, StatusBreakdown, ValueStatus,
} from './types';

export const HORIZON_MONTHS = 12;

/** Clave de un concepto para marcarlo como pagado: 'fixed:abc'. */
export function lineKey(l: { itemType: string; itemId: string }): string {
  return `${l.itemType}:${l.itemId}`;
}
export const CURRENCIES: Currency[] = ['ARS', 'USD'];

const STATUS_RANK: Record<ValueStatus, number> = { real: 0, confirmed: 1, estimated: 2 };
function worst(a: ValueStatus, b: ValueStatus): ValueStatus {
  return STATUS_RANK[a] >= STATUS_RANK[b] ? a : b;
}

export function findQuote(data: AppData, choice: FxChoice): FxQuote | undefined {
  return data.fxQuotes.find((q) => q.casa === choice.casa);
}

/** Cotización de una elección en un mes (null si no hay datos de esa cotización). */
/**
 * Cotización de una elección en un mes. `anchor` es el mes al que se le aplica la
 * cotización de hoy; desde ahí se suma la variación mensual estimada.
 */
export function fxFor(data: AppData, choice: FxChoice, period: Period, anchor: Period, simulatedPct = 0): FxInfo | null {
  const q = findQuote(data, choice);
  return q ? fxRateFor(q, choice.side, period, anchor, simulatedPct) : null;
}

/**
 * ¿El cobro de este mes ya pasó? Es así cuando el ingreso se cobra en el mes en
 * curso y su día de cobro es anterior a hoy.
 */
export function collectedThisMonth(inc: Income, startPeriod: Period, todayDay?: number): boolean {
  if (todayDay === undefined || inc.payDay === undefined) return false;
  const occursNow = inc.frequency === 'once' ? inc.startPeriod === startPeriod : inWindow(startPeriod, inc.startPeriod, inc.endPeriod);
  return occursNow && todayDay > inc.payDay;
}

/**
 * Mes desde el que se aplica la cotización de hoy a un ingreso: el del próximo
 * cobro. Si el de este mes ya se cobró, la cotización de hoy corresponde al mes
 * que viene, y la proyección arranca desde ahí.
 */
export function incomeFxAnchor(inc: Income, startPeriod: Period, todayDay?: number): Period {
  return collectedThisMonth(inc, startPeriod, todayDay) ? addMonths(startPeriod, 1) : startPeriod;
}

function inWindow(p: Period, start?: Period, end?: Period): boolean {
  if (start && comparePeriods(p, start) < 0) return false;
  if (end && comparePeriods(p, end) > 0) return false;
  return true;
}

/** Importe base vigente en `p`: el último cambio "desde este mes" o el importe original. */
export function baseAmountAt(
  item: { amountCents: Cents; startPeriod: Period; amountChanges: AmountChange[] },
  p: Period,
): { period: Period; amountCents: Cents; fromChange: boolean } {
  let best: AmountChange | null = null;
  for (const c of item.amountChanges) {
    if (comparePeriods(c.from, p) <= 0 && (!best || comparePeriods(c.from, best.from) > 0)) best = c;
  }
  return best
    ? { period: best.from, amountCents: best.amountCents, fromChange: true }
    : { period: item.startPeriod, amountCents: item.amountCents, fromChange: false };
}

interface NativeValue {
  cents: Cents;
  status: ValueStatus;
  explanation: string;
}

function overrideValue(ov: MonthOverride): NativeValue {
  return {
    cents: ov.amountCents,
    status: ov.actual ? 'real' : 'confirmed',
    explanation: ov.actual ? 'Importe real (ya ocurrió)' : 'Importe cargado para este mes',
  };
}

function describeBase(base: { period: Period; fromChange: boolean }): string {
  return base.fromChange ? `importe vigente desde ${formatPeriodShort(base.period)}` : 'importe cargado';
}

function incomeValue(
  data: AppData, income: Income, p: Period, warnings: Set<string>,
  /** Solo la parte remunerativa: sin bonos del convenio ni importes cargados a mano. */
  remunerative = false,
): NativeValue {
  const ov = remunerative ? undefined : income.overrides[p];
  if (ov) return overrideValue(ov);
  const base = baseAmountAt(income, p);
  let f: FactorResult = { factor: 1, estimated: false, notes: [] };
  let rule = income.currency === 'USD' ? 'Fijo en USD' : 'Sin actualización';
  const u = income.update;
  let bonusCents = 0;
  let bonusEstimated = false;
  const bonusNotes: string[] = [];
  if (u.type === 'agreement') {
    const raw = data.agreements.find((a) => a.id === u.agreementId);
    if (raw) {
      // Los convenios se informan por mes trabajado; se cobran (por defecto) al mes siguiente.
      const ag = toPaymentSchedule(resolveAgreement(raw), income.salaryLag ?? 1);
      f = agreementFactor(ag, base.period, p, effectiveInflationPct(data.settings));
      rule = `Aumentos según ${ag.name}`;
      // Bonos / sumas no remunerativas del convenio (en pesos, solo para ingresos en pesos).
      if (income.currency === 'ARS' && !remunerative) {
        for (const b of bonusesFor(ag, p)) {
          bonusCents += b.amountCents;
          if (b.status === 'estimated') bonusEstimated = true;
          bonusNotes.push(`+ ${formatMoney(b.amountCents, 'ARS', { decimals: false })} ${b.label ? b.label.toLowerCase() : 'bono'}${b.status === 'estimated' ? ' (estimado)' : ''}`);
        }
      }
    } else {
      warnings.add(`El ingreso "${income.name}" usa un convenio que ya no existe; se proyecta sin aumentos.`);
    }
  } else if (u.type === 'percent') {
    f = percentFactor(u, base.period, p);
    rule = 'Aumento manual';
  }
  const cents = applyFactor(base.amountCents, f.factor) + bonusCents;
  const status: ValueStatus = income.kind === 'variable' || f.estimated || bonusEstimated ? 'estimated' : 'confirmed';
  const detail = [describeBase(base), ...f.notes, ...bonusNotes].join('; ');
  return { cents, status, explanation: `${rule}: ${detail}` };
}

/** Aguinaldo (SAC): se paga en junio (hasta el 30) y diciembre (hasta el 18). */
export const AGUINALDO_PAY_DAY: Record<number, number> = { 6: 30, 12: 18 };

/**
 * Aguinaldo de `p` (junio o diciembre): 50% de la mayor remuneración mensual del
 * semestre (ene–jun o jul–dic, por mes trabajado). No incluye bonos ni sumas no
 * remunerativas. Con sueldo a mes vencido, el sueldo de cada mes trabajado es el
 * que se cobra el mes siguiente. Se asume el semestre completo trabajado.
 */
export function aguinaldoValue(data: AppData, inc: Income, p: Period, warnings: Set<string>): NativeValue | null {
  const { year, month } = parsePeriod(p);
  if (!inc.aguinaldo || inc.frequency !== 'monthly' || !AGUINALDO_PAY_DAY[month]) return null;
  if (!inWindow(p, inc.startPeriod, inc.endPeriod)) return null;
  const lag = inc.salaryLag ?? 1;
  const firstWorked = makePeriod(year, month - 5);
  let best: { cents: Cents; worked: Period } | null = null;
  let estimated = false;
  for (let k = 0; k < 6; k++) {
    const worked = addMonths(firstWorked, k);
    const v = incomeValue(data, inc, addMonths(worked, lag), warnings, true);
    if (v.status === 'estimated') estimated = true;
    if (!best || v.cents > best.cents) best = { cents: v.cents, worked };
  }
  if (!best || best.cents <= 0) return null;
  return {
    cents: Math.round(best.cents / 2),
    status: estimated || inc.kind === 'variable' ? 'estimated' : 'confirmed',
    explanation: `50% del mejor sueldo del semestre (${formatPeriodShort(firstWorked)} a ${formatPeriodShort(addMonths(firstWorked, 5))}): ${formatMoney(best.cents, inc.currency, { decimals: false })}, de ${formatPeriodShort(best.worked)}`,
  };
}

const FREQ_STEP: Record<FixedExpense['frequency'], number> = { monthly: 1, bimonthly: 2, quarterly: 3, annual: 12 };

function fixedExpenseValue(data: AppData, e: FixedExpense, p: Period): NativeValue {
  const ov = e.overrides[p];
  if (ov) return overrideValue(ov);
  const base = baseAmountAt(e, p);
  let f: FactorResult = { factor: 1, estimated: false, notes: [] };
  let rule = 'Importe fijo';
  if (e.update.type === 'percent') {
    f = percentFactor(e.update, base.period, p);
    rule = 'Ajuste manual';
  } else if (e.update.type === 'inflation') {
    f = inflationFactor(effectiveInflationPct(data.settings), base.period, p);
    rule = 'Evolución estimada';
  }
  return {
    cents: applyFactor(base.amountCents, f.factor),
    status: f.estimated ? 'estimated' : 'confirmed',
    explanation: `${rule}: ${[describeBase(base), ...f.notes].join('; ')}`,
  };
}

function fxStatus(fx: FxInfo | null): ValueStatus {
  return fx && fx.source === 'current' ? 'confirmed' : 'estimated';
}

function buildLine(
  base: Omit<ProjectionLine, 'amounts' | 'status' | 'fx'>,
  nativeStatus: ValueStatus,
  fx: FxInfo | null,
): ProjectionLine {
  const amounts = {} as Record<Currency, Cents>;
  const status = {} as Record<Currency, ValueStatus>;
  for (const c of CURRENCIES) {
    amounts[c] = convert(base.originalCents, base.currency, c, fx?.rate ?? 0);
    status[c] = c === base.currency ? nativeStatus : worst(nativeStatus, fxStatus(fx));
  }
  return { ...base, amounts, status, fx };
}

function describeParts(kinds: string[]): string {
  const count = (k: string) => kinds.filter((x) => x === k).length;
  const out: string[] = [];
  const add = (n: number, one: string, many: string) => { if (n) out.push(`${n} ${n === 1 ? one : many}`); };
  add(count('installment'), 'cuota', 'cuotas');
  add(count('subscription'), 'suscripción', 'suscripciones');
  add(count('charge'), 'consumo', 'consumos');
  return `Estimado con lo cargado: ${out.join(', ')}`;
}

function emptyBreakdown(): StatusBreakdown {
  return { real: 0, confirmed: 0, estimated: 0 };
}

export function computeInitialBalance(data: AppData, start: Period): Record<Currency, Cents> | null {
  if (data.balances.length === 0) return null;
  const rate = fxFor(data, data.settings.displayFx, start, start)?.rate ?? 0;
  const out = {} as Record<Currency, Cents>;
  for (const c of CURRENCIES) out[c] = sum(data.balances.map((b) => convert(b.amountCents, b.currency, c, rate)));
  return out;
}

/**
 * @param todayDay día del mes de hoy. Si se pasa, los ingresos de este mes cuyo día
 * de cobro ya pasó se consideran cobrados: no se proyectan (ya están en los saldos)
 * y la cotización de hoy se aplica a su próximo cobro.
 */
export function projectLiquidity(
  data: AppData, startPeriod: Period, monthsCount = HORIZON_MONTHS, todayDay?: number,
  /** Solo para simular: suba mensual del dólar (%) desde el mes siguiente al próximo cobro/pago. */
  simulatedFxPct = 0,
  /** Mes en curso. Por defecto, el primer mes. Si el rango empieza antes, esos meses son pasados. */
  todayPeriod: Period = startPeriod,
): Projection {
  const warnings = new Set<string>();
  const displayChoice = data.settings.displayFx;
  if (!fxFor(data, displayChoice, todayPeriod, todayPeriod)) {
    warnings.add(`No hay datos de la cotización ${FX_CASA_LABEL[displayChoice.casa]}. Actualizá las cotizaciones o cargala a mano en Parámetros.`);
  }
  const initialBalance = computeInitialBalance(data, todayPeriod);
  // El saldo cargado es el de hoy: se acumula desde el mes en curso.
  const running = initialBalance ? { ...initialBalance } : null;

  const months: MonthProjection[] = periodRange(startPeriod, monthsCount).map((p, index) => {
    const displayFx = fxFor(data, displayChoice, p, todayPeriod, simulatedFxPct);
    /** Cotización de un gasto: la elegida en el gasto si es en USD, si no la general. */
    const expenseFx = (item: { currency: Currency; fx?: FxChoice }) =>
      item.currency === 'USD' && item.fx ? fxFor(data, item.fx, p, todayPeriod, simulatedFxPct) : displayFx;
    const lines: ProjectionLine[] = [];
    const collected: MonthProjection['collected'] = [];

    for (const inc of data.incomes) {
      const occurs = inc.frequency === 'once' ? inc.startPeriod === p : inWindow(p, inc.startPeriod, inc.endPeriod);
      if (!occurs) continue;
      const anchor = incomeFxAnchor(inc, todayPeriod, todayDay);
      // Ya cobrado este mes: no se proyecta (salvo que se haya cargado a mano el importe de este mes).
      if (p === todayPeriod && anchor !== todayPeriod && !inc.overrides[p]) {
        collected.push({ itemId: inc.id, name: inc.name, payDay: inc.payDay!, currency: inc.currency });
        continue;
      }
      const v = incomeValue(data, inc, p, warnings);
      if (v.cents === 0) continue;
      let fx = displayFx;
      if (inc.currency === 'USD') {
        const choice = inc.fx ?? displayChoice;
        fx = fxFor(data, choice, p, anchor, simulatedFxPct);
        if (!fx) warnings.add(`No hay datos de la cotización ${FX_CASA_LABEL[choice.casa]} para convertir "${inc.name}".`);
      }
      lines.push(buildLine(
        { itemId: inc.id, itemType: 'income', name: inc.name, direction: 'in', day: inc.payDay, originalCents: v.cents, currency: inc.currency, explanation: v.explanation, isDemo: inc.isDemo },
        v.status, fx,
      ));
    }

    // Aguinaldo: línea aparte en junio y diciembre.
    for (const inc of data.incomes) {
      const sac = aguinaldoValue(data, inc, p, warnings);
      if (!sac) continue;
      const day = AGUINALDO_PAY_DAY[parsePeriod(p).month];
      const name = `Aguinaldo · ${inc.name}`;
      if (p === todayPeriod && todayDay !== undefined && todayDay > day) {
        collected.push({ itemId: inc.id, name, payDay: day, currency: inc.currency });
        continue;
      }
      const fx = inc.currency === 'USD' ? fxFor(data, inc.fx ?? displayChoice, p, todayPeriod, simulatedFxPct) : displayFx;
      lines.push(buildLine(
        { itemId: inc.id, itemType: 'aguinaldo', name, direction: 'in', day, originalCents: sac.cents, currency: inc.currency, explanation: sac.explanation, isDemo: inc.isDemo },
        sac.status, fx,
      ));
    }

    for (const e of data.fixedExpenses) {
      if (!inWindow(p, e.startPeriod, e.endPeriod)) continue;
      if (diffMonths(e.startPeriod, p) % FREQ_STEP[e.frequency] !== 0) continue;
      const v = fixedExpenseValue(data, e, p);
      if (v.cents === 0) continue;
      lines.push(buildLine(
        { itemId: e.id, itemType: 'fixed', name: e.name, direction: 'out', day: e.dueDay, originalCents: v.cents, currency: e.currency, explanation: v.explanation, isDemo: e.isDemo },
        v.status, expenseFx(e),
      ));
    }

    for (const ins of data.installments) {
      if (ins.cardId) continue; // va dentro del resumen de su tarjeta
      const remaining = ins.totalInstallments - ins.paidInstallments;
      const k = diffMonths(ins.nextPeriod, p);
      // k < 0: cuotas ya pagadas. Se muestran como reales solo en meses pasados; en el mes en
      // curso, igual que un sueldo ya cobrado, no se cuentan (ya están reflejadas en los saldos).
      if (k < -ins.paidInstallments || k >= remaining) continue;
      if (k < 0 && comparePeriods(p, todayPeriod) >= 0) continue;
      const number = ins.paidInstallments + k + 1;
      lines.push(buildLine(
        {
          itemId: ins.id, itemType: 'installment', name: ins.description, direction: 'out', day: ins.dueDay,
          originalCents: ins.installmentCents, currency: ins.currency, isDemo: ins.isDemo,
          explanation: `Cuota ${number} de ${ins.totalInstallments}${ins.card ? ` · ${ins.card}` : ''}`,
        },
        k < 0 ? 'real' : 'confirmed', expenseFx(ins),
      ));
    }

    // Tarjetas: un pago por resumen (el importado manda; si no, lo cargado a mano).
    for (const card of cardsOf(data)) {
      const bill = cardBill(data, card, p, todayPeriod);
      const ars = bill.totals.ARS;
      const usd = bill.totals.USD;
      if (ars === 0 && usd === 0) continue;
      const past = comparePeriods(p, todayPeriod) < 0;
      const native: ValueStatus = past ? 'real' : bill.parts.some((x) => x.estimated) ? 'estimated' : 'confirmed';
      const day = bill.statement?.dueDay ?? card.dueDay;
      const what = bill.statement
        ? 'Resumen importado'
        : describeParts(bill.parts.map((x) => x.kind));
      const base = { itemId: card.id, itemType: 'card' as const, name: card.name, direction: 'out' as const, day, isDemo: card.isDemo };
      if (card.usdPayment === 'dolares' || usd === 0) {
        if (ars !== 0) lines.push(buildLine({ ...base, originalCents: ars, currency: 'ARS', explanation: what }, native, displayFx));
        if (usd !== 0) lines.push(buildLine({ ...base, originalCents: usd, currency: 'USD', explanation: `${what} · parte en dólares` }, native, displayFx));
      } else {
        const choice = cardUsdFx(card);
        const fx = fxFor(data, choice, p, todayPeriod, simulatedFxPct);
        if (!fx) warnings.add(`No hay datos de la cotización ${FX_CASA_LABEL[choice.casa]} para pasar a pesos los dólares de "${card.name}".`);
        const total = ars + convert(usd, 'USD', 'ARS', fx?.rate ?? 0);
        lines.push(buildLine(
          { ...base, originalCents: total, currency: 'ARS', explanation: `${what} · incluye ${formatMoney(usd, 'USD')} pagados en pesos` },
          past ? 'real' : worst(native, fxStatus(fx)), displayFx,
        ));
      }
    }

    for (const d of data.debts) {
      const k = diffMonths(d.nextPeriod, p);
      if (k < 0 || k >= d.remainingInstallments) continue;
      if (d.endPeriod && comparePeriods(p, d.endPeriod) > 0) continue;
      lines.push(buildLine(
        {
          itemId: d.id, itemType: 'debt', name: d.name, direction: 'out', day: d.dueDay,
          originalCents: d.installmentCents, currency: d.currency, isDemo: d.isDemo,
          explanation: `Cuota ${k + 1} de ${d.remainingInstallments} pendientes`,
        },
        'confirmed', expenseFx(d),
      ));
    }

    for (const v of data.variableExpenses) {
      if (!inWindow(p, v.startPeriod, v.endPeriod)) continue;
      const ov = v.overrides[p];
      const cents = ov ? ov.amountCents : v.defaultCents;
      if (cents === 0) continue;
      lines.push(buildLine(
        {
          itemId: v.id, itemType: 'variable', name: v.name, direction: 'out', originalCents: cents,
          currency: v.currency, isDemo: v.isDemo,
          explanation: ov?.actual ? 'Importe real (ya ocurrió)' : ov ? 'Estimación cargada para este mes' : 'Estimación mensual',
        },
        ov?.actual ? 'real' : 'estimated', expenseFx(v),
      ));
    }

    // Lo marcado como pagado/cobrado en "Este mes" es real: ya está reflejado en los saldos.
    const paid = new Set(data.paidItems?.[p] ?? []);
    for (let i = 0; i < lines.length; i++) {
      if (paid.has(lineKey(lines[i]))) lines[i] = { ...lines[i], paid: true, status: { ARS: 'real', USD: 'real' } };
    }

    const totals = {} as Record<Currency, MonthTotals>;
    for (const c of CURRENCIES) {
      const incomeByStatus = emptyBreakdown();
      const expenseByStatus = emptyBreakdown();
      for (const l of lines) {
        const target = l.direction === 'in' ? incomeByStatus : expenseByStatus;
        target[l.status[c]] += l.amounts[c];
      }
      const income = sum(Object.values(incomeByStatus));
      const expense = sum(Object.values(expenseByStatus));
      const result = income - expense;
      let balance: Cents | null = null;
      if (running && comparePeriods(p, todayPeriod) >= 0) {
        // Los movimientos "reales" ya están reflejados en el saldo actual cargado:
        // se cuentan en el resultado del mes pero no se vuelven a sumar al saldo.
        const realNet = incomeByStatus.real - expenseByStatus.real;
        running[c] += result - realNet;
        balance = running[c];
      }
      totals[c] = { income, expense, result, balance, incomeByStatus, expenseByStatus };
    }

    return { period: p, index, displayFx, lines, totals, collected };
  });

  return {
    startPeriod,
    todayPeriod,
    months,
    hasInitialBalance: initialBalance !== null,
    initialBalance,
    warnings: [...warnings],
  };
}

/** Meses con resultado o saldo negativo en la moneda indicada. */
export function negativeMonths(projection: Projection, currency: Currency): { result: Period[]; balance: Period[] } {
  return {
    result: projection.months.filter((m) => m.totals[currency].result < 0).map((m) => m.period),
    balance: projection.months.filter((m) => (m.totals[currency].balance ?? 0) < 0).map((m) => m.period),
  };
}

/** Rango de meses a mostrar (ambos inclusive). */
export interface PeriodRangeSel {
  from: Period;
  to: Period;
}

export const MAX_RANGE_MONTHS = 36;

/**
 * Primer mes con datos cargados: el inicio de ingresos y gastos fijos, la primera
 * cuota de cada compra (contando las ya pagadas), el próximo vencimiento de las
 * deudas y el inicio de los gastos variables. null si no hay nada cargado.
 */
export function firstDataPeriod(data: AppData): Period | null {
  const periods: Period[] = [
    ...data.incomes.map((i) => i.startPeriod),
    ...data.fixedExpenses.map((e) => e.startPeriod),
    ...data.installments.map((c) => addMonths(c.nextPeriod, -c.paidInstallments)),
    ...data.debts.map((d) => d.nextPeriod),
    ...data.variableExpenses.flatMap((v) => (v.startPeriod ? [v.startPeriod] : [])),
  ];
  return periods.length ? periods.reduce((a, b) => (comparePeriods(a, b) <= 0 ? a : b)) : null;
}

/** Rango por defecto: los 12 meses que empiezan el mes que viene. */
export function defaultRange(_data: AppData, todayPeriod: Period): PeriodRangeSel {
  // La proyección arranca el mes que viene (el mes en curso se ve en "Este mes").
  const from = addMonths(todayPeriod, 1);
  return { from, to: addMonths(from, HORIZON_MONTHS - 1) };
}

/** Ajusta un rango elegido: desde ≤ hasta y como máximo MAX_RANGE_MONTHS meses. */
export function normalizeRange(r: PeriodRangeSel): PeriodRangeSel {
  let { from, to } = r;
  if (comparePeriods(from, to) > 0) to = from;
  if (diffMonths(from, to) + 1 > MAX_RANGE_MONTHS) to = addMonths(from, MAX_RANGE_MONTHS - 1);
  return { from, to };
}

/**
 * Proyección para un rango cualquiera. Siempre se calcula desde el mes más
 * temprano entre el rango y hoy (para que el saldo acumulado, que parte de los
 * saldos de hoy, sea correcto aunque el rango empiece más adelante) y después se
 * recorta a los meses pedidos.
 */
export function projectRange(
  data: AppData, range: PeriodRangeSel, todayPeriod: Period, todayDay?: number, simulatedFxPct = 0,
): Projection {
  const { from, to } = normalizeRange(range);
  const start = comparePeriods(from, todayPeriod) < 0 ? from : todayPeriod;
  const end = comparePeriods(to, todayPeriod) > 0 ? to : todayPeriod;
  const full = projectLiquidity(data, start, diffMonths(start, end) + 1, todayDay, simulatedFxPct, todayPeriod);
  return {
    ...full,
    startPeriod: from,
    months: full.months.filter((m) => comparePeriods(m.period, from) >= 0 && comparePeriods(m.period, to) <= 0),
  };
}
