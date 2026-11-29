/**
 * Migración de datos guardados con versiones anteriores al formato actual.
 * v1 → v2: las cotizaciones creadas por el usuario se reemplazan por las cuatro
 * cotizaciones fijas (Oficial, Blue, MEP, Cripto) con compra y venta.
 */
import { FX_CASAS } from './assumptions';
import { emptyQuotes } from './factory';
import type { AppData, FxCasa, FxChoice, FxQuote, Period } from './types';

interface LegacyFxReference {
  id: string;
  name: string;
  currentRate: number;
  monthlyChangePct: number;
  overrides: Record<Period, number>;
}

/** Adivina a qué cotización corresponde una referencia creada a mano, por su nombre. */
export function guessCasa(name: string): FxCasa {
  const n = name.toLowerCase();
  if (n.includes('blue') || n.includes('informal')) return 'blue';
  if (n.includes('mep') || n.includes('bolsa')) return 'bolsa';
  if (n.includes('cripto') || n.includes('crypto') || n.includes('usdt')) return 'cripto';
  return 'oficial';
}

export function isStoredData(x: unknown): boolean {
  const v = (x as { schemaVersion?: unknown } | null)?.schemaVersion;
  return !!x && typeof x === 'object' && (v === 1 || v === 2) && Array.isArray((x as AppData).incomes);
}

export function migrateData(raw: unknown): AppData {
  const d = raw as Record<string, unknown> & { schemaVersion: number };
  if (d.schemaVersion === 2) return ensureQuotes(d as unknown as AppData);

  const refs = (d.fxReferences as LegacyFxReference[] | undefined) ?? [];
  const quotes = emptyQuotes();
  const choiceFor = new Map<string, FxChoice>();
  const taken = new Set<FxCasa>();
  for (const r of refs) {
    const casa = guessCasa(r.name);
    choiceFor.set(r.id, { casa, side: 'sell' });
    if (taken.has(casa)) continue;
    taken.add(casa);
    const q = quotes.find((x) => x.casa === casa)!;
    q.monthlyChangePct = r.monthlyChangePct ?? 0;
    if (r.currentRate > 0) {
      q.current = { compra: r.currentRate, venta: r.currentRate };
      q.source = 'manual';
    }
    for (const [p, v] of Object.entries(r.overrides ?? {})) if (v > 0) q.overrides[p] = { compra: v, venta: v };
  }

  const oldSettings = d.settings as { displayFxReferenceId?: string } & AppData['settings'];
  const { displayFxReferenceId, ...settingsRest } = oldSettings;
  const incomes = (d.incomes as (AppData['incomes'][number] & { fxReferenceId?: string })[]).map(({ fxReferenceId, ...inc }) => ({
    ...inc,
    fx: fxReferenceId ? choiceFor.get(fxReferenceId) : undefined,
  }));
  const { fxReferences: _drop, ...rest } = d;
  return {
    ...(rest as unknown as AppData),
    schemaVersion: 2,
    incomes,
    fxQuotes: quotes,
    settings: { ...settingsRest, displayFx: (displayFxReferenceId && choiceFor.get(displayFxReferenceId)) || { casa: 'oficial', side: 'sell' } },
  };
}

/** Garantiza que estén las cuatro cotizaciones (y solo esas). */
function ensureQuotes(d: AppData): AppData {
  const list = Array.isArray(d.fxQuotes) ? d.fxQuotes : [];
  const fxQuotes: FxQuote[] = FX_CASAS.map((casa) => list.find((q) => q.casa === casa) ?? emptyQuotes().find((q) => q.casa === casa)!);
  return { ...d, fxQuotes };
}
