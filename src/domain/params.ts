/**
 * Parámetros: qué afecta cada uno (para mostrarlo antes de cambiarlo).
 * Funciones puras.
 */
import { FX_CASA_LABEL } from './assumptions';
import { monthHealth } from './margin';
import type { AppData, Currency, FxChoice, Projection } from './types';

const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;
const sameFx = (a: FxChoice, b: FxChoice) => a.casa === b.casa && a.side === b.side;

/** Dólar de referencia: lo que se convierte con él. */
export function fxImpact(d: AppData): string {
  const ref = d.settings.displayFx;
  const usdOwnFx = [...d.incomes, ...d.fixedExpenses, ...d.installments.filter((i) => !i.cardId), ...d.debts, ...d.variableExpenses]
    .filter((x) => x.currency === 'USD' && !(x.fx && !sameFx(x.fx, ref)));
  const usdBalances = d.balances.filter((b) => b.currency === 'USD').length;
  const parts: string[] = ['Ver todo en USD'];
  if (usdOwnFx.length) parts.push(plural(usdOwnFx.length, 'concepto en USD', 'conceptos en USD'));
  if (usdBalances) parts.push(plural(usdBalances, 'saldo en USD', 'saldos en USD'));
  const others = new Set(
    [...d.incomes, ...d.fixedExpenses, ...d.debts, ...d.variableExpenses]
      .filter((x) => x.currency === 'USD' && x.fx && !sameFx(x.fx, ref))
      .map((x) => FX_CASA_LABEL[x.fx!.casa]),
  );
  return `Se usa para: ${parts.join(', ')}.${others.size ? ` Otros conceptos usan su propio dólar (${[...others].join(', ')}).` : ''}`;
}

/** Inflación: gastos y suscripciones con evolución estimada, y convenios con aumentos estimados. */
export function inflationImpact(d: AppData): string {
  const fixed = d.fixedExpenses.filter((e) => e.update.type === 'inflation').length;
  const subs = (d.cardSubscriptions ?? []).filter((s) => s.currency === 'ARS' && s.update?.type === 'inflation').length;
  const agr = d.agreements.filter((a) => a.catalogId && d.incomes.some((i) => i.update.type === 'agreement' && i.update.agreementId === a.id)).length;
  const parts: string[] = [];
  if (fixed) parts.push(plural(fixed, 'gasto fijo', 'gastos fijos'));
  if (subs) parts.push(plural(subs, 'suscripción', 'suscripciones'));
  if (agr) parts.push(agr === 1 ? 'los aumentos estimados de tu convenio' : 'los aumentos estimados de tus convenios');
  return parts.length ? `Se aplica a ${parts.join(', ')}.` : 'Ningún gasto usa «Evolución estimada» por ahora.';
}

/** Convenios: qué ingreso usa cada uno. */
export function agreementsImpact(d: AppData): string {
  const uses = d.incomes
    .filter((i) => i.update.type === 'agreement')
    .map((i) => {
      const a = d.agreements.find((x) => x.id === (i.update as { agreementId: string }).agreementId);
      return a ? `${i.name} usa ${a.name}` : null;
    })
    .filter(Boolean);
  return uses.length ? `${uses.join(' · ')}.` : 'Ningún ingreso usa un convenio.';
}

/** Margen de seguridad: cuántos meses del período quedan cortos. */
export function marginImpact(d: AppData, projection: Projection, currency: Currency): string {
  const future = projection.months.filter((m) => m.period > projection.todayPeriod);
  const tight = future.filter((m) => monthHealth(d.settings, m, currency) === 'tight').length;
  const neg = future.filter((m) => monthHealth(d.settings, m, currency) === 'negative').length;
  if (!tight && !neg) return 'Con este margen, ningún mes de tu proyección queda corto.';
  const parts: string[] = [];
  if (tight) parts.push(`${plural(tight, 'mes queda corto', 'meses quedan cortos')}`);
  if (neg) parts.push(`${plural(neg, 'mes queda en negativo', 'meses quedan en negativo')}`);
  return `En tu proyección: ${parts.join(' y ')}.`;
}

/** Hace cuánto se actualizaron las cotizaciones (la más reciente). */
export function quotesAge(d: AppData, now: Date): string {
  const times = d.fxQuotes.map((q) => (q.fetchedAt ? new Date(q.fetchedAt).getTime() : 0)).filter((t) => t > 0);
  if (!times.length) return 'Sin actualizar todavía';
  const min = Math.max(0, Math.round((now.getTime() - Math.max(...times)) / 60_000));
  if (min < 1) return 'Actualizadas recién';
  if (min < 60) return `Actualizadas hace ${min} min`;
  const h = Math.round(min / 60);
  if (h < 48) return `Actualizadas hace ${h} h`;
  return `Actualizadas hace ${Math.round(h / 24)} días`;
}
