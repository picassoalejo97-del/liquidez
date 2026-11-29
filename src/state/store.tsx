import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { demoData, emptyData, hasDemoData, removeDemoData } from '../domain/factory';
import { currentPeriod } from '../domain/period';
import { projectLiquidity } from '../domain/projection';
import type { AppData, Period, Projection, Settings } from '../domain/types';
import { clearData, loadData, saveData } from '../storage/repository';

export type Collection =
  | 'incomes' | 'fixedExpenses' | 'installments' | 'debts' | 'variableExpenses' | 'balances' | 'fxReferences' | 'agreements';

type ItemOf<K extends Collection> = AppData[K][number];

interface StoreValue {
  status: 'loading' | 'ready' | 'error';
  error?: string;
  saveError?: string;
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
}

const StoreContext = createContext<StoreValue | null>(null);

export function StoreProvider({ children }: { children: React.ReactNode }) {
  const [status, setStatus] = useState<StoreValue['status']>('loading');
  const [error, setError] = useState<string>();
  const [saveError, setSaveError] = useState<string>();
  const [firstRun, setFirstRun] = useState(false);
  const [data, setData] = useState<AppData>(emptyData);
  const [startPeriod] = useState<Period>(currentPeriod);
  const loaded = useRef(false);

  useEffect(() => {
    loadData().then((r) => {
      if (r.status === 'ok') setData(r.data);
      else if (r.status === 'empty') setFirstRun(true);
      else {
        setError(r.message);
        setStatus('error');
        return;
      }
      loaded.current = true;
      setStatus('ready');
    });
  }, []);

  const commit = useCallback((updater: (d: AppData) => AppData) => {
    setFirstRun(false);
    setData((prev) => {
      const next = updater(prev);
      if (loaded.current) {
        saveData(next).then(
          () => setSaveError(undefined),
          (e) => setSaveError(e instanceof Error ? e.message : String(e)),
        );
      }
      return next;
    });
  }, []);

  const value = useMemo<StoreValue>(() => ({
    status, error, saveError, firstRun, data, startPeriod,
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
      // conservar cotizaciones propias configuradas
      const ownRefs = own.fxReferences.filter((r) => r.currentRate > 0);
      merged.fxReferences = [...ownRefs, ...demo.fxReferences];
      return merged;
    }),
    clearDemo: () => commit(removeDemoData),
    resetAll: async () => {
      await clearData();
      loaded.current = true;
      setData(emptyData());
      setFirstRun(true);
      setError(undefined);
      setStatus('ready');
    },
  }), [status, error, saveError, firstRun, data, startPeriod, commit]);

  return <StoreContext.Provider value={value}>{children}</StoreContext.Provider>;
}

export function useStore(): StoreValue {
  const ctx = useContext(StoreContext);
  if (!ctx) throw new Error('useStore debe usarse dentro de StoreProvider');
  return ctx;
}
