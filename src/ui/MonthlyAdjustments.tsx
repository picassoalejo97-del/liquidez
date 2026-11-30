import React, { useState } from 'react';
import { Modal, Pressable, Switch, View } from 'react-native';
import { Text } from './Text';
import { centsToInput, formatMoney, parseCents } from '../domain/money';
import { formatPeriodLong, formatPeriodShort } from '../domain/period';
import type { AmountChange, Currency, MonthOverride, Period } from '../domain/types';
import { useStore } from '../state/store';
import { MoneyField, Button, Chips, Muted, Row, StatusBadge, Title, styles as s } from './components';
import { colors, spacing } from './theme';

interface Props {
  itemId: string;
  currency: Currency;
  overrides: Record<Period, MonthOverride>;
  /** Si se pasa, se ofrece "desde este mes en adelante". */
  amountChanges?: AmountChange[];
  onSave: (next: { overrides: Record<Period, MonthOverride>; amountChanges?: AmountChange[] }) => void;
  title?: string;
}

/** Tabla de los 12 meses de un concepto, con edición puntual o "desde este mes". */
export function MonthlyAdjustments({ itemId, currency, overrides, amountChanges, onSave, title = 'Importe mes a mes' }: Props) {
  const { projection, startPeriod } = useStore();
  const [editing, setEditing] = useState<Period | null>(null);
  const [amount, setAmount] = useState('');
  const [scope, setScope] = useState<'month' | 'from'>('month');
  const [actual, setActual] = useState(false);
  const [err, setErr] = useState<string>();

  const rows = projection.months.map((m) => ({ period: m.period, line: m.lines.find((l) => l.itemId === itemId) }));

  const open = (p: Period, current: number) => {
    setEditing(p);
    setAmount(centsToInput(overrides[p]?.amountCents ?? current));
    setScope('month');
    setActual(!!overrides[p]?.actual);
    setErr(undefined);
  };

  const save = () => {
    if (!editing) return;
    const cents = parseCents(amount);
    if (cents === null || cents < 0) return setErr('Ingresá un importe válido (0 o más).');
    if (scope === 'month') {
      onSave({ overrides: { ...overrides, [editing]: { amountCents: cents, actual: actual || undefined } }, amountChanges });
    } else {
      const { [editing]: _drop, ...rest } = overrides;
      const changes = (amountChanges ?? []).filter((c) => c.from !== editing);
      onSave({ overrides: rest, amountChanges: [...changes, { from: editing, amountCents: cents }] });
    }
    setEditing(null);
  };

  const clearOverride = () => {
    if (!editing) return;
    const { [editing]: _drop, ...rest } = overrides;
    onSave({ overrides: rest, amountChanges });
    setEditing(null);
  };
  const clearChange = () => {
    if (!editing) return;
    onSave({ overrides, amountChanges: (amountChanges ?? []).filter((c) => c.from !== editing) });
    setEditing(null);
  };

  return (
    <View>
      <Title>{title}</Title>
      <Muted style={{ marginBottom: spacing.sm }}>Tocá un mes para cambiar su importe sin perder la regla general.</Muted>
      {rows.map(({ period, line }) => {
        const hasOv = !!overrides[period];
        const hasChange = amountChanges?.some((c) => c.from === period);
        return (
          <Pressable key={period} onPress={() => open(period, line?.originalCents ?? 0)} style={({ pressed }) => [s.listItem, pressed && { backgroundColor: colors.subtle }]}>
            <View style={{ flex: 1 }}>
              <Text style={[s.listTitle, { textTransform: 'capitalize' }]}>{formatPeriodShort(period)}</Text>
              <Text style={s.listSubtitle} numberOfLines={2}>
                {line ? line.explanation : 'No corresponde este mes'}
                {hasOv ? ' · ajustado a mano' : ''}
                {hasChange ? ' · nuevo importe desde acá' : ''}
              </Text>
            </View>
            <View style={{ alignItems: 'flex-end', gap: 4 }}>
              <Text style={s.money}>{line ? formatMoney(line.originalCents, currency) : '—'}</Text>
              {line ? <StatusBadge status={line.status[currency]} /> : null}
            </View>
          </Pressable>
        );
      })}

      <Modal visible={editing !== null} transparent animationType="fade" onRequestClose={() => setEditing(null)}>
        <View style={{ flex: 1, backgroundColor: colors.overlay, justifyContent: 'center', padding: spacing.lg }}>
          <View style={[s.card, { maxWidth: 480, width: '100%', alignSelf: 'center' }]}>
            {editing ? (
              <>
                <Title>Ajustar {formatPeriodLong(editing)}</Title>
                <MoneyField label={`Importe (${currency})`} value={amount} onChangeText={setAmount} error={err} autoFocus />
                {amountChanges ? (
                  <Chips
                    label="¿A qué meses aplica?"
                    value={scope}
                    onChange={setScope}
                    options={[{ value: 'month', label: 'Solo este mes' }, { value: 'from', label: 'Desde este mes en adelante' }]}
                    hint={scope === 'from' ? 'Pasa a ser el nuevo importe base; la regla de actualización sigue desde acá.' : 'Los demás meses no cambian.'}
                  />
                ) : null}
                {scope === 'month' && editing === startPeriod ? (
                  <Row style={{ marginBottom: spacing.md }}>
                    <Text style={{ flex: 1, color: colors.text }}>Ya ocurrió (ya está reflejado en mis saldos)</Text>
                    <Switch value={actual} onValueChange={setActual} />
                  </Row>
                ) : null}
                <View style={{ gap: spacing.sm }}>
                  <Button title="Guardar" onPress={save} />
                  {overrides[editing] ? <Button variant="secondary" title="Quitar ajuste de este mes" onPress={clearOverride} /> : null}
                  {amountChanges?.some((c) => c.from === editing) ? <Button variant="secondary" title="Quitar cambio desde este mes" onPress={clearChange} /> : null}
                  <Button variant="ghost" title="Cancelar" onPress={() => setEditing(null)} />
                </View>
              </>
            ) : null}
          </View>
        </View>
      </Modal>
    </View>
  );
}
