import { Stack, useLocalSearchParams } from 'expo-router';
import React, { useEffect, useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import { DEFAULT_TREND_WINDOW, effectiveChange, FX_CASA_LABEL, FX_CASAS, pickSide, quotePairFor, TREND_WINDOWS } from '../../domain/assumptions';
import { formatNumber, numberToInput, parseDecimal } from '../../domain/money';
import { formatPeriodShort, periodRange } from '../../domain/period';
import { HORIZON_MONTHS } from '../../domain/projection';
import type { FxCasa, FxPair, Period } from '../../domain/types';
import { useStore } from '../../state/store';
import { Banner, Button, Card, Chips, Field, Muted, Row, Screen, StatusBadge, Title, styles as s } from '../../ui/components';
import { formatIsoDate, formatQuoteDate } from '../../ui/labels';
import { colors, spacing } from '../../ui/theme';

const SOURCE = { current: 'Hoy', manual: 'Cargada a mano', projected: 'Estimada' } as const;

/** Lee compra y venta de dos campos. */
function parsePair(compra: string, venta: string): FxPair | string {
  const c = parseDecimal(compra);
  const v = parseDecimal(venta);
  if (c === null || c <= 0 || v === null || v <= 0) return 'Ingresá valores de compra y venta mayores a 0.';
  if (c > v) return 'La compra no puede ser mayor que la venta.';
  return { compra: c, venta: v };
}

export default function QuoteScreen() {
  const { casa } = useLocalSearchParams<{ casa: string }>();
  const { data, startPeriod, updateQuote, updateSettings, refreshQuotes, quotesStatus, quotesError, trendsError } = useStore();
  const quote = data.fxQuotes.find((q) => q.casa === casa);

  const [change, setChange] = useState(quote ? numberToInput(quote.monthlyChangePct) : '0');
  const [changeErr, setChangeErr] = useState<string>();
  const [manualCompra, setManualCompra] = useState('');
  const [manualVenta, setManualVenta] = useState('');
  const [manualErr, setManualErr] = useState<string>();
  const [editing, setEditing] = useState<Period | null>(null);
  const [mc, setMc] = useState('');
  const [mv, setMv] = useState('');
  const [monthErr, setMonthErr] = useState<string>();

  useEffect(() => { if (quote) setChange(numberToInput(quote.monthlyChangePct)); }, [quote?.monthlyChangePct]); // eslint-disable-line react-hooks/exhaustive-deps

  if (!quote || !FX_CASAS.includes(casa as FxCasa)) {
    return <Screen><Banner tone="warning">Cotización desconocida.</Banner></Screen>;
  }
  const name = FX_CASA_LABEL[quote.casa];

  const saveChange = () => {
    const n = parseDecimal(change);
    if (n === null || n < -50 || n > 100) return setChangeErr('Ingresá un porcentaje entre -50 y 100.');
    setChangeErr(undefined);
    if (n !== quote.monthlyChangePct) updateQuote({ ...quote, monthlyChangePct: n });
  };

  const saveManual = () => {
    const pair = parsePair(manualCompra, manualVenta);
    if (typeof pair === 'string') return setManualErr(pair);
    setManualErr(undefined);
    updateQuote({ ...quote, current: pair, source: 'manual', quotedAt: new Date().toISOString() });
  };

  const saveMonth = (p: Period) => {
    const pair = parsePair(mc, mv);
    if (typeof pair === 'string') return setMonthErr(pair);
    updateQuote({ ...quote, overrides: { ...quote.overrides, [p]: pair } });
    setEditing(null);
  };
  const clearMonth = (p: Period) => {
    const { [p]: _drop, ...rest } = quote.overrides;
    updateQuote({ ...quote, overrides: rest });
    setEditing(null);
  };

  const cur = quote.current;
  const window = data.settings.fxTrendMonths ?? DEFAULT_TREND_WINDOW;
  const mode = quote.changeMode ?? 'trend';
  const effective = effectiveChange(quote, window);
  const hasTrends = !!quote.trends && Object.keys(quote.trends).length > 0;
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
            </Muted>
          </>
        ) : (
          <Muted>Todavía no se pudo obtener esta cotización.</Muted>
        )}
        {quotesStatus === 'error' ? (
          <Muted style={{ color: colors.warning, marginTop: spacing.sm }}>No se pudo consultar DolarApi ({quotesError}). Se usa el último valor guardado.</Muted>
        ) : null}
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

      <Card>
        <Title>Proyección de los próximos meses</Title>
        <Chips
          value={mode}
          onChange={(m) => updateQuote({ ...quote, changeMode: m })}
          options={[{ value: 'trend', label: 'Tendencia histórica' }, { value: 'manual', label: 'Porcentaje a mano' }]}
        />
        {mode === 'trend' ? (
          hasTrends ? (
            <>
              <Chips
                label="Período para calcular la tendencia"
                value={String(window) as '3' | '6' | '12'}
                onChange={(w) => updateSettings({ fxTrendMonths: Number(w) as 3 | 6 | 12 })}
                options={TREND_WINDOWS.map((w) => ({ value: String(w) as '3' | '6' | '12', label: `Últimos ${w} meses` }))}
                hint="Aplica a las cuatro cotizaciones."
              />
              {TREND_WINDOWS.map((w) => {
                const t = quote.trends?.[w];
                if (!t) return null;
                const active = w === window;
                return (
                  <View key={w} style={{ paddingVertical: 6, borderTopWidth: 1, borderTopColor: colors.border }}>
                    <Row>
                      <Text style={{ color: colors.text, fontWeight: active ? '700' : '400' }}>Últimos {w} meses{active ? ' (en uso)' : ''}</Text>
                      <Text style={{ color: active ? colors.primary : colors.text, fontWeight: '700' }}>{t.monthlyPct >= 0 ? '+' : ''}{formatNumber(t.monthlyPct)}% por mes</Text>
                    </Row>
                    <Muted style={{ fontSize: 12 }}>
                      Mes a mes: {(t.monthlyChanges ?? []).map((c) => `${c >= 0 ? '+' : ''}${formatNumber(c, 1)}%`).join(' · ')}
                    </Muted>
                    <Muted style={{ fontSize: 12 }}>
                      De $ {formatNumber(t.fromValue)} ({formatIsoDate(t.fromDate)}) a $ {formatNumber(t.toValue)} ({formatIsoDate(t.toDate)}).
                    </Muted>
                  </View>
                );
              })}
              <Muted style={{ fontSize: 12, marginTop: spacing.sm }}>
                Se usa la variación típica: la mediana de las variaciones de cada mes, sobre el promedio entre compra y venta. Así, un salto aislado (por ejemplo, una devaluación) no arrastra la proyección. Fuente: ArgentinaDatos (argentinadatos.com), se recalcula todos los días. Es una estimación basada en el pasado: no anticipa cambios bruscos de la política cambiaria.
                {quote.trendsComputedAt ? ` Calculada el ${formatQuoteDate(quote.trendsComputedAt)}.` : ''}
              </Muted>
            </>
          ) : (
            <Muted style={{ color: colors.warning }}>
              Todavía no se pudo calcular la tendencia{trendsError ? ` (${trendsError})` : ''}. Mientras tanto se usa {formatNumber(quote.monthlyChangePct)}% mensual.
            </Muted>
          )
        ) : (
          <>
            <Field label="Variación mensual estimada (%)" value={change} onChangeText={setChange} onBlur={saveChange} onSubmitEditing={saveChange}
              keyboardType="numbers-and-punctuation" error={changeErr}
              hint="Se aplica igual a compra y venta. 0 = se mantiene igual." />
            <Button small variant="secondary" title="Aplicar" onPress={saveChange} />
          </>
        )}
        <Text style={{ marginTop: spacing.md, color: colors.text }}>
          Se proyecta con <Text style={{ fontWeight: '700' }}>{effective.pct >= 0 ? '+' : ''}{formatNumber(effective.pct)}% por mes</Text>
          {effective.fromTrend ? ` (tendencia de ${window} meses)` : ' (cargado a mano)'}.
        </Text>
      </Card>

      {cur || Object.keys(quote.overrides).length ? (
        <Card>
          <Title>Mes a mes</Title>
          <Muted style={{ marginBottom: spacing.sm }}>
            Tocá un mes para fijar sus valores. Los meses siguientes se proyectan desde el último valor cargado a mano.
          </Muted>
          <View style={{ flexDirection: 'row', paddingBottom: 4 }}>
            <Text style={[hdr, { flex: 1 }]}>Mes</Text>
            <Text style={[hdr, { width: 80, textAlign: 'right' }]}>Compra</Text>
            <Text style={[hdr, { width: 80, textAlign: 'right' }]}>Venta</Text>
            <View style={{ width: 90 }} />
          </View>
          {periodRange(startPeriod, HORIZON_MONTHS).map((p) => {
            const info = quotePairFor(quote, p, startPeriod, effective.pct);
            const open = editing === p;
            return (
              <View key={p}>
                <Pressable
                  onPress={() => {
                    setEditing(open ? null : p);
                    setMc(info ? numberToInput(info.pair.compra) : '');
                    setMv(info ? numberToInput(info.pair.venta) : '');
                    setMonthErr(undefined);
                  }}
                  style={({ pressed }) => [s.listItem, pressed && { backgroundColor: '#F0F3F7' }]}
                >
                  <View style={{ flex: 1 }}>
                    <Text style={[s.listTitle, { textTransform: 'capitalize' }]}>{formatPeriodShort(p)}</Text>
                    <Text style={{ fontSize: 11, color: colors.muted }}>{info ? SOURCE[info.source] : '—'}</Text>
                  </View>
                  <Text style={[s.money, { width: 80, textAlign: 'right' }]}>{info ? formatNumber(info.pair.compra) : '—'}</Text>
                  <Text style={[s.money, { width: 80, textAlign: 'right' }]}>{info ? formatNumber(info.pair.venta) : '—'}</Text>
                  <View style={{ width: 90, alignItems: 'flex-end' }}>
                    {info ? <StatusBadge status={info.source === 'current' ? 'confirmed' : 'estimated'} /> : null}
                  </View>
                </Pressable>
                {open ? (
                  <View style={{ paddingVertical: spacing.sm }}>
                    <Row style={{ alignItems: 'flex-start' }}>
                      <View style={{ flex: 1 }}><Field label="Compra" value={mc} onChangeText={setMc} keyboardType="decimal-pad" autoFocus /></View>
                      <View style={{ flex: 1 }}><Field label="Venta" value={mv} onChangeText={setMv} keyboardType="decimal-pad" /></View>
                    </Row>
                    {monthErr ? <Text style={{ color: colors.negative, marginBottom: spacing.sm }}>{monthErr}</Text> : null}
                    <Row style={{ justifyContent: 'flex-start' }}>
                      <Button small title="Guardar" onPress={() => saveMonth(p)} />
                      {quote.overrides[p] ? <Button small variant="secondary" title="Volver a la estimación" onPress={() => clearMonth(p)} /> : null}
                      <Button small variant="ghost" title="Cancelar" onPress={() => setEditing(null)} />
                    </Row>
                  </View>
                ) : null}
              </View>
            );
          })}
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

const hdr = { fontSize: 12, color: colors.muted, fontWeight: '600' as const };
