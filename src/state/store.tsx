import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { AppState, Platform } from 'react-native';
import { fetchMarketQuotes } from '../cloud/dolarApi';
import { fetchTrends, todayIso } from '../cloud/history';
import { deleteMyAccount, deleteRemote, fetchRemote, pushRemote } from '../cloud/remote';
import { decideInitial, shouldAdoptRemote, type LocalCache } from '../cloud/sync';
import { demoData, emptyData, hasDemoData, removeDemoData } from '../domain/factory';
import { currentPeriod } from '../domain/period';
import { applyMarketQuotes } from '../domain/quotes';
import { applyTrends } from '../domain/trend';
import { projectLiquidity } from '../domain/projection';
import type { AppData, FxQuote, Period, Projection, Settings } from '../domain/types';
import { clearCache, clearLegacyData, loadCache, loadLegacyData, saveCache } from '../storage/repository';

export type Collection =
  | 'incomes' | 'fixedExpenses' | 'installments' | 'debts' | 'variableExpenses' | 'balances' | 'agreements';

type ItemOf<K extends Collection> = AppData[K][number];

/** saved: todo en la nube · saving: subiendo · pending: hay cambios sin subir (sin conexión o error). */
export type SyncStatus = 'saved' | 'saving' | 'pending';

interface StoreValue {
  status: 'loading' | 'ready' | 'error';
  error?: string;
  syncStatus: SyncStatus;
  syncError?: string;
  firstRun: boolean;
  data: AppData;
  startPeriod: Period;
  projection: Projection;
  hasDemo: boolean;
  upsert<K extends Collection>(collection: K, item: ItemOf<K>): void;
  remove(collection: Collection, id: string): void;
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
  /** Reemplaza una cotización (variación estimada, valores a mano). */
  updateQuote(quote: FxQuote): void;
  /** Estado de la consulta de cotizaciones a DolarApi. */
  quotesStatus: 'idle' | 'loading' | 'error';
  quotesError?: string;
  /** Última consulta exitosa a la fuente de cotizaciones (en esta sesión). */
  quotesCheckedAt?: string;
  /** Error al calcular la tendencia histórica (se conserva la última calculada). */
  trendsError?: string;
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
  const [quotesStatus, setQuotesStatus] = useState<StoreValue['quotesStatus']>('idle');
  const [quotesError, setQuotesError] = useState<string>();
  const [quotesCheckedAt, setQuotesCheckedAt] = useState<string>();
  const [trendsError, setTrendsError] = useState<string>();
  const dataRef = useRef<AppData>(data);
  dataRef.current = data;
  const lastQuotesFetch = useRef(0);
  const firstRunRef = useRef(false);
  firstRunRef.current = firstRun;

  // Estado de sincronización que no necesita re-render.
  const cacheRef = useRef<LocalCache | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const pushing = useRef(false);
  const alive = useRef(true);

  const push = useCallback(async () => {
    const cache = cacheRef.current;
    if (!cache || !cache.dirty || pushing.current) return;
    pushing.current = true;
    setSyncStatus('saving');
    const sent = cache.data;
    try {
      const syncedAt = await pushRemote(userId, sent);
      if (!alive.current) return;
      const current = cacheRef.current!;
      // Si hubo cambios mientras se subía, siguen pendientes.
      const stillDirty = current.data !== sent;
      cacheRef.current = { ...current, syncedAt, dirty: stillDirty };
      await saveCache(userId, cacheRef.current);
      setSyncError(undefined);
      setSyncStatus(stillDirty ? 'pending' : 'saved');
      if (stillDirty) schedulePush();
    } catch (e) {
      if (!alive.current) return;
      setSyncError(e instanceof Error ? e.message : String(e));
      setSyncStatus('pending');
      schedulePush(RETRY_MS);
    } finally {
      pushing.current = false;
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [userId]);

  const schedulePush = useCallback((delay = PUSH_DELAY_MS) => {
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(() => { void push(); }, delay);
  }, [push]);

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
        cacheRef.current = { data: decision.data, syncedAt: decision.syncedAt, dirty: false, editedAt: new Date().toISOString() };
        await saveCache(userId, cacheRef.current);
        setData(decision.data);
      } else {
        cacheRef.current = {
          data: decision.data, syncedAt: cache?.syncedAt ?? null, dirty: true, editedAt: cache?.editedAt ?? new Date().toISOString(),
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
  }, [userId, loadAttempt, push, schedulePush]);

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
          cacheRef.current = { data: remote.data, syncedAt: remote.updatedAt, dirty: false, editedAt: new Date().toISOString() };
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
  }, [userId, push]);

  const commit = useCallback((updater: (d: AppData) => AppData | null) => {
    setFirstRun(false);
    setData((prev) => {
      const next = updater(prev);
      if (!next) return prev;
      cacheRef.current = {
        data: next, syncedAt: cacheRef.current?.syncedAt ?? null, dirty: true, editedAt: new Date().toISOString(),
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
    // Tendencia histórica: se recalcula una vez por día (o al tocar "Actualizar").
    const today = todayIso();
    const stale = dataRef.current.fxQuotes.some((q) =>
      !q.trendsComputedAt || todayIso(new Date(q.trendsComputedAt)) !== today
      // tendencias calculadas con el método anterior (promedio compuesto)
      || Object.values(q.trends ?? {}).some((t) => t?.method !== 'median'));
    if (!force && !stale) return;
    try {
      const trends = await fetchTrends(today);
      if (!alive.current) return;
      const now = new Date().toISOString();
      if (firstRunRef.current) setData((prev) => applyTrends(prev, trends, now) ?? prev);
      else commit((d) => applyTrends(d, trends, now));
      setTrendsError(undefined);
    } catch (e) {
      if (alive.current) setTrendsError(e instanceof Error ? e.message : String(e));
    }
  }, [commit]);

  // Consultar cotizaciones al abrir y al volver a la app (como mucho cada 15 minutos).
  useEffect(() => {
    if (status !== 'ready') return;
    void refreshQuotes(false);
    const onActive = () => { void refreshQuotes(false); };
    if (Platform.OS === 'web' && typeof window !== 'undefined') {
      const h = () => { if (document.visibilityState === 'visible') onActive(); };
      document.addEventListener('visibilitychange', h);
      return () => document.removeEventListener('visibilitychange', h);
    }
    const sub = AppState.addEventListener('change', (st) => { if (st === 'active') onActive(); });
    return () => sub.remove();
  }, [status, refreshQuotes]);

  const value = useMemo<StoreValue>(() => ({
    status, error, syncStatus, syncError, firstRun, data, startPeriod,
    projection: projectLiquidity(data, startPeriod),
    hasDemo: hasDemoData(data),
    upsert: (collection, item) =>
      commit((d) => {
        const list = d[collection] as { id: string }[];
        const exists = list.some((x) => x.id === item.id);
        const nextList = exists ? list.map((x) => (x.id === item.id ? item : x)) : [...list, item];
        return { ...d, [collection]: nextList };
      }),
    remove: (collection, id) =>
      commit((d) => ({ ...d, [collection]: (d[collection] as { id: string }[]).filter((x) => x.id !== id) })),
    updateSettings: (patch) => commit((d) => ({ ...d, settings: { ...d.settings, ...patch } })),
    startEmpty: () => commit((d) => d),
    loadDemo: () => commit((d) => {
      const demo = demoData(startPeriod);
      const own = removeDemoData(d);
      const merged: AppData = { ...demo, settings: demo.settings };
      for (const k of ['incomes', 'fixedExpenses', 'installments', 'debts', 'variableExpenses', 'balances', 'agreements'] as const) {
        (merged as unknown as Record<string, unknown[]>)[k] = [...(own[k] as unknown[]), ...(demo[k] as unknown[])];
      }
      // conservar las cotizaciones reales; los valores demo solo cubren las que no tienen datos
      merged.fxQuotes = demo.fxQuotes.map((dq) => {
        const mine = own.fxQuotes.find((q) => q.casa === dq.casa);
        return mine?.current ? { ...mine, monthlyChangePct: mine.monthlyChangePct || dq.monthlyChangePct } : dq;
      });
      return merged;
    }),
    clearDemo: () => commit(removeDemoData),
    resetAll: async () => {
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
    quotesStatus, quotesError, quotesCheckedAt, trendsError,
    refreshQuotes: () => { void refreshQuotes(true); },
  }), [status, error, syncStatus, syncError, firstRun, data, startPeriod, commit, userId, push, quotesStatus, quotesError, quotesCheckedAt, trendsError, refreshQuotes]);

  return <StoreContext.Provider value={value}>{children}</StoreContext.Provider>;
}

export function useStore(): StoreValue {
  const ctx = useContext(StoreContext);
  if (!ctx) throw new Error('useStore debe usarse dentro de StoreProvider');
  return ctx;
}
