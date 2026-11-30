/**
 * Identidad visual de LIQUI: paleta (modo claro y oscuro), tipografías y medidas.
 * El modo se toma del dispositivo al abrir la app.
 */
import { Appearance } from 'react-native';
import type { ValueStatus } from '../domain/types';

export const isDark = Appearance.getColorScheme() === 'dark';

const light = {
  bg: '#F3F6F7',
  card: '#FFFFFF',
  /** Fondo de un elemento presionado o de controles secundarios. */
  subtle: '#EEF2F4',
  segment: '#E9EEF1',
  text: '#0F1B24',
  muted: '#5C6B75',
  border: '#DCE3E7',
  line: '#E6ECEF',
  primary: '#0B5D7A',
  primarySoft: '#E3F3F5',
  onPrimary: '#FFFFFF',
  accent: '#35B8C4',
  hero: '#0B5D7A',
  heroText: '#FFFFFF',
  heroMuted: '#BFE7EB',
  positive: '#0E6B4C',
  positiveSoft: '#E2F4EC',
  negative: '#B3341C',
  negativeSoft: '#FCE9E4',
  warning: '#8A5A00',
  warningSoft: '#FDF1D8',
  estimated: '#E0A526',
  violet: '#6B3F99',
  violetSoft: '#F1EAF8',
  indigo: '#3B47A8',
  indigoSoft: '#E8EAFB',
  income: '#0E6B4C',
  expense: '#B3341C',
  overlay: 'rgba(15,27,36,0.4)',
  shadow: '#0F1B24',
};

const dark: typeof light = {
  bg: '#0B141A',
  card: '#121E26',
  subtle: '#1A2832',
  segment: '#1A2832',
  text: '#E8EFF2',
  muted: '#9DB0BA',
  border: '#22323C',
  line: '#1E2D36',
  primary: '#5CCAD4',
  primarySoft: '#163844',
  onPrimary: '#062A33',
  accent: '#35B8C4',
  hero: '#0E4A5E',
  heroText: '#FFFFFF',
  heroMuted: '#BFE7EB',
  positive: '#4CC38A',
  positiveSoft: '#13301F',
  negative: '#FF7A5C',
  negativeSoft: '#3A1D17',
  warning: '#F2B84B',
  warningSoft: '#3A2E14',
  estimated: '#F2B84B',
  violet: '#B79CE6',
  violetSoft: '#2B2240',
  indigo: '#9FA8F0',
  indigoSoft: '#232849',
  income: '#4CC38A',
  expense: '#FF7A5C',
  overlay: 'rgba(0,0,0,0.6)',
  shadow: '#000000',
};

export const colors = isDark ? dark : light;

export const statusStyle: Record<ValueStatus, { label: string; color: string; bg: string; description: string }> = {
  real: { label: 'Real', color: colors.primary, bg: colors.primarySoft, description: 'Ya ocurrió' },
  confirmed: { label: 'Confirmado', color: colors.positive, bg: colors.positiveSoft, description: 'Compromiso o ingreso conocido' },
  estimated: { label: 'Estimado', color: colors.warning, bg: colors.warningSoft, description: 'Calculado a partir de un supuesto' },
};

/** Tipografías: Space Grotesk para títulos y cifras, Inter para textos. */
export const fonts = {
  body: 'Inter',
  display: 'SpaceGrotesk',
};

export const spacing = { xs: 4, sm: 8, md: 12, lg: 16, xl: 24 };
export const radius = 16;

/** Estilo de los títulos de los encabezados de pantalla. */
export const headerTitleStyle = { color: colors.text, fontFamily: 'SpaceGrotesk_600SemiBold', fontSize: 19 };
