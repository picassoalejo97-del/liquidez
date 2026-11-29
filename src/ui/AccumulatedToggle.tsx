import React from 'react';
import { Switch, Text } from 'react-native';
import { useStore } from '../state/store';
import { Row } from './components';
import { colors, spacing } from './theme';

/** Interruptor de la vista opcional de saldo acumulado (se guarda en la cuenta). */
export function AccumulatedToggle() {
  const { data, updateSettings } = useStore();
  return (
    <Row style={{ marginBottom: spacing.sm }}>
      <Text style={{ color: colors.text, flex: 1 }}>Mostrar saldo acumulado</Text>
      <Switch
        value={!!data.settings.showAccumulated}
        onValueChange={(v) => updateSettings({ showAccumulated: v })}
        accessibilityLabel="Mostrar saldo acumulado"
      />
    </Row>
  );
}
