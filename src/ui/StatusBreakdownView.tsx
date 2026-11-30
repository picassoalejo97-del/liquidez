import React from 'react';
import { View } from 'react-native';
import { Text } from './Text';
import { formatMoney } from '../domain/money';
import type { Currency, StatusBreakdown, ValueStatus } from '../domain/types';
import { colors, statusStyle } from './theme';

const ORDER: ValueStatus[] = ['real', 'confirmed', 'estimated'];

/** Barra apilada + leyenda con lo real, confirmado y estimado de un total. */
export function StatusBreakdownView({ breakdown, currency }: { breakdown: StatusBreakdown; currency: Currency }) {
  const total = breakdown.real + breakdown.confirmed + breakdown.estimated;
  if (total === 0) return null;
  return (
    <View style={{ marginTop: 6 }}>
      <View style={{ flexDirection: 'row', height: 6, borderRadius: 3, overflow: 'hidden', backgroundColor: colors.border }}>
        {ORDER.map((st) => (breakdown[st] > 0 ? (
          <View key={st} style={{ flex: breakdown[st], backgroundColor: statusStyle[st].color, opacity: st === 'estimated' ? 0.6 : 1 }} />
        ) : null))}
      </View>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10, marginTop: 4 }}>
        {ORDER.map((st) => (breakdown[st] > 0 ? (
          <Text key={st} style={{ fontSize: 12, color: statusStyle[st].color }}>
            {statusStyle[st].label}: {formatMoney(breakdown[st], currency, { decimals: false })}
          </Text>
        ) : null))}
      </View>
    </View>
  );
}
