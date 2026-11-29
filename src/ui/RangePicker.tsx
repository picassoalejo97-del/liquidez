import React from 'react';
import { View } from 'react-native';
import { MAX_RANGE_MONTHS } from '../domain/projection';
import { formatPeriodLong } from '../domain/period';
import { useStore } from '../state/store';
import { Button, Muted, PeriodPicker, Row } from './components';
import { spacing } from './theme';

/** Elegir desde qué mes hasta qué mes ver la liquidez. Lo comparten Inicio y Proyección. */
export function RangePicker() {
  const { viewRange, isDefaultRange, setViewRange, resetViewRange } = useStore();
  return (
    <View style={{ marginBottom: spacing.sm }}>
      <Row style={{ alignItems: 'flex-start', flexWrap: 'wrap' }}>
        <View style={{ flexGrow: 1, flexBasis: 220 }}>
          <PeriodPicker label="Desde" value={viewRange.from} onChange={(from) => setViewRange({ ...viewRange, from })} />
        </View>
        <View style={{ flexGrow: 1, flexBasis: 220 }}>
          <PeriodPicker label="Hasta" value={viewRange.to} onChange={(to) => setViewRange({ ...viewRange, to })} />
        </View>
      </Row>
      {isDefaultRange ? (
        <Muted style={{ fontSize: 12 }}>
          Desde el primer mes con datos cargados ({formatPeriodLong(viewRange.from)}) hasta 11 meses después del mes en curso. Máximo {MAX_RANGE_MONTHS} meses.
        </Muted>
      ) : (
        <Row style={{ justifyContent: 'flex-start' }}>
          <Muted style={{ fontSize: 12, flex: 1 }}>Rango elegido a mano (máximo {MAX_RANGE_MONTHS} meses).</Muted>
          <Button small variant="ghost" title="Restablecer" onPress={resetViewRange} />
        </Row>
      )}
    </View>
  );
}
