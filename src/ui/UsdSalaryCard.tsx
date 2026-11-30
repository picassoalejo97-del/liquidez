import { router } from 'expo-router';
import React from 'react';
import { View } from 'react-native';
import { Text } from './Text';
import { fxChoiceLabel } from '../domain/assumptions';
import { formatMoney, formatNumber } from '../domain/money';
import { formatPeriodLong } from '../domain/period';
import { nextUsdPayments } from '../domain/salary';
import { useStore } from '../state/store';
import { Button, Card, Divider, Muted, Row, Title } from './components';
import { formatQuoteDate } from './labels';
import { colors, spacing } from './theme';

/** Próximo sueldo en dólares, pasado a pesos con la cotización de hoy. */
export function UsdSalaryCard() {
  const { data, projection, refreshQuotes, quotesStatus, quotesError } = useStore();
  const items = nextUsdPayments(data, projection, new Date());
  if (items.length === 0) return null;
  return (
    <Card>
      <Title right={<Button small variant="secondary" title={quotesStatus === 'loading' ? 'Actualizando…' : 'Actualizar'} onPress={refreshQuotes} disabled={quotesStatus === 'loading'} />}>
        Próximo sueldo en dólares
      </Title>
      {items.map((n, i) => {
        const q = data.fxQuotes.find((x) => x.casa === n.choice.casa);
        return (
          <View key={n.income.id}>
            {i > 0 ? <Divider /> : null}
            <Text onPress={() => router.push(`/ingreso/${n.income.id}`)} style={{ fontWeight: '600', color: colors.text }}>
              {n.income.name}
            </Text>
            <Muted style={{ fontSize: 13 }}>
              {n.payDay ? `Cobro el ${n.payDay} de ${formatPeriodLong(n.period)}` : `Cobro de ${formatPeriodLong(n.period)}`}
            </Muted>
            {n.fx && n.arsCents !== null ? (
              <>
                <Row style={{ marginTop: spacing.xs }}>
                  <Text style={{ color: colors.text }}>
                    {formatMoney(n.usdCents, 'USD')} × $ {formatNumber(n.fx.rate)}
                  </Text>
                  <Text style={{ fontSize: 18, fontWeight: '700', color: colors.income }}>{formatMoney(n.arsCents, 'ARS')}</Text>
                </Row>
                <Muted style={{ fontSize: 12 }}>
                  Dólar {fxChoiceLabel(n.choice)} de hoy
                  {q?.source === 'api' ? ` (cotización del ${formatQuoteDate(q.quotedAt)})` : ' (cargado a mano)'}. Se actualiza cuando cambia la cotización.
                </Muted>
              </>
            ) : (
              <Muted style={{ color: colors.warning }}>No hay datos del dólar {fxChoiceLabel(n.choice)}. Tocá «Actualizar» o cargalo a mano en Parámetros.</Muted>
            )}
          </View>
        );
      })}
      {quotesStatus === 'error' ? (
        <Muted style={{ color: colors.warning, marginTop: spacing.sm, fontSize: 12 }}>No se pudo actualizar la cotización ({quotesError}). Se usa el último valor guardado.</Muted>
      ) : null}
    </Card>
  );
}
