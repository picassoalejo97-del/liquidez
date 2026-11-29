/**
 * Inflación interanual del INDEC vía ArgentinaDatos (https://argentinadatos.com),
 * servicio público y gratuito, sin garantía de disponibilidad. Si falla, se usa
 * el último valor calculado o el cargado a mano.
 */
import { computeInflationDefault, type SeriesPoint } from '../domain/inflation';
import type { InflationRef } from '../domain/types';

const URL = 'https://api.argentinadatos.com/v1/finanzas/indices/inflacionInteranual';

export async function fetchInflationDefault(): Promise<InflationRef> {
  const ctrl = new AbortController();
  const t = setTimeout(() => ctrl.abort(), 10_000);
  try {
    const res = await fetch(URL, { signal: ctrl.signal });
    if (!res.ok) throw new Error(`ArgentinaDatos respondió ${res.status}`);
    const ref = computeInflationDefault((await res.json()) as SeriesPoint[], new Date().toISOString());
    if (!ref) throw new Error('No hay suficientes datos de inflación');
    return ref;
  } finally {
    clearTimeout(t);
  }
}
