import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { AppState, Platform } from 'react-native';
import { fetchMarketQuotes } from '../cloud/dolarApi';
import { fetchInflationDefault } from '../cloud/inflation';
import { applyInflationRef } from '../domain/inflation';
import { deleteMyAccount, deleteRemote, fetchRemote, pushRemote, SyncConflictError } from '../cloud/remote';
import { countItems, decideInitial, mergeData, shouldAdoptRemote, type LocalCache } from '../cloud/sync';
import { demoData, emptyData, hasDemoData, removeDemoData } from '../domain/factory';
import { addMonths, currentPeriod } from '../domain/period';
import { applyMarketQuotes } from '../domain/quotes';
import { defaultRange, normalizeRange, projectRange, type PeriodRangeSel } from '../domain/projection';
import { applyStatement, undoStatement, type Reconciliation } from '../domain/cards';
import type { AppData, CardStatement, FxQuote, Period, Projection, Settings } from '../domain/types';
import { clearCache, clearLegacyData, loadBackups, loadCache, loadLegacyData, saveBackup, saveCache, type LocalBackup } from '../storage/repository';

export type Collection =
  | 'incomes' | 'fixedExpenses' | 'installments' | 'debts' | 'variableExpenses' | 'balances' | 'agreements'
  | 'cards' | 'cardCharges' | 'cardSubscriptions';

type ItemOf<K extends Collection> = NonNullable<AppData[K]>[number];

/** saved: todo en la nube · saving: subiendo · pending: hay cambios sin subir (sin conexión o error). */
export type SyncStatus = 'saved' | 'saving' | 'pending';

interface StoreValue {
  status: 'loading' | 'ready' | 'error';
  error?: string;
  syncStatus: SyncStatus;
  syncError?: string;
  firstRun: boolean;
  data: AppData;
  /** Mes en curso. */
  startPeriod: Period;
  /** Proyección del rango elegido (viewRange). */
  projection: Projection;
  /** Mes en curso y el siguiente (para "Este mes" y el próximo cobro). */
  near: Projection;
  /** Marca o desmarca un concepto como pagado/cobrado en un mes. */
  togglePaid(period: Period, key: string): void;
  /** Meses que se muestran en Inicio y Proyección. */
  viewRange: PeriodRangeSel;
  /** true si el rango es el automático (desde el primer mes con datos). */
  isDefaultRange: boolean;
  setViewRange(r: PeriodRangeSel): void;
  resetViewRange(): void;
  hasDemo: boolean;
  upsert<K extends Collection>(collection: K, item: ItemOf<K>): void;
  remove(collection: Collection, id: string): void;
  /** Borra una tarjeta con todo lo cargado en ella. */
  removeCard(id: string): void;
  /** Guarda un resumen importado (con sus cuotas conciliadas). Si ya se pagó, marca el pago. */
  saveStatement(statement: CardStatement, rec: Reconciliation, alreadyPaid: boolean): void;
  /** Deshace un resumen importado: vuelven las cuotas de antes. */
  undoStatement(id: string): void;
  updateSettings(patch: Partial<Settings>): void;
  startEmpty(): void;
  loadDemo(): void;
  clearDemo(): void;
  resetAll(): Promise<void>;
  deleteAccount(): Promise<void>;
  /** Sube cambios pendientes y borra la copia local. false si quedaron cambios sin subir. */
  prepareSignOut(force?: boolean): Promise<boolean>;
  retryLoad(): void;
  syncNow(): void;
  /** Copias de datos guardadas en este dispositivo antes de reemplazarlos (la más reciente primero). */
  backups: LocalBackup[];
  /** Vuelve a los datos de una copia (y los sube a la nube). */
  restoreBackup(savedAt: string): void;
  /** Reemplaza los datos por una versión anterior (guarda antes una copia de los actuales). */
  restoreData(data: AppData, reason: string): void;
  /** Reemplaza una cotización (variación estimada, valores a mano). */
  updateQuote(quote: FxQuote): void;
  /** Estado de la consulta de cotizaciones a DolarApi. */
  quotesStatus: 'idle' | 'loading' | 'error';
  quotesError?: string;
  /** Última consulta exitosa a la fuente de cotizaciones (en esta sesión). */
  quotesCheckedAt?: string;
  /** Error al obtener la inflación del INDEC (se usa el último valor guardado). */
  inflationError?: string;
  refreshQuotes(): void;
}

const StoreContext = createContext<StoreValue | null>(null);
const PUSH_DELAY_MS = 800;
const RETRY_MS = 15_000;
/** Cada cuánto se vuelven a consultar las cotizaciones como mínimo. */
const QUOTES_MAX_AGE_MS = 15 * 60_000;

export function StoreProvider({ userId, children }: { userId: string; children: React.ReactNode }) {
  const [status, setStatus] = useState<StoreValue['status']>('loading');
  const [error, setError] = useState<string>();
  const [syncStatus, setSyncStatus] = useState<SyncStatus>('saved');
  const [syncError, setSyncError] = useState<string>();
  const [firstRun, setFirstRun] = useState(false);
  const [data, setData] = useState<AppData>(emptyData);
  const [startPeriod] = useState<Period>(currentPeriod);
  const [loadAttempt, setLoadAttempt] = useState(0);
  // Rango elegido a mano (null = automático). Vive en memoria: al volver a abrir, se recalcula.
  const [customRange, setCustomRange] = useState<PeriodRangeSel | null>(null);
  const [quotesStatus, setQuotesStatus] = useState<StoreValue['quotesStatus']>('idle');
  const [quotesError, setQuotesError] = useState<string>();
  const [quotesCheckedAt, setQuotesCheckedAt] = useState<string>();
  const lastQuotesFetch = useRef(0);
  const firstRunRef = useRef(false);
  const [inflationError, setInflationError] = useState<string>();
  const inflationCheckedOn = useRef<string>('');
  useEffect(() => { firstRunRef.current = firstRun; }, [firstRun]);

  // Estado de sincronización que no necesita re-render.
  const cacheRef = useRef<LocalCache | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const pushing = useRef(false);
  const conflicts = useRef(0);
  const alive = useRef(true);
  // push y schedulePush se llaman entre sí: schedulePush usa la última versión de push vía ref.
  const pushRef = useRef<() => Promise<void>>(async () => {});

  const schedulePush = useCallback((delay = PUSH_DELAY_MS) => {
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(() => { void pushRef.current(); }, delay);
  }, []);

  const push = useCallback(async () => {
    const cache = cacheRef.current;
    if (!cache || !cache.dirty || pushing.current) return;
    pushing.current = true;
    setSyncStatus('saving');
    const sent = cache.data;
    try {
      // Tras 3 conflictos seguidos (ya combinados con la nube), se guarda sin condición para no trabarse.
      const syncedAt = await pushRemote(userId, sent, cache.syncedAt, conflicts.current >= 3);
      conflicts.current = 0;
      if (!alive.current) return;
      const current = cacheRef.current!;
      // Si hubo cambios mientras se subía, siguen pendientes.
      const stillDirty = current.data !== sent;
      cacheRef.current = { ...current, syncedAt, dirty: stillDirty, base: sent };
      await saveCache(userId, cacheRef.current);
      setSyncError(undefined);
      setSyncStatus(stillDirty ? 'pending' : 'saved');
      if (stillDirty) schedulePush();
    } catch (e) {
      if (!alive.current) return;
      if (e instanceof SyncConflictError) {
        // Otro dispositivo guardó antes: se combinan los cambios en vez de pisarlos.
        conflicts.current += 1;
        try {
          const remote = await fetchRemote(userId);
          const current = cacheRef.current!;
          if (!remote) {
            cacheRef.current = { ...current, syncedAt: null };
          } else {
            const merged = mergeData(current.base ?? null, current.data, remote.data);
            cacheRef.current = { ...current, data: merged, base: remote.data, syncedAt: remote.updatedAt, dirty: true };
            setData(merged);
          }
          await saveCache(userId, cacheRef.current);
          pushing.current = false;
          schedulePush(0);
          return;
        } catch {
          /* sin conexión: se reintenta */
        }
      }
      setSyncError(e instanceof Error ? e.message : String(e));
      setSyncStatus('pending');
      schedulePush(RETRY_MS);
    } finally {
      pushing.current = false;
    }
  }, [userId, schedulePush]);

  const [backups, setBackups] = useState<LocalBackup[]>([]);
  /** Antes de reemplazar los datos de este dispositivo, guarda una copia (si tenían algo y cambian). */
  const backupBeforeReplace = useCallback(async (old: AppData | undefined, next: AppData, reason: string) => {
    if (!old || countItems(old) === 0 || JSON.stringify(old) === JSON.stringify(next)) return;
    setBackups(await saveBackup(userId, old, reason));
  }, [userId]);
  useEffect(() => { void loadBackups(userId).then(setBackups); }, [userId]);
  useEffect(() => { pushRef.current = push; }, [push]);

  // Carga inicial: copia local + nube.
  useEffect(() => {
    alive.current = true;
    let cancelled = false;
    (async () => {
      setStatus('loading');
      const cache = await loadCache(userId);
      let remote;
      try {
        remote = await fetchRemote(userId);
      } catch (e) {
        if (cancelled) return;
        if (cache) {
          // Sin conexión: se trabaja con la copia local y se sube después.
          cacheRef.current = cache;
          setData(cache.data);
          setSyncStatus(cache.dirty ? 'pending' : 'saved');
          setSyncError(e instanceof Error ? e.message : String(e));
          setStatus('ready');
          if (cache.dirty) schedulePush(RETRY_MS);
        } else {
          setError(e instanceof Error ? e.message : String(e));
          setStatus('error');
        }
        return;
      }
      const legacy = await loadLegacyData();
      if (cancelled) return;
      const decision = decideInitial(cache, remote, legacy);
      if (decision.kind === 'first-run') {
        cacheRef.current = null;
        setData(emptyData());
        setFirstRun(true);
      } else if (decision.kind === 'use-remote') {
        await backupBeforeReplace(cache?.data, decision.data, 'Antes de traer los datos de la nube');
        cacheRef.current = { data: decision.data, syncedAt: decision.syncedAt, dirty: false, editedAt: new Date().toISOString(), base: decision.data };
        await saveCache(userId, cacheRef.current);
        setData(decision.data);
      } else if (decision.kind === 'merge') {
        await backupBeforeReplace(cache?.data, decision.data, 'Antes de combinar con la nube');
        cacheRef.current = { data: decision.data, syncedAt: decision.syncedAt, dirty: true, editedAt: new Date().toISOString(), base: decision.base };
        await saveCache(userId, cacheRef.current);
        setData(decision.data);
        void push();
      } else {
        cacheRef.current = {
          data: decision.data, syncedAt: cache?.syncedAt ?? null, dirty: true, editedAt: cache?.editedAt ?? new Date().toISOString(), base: cache?.base,
        };
        setData(decision.data);
        if (!cache && legacy) await clearLegacyData();
        void push();
      }
      setStatus('ready');
    })();
    return () => {
      cancelled = true;
      alive.current = false;
      if (timer.current) clearTimeout(timer.current);
    };
  }, [userId, loadAttempt, push, schedulePush, backupBeforeReplace]);

  // Al volver a la app, traer cambios hechos en otro dispositivo (si acá no hay cambios pendientes).
  useEffect(() => {
    const refresh = async () => {
      const cache = cacheRef.current;
      if (!cache || cache.dirty) {
        if (cache?.dirty) void push();
        return;
      }
      try {
        const remote = await fetchRemote(userId);
        if (remote && cacheRef.current && shouldAdoptRemote(cacheRef.current, remote)) {
          await backupBeforeReplace(cacheRef.current.data, remote.data, 'Antes de traer cambios de otro dispositivo');
          cacheRef.current = { data: remote.data, syncedAt: remote.updatedAt, dirty: false, editedAt: new Date().toISOString(), base: remote.data };
          await saveCache(userId, cacheRef.current);
          setData(remote.data);
        }
      } catch {
        /* sin conexión: se reintenta la próxima vez */
      }
    };
    if (Platform.OS === 'web' && typeof window !== 'undefined') {
      const onFocus = () => { if (document.visibilityState === 'visible') void refresh(); };
      document.addEventListener('visibilitychange', onFocus);
      return () => document.removeEventListener('visibilitychange', onFocus);
    }
    const sub = AppState.addEventListener('change', (s) => { if (s === 'active') void refresh(); });
    return () => sub.remove();
  }, [userId, push, backupBeforeReplace]);

  const commit = useCallback((updater: (d: AppData) => AppData | null) => {
    setFirstRun(false);
    setData((prev) => {
      const next = updater(prev);
      if (!next) return prev;
      cacheRef.current = {
        data: next, syncedAt: cacheRef.current?.syncedAt ?? null, dirty: true, editedAt: new Date().toISOString(), base: cacheRef.current?.base,
      };
      void saveCache(userId, cacheRef.current);
      setSyncStatus('pending');
      schedulePush();
      return next;
    });
  }, [userId, schedulePush]);

  const refreshQuotes = useCallback(async (force = true) => {
    if (!force && Date.now() - lastQuotesFetch.current < QUOTES_MAX_AGE_MS) return;
    lastQuotesFetch.current = Date.now();
    setQuotesStatus('loading');
    try {
      const market = await fetchMarketQuotes();
      if (!alive.current) return;
      const now = new Date().toISOString();
      if (firstRunRef.current) {
        // Todavía no eligió cómo empezar: se actualiza en pantalla sin guardar.
        setData((prev) => applyMarketQuotes(prev, market, now) ?? prev);
      } else {
        commit((d) => applyMarketQuotes(d, market, now));
      }
      setQuotesError(undefined);
      setQuotesCheckedAt(now);
      setQuotesStatus('idle');
    } catch (e) {
      if (!alive.current) return;
      setQuotesError(e instanceof Error ? e.message : String(e));
      setQuotesStatus('error');
    }
    // Inflación del INDEC: una vez por día (o al tocar "Actualizar").
    const today = new Date().toDateString();
    if (!force && inflationCheckedOn.current === today) return;
    inflationCheckedOn.current = today;
    try {
      const ref = await fetchInflationDefault();
      if (!alive.current) return;
      if (firstRunRef.current) setData((prev) => applyInflationRef(prev, ref) ?? prev);
      else commit((d) => applyInflationRef(d, ref));
      setInflationError(undefined);
    } catch (e) {
      if (alive.current) setInflationError(e instanceof Error ? e.message : String(e));
    }
  }, [commit]);

  // Consultar cotizaciones al abrir y al volver a la app (como mucho cada 15 minutos).
  useEffect(() => {
    if (status !== 'ready') return;
    const first = setTimeout(() => { void refreshQuotes(false); }, 0);
    const onActive = () => { void refreshQuotes(false); };
    if (Platform.OS === 'web' && typeof window !== 'undefined') {
      const h = () => { if (document.visibilityState === 'visible') onActive(); };
      document.addEventListener('visibilitychange', h);
      return () => { clearTimeout(first); document.removeEventListener('visibilitychange', h); };
    }
    const sub = AppState.addEventListener('change', (st) => { if (st === 'active') onActive(); });
    return () => { clearTimeout(first); sub.remove(); };
  }, [status, refreshQuotes]);

  const value = useMemo<StoreValue>(() => ({
    status, error, syncStatus, syncError, firstRun, data, startPeriod,
    viewRange: customRange ?? defaultRange(data, startPeriod),
    isDefaultRange: customRange === null,
    setViewRange: (r) => setCustomRange(normalizeRange(r)),
    resetViewRange: () => setCustomRange(null),
    projection: projectRange(data, customRange ?? defaultRange(data, startPeriod), startPeriod, new Date().getDate()),
    near: projectRange(data, { from: startPeriod, to: addMonths(startPeriod, 1) }, startPeriod, new Date().getDate()),
    togglePaid: (period, key) => commit((d) => {
      const cur = d.paidItems?.[period] ?? [];
      const next = cur.includes(key) ? cur.filter((k) => k !== key) : [...cur, key];
      return { ...d, paidItems: { ...(d.paidItems ?? {}), [period]: next } };
    }),
    hasDemo: hasDemoData(data),
    upsert: (collection, item) =>
      commit((d) => {
        const list = (d[collection] ?? []) as { id: string }[];
        const exists = list.some((x) => x.id === item.id);
        const nextList = exists ? list.map((x) => (x.id === item.id ? item : x)) : [...list, item];
        return { ...d, [collection]: nextList };
      }),
    remove: (collection, id) =>
      commit((d) => ({ ...d, [collection]: ((d[collection] ?? []) as { id: string }[]).filter((x) => x.id !== id) })),
    removeCard: (id) => commit((d) => ({
      ...d,
      cards: (d.cards ?? []).filter((c) => c.id !== id),
      installments: d.installments.filter((i) => i.cardId !== id),
      cardCharges: (d.cardCharges ?? []).filter((c) => c.cardId !== id),
      cardSubscriptions: (d.cardSubscriptions ?? []).filter((c) => c.cardId !== id),
      cardStatements: (d.cardStatements ?? []).filter((c) => c.cardId !== id),
    })),
    saveStatement: (statement, rec, alreadyPaid) => commit((d) => {
      const next = applyStatement(d, statement, rec);
      if (!alreadyPaid) return next;
      const key = `card:${statement.cardId}`;
      const cur = next.paidItems?.[statement.period] ?? [];
      return cur.includes(key) ? next : { ...next, paidItems: { ...(next.paidItems ?? {}), [statement.period]: [...cur, key] } };
    }),
    undoStatement: (id) => commit((d) => undoStatement(d, id)),
    updateSettings: (patch) => commit((d) => ({ ...d, settings: { ...d.settings, ...patch } })),
    startEmpty: () => commit((d) => d),
    loadDemo: () => commit((d) => {
      const demo = demoData(startPeriod);
      const own = removeDemoData(d);
      const merged: AppData = { ...demo, settings: demo.settings };
      for (const k of ['incomes', 'fixedExpenses', 'installments', 'debts', 'variableExpenses', 'balances', 'agreements', 'cards', 'cardCharges', 'cardSubscriptions', 'cardStatements'] as const) {
        (merged as unknown as Record<string, unknown[]>)[k] = [...((own[k] ?? []) as unknown[]), ...((demo[k] ?? []) as unknown[])];
      }
      // conservar las cotizaciones reales; los valores demo solo cubren las que no tienen datos
      merged.fxQuotes = demo.fxQuotes.map((dq) => {
        const mine = own.fxQuotes.find((q) => q.casa === dq.casa);
        return mine?.current ? mine : dq;
      });
      return merged;
    }),
    clearDemo: () => commit(removeDemoData),
    backups,
    restoreData: (restored, reason) => commit((d) => { void backupBeforeReplace(d, restored, reason); return restored; }),
    restoreBackup: (savedAt) => {
      const b = backups.find((x) => x.savedAt === savedAt);
      if (b) commit((d) => { void backupBeforeReplace(d, b.data, 'Antes de restaurar una copia'); return b.data; });
    },
    resetAll: async () => {
      await backupBeforeReplace(data, emptyData(), 'Antes de borrar todos los datos');
      await deleteRemote(userId);
      await clearCache(userId);
      cacheRef.current = null;
      setData(emptyData());
      setFirstRun(true);
      setSyncStatus('saved');
    },
    deleteAccount: async () => {
      await deleteMyAccount();
      await clearCache(userId);
      cacheRef.current = null;
    },
    prepareSignOut: async (force = false) => {
      if (cacheRef.current?.dirty) {
        if (timer.current) clearTimeout(timer.current);
        await push();
        if (cacheRef.current?.dirty && !force) return false;
      }
      await clearCache(userId);
      return true;
    },
    retryLoad: () => setLoadAttempt((n) => n + 1),
    syncNow: () => { void push(); },
    updateQuote: (quote) => commit((d) => ({ ...d, fxQuotes: d.fxQuotes.map((q) => (q.casa === quote.casa ? quote : q)) })),
    quotesStatus, quotesError, quotesCheckedAt, inflationError,
    refreshQuotes: () => { void refreshQuotes(true); },
  }), [status, error, syncStatus, syncError, firstRun, data, startPeriod, commit, userId, push, quotesStatus, quotesError, quotesCheckedAt, inflationError, refreshQuotes, customRange, backups, backupBeforeReplace]);

  return <StoreContext.Provider value={value}>{children}</StoreContext.Provider>;
}

export function useStore(): StoreValue {
  const ctx = useContext(StoreContext);
  if (!ctx) throw new Error('useStore debe usarse dentro de StoreProvider');
  return ctx;
}
