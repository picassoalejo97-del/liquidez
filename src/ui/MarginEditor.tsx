import React, { useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import { DEFAULT_MARGIN, marginLabel, marginOf } from '../domain/margin';
import { centsToInput, formatNumber, parseCents, parseDecimal } from '../domain/money';
import { useStore } from '../state/store';
import { Button, Chips, Field, MoneyField } from './components';
import { colors, spacing } from './theme';

/** Ver y cambiar el margen de seguridad (lo mínimo que querés que te quede libre cada mes). */
export function MarginEditor() {
  const { data, updateSettings } = useStore();
  const mg = marginOf(data.settings);
  const [open, setOpen] = useState(false);
  const [type, setType] = useState<'percent' | 'amount'>(mg.type);
  const [pct, setPct] = useState(mg.type === 'percent' ? formatNumber(mg.percent) : '10');
  const [amount, setAmount] = useState(mg.type === 'amount' ? centsToInput(mg.amountCents) : '');
  const [error, setError] = useState<string>();

  const save = () => {
    if (type === 'percent') {
      const p = parseDecimal(pct);
      if (p === null || p < 0 || p > 100) return setError('Un porcentaje entre 0 y 100.');
      updateSettings({ safetyMargin: { type: 'percent', percent: p } });
    } else {
      const c = parseCents(amount);
      if (c === null || c < 0) return setError('Ingresá un importe válido.');
      updateSettings({ safetyMargin: { type: 'amount', amountCents: c } });
    }
    setError(undefined);
    setOpen(false);
  };

  return (
    <View>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}>
        <Text style={{ flex: 1, color: colors.text, fontSize: 14 }}>
          <Text style={{ fontWeight: '600' }}>Margen de seguridad:</Text> {marginLabel(data.settings)}
        </Text>
        <Pressable accessibilityRole="button" onPress={() => setOpen(!open)}>
          <Text style={{ color: colors.primary, fontWeight: '600', fontSize: 13 }}>{open ? 'Cerrar' : 'Cambiar'}</Text>
        </Pressable>
      </View>
      <Text style={{ fontSize: 12, color: colors.muted, marginTop: 2 }}>
        Lo mínimo que querés que te quede libre cada mes para imprevistos. Si un mes queda por debajo, se avisa que te queda corto.
      </Text>
      {open ? (
        <View style={{ marginTop: spacing.sm }}>
          <Chips value={type} onChange={setType} options={[{ value: 'percent', label: '% de mis ingresos' }, { value: 'amount', label: 'Monto fijo' }]} />
          {type === 'percent'
            ? <Field label="Porcentaje de los ingresos del mes" value={pct} onChangeText={setPct} keyboardType="decimal-pad" placeholder="10" error={error} />
            : <MoneyField label="Monto por mes (ARS)" value={amount} onChangeText={setAmount} placeholder="0" error={error} />}
          <View style={{ flexDirection: 'row', gap: spacing.sm }}>
            <Button small title="Guardar" onPress={save} />
            <Button small variant="ghost" title="Usar 10% (recomendado)" onPress={() => { updateSettings({ safetyMargin: DEFAULT_MARGIN }); setType('percent'); setPct('10'); setOpen(false); }} />
          </View>
        </View>
      ) : null}
    </View>
  );
}
