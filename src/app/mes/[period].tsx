import { router, Stack, useLocalSearchParams } from 'expo-router';
import React from 'react';
import { View } from 'react-native';
import { Text } from '../../ui/Text';
import { formatMoney, formatNumber } from '../../domain/money';
import { capitalize, formatPeriodLong } from '../../domain/period';
import type { ProjectionLine } from '../../domain/types';
import { useStore } from '../../state/store';
import { CurrencyToggle } from '../../ui/CurrencyToggle';
import { Card, DemoBadge, Divider, EmptyState, ListItem, Money, Muted, Row, Screen, StatusBadge, Title } from '../../ui/components';
import { ITEM_ROUTE, ITEM_TYPE_LABEL } from '../../ui/labels';
import { StatusBreakdownView } from '../../ui/StatusBreakdownView';
import { colors } from '../../ui/theme';

const FX_SOURCE = { current: 'cotización de hoy', manual: 'cotización cargada a mano', projected: 'cotización de hoy, se usa como estimación' } as const;

export default function MonthDetail() {
  const { period } = useLocalSearchParams<{ period: string }>();
  const { data, projection } = useStore();
  const cur = data.settings.displayCurrency;
  const month = projection.months.find((m) => m.period === period);
  if (!month) {
    return (
      <Screen>
        <EmptyState title="Mes fuera de la proyección" text="Elegí un mes dentro de los próximos 12." />
      </Screen>
    );
  }
  const t = month.totals[cur];
  const incomes = month.lines.filter((l) => l.direction === 'in');
  const expenses = month.lines.filter((l) => l.direction === 'out');

  const renderLine = (l: ProjectionLine) => {
    const converted = l.currency !== cur;
    const fxText = converted && l.fx
      ? ` · ${formatMoney(l.originalCents, l.currency)} a $${formatNumber(l.fx.rate)} (${l.fx.referenceName}, ${FX_SOURCE[l.fx.source]})`
      : '';
    return (
      <ListItem
        key={`${l.itemType}-${l.itemId}-${l.currency}`}
        title={l.name}
        badges={<><StatusBadge status={l.status[cur]} />{l.isDemo ? <DemoBadge /> : null}</>}
        subtitle={`${ITEM_TYPE_LABEL[l.itemType]} · ${l.explanation}${fxText}`}
        right={<Money cents={l.amounts[cur]} currency={cur} />}
        onPress={() => router.push(`${ITEM_ROUTE[l.itemType]}/${l.itemId}`)}
      />
    );
  };

  return (
    <Screen>
      <Stack.Screen options={{ title: capitalize(formatPeriodLong(month.period)) }} />
      <CurrencyToggle />
      <Card>
        <Row><Text style={{ color: colors.text }}>Ingresos</Text><Money cents={t.income} currency={cur} style={{ color: colors.income }} /></Row>
        <StatusBreakdownView breakdown={t.incomeByStatus} currency={cur} />
        <Divider />
        <Row><Text style={{ color: colors.text }}>Gastos</Text><Money cents={t.expense} currency={cur} style={{ color: colors.expense }} /></Row>
        <StatusBreakdownView breakdown={t.expenseByStatus} currency={cur} />
        <Divider />
        <Row><Text style={{ fontWeight: '700', color: colors.text }}>Resultado mensual</Text><Money cents={t.result} currency={cur} colored sign style={{ fontSize: 18 }} /></Row>
        {data.settings.showAccumulated && t.balance !== null ? (
          <Row style={{ marginTop: 6 }}><Text style={{ color: colors.text }}>Saldo acumulado al cierre</Text><Money cents={t.balance} currency={cur} colored /></Row>
        ) : null}
        {month.displayFx ? (
          <Muted style={{ marginTop: 8, fontSize: 12 }}>
            Conversión general: dólar {month.displayFx.referenceName} a ${formatNumber(month.displayFx.rate)} ({FX_SOURCE[month.displayFx.source]}).
          </Muted>
        ) : null}
      </Card>
      <Card>
        <Title>Ingresos</Title>
        {incomes.length ? incomes.map(renderLine) : month.collected.length ? null : <Muted>Sin ingresos este mes.</Muted>}
        {month.collected.length ? (
          <View style={{ marginTop: incomes.length ? 8 : 0 }}>
            <Text style={{ fontWeight: '600', color: colors.text }}>Ya cobrado este mes</Text>
            {month.collected.map((c) => (
              <ListItem key={c.itemId} title={c.name} subtitle={`Se cobró el día ${c.payDay}. Ya está en tus saldos: no se proyecta.`}
                badges={<StatusBadge status="real" />} onPress={() => router.push(`/ingreso/${c.itemId}`)} />
            ))}
          </View>
        ) : null}
      </Card>
      <Card>
        <Title>Gastos y compromisos</Title>
        {expenses.length ? expenses.map(renderLine) : <Muted>Sin gastos este mes.</Muted>}
      </Card>
    </Screen>
  );
}
