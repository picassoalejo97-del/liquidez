/** Ícono y color de cada tipo de concepto (para listas y avisos). */
import type { AppData, BalanceKind, ProjectionLine } from '../domain/types';
import type { IconName, Tone } from './components';

const CATEGORY: Record<string, { icon: IconName; tone: Tone }> = {
  Vivienda: { icon: 'home', tone: 'brand' },
  Impuestos: { icon: 'file-text', tone: 'gray' },
  Servicios: { icon: 'zap', tone: 'amber' },
  Salud: { icon: 'heart', tone: 'red' },
  Seguros: { icon: 'shield', tone: 'indigo' },
  Suscripciones: { icon: 'play-circle', tone: 'violet' },
  Educación: { icon: 'book-open', tone: 'green' },
  Otros: { icon: 'circle', tone: 'gray' },
};

export function categoryIcon(category: string | undefined): { icon: IconName; tone: Tone } {
  return (category && CATEGORY[category]) || CATEGORY.Otros;
}

export const KIND_ICON = {
  income: { icon: 'briefcase', tone: 'green' },
  aguinaldo: { icon: 'gift', tone: 'green' },
  installment: { icon: 'shopping-bag', tone: 'indigo' },
  card: { icon: 'credit-card', tone: 'indigo' },
  debt: { icon: 'repeat', tone: 'violet' },
  variable: { icon: 'shopping-cart', tone: 'violet' },
  subscription: { icon: 'play-circle', tone: 'violet' },
  charge: { icon: 'tag', tone: 'indigo' },
} as const satisfies Record<string, { icon: IconName; tone: Tone }>;

export const BALANCE_ICON: Record<BalanceKind, { icon: IconName; tone: Tone }> = {
  bank: { icon: 'briefcase', tone: 'brand' },
  wallet: { icon: 'smartphone', tone: 'violet' },
  cash: { icon: 'dollar-sign', tone: 'green' },
  other: { icon: 'archive', tone: 'gray' },
};

/** Ícono de una línea de la proyección. */
export function lineIcon(line: Pick<ProjectionLine, 'itemType' | 'itemId'>, data: AppData): { icon: IconName; tone: Tone } {
  if (line.itemType === 'fixed') return categoryIcon(data.fixedExpenses.find((e) => e.id === line.itemId)?.category);
  return KIND_ICON[line.itemType];
}
