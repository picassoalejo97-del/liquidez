import React from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { Text } from './Text';
import { colors, fonts, spacing } from './theme';

/** Un parámetro: nombre, valor actual y qué afecta; tocándolo se despliega para cambiarlo. */
export function ParamRow({ title, value, impact, open, onToggle, children, last, actionLabel = 'Cambiar' }: {
  title: string; value: string; impact?: string; open: boolean; onToggle: () => void; children: React.ReactNode; last?: boolean;
  /** Texto de la acción cuando está cerrado (p. ej. "Ver" si solo se consulta). */
  actionLabel?: string;
}) {
  return (
    <View style={[s.row, !last && s.sep]}>
      <Pressable accessibilityRole="button" accessibilityState={{ expanded: open }} accessibilityLabel={`${title}: ${value}`} onPress={onToggle}
        style={({ pressed }) => [s.head, pressed && { opacity: 0.7 }]}>
        <View style={{ flex: 1 }}>
          <Text style={s.title}>{title}</Text>
          <Text style={s.value}>{value}</Text>
          {impact ? <Text style={s.impact}>{impact}</Text> : null}
        </View>
        <Text style={s.action}>{open ? 'Cerrar' : actionLabel}</Text>
      </Pressable>
      {open ? <View style={s.body}>{children}</View> : null}
    </View>
  );
}

const s = StyleSheet.create({
  row: { paddingHorizontal: spacing.lg },
  sep: { borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.border },
  head: { flexDirection: 'row', alignItems: 'flex-start', gap: spacing.md, paddingVertical: 14 },
  title: { fontSize: 12, letterSpacing: 0.4, textTransform: 'uppercase', color: colors.muted, fontWeight: '600' },
  value: { fontFamily: fonts.display, fontSize: 17, color: colors.text, fontWeight: '600', marginTop: 3 },
  impact: { fontSize: 12, color: colors.muted, marginTop: 4, lineHeight: 17 },
  action: { fontSize: 13, color: colors.primary, fontWeight: '600', marginTop: 2 },
  body: { paddingBottom: spacing.lg },
});
