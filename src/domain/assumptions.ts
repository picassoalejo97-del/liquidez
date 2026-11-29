/**
 * Cálculo de supuestos: cotizaciones por mes y factores de actualización
 * (convenio salarial, porcentaje manual, inflación estimada).
 */
import { addMonths, comparePeriods, diffMonths, formatPeriodShort } from './period';
import { formatNumber } from './money';
import type { FxCasa, FxChoice, FxInfo, FxPair, FxQuote, FxSide, Period, PercentRule, SalaryAgreement } from './types';

/** Las cotizaciones se redondean a 2 decimales para que la tasa mostrada sea la aplicada. */
function roundRate(r: number): number {
  return Math.round(r * 100 + 1e-9) / 100;
}

export const FX_CASAS: FxCasa[] = ['oficial', 'blue', 'bolsa', 'cripto', 'tarjeta'];
export const FX_CASA_LABEL: Record<FxCasa, string> = { oficial: 'Oficial', blue: 'Blue', bolsa: 'MEP', cripto: 'Cripto', tarjeta: 'Tarjeta' };

/** Cotización sugerida para compras en dólares con tarjeta. */
export const CARD_FX_DEFAULT = { casa: 'tarjeta', side: 'sell' } as const;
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

/** Compra y venta de hoy, si hay datos válidos. */
export function currentPair(q: FxQuote): FxPair | null {
  return q.current && q.current.compra > 0 && q.current.venta > 0 ? q.current : null;
}

/**
 * Cotización que corresponde a una elección en un mes: siempre la cotización
 * actualizada de HOY del tipo (Oficial, Blue, MEP, Cripto, Tarjeta) y la medida (compra,
 * promedio o venta) elegidos. El dólar no se proyecta.
 *
 * `anchor` es el mes al que corresponde el valor de hoy (el próximo cobro o pago).
 * Los meses posteriores usan el mismo valor y se marcan como estimados, porque la
 * cotización de ese momento todavía no se conoce. Solo si se pasa `simulatedPct`
 * (simulación) se aplica esa suba mensual desde el mes siguiente al ancla.
 */
export function fxRateFor(q: FxQuote, side: FxSide, period: Period, anchor: Period, simulatedPct = 0): FxInfo | null {
  const pair = currentPair(q);
  if (!pair) return null;
  const n = Math.max(0, diffMonths(anchor, period));
  const rate = roundRate(pickSide(pair, side) * Math.pow(1 + simulatedPct / 100, n));
  return { casa: q.casa, side, referenceName: fxChoiceLabel({ casa: q.casa, side }), rate, source: n === 0 ? 'current' : 'projected' };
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
export function agreementFactor(agreement: SalaryAgreement, basePeriod: Period, period: Period, inflationPct = 0): FactorResult {
  if (comparePeriods(period, basePeriod) <= 0) return IDENTITY;
  let factor = 1;
  let estimated = false;
  const notes: string[] = [];
  const sorted = [...agreement.increases].sort((a, b) => comparePeriods(a.period, b.period));
  for (const inc of sorted) {
    if (inRangeExclusiveInclusive(inc.period, basePeriod, period)) {
      factor *= 1 + inc.percent / 100;
      if (inc.status === 'estimated') estimated = true;
      notes.push(`${pct(Math.round(inc.percent * 100) / 100)} desde ${formatPeriodShort(inc.period)} (${inc.status === 'published' ? 'publicado' : 'estimado'})`);
    }
  }
  // Convenios atados a la inflación: cada mes sin aumento cargado sube según la inflación estimada.
  if (agreement.inflationIndexedFrom) {
    const explicit = new Set(sorted.map((i) => i.period));
    let months = 0;
    for (let p = addMonths(basePeriod, 1); comparePeriods(p, period) <= 0; p = addMonths(p, 1)) {
      if (comparePeriods(p, agreement.inflationIndexedFrom) >= 0 && !explicit.has(p)) {
        factor *= 1 + inflationPct / 100;
        months++;
      }
    }
    if (months > 0) {
      estimated = true;
      notes.push(`${months} mes(es) con la inflación estimada (${pct(inflationPct)} mensual)`);
    }
    return { factor, estimated, notes };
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
