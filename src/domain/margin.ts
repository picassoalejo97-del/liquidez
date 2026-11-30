/**
 * Margen de seguridad: lo mínimo que se quiere que quede libre cada mes. Un mes
 * con resultado positivo pero menor que el margen queda "justo".
 */
import { formatMoney, formatNumber } from './money';
import type { Cents, Currency, MonthProjection, SafetyMargin, Settings } from './types';

export const DEFAULT_MARGIN: SafetyMargin = { type: 'percent', percent: 10 };

export function marginOf(settings: Settings): SafetyMargin {
  return settings.safetyMargin ?? DEFAULT_MARGIN;
}

/** Margen del mes en la moneda de visualización. */
export function monthMargin(settings: Settings, m: MonthProjection, currency: Currency): Cents {
  const mg = marginOf(settings);
  if (mg.type === 'percent') return Math.round((m.totals[currency].income * mg.percent) / 100);
  if (currency === 'ARS') return mg.amountCents;
  const rate = m.displayFx?.rate ?? 0;
  return rate > 0 ? Math.round(mg.amountCents / rate) : 0;
}

export type MonthHealth = 'negative' | 'tight' | 'ok';

export function monthHealth(settings: Settings, m: MonthProjection, currency: Currency): MonthHealth {
  const r = m.totals[currency].result;
  if (r < 0) return 'negative';
  return r < monthMargin(settings, m, currency) ? 'tight' : 'ok';
}

export function marginLabel(settings: Settings): string {
  const mg = marginOf(settings);
  return mg.type === 'percent' ? `${formatNumber(mg.percent)}% de tus ingresos del mes` : `${formatMoney(mg.amountCents, 'ARS', { decimals: false })} por mes`;
}
