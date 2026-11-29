import { router, Stack, useLocalSearchParams } from 'expo-router';
import React, { useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import { fxRateFor } from '../../domain/assumptions';
import { newId } from '../../domain/factory';
import { formatNumber, numberToInput, parseDecimal } from '../../domain/money';
import { formatPeriodShort, periodRange } from '../../domain/period';
import { HORIZON_MONTHS } from '../../domain/projection';
import type { FxReference, Period } from '../../domain/types';
import { useStore } from '../../state/store';
import { Banner, Button, Card, Field, Muted, Row, Screen, StatusBadge, Title, styles as s } from '../../ui/components';
import { Errors, FormActions, hasErrors, isNew, requireNumber, requireText } from '../../ui/form';
import { colors, spacing } from '../../ui/theme';

const SOURCE = { current: 'Actual', manual: 'Cargada a mano', projected: 'Estimada' } as const;

export default function FxReferenceForm() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { data, startPeriod, upsert, remove, updateSettings } = useStore();
  const existing = isNew(id) ? undefined : data.fxReferences.find((x) => x.id === id);

  const [name, setName] = useState(existing?.name ?? '');
  const [rate, setRate] = useState(existing && existing.currentRate > 0 ? numberToInput(existing.currentRate) : '');
  const [change, setChange] = useState(existing ? numberToInput(existing.monthlyChangePct) : '0');
  const [errors, setErrors] = useState<Errors>({});
  const [editing, setEditing] = useState<Period | null>(null);
  const [monthRate, setMonthRate] = useState('');
  const [monthErr, setMonthErr] = useState<string>();

  if (!isNew(id) && !existing) return <Screen><Banner tone="warning">Esta cotización ya no existe.</Banner></Screen>;

  const save = () => {
    const e: Errors = {};
    const item: FxReference = {
      id: existing?.id ?? newId('fx'),
      name: requireText(name, e, 'name'),
      currentRate: requireNumber(rate, e, 'rate', 0.01, 1e9),
      monthlyChangePct: requireNumber(change, e, 'change', -50, 100),
      overrides: existing?.overrides ?? {},
      isDemo: existing?.isDemo,
    };
    setErrors(e);
    if (hasErrors(e)) return;
    upsert('fxReferences', item);
    router.back();
  };

  const saveMonth = (p: Period) => {
    if (!existing) return;
    const n = parseDecimal(monthRate);
    if (n === null || n <= 0) return setMonthErr('Ingresá una cotización mayor a 0.');
    upsert('fxReferences', { ...existing, overrides: { ...existing.overrides, [p]: n } });
    setEditing(null);
  };
  const clearMonth = (p: Period) => {
    if (!existing) return;
    const { [p]: _drop, ...rest } = existing.overrides;
    upsert('fxReferences', { ...existing, overrides: rest });
    setEditing(null);
  };

  const canDelete = existing && data.fxReferences.length > 1;
  const onDelete = () => {
    if (!existing) return;
    remove('fxReferences', existing.id);
    if (data.settings.displayFxReferenceId === existing.id) {
      const other = data.fxReferences.find((r) => r.id !== existing.id);
      if (other) updateSettings({ displayFxReferenceId: other.id });
    }
  };

  return (
    <Screen>
      <Stack.Screen options={{ title: existing ? 'Editar cotización' : 'Nueva cotización' }} />
      <Card>
        <Field label="Nombre" value={name} onChangeText={setName} placeholder="Ej: Oficial, MEP, la que uso para cobrar" error={errors.name} />
        <Field label="Cotización actual (pesos por dólar)" value={rate} onChangeText={setRate} keyboardType="decimal-pad" placeholder="Ej: 1200" error={errors.rate}
          hint="La app no descarga cotizaciones: cargá el valor que uses como referencia." />
        <Field label="Variación mensual estimada (%)" value={change} onChangeText={setChange} keyboardType="numbers-and-punctuation" error={errors.change}
          hint="Supuesto para proyectar los meses siguientes. 0 = se mantiene igual." />
      </Card>

      {existing && existing.currentRate > 0 ? (
        <Card>
          <Title>Cotización mes a mes</Title>
          <Muted style={{ marginBottom: spacing.sm }}>
            Tocá un mes para fijar su valor. Los meses siguientes se proyectan a partir del último valor cargado a mano.
          </Muted>
          {periodRange(startPeriod, HORIZON_MONTHS).map((p) => {
            const info = fxRateFor(existing, p, startPeriod);
            const open = editing === p;
            return (
              <View key={p}>
                <Pressable
                  onPress={() => { setEditing(open ? null : p); setMonthRate(numberToInput(info.rate)); setMonthErr(undefined); }}
                  style={({ pressed }) => [s.listItem, pressed && { backgroundColor: '#F0F3F7' }]}
                >
                  <Text style={[s.listTitle, { flex: 1, textTransform: 'capitalize' }]}>{formatPeriodShort(p)}</Text>
                  <Text style={{ color: colors.muted, fontSize: 12, marginRight: 8 }}>{SOURCE[info.source]}</Text>
                  <StatusBadge status={info.source === 'current' ? 'confirmed' : 'estimated'} />
                  <Text style={[s.money, { minWidth: 90, textAlign: 'right' }]}>$ {formatNumber(info.rate)}</Text>
                </Pressable>
                {open ? (
                  <View style={{ paddingVertical: spacing.sm }}>
                    <Field label="Cotización para este mes" value={monthRate} onChangeText={setMonthRate} keyboardType="decimal-pad" error={monthErr} autoFocus />
                    <Row style={{ justifyContent: 'flex-start' }}>
                      <Button small title="Guardar" onPress={() => saveMonth(p)} />
                      {existing.overrides[p] ? <Button small variant="secondary" title="Volver a la estimación" onPress={() => clearMonth(p)} /> : null}
                      <Button small variant="ghost" title="Cancelar" onPress={() => setEditing(null)} />
                    </Row>
                  </View>
                ) : null}
              </View>
            );
          })}
        </Card>
      ) : null}

      <FormActions onSave={save} onDelete={canDelete ? onDelete : undefined} />
    </Screen>
  );
}
