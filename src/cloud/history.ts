/**
 * Historial de cotizaciones desde ArgentinaDatos (https://argentinadatos.com),
 * servicio público y gratuito, sin garantía de disponibilidad. Se usa para
 * calcular la tendencia mensual de cada dólar; si falla, se conserva la última
 * tendencia calculada.
 */
import { FX_CASAS, TREND_WINDOWS } from '../domain/assumptions';
import { computeTrend, minusMonths, type HistoryPoint, type TrendsByCasa } from '../domain/trend';
import type { FxCasa, FxTrend, TrendWindow } from '../domain/types';

const BASE = 'https://api.argentinadatos.com/v1/cotizaciones/dolares';
/** Días hacia atrás que se prueban si una fecha no tiene cotización (fin de semana, feriado). */
const LOOKBACK_DAYS = 7;

function minusDays(isoDate: string, days: number): string {
  const t = new Date(`${isoDate}T00:00:00Z`);
  t.setUTCDate(t.getUTCDate() - days);
  return t.toISOString().slice(0, 10);
}

async function pointOnOrBefore(casa: FxCasa, isoDate: string): Promise<HistoryPoint | null> {
  for (let i = 0; i <= LOOKBACK_DAYS; i++) {
    const d = minusDays(isoDate, i);
    const res = await fetch(`${BASE}/${casa}/${d.replace(/-/g, '/')}`);
    if (res.status === 404) continue;
    if (!res.ok) throw new Error(`ArgentinaDatos respondió ${res.status}`);
    const j = (await res.json()) as HistoryPoint;
    if (j.compra > 0 && j.venta > 0) return { fecha: j.fecha ?? d, compra: j.compra, venta: j.venta };
  }
  return null;
}

/** Fecha local de hoy en formato YYYY-MM-DD. */
export function todayIso(now = new Date()): string {
  const p = (n: number) => String(n).padStart(2, '0');
  return `${now.getFullYear()}-${p(now.getMonth() + 1)}-${p(now.getDate())}`;
}

export async function fetchTrends(today = todayIso()): Promise<TrendsByCasa> {
  const out: TrendsByCasa = {};
  await Promise.all(FX_CASAS.map(async (casa) => {
    const last = await pointOnOrBefore(casa, today);
    if (!last) return;
    const byWindow: Partial<Record<TrendWindow, FxTrend>> = {};
    await Promise.all(TREND_WINDOWS.map(async (w) => {
      const from = await pointOnOrBefore(casa, minusMonths(last.fecha, w));
      const t = from ? computeTrend(from, last) : null;
      if (t) byWindow[w] = t;
    }));
    out[casa] = byWindow;
  }));
  if (Object.values(out).every((t) => !t || Object.keys(t).length === 0)) {
    throw new Error('No se pudo obtener el historial de cotizaciones');
  }
  return out;
}
