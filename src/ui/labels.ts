import type { BalanceKind, ExpenseFrequency, ExpenseUpdateRule, Income, ItemType } from '../domain/types';
import { formatPeriodShort } from '../domain/period';
import { formatNumber } from '../domain/money';

export const CURRENCY_OPTIONS = [
  { value: 'ARS' as const, label: 'Pesos (ARS)' },
  { value: 'USD' as const, label: 'Dólares (USD)' },
];

export const EXPENSE_FREQ_LABEL: Record<ExpenseFrequency, string> = {
  monthly: 'Mensual', bimonthly: 'Cada 2 meses', quarterly: 'Cada 3 meses', annual: 'Anual',
};

export const BALANCE_KIND_LABEL: Record<BalanceKind, string> = {
  bank: 'Cuenta bancaria', wallet: 'Billetera virtual', cash: 'Efectivo', other: 'Otra',
};

export const ITEM_TYPE_LABEL: Record<ItemType, string> = {
  income: 'Ingreso', fixed: 'Gasto fijo', installment: 'Cuota de tarjeta', debt: 'Deuda / préstamo', variable: 'Gasto variable',
};

export const ITEM_ROUTE: Record<ItemType, string> = {
  income: '/ingreso', fixed: '/gasto', installment: '/cuota', debt: '/deuda', variable: '/variable',
};

/** "29/05/2026" a partir de "2026-05-29". */
export function formatIsoDate(iso: string): string {
  const [y, m, d] = iso.split('-');
  return `${d}/${m}/${y}`;
}

/** "29/11 11:57" a partir de una fecha ISO. */
export function formatQuoteDate(iso?: string): string {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '—';
  const p = (n: number) => String(n).padStart(2, '0');
  return `${p(d.getDate())}/${p(d.getMonth() + 1)} ${p(d.getHours())}:${p(d.getMinutes())}`;
}

export function incomeRuleLabel(i: Income, agreementName?: string, fxName?: string): string {
  const u = i.update;
  switch (u.type) {
    case 'none': return i.currency === 'USD' ? `Fijo en USD · convierte con ${fxName ?? 'cotización de referencia'}` : 'Sin actualización';
    case 'fx': return `Sigue al dólar (${fxName ?? 'referencia'})`;
    case 'agreement': return `Convenio: ${agreementName ?? '—'}`;
    case 'percent': return `+${formatNumber(u.percent)}% cada ${u.everyMonths} mes(es) desde ${formatPeriodShort(u.firstPeriod)}`;
  }
}

export function expenseRuleLabel(u: ExpenseUpdateRule): string {
  switch (u.type) {
    case 'fixed': return 'Importe fijo';
    case 'inflation': return 'Evolución estimada (inflación)';
    case 'percent': return `+${formatNumber(u.percent)}% cada ${u.everyMonths} mes(es) desde ${formatPeriodShort(u.firstPeriod)}`;
  }
}
