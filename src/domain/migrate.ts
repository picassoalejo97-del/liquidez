/**
 * Migración de datos guardados con versiones anteriores al formato actual.
 * v1 → v2: las cotizaciones creadas por el usuario se reemplazan por las cuatro
 * cotizaciones fijas (Oficial, Blue, MEP, Cripto) con compra y venta.
 */
import { FX_CASAS } from './assumptions';
import { emptyQuotes } from './factory';
import type { AppData, CreditCard, FxCasa, FxChoice, FxQuote, Period } from './types';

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
  if (n.includes('tarjeta')) return 'tarjeta';
  return 'oficial';
}

export function isStoredData(x: unknown): boolean {
  const v = (x as { schemaVersion?: unknown } | null)?.schemaVersion;
  return !!x && typeof x === 'object' && (v === 1 || v === 2) && Array.isArray((x as AppData).incomes);
}

export function migrateData(raw: unknown): AppData {
  const d = raw as Record<string, unknown> & { schemaVersion: number };
  if (d.schemaVersion === 2) return cleanup(d as unknown as AppData);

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
    if (r.currentRate > 0) {
      q.current = { compra: r.currentRate, venta: r.currentRate };
      q.source = 'manual';
    }
  }

  const oldSettings = d.settings as { displayFxReferenceId?: string } & AppData['settings'];
  const { displayFxReferenceId, ...settingsRest } = oldSettings;
  const incomes = (d.incomes as (AppData['incomes'][number] & { fxReferenceId?: string })[]).map(({ fxReferenceId, ...inc }) => ({
    ...inc,
    fx: fxReferenceId ? choiceFor.get(fxReferenceId) : undefined,
  }));

  const { fxReferences: _drop, ...rest } = d;
  return cleanup({
    ...(rest as unknown as AppData),
    schemaVersion: 2,
    incomes,
    fxQuotes: quotes,
    settings: { ...settingsRest, displayFx: (displayFxReferenceId && choiceFor.get(displayFxReferenceId)) || { casa: 'oficial', side: 'sell' } },
  });
}

/**
 * Normaliza datos v2 y descarta lo que ya no se usa: las cuatro cotizaciones con
 * solo su valor de hoy (sin porcentajes ni valores por mes, que se quitaron), y la
 * regla de ingreso "sigue al dólar", que pasa a "sin actualización".
 */
function cleanup(d: AppData): AppData {
  const list = Array.isArray(d.fxQuotes) ? d.fxQuotes : [];
  const fxQuotes: FxQuote[] = FX_CASAS.map((casa) => {
    const q = list.find((x) => x.casa === casa) ?? emptyQuotes().find((x) => x.casa === casa)!;
    return { casa: q.casa, current: q.current ?? null, source: q.source, quotedAt: q.quotedAt, fetchedAt: q.fetchedAt };
  });
  const { fxTrendMonths: _old, ...settings } = d.settings as AppData['settings'] & { fxTrendMonths?: unknown };
  const incomes = d.incomes.map((inc) => ((inc.update as { type: string }).type === 'fx' ? { ...inc, update: { type: 'none' as const } } : inc));
  return migrateCards({ ...d, fxQuotes, settings, incomes });
}

/**
 * Antes las cuotas tenían solo un nombre de tarjeta escrito a mano. La primera vez
 * se crea una tarjeta por cada nombre distinto (con cierre y vencimiento a revisar)
 * y se le asignan sus cuotas. Las cuotas sin tarjeta quedan como cuotas sueltas.
 */
export function migrateCards(d: AppData): AppData {
  if (d.cards !== undefined) return d;
  const cards: CreditCard[] = [];
  const byName = new Map<string, CreditCard>();
  const installments = d.installments.map((ins) => {
    const name = ins.card?.trim();
    if (!name || ins.cardId) return ins;
    const key = name.toLowerCase();
    let card = byName.get(key);
    if (!card) {
      card = {
        id: `card-${cards.length + 1}-${key.replace(/[^a-z0-9]/g, '').slice(0, 12) || 'tarjeta'}`,
        name, closingDay: 25, dueDay: ins.dueDay ?? 5, usdPayment: 'pesos', needsReview: true,
        isDemo: ins.isDemo,
      };
      byName.set(key, card);
      cards.push(card);
    }
    const { card: _label, ...rest } = ins;
    return { ...rest, cardId: card.id };
  });
  return { ...d, installments, cards, cardCharges: d.cardCharges ?? [], cardSubscriptions: d.cardSubscriptions ?? [], cardStatements: d.cardStatements ?? [] };
}
