/**
 * Reglas de sincronización (puras, testeables). La nube es la fuente de verdad;
 * el dispositivo guarda una copia por usuario para abrir rápido y para no perder
 * cambios hechos sin conexión. Conflictos: gana la última modificación.
 */
import type { AppData } from '../domain/types';
import type { RemoteRecord } from './remote';

export interface LocalCache {
  data: AppData;
  /** updated_at del servidor de la última versión sincronizada (null si nunca se sincronizó). */
  syncedAt: string | null;
  /** Hay cambios locales sin subir. */
  dirty: boolean;
  /** Momento (ISO, reloj del dispositivo) del último cambio local. */
  editedAt: string;
  /** Datos tal como estaban en la última sincronización (base para combinar cambios). */
  base?: AppData;
}

export type InitialDecision =
  | { kind: 'use-remote'; data: AppData; syncedAt: string }
  | { kind: 'use-local'; data: AppData; push: boolean }
  /** Hay cambios locales sin subir y la nube también cambió: se combinan concepto por concepto. */
  | { kind: 'merge'; data: AppData; base: AppData; syncedAt: string }
  | { kind: 'first-run' };

/**
 * Decide con qué datos arrancar después de iniciar sesión.
 * @param legacy datos guardados antes de existir las cuentas (sin usuario).
 */
export function decideInitial(cache: LocalCache | null, remote: RemoteRecord | null, legacy: AppData | null): InitialDecision {
  if (remote) {
    if (cache?.dirty) {
      if (cache.syncedAt === remote.updatedAt) return { kind: 'use-local', data: cache.data, push: true };
      // Los dos lados cambiaron: nunca se descarta un lado entero.
      return { kind: 'merge', data: mergeData(cache.base ?? null, cache.data, remote.data), base: remote.data, syncedAt: remote.updatedAt };
    }
    return { kind: 'use-remote', data: remote.data, syncedAt: remote.updatedAt };
  }
  if (cache) return { kind: 'use-local', data: cache.data, push: true };
  if (legacy) return { kind: 'use-local', data: legacy, push: true };
  return { kind: 'first-run' };
}

/** Al volver a la app: ¿hay que reemplazar lo local por lo remoto? */
export function shouldAdoptRemote(cache: Pick<LocalCache, 'dirty' | 'syncedAt'>, remote: RemoteRecord | null): boolean {
  if (!remote || cache.dirty) return false;
  return cache.syncedAt === null || Date.parse(remote.updatedAt) > Date.parse(cache.syncedAt);
}

/* ---------- Combinar cambios (tres vías) ---------- */

const COLLECTIONS = [
  'incomes', 'fixedExpenses', 'installments', 'debts', 'variableExpenses', 'balances', 'agreements',
  'cards', 'cardCharges', 'cardSubscriptions', 'cardStatements',
] as const;

const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);

function mergeById<T extends { id: string }>(base: T[] | undefined, local: T[] | undefined, remote: T[] | undefined, hasBase: boolean): T[] {
  const b = new Map((base ?? []).map((x) => [x.id, x]));
  const l = new Map((local ?? []).map((x) => [x.id, x]));
  const r = new Map((remote ?? []).map((x) => [x.id, x]));
  const order = [...(local ?? []).map((x) => x.id), ...(remote ?? []).map((x) => x.id)];
  const out: T[] = [];
  const seen = new Set<string>();
  for (const id of order) {
    if (seen.has(id)) continue;
    seen.add(id);
    let v: T | undefined;
    if (!hasBase) v = l.get(id) ?? r.get(id); // sin base: no se borra nada
    else v = same(l.get(id), b.get(id)) ? r.get(id) : l.get(id); // cambió acá → gana lo local; si no, lo de la nube
    if (v) out.push(v);
  }
  return out;
}

/**
 * Combina los cambios locales con los de la nube respecto de la última versión
 * sincronizada (`base`): por cada concepto gana el lado que lo cambió; si los dos lo
 * cambiaron, gana el local. Sin base, se unen ambos lados (no se borra nada).
 */
export function mergeData(base: AppData | null, local: AppData, remote: AppData): AppData {
  const hasBase = base !== null;
  const out = { ...remote, ...local } as AppData;
  for (const k of COLLECTIONS) {
    (out as unknown as Record<string, unknown>)[k] = mergeById(
      base?.[k] as { id: string }[] | undefined, local[k] as { id: string }[] | undefined, remote[k] as { id: string }[] | undefined, hasBase,
    );
  }
  // Pagos marcados: por mes y por concepto.
  const periods = new Set([...Object.keys(local.paidItems ?? {}), ...Object.keys(remote.paidItems ?? {})]);
  const paid: Record<string, string[]> = {};
  for (const p of periods) {
    const L = new Set(local.paidItems?.[p] ?? []);
    const R = new Set(remote.paidItems?.[p] ?? []);
    const B = new Set(base?.paidItems?.[p] ?? []);
    const keys = new Set([...L, ...R]);
    const res = [...keys].filter((k) => (hasBase && L.has(k) === B.has(k) ? R.has(k) : L.has(k) || (!hasBase && R.has(k))));
    if (res.length) paid[p] = res;
  }
  out.paidItems = paid;
  // Ajustes: campo por campo.
  const settings = { ...remote.settings } as Record<string, unknown>;
  const ls = local.settings as unknown as Record<string, unknown>;
  const bs = (base?.settings ?? {}) as unknown as Record<string, unknown>;
  for (const key of Object.keys(ls)) if (!hasBase || !same(ls[key], bs[key])) settings[key] = ls[key];
  out.settings = settings as unknown as AppData['settings'];
  // Cotizaciones: la más reciente de cada una.
  out.fxQuotes = local.fxQuotes.map((q) => {
    const rq = remote.fxQuotes.find((x) => x.casa === q.casa);
    return rq && (rq.fetchedAt ?? '') > (q.fetchedAt ?? '') ? rq : q;
  });
  return out;
}

/** Cantidad de conceptos cargados (para detectar datos vacíos). */
export function countItems(d: AppData): number {
  return COLLECTIONS.filter((k) => k !== 'cardStatements' && k !== 'agreements')
    .reduce((n, k) => n + ((d[k] as unknown[] | undefined)?.length ?? 0), 0);
}
