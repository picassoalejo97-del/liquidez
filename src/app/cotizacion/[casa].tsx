import { Stack, useLocalSearchParams } from 'expo-router';
import React, { useState } from 'react';
import { Text, View } from 'react-native';
import { FX_CASA_LABEL, FX_CASAS, pickSide } from '../../domain/assumptions';
import { formatNumber, parseDecimal } from '../../domain/money';
import type { FxCasa } from '../../domain/types';
import { useStore } from '../../state/store';
import { Banner, Button, Card, Field, Muted, Row, Screen, Title } from '../../ui/components';
import { formatQuoteDate } from '../../ui/labels';
import { colors, spacing } from '../../ui/theme';

/** Cotización de hoy (compra, promedio y venta). Los montos en USD se calculan siempre con estos valores. */
export default function QuoteScreen() {
  const { casa } = useLocalSearchParams<{ casa: string }>();
  const { data, updateQuote, refreshQuotes, quotesStatus, quotesError, quotesCheckedAt } = useStore();
  const quote = data.fxQuotes.find((q) => q.casa === casa);

  const [manualCompra, setManualCompra] = useState('');
  const [manualVenta, setManualVenta] = useState('');
  const [manualErr, setManualErr] = useState<string>();

  if (!quote || !FX_CASAS.includes(casa as FxCasa)) {
    return <Screen><Banner tone="warning">Cotización desconocida.</Banner></Screen>;
  }
  const name = FX_CASA_LABEL[quote.casa];
  const cur = quote.current;

  const saveManual = () => {
    const c = parseDecimal(manualCompra);
    const v = parseDecimal(manualVenta);
    if (c === null || c <= 0 || v === null || v <= 0) return setManualErr('Ingresá valores de compra y venta mayores a 0.');
    if (c > v) return setManualErr('La compra no puede ser mayor que la venta.');
    setManualErr(undefined);
    updateQuote({ ...quote, current: { compra: c, venta: v }, source: 'manual', quotedAt: new Date().toISOString() });
  };

  return (
    <Screen>
      <Stack.Screen options={{ title: `Dólar ${name}` }} />
      <Card>
        <Title right={<Button small variant="secondary" title={quotesStatus === 'loading' ? 'Actualizando…' : 'Actualizar'} onPress={refreshQuotes} disabled={quotesStatus === 'loading'} />}>
          Hoy
        </Title>
        {cur ? (
          <>
            <Row style={{ marginTop: spacing.xs }}>
              <PairValue label="Compra" value={cur.compra} />
              <PairValue label="Promedio" value={pickSide(cur, 'avg')} />
              <PairValue label="Venta" value={cur.venta} />
            </Row>
            <Muted style={{ fontSize: 12, marginTop: spacing.sm }}>
              {quote.source === 'api'
                ? `Fuente: DolarApi (dolarapi.com) · cotización del ${formatQuoteDate(quote.quotedAt)}`
                : 'Valor cargado a mano. Se reemplaza automáticamente cuando se pueda consultar la fuente.'}
              {quotesCheckedAt ? ` · última consulta ${formatQuoteDate(quotesCheckedAt)}` : ''}
            </Muted>
          </>
        ) : (
          <Muted>Todavía no se pudo obtener esta cotización.</Muted>
        )}
        {quotesStatus === 'error' ? (
          <Muted style={{ color: colors.warning, marginTop: spacing.sm }}>No se pudo consultar DolarApi ({quotesError}). Se usa el último valor guardado.</Muted>
        ) : null}
        <Muted style={{ marginTop: spacing.md }}>
          Los ingresos y gastos en dólares que usan el dólar {name} se pasan a pesos con estos valores (compra, promedio o venta, según lo que elegiste en cada uno). El dólar no se proyecta: los meses siguientes usan el mismo valor de hoy.
        </Muted>
      </Card>

      {!cur || quote.source === 'manual' || quotesStatus === 'error' ? (
        <Card>
          <Title>Cargar el valor de hoy a mano</Title>
          <Muted style={{ marginBottom: spacing.sm }}>Solo si no se puede obtener de la fuente.</Muted>
          <Row style={{ alignItems: 'flex-start' }}>
            <View style={{ flex: 1 }}><Field label="Compra" value={manualCompra} onChangeText={setManualCompra} keyboardType="decimal-pad" /></View>
            <View style={{ flex: 1 }}><Field label="Venta" value={manualVenta} onChangeText={setManualVenta} keyboardType="decimal-pad" /></View>
          </Row>
          {manualErr ? <Text style={{ color: colors.negative, marginBottom: spacing.sm }}>{manualErr}</Text> : null}
          <Button small variant="secondary" title="Guardar valor de hoy" onPress={saveManual} />
        </Card>
      ) : null}
    </Screen>
  );
}

function PairValue({ label, value }: { label: string; value: number }) {
  return (
    <View style={{ alignItems: 'center', flex: 1 }}>
      <Text style={{ fontSize: 12, color: colors.muted }}>{label}</Text>
      <Text style={{ fontSize: 20, fontWeight: '700', color: colors.text, fontVariant: ['tabular-nums'] }}>$ {formatNumber(value)}</Text>
    </View>
  );
}
