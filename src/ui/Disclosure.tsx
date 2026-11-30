import React, { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { Text } from './Text';
import { colors, spacing } from './theme';
import { animateNext } from './feedback';

/** Sección plegable, con un resumen opcional a la derecha del título. */
export function Disclosure({ title, badge, children, initiallyOpen = false }: {
  title: string; badge?: React.ReactNode; children: React.ReactNode; initiallyOpen?: boolean;
}) {
  const [open, setOpen] = useState(initiallyOpen);
  return (
    <View style={s.box}>
      <Pressable accessibilityRole="button" accessibilityState={{ expanded: open }} onPress={() => { animateNext(); setOpen(!open); }} style={s.head}>
        <Text style={s.title}>{title}</Text>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}>
          {badge}
          <Text style={s.chev}>{open ? '▴' : '▾'}</Text>
        </View>
      </Pressable>
      {open ? <View style={s.body}>{children}</View> : null}
    </View>
  );
}

const s = StyleSheet.create({
  box: { backgroundColor: colors.card, borderRadius: 16, borderWidth: StyleSheet.hairlineWidth, borderColor: colors.border, overflow: 'hidden' },
  head: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingVertical: 14, paddingHorizontal: spacing.lg },
  title: { fontSize: 15, fontWeight: '600', color: colors.text },
  chev: { color: colors.muted, fontSize: 12 },
  body: { paddingHorizontal: spacing.lg, paddingBottom: spacing.lg },
});
