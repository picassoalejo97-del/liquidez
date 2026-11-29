/** Tendencia histórica de las cotizaciones (cálculo puro, testeable). */
import type { AppData, FxCasa, FxTrend, TrendWindow } from './types';

export interface HistoryPoint {
  fecha: string; // YYYY-MM-DD
  compra: number;
  venta: number;
}

const mid = (p: HistoryPoint) => (p.compra + p.venta) / 2;
const round2 = (n: number) => Math.round(n * 100) / 100;

export function median(values: number[]): number {
  const s = [...values].sort((a, b) => a - b);
  const m = Math.floor(s.length / 2);
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
}

/**
 * Variación mensual típica a partir de puntos mensuales consecutivos (del más
 * viejo al más reciente): la mediana de las variaciones de cada mes, sobre el
 * promedio de compra y venta. Con la mediana, un salto aislado (devaluación)
 * no arrastra la tendencia.
 */
export function computeTypicalTrend(points: HistoryPoint[]): FxTrend | null {
  if (points.length < 3 || points.some((p) => !(mid(p) > 0))) return null;
  const changes = points.slice(1).map((p, i) => (mid(p) / mid(points[i]) - 1) * 100);
  const first = points[0];
  const last = points[points.length - 1];
  return {
    method: 'median',
    monthlyPct: round2(median(changes)),
    monthlyChanges: changes.map(round2),
    fromDate: first.fecha,
    fromValue: mid(first),
    toDate: last.fecha,
    toValue: mid(last),
  };
}

/** Fecha YYYY-MM-DD restando meses calendario (ajusta fin de mes). */
export function minusMonths(isoDate: string, months: number): string {
  const [y, m, d] = isoDate.split('-').map(Number);
  const target = new Date(Date.UTC(y, m - 1 - months, 1));
  const lastDay = new Date(Date.UTC(target.getUTCFullYear(), target.getUTCMonth() + 1, 0)).getUTCDate();
  target.setUTCDate(Math.min(d, lastDay));
  return target.toISOString().slice(0, 10);
}

export type TrendsByCasa = Partial<Record<FxCasa, Partial<Record<TrendWindow, FxTrend>>>>;

/** Guarda las tendencias calculadas. Devuelve null si no cambió nada. */
export function applyTrends(data: AppData, trends: TrendsByCasa, now: string): AppData | null {
  let changed = false;
  const fxQuotes = data.fxQuotes.map((q) => {
    const t = trends[q.casa];
    if (!t || Object.keys(t).length === 0) return q;
    if (JSON.stringify(q.trends) === JSON.stringify(t)) return q;
    changed = true;
    return { ...q, trends: t, trendsComputedAt: now };
  });
  return changed ? { ...data, fxQuotes } : null;
}
