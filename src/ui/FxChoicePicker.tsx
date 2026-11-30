import React from 'react';
import { View } from 'react-native';
import { Text } from './Text';
import { FX_CASA_LABEL, FX_CASAS, FX_SIDE_LABEL, FX_SIDES, pickSide } from '../domain/assumptions';
import { formatNumber } from '../domain/money';
import type { FxChoice, FxSide } from '../domain/types';
import { useStore } from '../state/store';
import { Chips } from './components';
import { colors, spacing } from './theme';

const SIDE_OPTION_LABEL: Record<FxSide, string> = { buy: 'Compra', avg: 'Promedio', sell: 'Venta' };

/** Elige cotización (Oficial, Blue, MEP, Cripto, Tarjeta) y valor (compra, promedio o venta). */
export function FxChoicePicker({ label, value, onChange, hint }: { label: string; value: FxChoice; onChange: (c: FxChoice) => void; hint?: string }) {
  const { data } = useStore();
  const q = data.fxQuotes.find((x) => x.casa === value.casa);
  const rate = q?.current ? pickSide(q.current, value.side) : null;
  return (
    <View style={{ marginBottom: spacing.md }}>
      <Chips label={label} value={value.casa} onChange={(casa) => onChange({ ...value, casa })}
        options={FX_CASAS.map((c) => ({ value: c, label: FX_CASA_LABEL[c] }))} />
      <View style={{ marginTop: -spacing.sm }}>
        <Chips value={value.side} onChange={(side) => onChange({ ...value, side })}
          options={FX_SIDES.map((s) => ({ value: s, label: SIDE_OPTION_LABEL[s] }))} />
      </View>
      <Text style={{ fontSize: 13, color: rate ? colors.text : colors.warning, marginTop: -spacing.xs }}>
        {rate
          ? `Hoy: dólar ${FX_CASA_LABEL[value.casa]} ${FX_SIDE_LABEL[value.side]} = $ ${formatNumber(rate)}`
          : `Todavía no hay datos del dólar ${FX_CASA_LABEL[value.casa]}.`}
      </Text>
      {hint ? <Text style={{ fontSize: 13, color: colors.muted, marginTop: 4 }}>{hint}</Text> : null}
    </View>
  );
}
