import React, { useState } from 'react';
import { Pressable, StyleSheet, Switch, View } from 'react-native';
import { Text } from './Text';
import { addMonths, capitalize, diffMonths, formatPeriodShort } from '../domain/period';
import { MAX_RANGE_MONTHS } from '../domain/projection';
import type { Period } from '../domain/types';
import { useStore } from '../state/store';
import { PeriodPicker } from './components';
import { colors, spacing } from './theme';
import { animateNext } from './feedback';

/** Moneda de visualización: control segmentado chico. */
export function CurrencySegment() {
  const { data, updateSettings } = useStore();
  const cur = data.settings.displayCurrency;
  return (
    <View style={s.segment} accessibilityRole="radiogroup">
      {(['ARS', 'USD'] as const).map((c) => (
        <Pressable key={c} accessibilityRole="radio" accessibilityState={{ selected: cur === c }} accessibilityLabel={`Ver en ${c}`}
          onPress={() => updateSettings({ displayCurrency: c })} style={[s.segBtn, cur === c && s.segActive]}>
          <Text style={[s.segText, cur === c && s.segTextActive]}>{c}</Text>
        </Pressable>
      ))}
    </View>
  );
}

/**
 * Período en una línea ("Dic 26 → Nov 27 · 12 meses") y moneda al lado. Tocando el
 * período se despliegan atajos, desde/hasta y la vista de saldo acumulado.
 */
export function RangeBar({ showAccumulatedOption = true }: { showAccumulatedOption?: boolean }) {
  const { data, startPeriod, viewRange, isDefaultRange, setViewRange, resetViewRange, updateSettings } = useStore();
  const [open, setOpen] = useState(false);
  const months = diffMonths(viewRange.from, viewRange.to) + 1;
  const next = addMonths(startPeriod, 1);
  const year = Number(startPeriod.slice(0, 4));
  const presets: { label: string; from: Period; to: Period }[] = [
    { label: '6 meses', from: next, to: addMonths(next, 5) },
    { label: '12 meses', from: next, to: addMonths(next, 11) },
    { label: '24 meses', from: next, to: addMonths(next, 23) },
    { label: `Año ${year}`, from: `${year}-01`, to: `${year}-12` },
    { label: `Año ${year + 1}`, from: `${year + 1}-01`, to: `${year + 1}-12` },
  ];
  const isPreset = (p: { from: Period; to: Period }) => p.from === viewRange.from && p.to === viewRange.to;

  return (
    <View>
      <View style={s.bar}>
        <Pressable accessibilityRole="button" accessibilityLabel="Cambiar período" onPress={() => { animateNext(); setOpen(!open); }}
          style={({ pressed }) => [s.pill, open && s.pillOpen, pressed && { opacity: 0.8 }]}>
          <Text style={s.pillText} numberOfLines={1}>
            {capitalize(formatPeriodShort(viewRange.from))} → {capitalize(formatPeriodShort(viewRange.to))}
            <Text style={s.pillMuted}>  ·  {months} {months === 1 ? 'mes' : 'meses'}</Text>
          </Text>
          <Text style={s.chev}>{open ? '▴' : '▾'}</Text>
        </Pressable>
        <CurrencySegment />
      </View>

      {open ? (
        <View style={s.panel}>
          <View style={s.presets}>
            {presets.map((p) => (
              <Pressable key={p.label} accessibilityRole="button" accessibilityState={{ selected: isPreset(p) }}
                onPress={() => setViewRange({ from: p.from, to: p.to })} style={[s.preset, isPreset(p) && s.presetActive]}>
                <Text style={[s.presetText, isPreset(p) && s.presetTextActive]}>{p.label}</Text>
              </Pressable>
            ))}
          </View>
          <View style={s.fromTo}>
            <View style={{ flexGrow: 1, flexBasis: 200 }}>
              <PeriodPicker label="Desde" value={viewRange.from} onChange={(from) => setViewRange({ ...viewRange, from })} />
            </View>
            <View style={{ flexGrow: 1, flexBasis: 200 }}>
              <PeriodPicker label="Hasta" value={viewRange.to} onChange={(to) => setViewRange({ ...viewRange, to })} />
            </View>
          </View>
          <View style={s.footer}>
            <Text style={s.small}>
              {isDefaultRange ? 'Por defecto: los próximos 12 meses.' : `Elegido a mano · máximo ${MAX_RANGE_MONTHS} meses.`}
            </Text>
            {!isDefaultRange ? (
              <Pressable accessibilityRole="button" onPress={resetViewRange}><Text style={s.link}>Restablecer</Text></Pressable>
            ) : null}
          </View>
          {showAccumulatedOption ? (
            <View style={[s.footer, s.sep]}>
              <Text style={{ color: colors.text, flex: 1, fontSize: 14 }}>Mostrar saldo acumulado</Text>
              <Switch value={!!data.settings.showAccumulated} onValueChange={(v) => updateSettings({ showAccumulated: v })} accessibilityLabel="Mostrar saldo acumulado" />
            </View>
          ) : null}
        </View>
      ) : null}
    </View>
  );
}

const s = StyleSheet.create({
  bar: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  pill: {
    flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 6,
    backgroundColor: colors.card, borderRadius: 999, paddingVertical: 9, paddingHorizontal: 14,
    borderWidth: StyleSheet.hairlineWidth, borderColor: colors.border,
  },
  pillOpen: { borderColor: colors.primary },
  pillText: { color: colors.text, fontSize: 14, fontWeight: '600', flexShrink: 1 },
  pillMuted: { color: colors.muted, fontWeight: '400' },
  chev: { color: colors.primary, fontSize: 12 },
  segment: { flexDirection: 'row', backgroundColor: colors.segment, borderRadius: 999, padding: 3 },
  segBtn: { paddingVertical: 6, paddingHorizontal: 12, borderRadius: 999 },
  segActive: { backgroundColor: colors.card, shadowColor: colors.shadow, shadowOpacity: 0.08, shadowRadius: 3, shadowOffset: { width: 0, height: 1 }, elevation: 1 },
  segText: { fontSize: 13, color: colors.muted, fontWeight: '600' },
  segTextActive: { color: colors.text },
  panel: {
    marginTop: spacing.sm, backgroundColor: colors.card, borderRadius: 16, padding: spacing.md,
    borderWidth: StyleSheet.hairlineWidth, borderColor: colors.border,
  },
  presets: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginBottom: spacing.md },
  preset: { paddingVertical: 6, paddingHorizontal: 12, borderRadius: 999, backgroundColor: colors.subtle },
  presetActive: { backgroundColor: colors.primarySoft },
  presetText: { fontSize: 13, color: colors.text },
  presetTextActive: { color: colors.primary, fontWeight: '600' },
  fromTo: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  footer: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: spacing.sm },
  sep: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.border, marginTop: spacing.sm, paddingTop: spacing.sm },
  small: { fontSize: 12, color: colors.muted, flex: 1 },
  link: { fontSize: 13, color: colors.primary, fontWeight: '600' },
});
