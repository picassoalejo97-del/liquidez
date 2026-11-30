/**
 * Texto con las tipografías de LIQUI: Inter (textos) y Space Grotesk (títulos y
 * cifras, con `fontFamily: fonts.display`). Elige la variante cargada según el peso,
 * así funciona igual en web, iOS y Android.
 */
import React from 'react';
import { Platform, StyleSheet, Text as RNText, TextInput as RNTextInput, type TextProps, type TextStyle } from 'react-native';
import { fonts } from './theme';

const INTER: Record<string, string> = {
  '100': 'Inter_400Regular', '200': 'Inter_400Regular', '300': 'Inter_400Regular', '400': 'Inter_400Regular', normal: 'Inter_400Regular',
  '500': 'Inter_500Medium', '600': 'Inter_600SemiBold', '700': 'Inter_700Bold', bold: 'Inter_700Bold', '800': 'Inter_700Bold', '900': 'Inter_700Bold',
};
const GROTESK: Record<string, string> = {
  '100': 'SpaceGrotesk_500Medium', '200': 'SpaceGrotesk_500Medium', '300': 'SpaceGrotesk_500Medium', '400': 'SpaceGrotesk_500Medium', normal: 'SpaceGrotesk_500Medium',
  '500': 'SpaceGrotesk_500Medium', '600': 'SpaceGrotesk_600SemiBold', '700': 'SpaceGrotesk_700Bold', bold: 'SpaceGrotesk_700Bold', '800': 'SpaceGrotesk_700Bold', '900': 'SpaceGrotesk_700Bold',
};

/** Familia concreta según la familia lógica (Inter / SpaceGrotesk) y el peso. */
export function fontStyle(style: TextProps['style']): TextStyle | null {
  const f = (StyleSheet.flatten(style) ?? {}) as TextStyle;
  const fam = f.fontFamily;
  if (fam && fam !== fonts.body && fam !== fonts.display) return null; // otra fuente (p. ej. monoespaciada)
  const w = String(f.fontWeight ?? '400');
  const map = fam === fonts.display ? GROTESK : INTER;
  // En Android, un peso junto con una fuente propia hace que se ignore la fuente.
  return { fontFamily: map[w] ?? map['400'], ...(Platform.OS === 'android' ? { fontWeight: 'normal' as const } : null) };
}

export function Text({ style, ...props }: TextProps) {
  return <RNText {...props} style={[style, fontStyle(style)]} />;
}

export function TextInput({ style, ...props }: React.ComponentProps<typeof RNTextInput>) {
  return <RNTextInput {...props} style={[style, fontStyle(style)]} />;
}

/** Fuentes a cargar al abrir la app. */
export { Inter_400Regular, Inter_500Medium, Inter_600SemiBold, Inter_700Bold } from '@expo-google-fonts/inter';
export { SpaceGrotesk_500Medium, SpaceGrotesk_600SemiBold, SpaceGrotesk_700Bold } from '@expo-google-fonts/space-grotesk';
