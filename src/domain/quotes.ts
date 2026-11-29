import type { AppData, FxCasa, FxPair } from './types';

export interface MarketQuoteInput extends FxPair {
  quotedAt: string;
}

/**
 * Aplica cotizaciones de mercado a los datos. Devuelve null si no cambió nada
 * (para no generar guardados innecesarios).
 */
export function applyMarketQuotes(data: AppData, market: Partial<Record<FxCasa, MarketQuoteInput>>, now: string): AppData | null {
  let changed = false;
  const fxQuotes = data.fxQuotes.map((q) => {
    const m = market[q.casa];
    if (!m) return q;
    const same = q.source === 'api' && q.current?.compra === m.compra && q.current?.venta === m.venta && q.quotedAt === m.quotedAt;
    if (same) return q;
    changed = true;
    return { ...q, current: { compra: m.compra, venta: m.venta }, source: 'api' as const, quotedAt: m.quotedAt, fetchedAt: now };
  });
  return changed ? { ...data, fxQuotes } : null;
}
