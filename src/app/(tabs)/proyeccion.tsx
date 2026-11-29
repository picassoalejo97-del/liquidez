import { router } from 'expo-router';
import React from 'react';
import { Pressable, Text, View } from 'react-native';
import { formatNumber, formatPlain } from '../../domain/money';
import { formatPeriodShort } from '../../domain/period';
import { DEFAULT_TREND_WINDOW, effectiveChange, fxChoiceLabel } from '../../domain/assumptions';
import { findQuote, fxFor } from '../../domain/projection';
import { useStore } from '../../state/store';
import { CurrencyToggle } from '../../ui/CurrencyToggle';
import { Banner, Button, Card, Muted, Screen, StatusBadge, Title } from '../../ui/components';
import { colors, spacing, statusStyle } from '../../ui/theme';

const FX_SOURCE = { current: 'actual', manual: 'manual', projected: 'estimada' } as const;

export default function Proyeccion() {
  const { data, projection } = useStore();
  const cur = data.settings.displayCurrency;
  const ref = findQuote(data, data.settings.displayFx);
  const today = fxFor(data, data.settings.displayFx, projection.startPeriod, projection.startPeriod);
  return (
    <Screen>
      <CurrencyToggle />
      {!projection.hasInitialBalance ? (
        <Banner tone="info">Sin saldos iniciales: se muestra el resultado de cada mes (ingresos menos gastos), sin saldo acumulado.</Banner>
      ) : null}

      <Card>
        <Title>Mes a mes</Title>
        <Muted style={{ fontSize: 12, marginBottom: 6 }}>Importes en {cur === 'ARS' ? 'pesos' : 'dólares'}, sin centavos.</Muted>
        <View style={{ flexDirection: 'row', paddingBottom: 6 }}>
          <Text style={[hdr, { flex: 1.1 }]}>Mes</Text>
          <Text style={[hdr, { flex: 1.4, textAlign: 'right' }]}>Ingresos</Text>
          <Text style={[hdr, { flex: 1.4, textAlign: 'right' }]}>Gastos</Text>
          <Text style={[hdr, { flex: 1.4, textAlign: 'right' }]}>Resultado</Text>
          {projection.hasInitialBalance ? <Text style={[hdr, { flex: 1.4, textAlign: 'right' }]}>Saldo</Text> : null}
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
                <Text style={{ fontWeight: '600', textTransform: 'capitalize', color: colors.text }}>{formatPeriodShort(m.period)}</Text>
                {m.displayFx ? <Text style={{ fontSize: 10, color: colors.muted }}>${formatNumber(m.displayFx.rate)}/US$ {FX_SOURCE[m.displayFx.source]}</Text> : null}
              </View>
              <Text style={[cell, { color: colors.income }]}>{formatPlain(t.income)}</Text>
              <Text style={[cell, { color: colors.expense }]}>{formatPlain(t.expense)}</Text>
              <Text style={[cell, { color: t.result < 0 ? colors.negative : colors.text, fontWeight: '700' }]}>{formatPlain(t.result)}</Text>
              {t.balance !== null ? (
                <Text style={[cell, { color: t.balance < 0 ? colors.negative : colors.primary, fontWeight: '700' }]}>{formatPlain(t.balance)}</Text>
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
            Cotización para convertir: <Text style={{ fontWeight: '700' }}>{fxChoiceLabel(data.settings.displayFx)}</Text>
            {today ? ` · hoy $${formatNumber(today.rate)}` : ' · sin datos'}{ref ? (() => { const w = data.settings.fxTrendMonths ?? DEFAULT_TREND_WINDOW; const e = effectiveChange(ref, w); return ` · se proyecta ${formatNumber(e.pct)}% mensual ${e.fromTrend ? `(tendencia ${w} meses)` : '(a mano)'}`; })() : ''}
            {ref && Object.keys(ref.overrides).length ? ` · ${Object.keys(ref.overrides).length} mes(es) cargados a mano` : ''}
          </Text>
          <Text style={{ color: colors.text }}>Inflación estimada para gastos: {formatNumber(data.settings.inflationMonthlyPct)}% mensual</Text>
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
