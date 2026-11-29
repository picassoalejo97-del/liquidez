import { router } from 'expo-router';
import React from 'react';
import { Text, View } from 'react-native';
import { formatNumber } from '../../domain/money';
import { formatPeriodLong, formatPeriodShort } from '../../domain/period';
import { negativeMonths, projectRange } from '../../domain/projection';
import { useStore } from '../../state/store';
import { CurrencyToggle } from '../../ui/CurrencyToggle';
import { Banner, Button, Card, Divider, Money, Muted, Row, Screen, Title } from '../../ui/components';
import { LiquidityChart } from '../../ui/LiquidityChart';
import { RangePicker } from '../../ui/RangePicker';
import { StatusBreakdownView } from '../../ui/StatusBreakdownView';
import { UsdSalaryCard } from '../../ui/UsdSalaryCard';
import { colors, spacing } from '../../ui/theme';

const FX_SOURCE_LABEL = { current: 'hoy', manual: 'cargada a mano', projected: 'valor de hoy' } as const;

export default function Dashboard() {
  const { data, projection, firstRun, hasDemo, loadDemo, clearDemo, startEmpty } = useStore();
  const cur = data.settings.displayCurrency;

  if (firstRun) {
    return (
      <Screen>
        <Card>
          <Title>Bienvenida/o</Title>
          <Muted>
            Cargá tus ingresos, gastos fijos, cuotas y deudas, y te mostramos cuánto vas a tener disponible en los próximos 12 meses.
            No hace falta conectar bancos: todo queda guardado en tu cuenta.
          </Muted>
          <View style={{ gap: spacing.sm, marginTop: spacing.lg }}>
            <Button title="Empezar con mis datos" onPress={startEmpty} />
            <Button variant="secondary" title="Probar con datos de demostración" onPress={loadDemo} />
          </View>
          <Muted style={{ marginTop: spacing.md, fontSize: 12 }}>Los datos de demostración son ficticios y se pueden borrar en cualquier momento.</Muted>
        </Card>
      </Screen>
    );
  }

  // El mes en curso (aunque el rango elegido no lo incluya).
  const month = projection.months.find((m) => m.period === projection.todayPeriod)
    ?? projectRange(data, { from: projection.todayPeriod, to: projection.todayPeriod }, projection.todayPeriod, new Date().getDate()).months[0];
  const t = month.totals[cur];
  // Las alertas miran solo del mes en curso en adelante.
  const neg = negativeMonths({ ...projection, months: projection.months.filter((m) => m.period >= projection.todayPeriod) }, cur);
  const isEmpty = data.incomes.length + data.fixedExpenses.length + data.installments.length + data.debts.length + data.variableExpenses.length === 0;

  return (
    <Screen>
      {hasDemo ? (
        <Banner tone="info" action={<Button small variant="secondary" title="Borrar demo" onPress={clearDemo} />}>
          Estás viendo datos de demostración (ficticios).
        </Banner>
      ) : null}
      {projection.warnings.map((w) => (
        <Banner key={w} tone="warning" action={<Button small variant="secondary" title="Configurar" onPress={() => router.push('/supuestos')} />}>{w}</Banner>
      ))}

      <CurrencyToggle />

      {isEmpty ? (
        <Card>
          <Title>Primeros pasos</Title>
          <Muted>1. Cargá al menos un ingreso.  2. Cargá tus gastos fijos, cuotas y deudas.  3. Revisá la cotización del dólar en Supuestos.</Muted>
          <View style={{ gap: spacing.sm, marginTop: spacing.md }}>
            <Button title="Agregar un ingreso" onPress={() => router.push('/ingreso/nuevo')} />
            <Button variant="secondary" title="Agregar un gasto" onPress={() => router.push('/gastos')} />
          </View>
        </Card>
      ) : null}

      <UsdSalaryCard />

      <Card>
        <Title>Liquidez actual</Title>
        {projection.initialBalance ? (
          <>
            <Money cents={projection.initialBalance[cur]} currency={cur} style={{ fontSize: 26 }} />
            <Muted>Suma de {data.balances.length} saldo(s) cargado(s){data.balances.some((b) => b.currency !== cur) ? ', convertidos con la cotización actual' : ''}.</Muted>
          </>
        ) : (
          <>
            <Muted>No cargaste saldos. Es opcional: sin saldos vas a ver el resultado de cada mes, pero no un saldo acumulado.</Muted>
            <View style={{ marginTop: spacing.sm }}>
              <Button small variant="secondary" title="Cargar un saldo" onPress={() => router.push('/saldo/nuevo')} />
            </View>
          </>
        )}
      </Card>

      <Card onPress={() => router.push(`/mes/${month.period}`)}>
        <Title right={<Text style={{ color: colors.primary }}>Ver detalle ›</Text>}>
          Este mes · {formatPeriodLong(month.period)}
        </Title>
        <Row><Text style={{ color: colors.text }}>Ingresos estimados</Text><Money cents={t.income} currency={cur} style={{ color: colors.income }} /></Row>
        <StatusBreakdownView breakdown={t.incomeByStatus} currency={cur} />
        <Divider />
        <Row><Text style={{ color: colors.text }}>Gastos comprometidos</Text><Money cents={t.expense} currency={cur} style={{ color: colors.expense }} /></Row>
        <StatusBreakdownView breakdown={t.expenseByStatus} currency={cur} />
        <Divider />
        {month.collected.length ? (
          <Muted style={{ fontSize: 12, marginTop: 4 }}>
            Ya cobrado (no se cuenta): {month.collected.map((c) => `${c.name} (día ${c.payDay})`).join(', ')}.
          </Muted>
        ) : null}
        <Row><Text style={{ color: colors.text, fontWeight: '700' }}>Resultado del mes</Text><Money cents={t.result} currency={cur} colored sign style={{ fontSize: 18 }} /></Row>
        {t.balance !== null ? (
          <Row style={{ marginTop: 6 }}><Text style={{ color: colors.text }}>Saldo estimado al cierre</Text><Money cents={t.balance} currency={cur} colored /></Row>
        ) : null}
        {month.displayFx ? (
          <Muted style={{ marginTop: 8, fontSize: 12 }}>
            Dólar {month.displayFx.referenceName}: ${formatNumber(month.displayFx.rate)} ({FX_SOURCE_LABEL[month.displayFx.source]})
          </Muted>
        ) : null}
      </Card>

      <Card>
        <Title>Liquidez mes a mes</Title>
        <RangePicker />
        <LiquidityChart months={projection.months} currency={cur} todayPeriod={projection.todayPeriod} onSelect={(p) => router.push(`/mes/${p}`)} />
        <Muted style={{ marginTop: 6, fontSize: 12 }}>Tocá un mes del gráfico para ver su detalle.</Muted>
      </Card>

      <Card>
        <Title>Alertas</Title>
        {neg.result.length === 0 && neg.balance.length === 0 ? (
          <Muted>No se prevén meses con resultado ni saldo negativo.</Muted>
        ) : (
          <View style={{ gap: 6 }}>
            {neg.result.length > 0 ? (
              <Text style={{ color: colors.negative }}>Resultado mensual negativo en: {neg.result.map(formatPeriodShort).join(', ')}</Text>
            ) : null}
            {neg.balance.length > 0 ? (
              <Text style={{ color: colors.negative }}>Saldo acumulado negativo en: {neg.balance.map(formatPeriodShort).join(', ')}</Text>
            ) : null}
          </View>
        )}
        <View style={{ marginTop: spacing.md }}>
          <Button small variant="secondary" title="Ver proyección completa" onPress={() => router.push('/proyeccion')} />
        </View>
      </Card>
    </Screen>
  );
}
