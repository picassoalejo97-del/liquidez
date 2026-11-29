import { router } from 'expo-router';
import React, { useMemo, useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import { formatNumber, formatPlain, parseDecimal } from '../../domain/money';
import { formatPeriodShort } from '../../domain/period';
import { fxChoiceLabel } from '../../domain/assumptions';
import { fxFor, projectRange } from '../../domain/projection';
import { effectiveInflationPct } from '../../domain/inflation';
import { useStore } from '../../state/store';
import { CurrencyToggle } from '../../ui/CurrencyToggle';
import { AccumulatedToggle } from '../../ui/AccumulatedToggle';
import { RangePicker } from '../../ui/RangePicker';
import { Banner, Button, Card, Field, Muted, Screen, StatusBadge, Title } from '../../ui/components';
import { colors, spacing, statusStyle } from '../../ui/theme';

const FX_SOURCE = { current: 'hoy', manual: 'manual', projected: 'valor de hoy' } as const;

export default function Proyeccion() {
  const { data, projection: real, startPeriod, viewRange } = useStore();
  const cur = data.settings.displayCurrency;
  const showAcc = !!data.settings.showAccumulated;
  const today = fxFor(data, data.settings.displayFx, real.todayPeriod, real.todayPeriod);

  // Simulación: solo en esta pantalla, no se guarda ni cambia el resto de la app.
  const [simInput, setSimInput] = useState('');
  const simPct = parseDecimal(simInput);
  const simValid = simPct !== null && simPct >= -50 && simPct <= 100;
  const simulating = simValid && simPct !== 0;
  const projection = useMemo(
    () => (simulating ? projectRange(data, viewRange, startPeriod, new Date().getDate(), simPct!) : real),
    [simulating, data, startPeriod, simPct, real, viewRange],
  );
  const hasUsd = [...data.incomes, ...data.fixedExpenses, ...data.installments, ...data.debts, ...data.variableExpenses]
    .some((x) => x.currency === 'USD');

  return (
    <Screen>
      <CurrencyToggle />
      <Card>
        <Title>Período</Title>
        <RangePicker />
        <AccumulatedToggle />
      </Card>
      <Card>
        <Title>Simular suba del dólar</Title>
        <Field
          label="Suba mensual del dólar (%)"
          value={simInput}
          onChangeText={setSimInput}
          keyboardType="numbers-and-punctuation"
          placeholder="0"
          error={simInput.trim() && !simValid ? 'Ingresá un porcentaje entre -50 y 100.' : undefined}
          hint="Solo para simular: no se guarda ni cambia el resto de la app. Vacío o 0 = el dólar se mantiene en el valor de hoy."
        />
        {simulating ? (
          <Banner tone="warning" action={<Button small variant="secondary" title="Quitar" onPress={() => setSimInput('')} />}>
            Simulación: el dólar sube {formatNumber(simPct!)}% por mes desde el mes siguiente a cada próximo cobro o pago.
          </Banner>
        ) : null}
        {!hasUsd ? <Muted style={{ fontSize: 12 }}>No tenés ingresos ni gastos en dólares: la simulación solo cambia la vista en USD.</Muted> : null}
      </Card>
      {showAcc && !projection.hasInitialBalance ? (
        <Banner tone="info">Sin saldos iniciales no hay saldo acumulado: cargá tus saldos de hoy en Supuestos.</Banner>
      ) : null}

      <Card>
        <Title>Mes a mes</Title>
        <Muted style={{ fontSize: 12, marginBottom: 6 }}>Importes en {cur === 'ARS' ? 'pesos' : 'dólares'}, sin centavos.</Muted>
        <View style={{ flexDirection: 'row', paddingBottom: 6 }}>
          <Text style={[hdr, { flex: 1.1 }]}>Mes</Text>
          <Text style={[hdr, { flex: 1.4, textAlign: 'right' }]}>Ingresos</Text>
          <Text style={[hdr, { flex: 1.4, textAlign: 'right' }]}>Gastos</Text>
          <Text style={[hdr, { flex: 1.4, textAlign: 'right' }]}>Resultado</Text>
          {showAcc && projection.hasInitialBalance ? <Text style={[hdr, { flex: 1.4, textAlign: 'right' }]}>Acumulado</Text> : null}
          <View style={{ width: 10 }} />
        </View>
        {projection.months.map((m) => {
          const t = m.totals[cur];
          const est = t.incomeByStatus.estimated + t.expenseByStatus.estimated > 0;
          return (
            <Pressable
              key={m.period}
              onPress={() => router.push(`/mes/${m.period}`)}
              style={({ pressed }) => [{ flexDirection: 'row', alignItems: 'center', paddingVertical: 10, borderTopWidth: 1, borderTopColor: colors.border }, pressed && { backgroundColor: '#F0F3F7' }]}
            >
              <View style={{ flex: 1.1 }}>
                <Text style={{ fontWeight: '600', textTransform: 'capitalize', color: m.period < projection.todayPeriod ? colors.muted : colors.text }}>{formatPeriodShort(m.period)}{m.period === projection.todayPeriod ? <Text style={{ textTransform: 'none', color: colors.primary }}> · hoy</Text> : null}</Text>
                {m.displayFx ? <Text style={{ fontSize: 10, color: colors.muted }}>${formatNumber(m.displayFx.rate)}/US$ {simulating && m.displayFx.source === 'projected' ? 'simulada' : FX_SOURCE[m.displayFx.source]}</Text> : null}
              </View>
              <Text style={[cell, { color: colors.income }]}>{formatPlain(t.income)}</Text>
              <Text style={[cell, { color: colors.expense }]}>{formatPlain(t.expense)}</Text>
              <Text style={[cell, { color: t.result < 0 ? colors.negative : colors.text, fontWeight: '700' }]}>{formatPlain(t.result)}</Text>
              {showAcc && projection.hasInitialBalance ? (
                <Text style={[cell, { color: (t.balance ?? 0) < 0 ? colors.negative : colors.primary, fontWeight: '700' }]}>{t.balance !== null ? formatPlain(t.balance) : '—'}</Text>
              ) : null}
              <Text style={{ width: 10, color: statusStyle.estimated.color, textAlign: 'right' }}>{est ? '*' : ''}</Text>
            </Pressable>
          );
        })}
        <Muted style={{ fontSize: 12, marginTop: 8 }}>* El mes incluye importes estimados. Tocá un mes para ver el detalle y qué regla se usó en cada concepto.</Muted>
      </Card>

      <Card>
        <Title>Supuestos usados</Title>
        <View style={{ gap: 6 }}>
          <Text style={{ color: colors.text }}>
            Dólar: cada ingreso o gasto en USD usa la cotización actualizada de hoy del dólar y la medida que elegiste en él. Para lo demás (saldos y vista en USD): <Text style={{ fontWeight: '700' }}>{fxChoiceLabel(data.settings.displayFx)}</Text>
            {today ? ` · hoy $ ${formatNumber(today.rate)}` : ' · sin datos'}.
          </Text>
          <Text style={{ color: colors.text }}>Inflación estimada para gastos: {formatNumber(effectiveInflationPct(data.settings))}% mensual</Text>
          {data.agreements.map((a) => (
            <Text key={a.id} style={{ color: colors.text }}>
              Convenio {a.name}: {a.increases.length} aumento(s) cargado(s)
              {a.futureEstimate ? ` · después, ${formatNumber(a.futureEstimate.percent)}% cada ${a.futureEstimate.everyMonths} mes(es) (estimado)` : ''}
            </Text>
          ))}
        </View>
        <View style={{ flexDirection: 'row', gap: 8, flexWrap: 'wrap', marginTop: spacing.sm }}>
          <StatusBadge status="real" />
          <StatusBadge status="confirmed" />
          <StatusBadge status="estimated" />
        </View>
        <Muted style={{ fontSize: 12, marginTop: 6 }}>Real: ya ocurrió · Confirmado: compromiso conocido · Estimado: surge de un supuesto.</Muted>
        <View style={{ marginTop: spacing.md }}>
          <Button small variant="secondary" title="Editar supuestos" onPress={() => router.push('/supuestos')} />
        </View>
      </Card>
    </Screen>
  );
}

const hdr = { fontSize: 12, color: colors.muted, fontWeight: '600' as const };
const cell = { flex: 1.4, textAlign: 'right' as const, fontSize: 12, fontVariant: ['tabular-nums' as const] };
