/** Marca de LIQUI: el nivel del agua dentro de un cuadrado redondeado, y el nombre. */
import React from 'react';
import { View } from 'react-native';
import Svg, { ClipPath, Defs, G, Path, Rect } from 'react-native-svg';
import { Text } from './Text';
import { colors, fonts } from './theme';

export function LogoMark({ size = 28 }: { size?: number }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 64 64" accessibilityLabel="LIQUI">
      <Defs>
        <ClipPath id="liqui-mark"><Rect width={64} height={64} rx={18} /></ClipPath>
      </Defs>
      <G clipPath="url(#liqui-mark)">
        <Rect width={64} height={64} fill="#0B5D7A" />
        <Path d="M0 36 C 10 30, 20 42, 32 36 S 54 30, 64 36 V64 H0 Z" fill="#35B8C4" />
        <Path d="M0 44 C 12 39, 22 49, 34 44 S 54 40, 64 44 V64 H0 Z" fill="#7FD8DF" opacity={0.55} />
      </G>
    </Svg>
  );
}

export function Logo({ size = 28 }: { size?: number }) {
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 9 }}>
      <LogoMark size={size} />
      <Text style={{ fontFamily: fonts.display, fontWeight: '700', fontSize: size * 0.82, letterSpacing: 0.5, color: colors.text }}>LIQUI</Text>
    </View>
  );
}
