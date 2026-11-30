import { router, Stack } from 'expo-router';
import React from 'react';
import { Pressable, Switch, View } from 'react-native';
import { Text } from '../ui/Text';
import { formatPeriodLong } from '../domain/period';
import { monthItems, type DatedItem } from '../domain/today';
import { useStore } from '../state/store';
import { Banner, Card, DemoBadge, IconBubble, Money, Muted, Row, Screen, Title, styles as s } from '../ui/components';
import { lineIcon } from '../ui/icons';
import { tap } from '../ui/feedback';
import { ITEM_ROUTE, ITEM_TYPE_LABEL } from '../ui/labels';
import { colors, spacing } from '../ui/theme';

/** Mes en curso: marcar gastos como pagados e ingresos como cobrados. */
export default function ThisMonth() {
  const { data, near, togglePaid } = useStore();
  const cur = data.settings.displayCurrency;
  const todayDay = new Date().getDate();
  const month = near.months.find((m) => m.period === near.todayPeriod);
  if (!month) return <Screen><Banner tone="warning">No hay datos de este mes.</Banner></Screen>;

  const expenses = monthItems(month, 'out', cur);
  const incomes = monthItems(month, 'in', cur);
  const paidTotal = expenses.filter((i) => i.line.paid).reduce((a, i) => a + i.amountCents, 0);
  const pendingTotal = expenses.filter((i) => !i.line.paid).reduce((a, i) => a + i.amountCents, 0);
  const paidCount = expenses.filter((i) => i.line.paid).length;

  const row = (i: DatedItem, verb: string) => (
    <View key={`${i.key}-${i.line.currency}`} style={[s.listItem, { gap: spacing.sm }]}>
      <IconBubble name={lineIcon(i.line, data).icon} tone={i.line.paid ? 'gray' : lineIcon(i.line, data).tone} />
      <Pressable style={{ flex: 1 }} onPress={() => router.push(`${ITEM_ROUTE[i.line.itemType]}/${i.line.itemId}`)}>
        <Row style={{ justifyContent: 'flex-start', gap: 6, flexWrap: 'wrap' }}>
          <Text style={[s.listTitle, i.line.paid ? { color: colors.muted, textDecorationLine: 'line-through' } : null]}>{i.line.name}</Text>
          {i.line.isDemo ? <DemoBadge /> : null}
        </Row>
        <Text style={s.listSubtitle}>
          {ITEM_TYPE_LABEL[i.line.itemType]}{i.day ? (i.day < todayDay && !i.line.paid ? ` · venció el ${i.day}` : ` · vence el ${i.day}`) : ''}{i.line.paid ? ` · ${verb}` : ''}
        </Text>
      </Pressable>
      <Money cents={i.amountCents} currency={cur} decimals={false} style={i.line.paid ? { color: colors.muted } : undefined} />
      <Switch value={!!i.line.paid} onValueChange={() => { tap(); togglePaid(month.period, i.key); }} trackColor={{ true: colors.primary, false: colors.segment }} accessibilityLabel={`${i.line.name}: ${verb}`} />
    </View>
  );

  return (
    <Screen>
      <Stack.Screen options={{ title: `Este mes · ${formatPeriodLong(month.period)}` }} />
      <Card>
        <Title>Gastos del mes</Title>
        <Row>
          <Text style={{ color: colors.text }}>Pagaste {paidCount} de {expenses.length}</Text>
          <Money cents={paidTotal} currency={cur} style={{ color: colors.positive }} />
        </Row>
        <Row style={{ marginTop: 4 }}>
          <Text style={{ color: colors.text, fontWeight: '700' }}>Falta pagar</Text>
          <Money cents={pendingTotal} currency={cur} style={{ color: colors.expense, fontSize: 18 }} />
        </Row>
        <Muted style={{ fontSize: 12, marginTop: spacing.sm }}>
          Marcá lo que ya pagaste. Se toma como ya descontado de tu saldo de hoy: no se vuelve a restar. Acordate de actualizar tus saldos cuando pagues.
        </Muted>
        <View style={{ marginTop: spacing.sm }}>
          {expenses.length ? expenses.map((i) => row(i, 'pagado')) : <Muted>No hay gastos este mes.</Muted>}
        </View>
      </Card>

      <Card>
        <Title>Ingresos del mes</Title>
        {month.collected.map((c) => (
          <View key={c.itemId} style={s.listItem}>
            <View style={{ flex: 1 }}>
              <Text style={[s.listTitle, { color: colors.muted }]}>{c.name}</Text>
              <Text style={s.listSubtitle}>Cobrado el {c.payDay} (ya está en tus saldos)</Text>
            </View>
          </View>
        ))}
        {incomes.map((i) => row(i, 'cobrado'))}
        {incomes.length === 0 && month.collected.length === 0 ? <Muted>No hay ingresos este mes.</Muted> : null}
      </Card>
    </Screen>
  );
}
