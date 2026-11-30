import { router, Stack } from 'expo-router';
import React, { useState } from 'react';
import { Pressable, Switch, View } from 'react-native';
import { Text } from '../ui/Text';
import { addMonths, capitalize, formatPeriodLong } from '../domain/period';
import { monthItems, type DatedItem } from '../domain/today';
import { useStore } from '../state/store';
import { Banner, Card, Chips, DemoBadge, IconBubble, Money, Muted, Row, Screen, Title, styles as s } from '../ui/components';
import { lineIcon } from '../ui/icons';
import { tap } from '../ui/feedback';
import { ITEM_ROUTE, ITEM_TYPE_LABEL } from '../ui/labels';
import { colors, spacing } from '../ui/theme';

/**
 * Marcar gastos como pagados e ingresos como cobrados, del mes en curso o del
 * siguiente (para lo que se paga por adelantado, o cuando el mes está por terminar).
 */
export default function ThisMonth() {
  const { data, near, togglePaid } = useStore();
  const cur = data.settings.displayCurrency;
  const todayDay = new Date().getDate();
  const today = near.todayPeriod;
  const next = addMonths(today, 1);
  // Por defecto, el mes en curso; si no tiene nada pendiente, el siguiente.
  const pendingIn = (p: string) => {
    const m = near.months.find((x) => x.period === p);
    return m ? monthItems(m, 'out', cur).filter((i) => !i.line.paid).length + monthItems(m, 'in', cur).filter((i) => !i.line.paid).length : 0;
  };
  const [sel, setSel] = useState(() => (pendingIn(today) === 0 && pendingIn(next) > 0 ? next : today));
  const month = near.months.find((m) => m.period === sel);
  const isCurrent = sel === today;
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
          {ITEM_TYPE_LABEL[i.line.itemType]}{i.day ? (isCurrent && i.day < todayDay && !i.line.paid ? ` · venció el ${i.day}` : ` · ${i.line.direction === 'in' ? 'se cobra' : 'vence'} el ${i.day}`) : ''}{i.line.paid ? ` · ${verb}` : ''}
        </Text>
      </Pressable>
      <Money cents={i.amountCents} currency={cur} decimals={false} style={i.line.paid ? { color: colors.muted } : undefined} />
      <Switch value={!!i.line.paid} onValueChange={() => { tap(); togglePaid(month.period, i.key); }} trackColor={{ true: colors.primary, false: colors.segment }} accessibilityLabel={`${i.line.name}: ${verb}`} />
    </View>
  );

  return (
    <Screen>
      <Stack.Screen options={{ title: 'Marcar pagos' }} />
      <Chips value={sel} onChange={setSel} options={[
        { value: today, label: `${capitalize(formatPeriodLong(today).split(' ')[0])} (este mes)` },
        { value: next, label: capitalize(formatPeriodLong(next).split(' ')[0]) },
      ]} hint={isCurrent ? undefined : 'Marcá lo que ya pagaste por adelantado: se toma como descontado de tu saldo de hoy.'} />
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
          {expenses.length ? expenses.map((i) => row(i, 'pagado')) : <Muted>No hay gastos en {formatPeriodLong(sel)}.</Muted>}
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
        {incomes.length === 0 && month.collected.length === 0 ? <Muted>No hay ingresos en {formatPeriodLong(sel)}.</Muted> : null}
      </Card>
    </Screen>
  );
}
