import type { ValueStatus } from '../domain/types';

export const colors = {
  bg: '#F4F6F8',
  card: '#FFFFFF',
  text: '#16202A',
  muted: '#5F6B78',
  border: '#DCE1E7',
  primary: '#1F5FBF',
  primarySoft: '#E5EEFB',
  positive: '#16804A',
  negative: '#C4322B',
  negativeSoft: '#FDECEB',
  warning: '#9A6400',
  warningSoft: '#FFF4DB',
  income: '#16804A',
  expense: '#C4322B',
};

export const statusStyle: Record<ValueStatus, { label: string; color: string; bg: string; description: string }> = {
  real: { label: 'Real', color: '#0B5C4A', bg: '#DDF3EC', description: 'Ya ocurrió' },
  confirmed: { label: 'Confirmado', color: '#1F5FBF', bg: '#E5EEFB', description: 'Compromiso o ingreso conocido' },
  estimated: { label: 'Estimado', color: '#9A6400', bg: '#FFF4DB', description: 'Calculado a partir de un supuesto' },
};

export const spacing = { xs: 4, sm: 8, md: 12, lg: 16, xl: 24 };
export const radius = 12;
