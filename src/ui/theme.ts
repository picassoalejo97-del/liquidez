import type { ValueStatus } from '../domain/types';

export const colors = {
  bg: '#F6F7F5',
  card: '#FFFFFF',
  text: '#17231F',
  muted: '#68756F',
  border: '#E3E9E5',
  primary: '#176B52',
  primarySoft: '#E6F2EC',
  positive: '#16804A',
  negative: '#C4322B',
  negativeSoft: '#FDECEB',
  warning: '#93620A',
  warningSoft: '#FFF4DB',
  income: '#16804A',
  expense: '#C4322B',
};

export const statusStyle: Record<ValueStatus, { label: string; color: string; bg: string; description: string }> = {
  real: { label: 'Real', color: '#0B5C4A', bg: '#DDF3EC', description: 'Ya ocurrió' },
  confirmed: { label: 'Confirmado', color: '#176B52', bg: '#E6F2EC', description: 'Compromiso o ingreso conocido' },
  estimated: { label: 'Estimado', color: '#93620A', bg: '#FFF4DB', description: 'Calculado a partir de un supuesto' },
};

export const spacing = { xs: 4, sm: 8, md: 12, lg: 16, xl: 24 };
export const radius = 16;
