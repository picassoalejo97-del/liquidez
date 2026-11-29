/**
 * Cotizaciones del dólar desde DolarApi (https://dolarapi.com), servicio público
 * y gratuito, sin garantía de disponibilidad. Si falla, la app sigue funcionando
 * con la última cotización guardada o con valores cargados a mano.
 */
import { FX_CASAS } from '../domain/assumptions';
import type { FxCasa, FxPair } from '../domain/types';

const URL = 'https://dolarapi.com/v1/dolares';
const TIMEOUT_MS = 10_000;

export interface MarketQuote extends FxPair {
  quotedAt: string;
}

interface DolarApiItem {
  casa: string;
  compra: number | null;
  venta: number | null;
  fechaActualizacion: string;
}

export async function fetchMarketQuotes(): Promise<Partial<Record<FxCasa, MarketQuote>>> {
  const ctrl = new AbortController();
  const t = setTimeout(() => ctrl.abort(), TIMEOUT_MS);
  try {
    const res = await fetch(URL, { signal: ctrl.signal });
    if (!res.ok) throw new Error(`DolarApi respondió ${res.status}`);
    const items = (await res.json()) as DolarApiItem[];
    const out: Partial<Record<FxCasa, MarketQuote>> = {};
    for (const it of items) {
      const casa = it.casa as FxCasa;
      if (FX_CASAS.includes(casa) && typeof it.compra === 'number' && typeof it.venta === 'number' && it.compra > 0 && it.venta > 0) {
        out[casa] = { compra: it.compra, venta: it.venta, quotedAt: it.fechaActualizacion };
      }
    }
    if (Object.keys(out).length === 0) throw new Error('DolarApi no devolvió cotizaciones válidas');
    return out;
  } finally {
    clearTimeout(t);
  }
}
