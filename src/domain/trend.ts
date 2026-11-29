/** Tendencia histórica de las cotizaciones (cálculo puro, testeable). */
import type { AppData, FxCasa, FxTrend, TrendWindow } from './types';

export interface HistoryPoint {
  fecha: string; // YYYY-MM-DD
  compra: number;
  venta: number;
}

const DAYS_PER_MONTH = 365.25 / 12;

function daysBetween(a: string, b: string): number {
  return (Date.parse(`${b}T00:00:00Z`) - Date.parse(`${a}T00:00:00Z`)) / 86_400_000;
}

/**
 * Variación mensual promedio compuesta entre dos puntos, sobre el promedio de
 * compra y venta. Usa los días reales entre fechas (los fines de semana y
 * feriados pueden correr un poco las fechas).
 */
export function computeTrend(from: HistoryPoint, to: HistoryPoint): FxTrend | null {
  const a = (from.compra + from.venta) / 2;
  const b = (to.compra + to.venta) / 2;
  const months = daysBetween(from.fecha, to.fecha) / DAYS_PER_MONTH;
  if (!(a > 0) || !(b > 0) || months < 0.5) return null;
  const monthlyPct = Math.round((Math.pow(b / a, 1 / months) - 1) * 10_000) / 100;
  return { monthlyPct, fromDate: from.fecha, fromValue: a, toDate: to.fecha, toValue: b };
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
