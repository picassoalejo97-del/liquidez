/**
 * Inflación por defecto: promedio de la inflación interanual (INDEC) de los
 * últimos 12 meses publicados, expresado como su equivalente mensual compuesto.
 */
import { makePeriod } from './period';
import type { AppData, InflationRef, Settings } from './types';

export interface SeriesPoint {
  /** Último día del mes, 'YYYY-MM-DD'. */
  fecha: string;
  valor: number;
}

const round2 = (n: number) => Math.round(n * 100) / 100;

/** Interanual (%) → equivalente mensual compuesto (%). Ej.: 32,8% anual ≈ 2,39% mensual. */
export function annualToMonthly(annualPct: number): number {
  return (Math.pow(1 + annualPct / 100, 1 / 12) - 1) * 100;
}

export function computeInflationDefault(series: SeriesPoint[], computedAt: string): InflationRef | null {
  const valid = series.filter((p) => /^\d{4}-\d{2}-\d{2}$/.test(p.fecha) && Number.isFinite(p.valor))
    .sort((a, b) => a.fecha.localeCompare(b.fecha));
  const last12 = valid.slice(-12);
  if (last12.length < 12) return null;
  const avg = last12.reduce((s, p) => s + p.valor, 0) / last12.length;
  const period = (f: string) => makePeriod(Number(f.slice(0, 4)), Number(f.slice(5, 7)));
  return {
    annualAvgPct: round2(avg),
    monthlyPct: round2(annualToMonthly(avg)),
    fromPeriod: period(last12[0].fecha),
    toPeriod: period(last12[last12.length - 1].fecha),
    computedAt,
  };
}

/** ¿Se usa la inflación automática? (Por defecto sí, si ya se pudo calcular.) */
export function usesAutoInflation(settings: Settings): boolean {
  return settings.inflationSource !== 'manual' && !!settings.inflationAuto;
}

/** Inflación mensual (%) que usa la proyección. */
export function effectiveInflationPct(settings: Settings): number {
  return usesAutoInflation(settings) ? settings.inflationAuto!.monthlyPct : settings.inflationMonthlyPct;
}

/** Guarda la referencia calculada. Devuelve null si no cambió nada (salvo la fecha de cálculo). */
export function applyInflationRef(data: AppData, ref: InflationRef): AppData | null {
  const cur = data.settings.inflationAuto;
  if (cur && cur.annualAvgPct === ref.annualAvgPct && cur.toPeriod === ref.toPeriod && cur.fromPeriod === ref.fromPeriod) return null;
  return { ...data, settings: { ...data.settings, inflationAuto: ref } };
}
