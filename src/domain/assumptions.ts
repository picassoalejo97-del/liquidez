/**
 * Cálculo de supuestos: cotizaciones por mes y factores de actualización
 * (convenio salarial, porcentaje manual, inflación estimada).
 */
import { addMonths, comparePeriods, diffMonths, formatPeriodShort } from './period';
import { formatNumber } from './money';
import type { FxCasa, FxChoice, FxInfo, FxPair, FxQuote, FxSide, FxSource, Period, PercentRule, SalaryAgreement, TrendWindow } from './types';

/** Las cotizaciones se redondean a 2 decimales para que la tasa mostrada sea la aplicada. */
function roundRate(r: number): number {
  return Math.round(r * 100 + 1e-9) / 100;
}

export const FX_CASAS: FxCasa[] = ['oficial', 'blue', 'bolsa', 'cripto'];
export const FX_CASA_LABEL: Record<FxCasa, string> = { oficial: 'Oficial', blue: 'Blue', bolsa: 'MEP', cripto: 'Cripto' };
export const FX_SIDES: FxSide[] = ['buy', 'avg', 'sell'];
export const FX_SIDE_LABEL: Record<FxSide, string> = { buy: 'compra', avg: 'promedio', sell: 'venta' };

export function fxChoiceLabel(c: FxChoice): string {
  return `${FX_CASA_LABEL[c.casa]} · ${FX_SIDE_LABEL[c.side]}`;
}

/** Valor a usar según se elija compra, promedio o venta. */
export function pickSide(pair: FxPair, side: FxSide): number {
  if (side === 'buy') return roundRate(pair.compra);
  if (side === 'sell') return roundRate(pair.venta);
  return roundRate((pair.compra + pair.venta) / 2);
}

/**
 * Compra y venta de un mes. Si hay valores cargados a mano en ese mes o antes
 * (dentro del horizonte), se parte del último; si no, de la cotización de hoy.
 * Desde ahí se aplica la variación mensual estimada.
 */
export const TREND_WINDOWS: TrendWindow[] = [3, 6, 12];
export const DEFAULT_TREND_WINDOW: TrendWindow = 6;

/** Variación mensual que se usa para proyectar una cotización y de dónde sale. */
export function effectiveChange(q: FxQuote, window: TrendWindow = DEFAULT_TREND_WINDOW): { pct: number; fromTrend: boolean } {
  const t = q.trends?.[window];
  if ((q.changeMode ?? 'trend') === 'trend' && t) return { pct: t.monthlyPct, fromTrend: true };
  return { pct: q.monthlyChangePct, fromTrend: false };
}

export function quotePairFor(
  q: FxQuote, period: Period, startPeriod: Period, changePct: number = q.monthlyChangePct,
): { pair: FxPair; source: FxSource } | null {
  let anchorPeriod = startPeriod;
  let anchor: FxPair | null = q.current && q.current.compra > 0 && q.current.venta > 0 ? q.current : null;
  let byOverride = false;
  for (const [p, pair] of Object.entries(q.overrides)) {
    const inHorizon = comparePeriods(p, startPeriod) >= 0 && comparePeriods(p, period) <= 0;
    if (inHorizon && pair.compra > 0 && pair.venta > 0 && (!byOverride || comparePeriods(p, anchorPeriod) >= 0)) {
      anchorPeriod = p;
      anchor = pair;
      byOverride = true;
    }
  }
  if (!anchor) return null;
  const n = Math.max(0, diffMonths(anchorPeriod, period));
  const g = Math.pow(1 + changePct / 100, n);
  const source: FxSource = n === 0 ? (byOverride ? 'manual' : 'current') : 'projected';
  return { pair: { compra: roundRate(anchor.compra * g), venta: roundRate(anchor.venta * g) }, source };
}

/** Cotización (pesos por dólar) que corresponde a una elección en un mes. */
export function fxRateFor(q: FxQuote, side: FxSide, period: Period, startPeriod: Period, changePct?: number): FxInfo | null {
  const r = quotePairFor(q, period, startPeriod, changePct);
  if (!r) return null;
  return { casa: q.casa, side, referenceName: fxChoiceLabel({ casa: q.casa, side }), rate: pickSide(r.pair, side), source: r.source };
}

export interface FactorResult {
  factor: number;
  /** true si el factor incluye algún supuesto (aumento estimado, inflación, etc.). */
  estimated: boolean;
  /** Descripción de los aumentos aplicados. */
  notes: string[];
}

const IDENTITY: FactorResult = { factor: 1, estimated: false, notes: [] };

/** ¿p está en el intervalo (from, to]? */
function inRangeExclusiveInclusive(p: Period, from: Period, to: Period): boolean {
  return comparePeriods(p, from) > 0 && comparePeriods(p, to) <= 0;
}

function pct(n: number): string {
  return `${formatNumber(n)}%`;
}

/**
 * Factor acumulado por convenio entre basePeriod (importe cargado, ya incluye los
 * aumentos vigentes en ese mes) y period. Incluye aumentos cargados (publicados o
 * estimados) y, después del último cargado, el aumento futuro estimado periódico.
 */
export function agreementFactor(agreement: SalaryAgreement, basePeriod: Period, period: Period): FactorResult {
  if (comparePeriods(period, basePeriod) <= 0) return IDENTITY;
  let factor = 1;
  let estimated = false;
  const notes: string[] = [];
  const sorted = [...agreement.increases].sort((a, b) => comparePeriods(a.period, b.period));
  for (const inc of sorted) {
    if (inRangeExclusiveInclusive(inc.period, basePeriod, period)) {
      factor *= 1 + inc.percent / 100;
      if (inc.status === 'estimated') estimated = true;
      notes.push(`${pct(inc.percent)} desde ${formatPeriodShort(inc.period)} (${inc.status === 'published' ? 'publicado' : 'estimado'})`);
    }
  }
  const fe = agreement.futureEstimate;
  if (fe && fe.percent !== 0 && fe.everyMonths > 0) {
    const last = sorted.length ? sorted[sorted.length - 1].period : basePeriod;
    let applied = 0;
    for (let p = addMonths(last, fe.everyMonths); comparePeriods(p, period) <= 0; p = addMonths(p, fe.everyMonths)) {
      if (comparePeriods(p, basePeriod) > 0) {
        factor *= 1 + fe.percent / 100;
        applied++;
      }
    }
    if (applied > 0) {
      estimated = true;
      notes.push(`${applied} aumento(s) estimado(s) de ${pct(fe.percent)} cada ${fe.everyMonths} mes(es)`);
    }
  }
  return { factor, estimated, notes };
}

/** Aumento porcentual cada N meses desde firstPeriod. Se considera un supuesto. */
export function percentFactor(rule: PercentRule, basePeriod: Period, period: Period): FactorResult {
  if (comparePeriods(period, basePeriod) <= 0 || rule.percent === 0 || rule.everyMonths <= 0) return IDENTITY;
  let count = 0;
  for (let p = rule.firstPeriod; comparePeriods(p, period) <= 0; p = addMonths(p, rule.everyMonths)) {
    if (comparePeriods(p, basePeriod) > 0) count++;
  }
  if (count === 0) return IDENTITY;
  return {
    factor: Math.pow(1 + rule.percent / 100, count),
    estimated: true,
    notes: [`${count} aumento(s) de ${pct(rule.percent)} cada ${rule.everyMonths} mes(es)`],
  };
}

/** Inflación mensual estimada compuesta desde basePeriod. */
export function inflationFactor(monthlyPct: number, basePeriod: Period, period: Period): FactorResult {
  const n = diffMonths(basePeriod, period);
  if (n <= 0 || monthlyPct === 0) return IDENTITY;
  return {
    factor: Math.pow(1 + monthlyPct / 100, n),
    estimated: true,
    notes: [`inflación estimada ${pct(monthlyPct)} mensual × ${n} mes(es)`],
  };
}
