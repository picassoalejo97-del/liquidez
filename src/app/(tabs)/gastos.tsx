import { router } from 'expo-router';
import React from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { Text } from '../../ui/Text';
import { formatMoney } from '../../domain/money';
import { addMonths, formatPeriodLong, formatPeriodShort } from '../../domain/period';
import { upcomingBills } from '../../domain/cards';
import { useStore } from '../../state/store';
import { colors, fonts, spacing } from '../../ui/theme';
import { Button, Card, DemoBadge, EmptyState, ListItem, Muted, Screen, Title, type IconName } from '../../ui/components';
import { EXPENSE_FREQ_LABEL, expenseRuleLabel } from '../../ui/labels';
import { categoryIcon, KIND_ICON } from '../../ui/icons';
import type { Currency } from '../../domain/types';

function Section({ title, help, addLabel, onAdd, children, empty, footer, icon }: {
  title: string; help: string; addLabel: string; onAdd: () => void; children: React.ReactNode; empty: boolean; footer?: React.ReactNode; icon: IconName;
}) {
  if (empty) {
    return <EmptyState icon={icon} title={title} text={help} action={<Button small variant="secondary" title={addLabel} onPress={onAdd} />} />;
  }
  return (
    <Card>
      <Title right={<Button small variant="secondary" title={addLabel} onPress={onAdd} />}>{title}</Title>
      {children}
      {footer}
    </Card>
  );
}

const amount = (cents: number, cur: Currency) => (
  <Text style={{ fontFamily: fonts.display, fontWeight: '600', fontSize: 16, color: colors.text }}>{formatMoney(cents, cur, { decimals: false })}</Text>
);

const GROUPS = [
  { key: 'cards', label: 'Tarjetas y cuotas', color: colors.indigo, types: ['card', 'installment'] },
  { key: 'fixed', label: 'Fijos', color: colors.primary, types: ['fixed'] },
  { key: 'debts', label: 'Deudas', color: colors.violet, types: ['debt'] },
  { key: 'variable', label: 'Variables', color: colors.muted, types: ['variable'] },
] as const;

export default function Gastos() {
  const { data, startPeriod, near } = useStore();
  const cur = data.settings.displayCurrency;
  const cards = data.cards ?? [];
  const loose = data.installments.filter((i) => !i.cardId);
  const next = near.months.find((m) => m.period === addMonths(near.todayPeriod, 1));
  const out = next ? next.lines.filter((l) => l.direction === 'out') : [];
  const totals = GROUPS.map((g) => ({ ...g, cents: out.filter((l) => (g.types as readonly string[]).includes(l.itemType)).reduce((a, l) => a + l.amounts[cur], 0) }));
  const total = totals.reduce((a, g) => a + g.cents, 0);

  return (
    <Screen>
      {next && total > 0 ? (
        <Card>
          <Text style={s.overline}>Gastos de {formatPeriodLong(next.period)}</Text>
          <Text style={s.total}>{formatMoney(total, cur, { decimals: false })}</Text>
          <View style={s.bar} accessibilityLabel={totals.filter((g) => g.cents > 0).map((g) => `${g.label} ${Math.round((g.cents / total) * 100)}%`).join(', ')}>
            {totals.filter((g) => g.cents > 0).map((g) => <View key={g.key} style={{ flex: g.cents, backgroundColor: g.color }} />)}
          </View>
          <View style={s.legend}>
            {totals.filter((g) => g.cents > 0).map((g) => (
              <View key={g.key} style={s.legendItem}>
                <View style={[s.dot, { backgroundColor: g.color }]} />
                <Text style={s.legendText}>{g.label} · {formatMoney(g.cents, cur, { decimals: false })}</Text>
              </View>
            ))}
          </View>
        </Card>
      ) : null}

      <Section
        icon="credit-card" title="Tarjetas de crédito" addLabel="+ Tarjeta" onAdd={() => router.push('/tarjeta/nuevo')} empty={cards.length === 0}
        help="Agregá cada tarjeta que uses y cargale compras en cuotas, suscripciones y consumos en un pago. Cuando cierre el resumen, importalo: pasa a ser el total real a pagar."
        footer={<View style={{ marginTop: spacing.md, alignSelf: 'flex-start' }}><Button small variant="secondary" title="Importar resumen (PDF o Excel)" onPress={() => router.push('/importar-resumen')} /></View>}
      >
        <View style={s.cards}>
          {cards.map((c) => {
            const bill = upcomingBills(data, c, startPeriod, 3)[0];
            const amountText = bill ? (['ARS', 'USD'] as const).filter((k) => bill.totals[k] !== 0).map((k) => formatMoney(bill.totals[k], k, { decimals: false })).join(' + ') : '—';
            const imported = !!bill?.statement;
            return (
              <Pressable key={c.id} accessibilityRole="button" accessibilityLabel={`Tarjeta ${c.name}`} onPress={() => router.push(`/tarjeta/${c.id}`)}
                style={({ pressed }) => [s.cc, imported ? s.ccFilled : s.ccOutline, pressed && { opacity: 0.85 }]}>
                <Text style={[s.ccName, imported && { color: '#FFFFFF' }]} numberOfLines={1}>{c.name}</Text>
                <View style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 6 }}>
                  {bill ? <Text style={[s.ccTag, imported ? s.ccTagFilled : s.ccTagOutline]} numberOfLines={1}>{imported ? 'importado' : 'estimado'}</Text> : null}
                  {c.isDemo ? <DemoBadge /> : null}
                  {c.needsReview ? <Text style={{ color: imported ? '#FFE3A3' : colors.warning, fontSize: 11 }}>Revisar cierre</Text> : null}
                </View>
                <View>
                  <Text style={[s.ccSmall, imported && { color: '#D5D9F6' }]}>{bill ? `Vence ${formatPeriodShort(bill.period)}` : `Cierra el ${c.closingDay} · vence el ${c.dueDay}`}</Text>
                  <Text style={[s.ccAmount, imported && { color: '#FFFFFF' }]} numberOfLines={1} adjustsFontSizeToFit>{amountText}</Text>
                </View>
              </Pressable>
            );
          })}
        </View>
      </Section>

      <Section
        icon="home" title="Gastos fijos" addLabel="+ Agregar" onAdd={() => router.push('/gasto/nuevo')} empty={data.fixedExpenses.length === 0}
        help="Alquiler, expensas, impuestos, servicios, obra social, seguros… También podés escanear la factura."
        footer={<View style={{ marginTop: spacing.md, alignSelf: 'flex-start' }}><Button small variant="secondary" title="Escanear factura" onPress={() => router.push('/factura')} /></View>}
      >
        {data.fixedExpenses.map((e) => {
          const ic = categoryIcon(e.category);
          return (
            <ListItem key={e.id} icon={ic.icon} tone={ic.tone} title={e.name} badges={e.isDemo ? <DemoBadge /> : null}
              subtitle={`${EXPENSE_FREQ_LABEL[e.frequency]} · ${expenseRuleLabel(e.update)}`}
              right={amount(e.amountCents, e.currency)} onPress={() => router.push(`/gasto/${e.id}`)} />
          );
        })}
      </Section>

      <Section
        icon="shopping-bag" title={cards.length ? 'Otras compras en cuotas' : 'Compras en cuotas'} addLabel="+ Agregar" onAdd={() => router.push('/cuota/nuevo')} empty={loose.length === 0}
        help={cards.length ? 'Cuotas fuera de una tarjeta (con un comercio o una financiera). Las de tarjeta se cargan dentro de cada tarjeta.' : 'Compras en cuotas: se proyectan solo las cuotas que faltan pagar.'}
      >
        {loose.map((c) => {
          const remaining = c.totalInstallments - c.paidInstallments;
          return (
            <ListItem key={c.id} icon={KIND_ICON.installment.icon} tone={KIND_ICON.installment.tone} title={c.description} badges={c.isDemo ? <DemoBadge /> : null}
              subtitle={`${remaining > 0 ? `Faltan ${remaining} de ${c.totalInstallments} · última en ${formatPeriodShort(addMonths(c.nextPeriod, remaining - 1))}` : 'Terminada'}${c.card ? ` · ${c.card}` : ''}`}
              right={amount(c.installmentCents, c.currency)} onPress={() => router.push(`/cuota/${c.id}`)} />
          );
        })}
      </Section>

      <Section
        icon="repeat" title="Deudas y préstamos" addLabel="+ Agregar" onAdd={() => router.push('/deuda/nuevo')} empty={data.debts.length === 0}
        help="Préstamos bancarios u otras deudas que pagás en cuotas."
      >
        {data.debts.map((d) => (
          <ListItem key={d.id} icon={KIND_ICON.debt.icon} tone={KIND_ICON.debt.tone} title={d.name} badges={d.isDemo ? <DemoBadge /> : null}
            subtitle={`${d.remainingInstallments} cuota(s) pendiente(s) desde ${formatPeriodShort(d.nextPeriod)}`}
            right={amount(d.installmentCents, d.currency)} onPress={() => router.push(`/deuda/${d.id}`)} />
        ))}
      </Section>

      <Section
        icon="shopping-cart" title="Gastos variables estimados" addLabel="+ Agregar" onAdd={() => router.push('/variable/nuevo')} empty={data.variableExpenses.length === 0}
        help="Lo que todavía no sabés con exactitud: supermercado, salidas, compras sueltas. Podés cambiar el importe de cada mes."
      >
        {data.variableExpenses.map((v) => (
          <ListItem key={v.id} icon={KIND_ICON.variable.icon} tone={KIND_ICON.variable.tone} title={v.name} badges={v.isDemo ? <DemoBadge /> : null}
            subtitle={`Estimación mensual${Object.keys(v.overrides).length ? ` · ${Object.keys(v.overrides).length} mes(es) ajustado(s)` : ''}`}
            right={amount(v.defaultCents, v.currency)} onPress={() => router.push(`/variable/${v.id}`)} />
        ))}
      </Section>
      <Muted style={{ fontSize: 12, textAlign: 'center' }}>Importes sin centavos.</Muted>
    </Screen>
  );
}

const s = StyleSheet.create({
  overline: { fontSize: 12, letterSpacing: 0.5, textTransform: 'uppercase', color: colors.muted, fontWeight: '600' },
  total: { fontFamily: fonts.display, fontWeight: '700', fontSize: 30, letterSpacing: -0.8, color: colors.text, marginTop: 2, fontVariant: ['tabular-nums'] },
  bar: { flexDirection: 'row', height: 10, borderRadius: 999, overflow: 'hidden', gap: 2, marginTop: spacing.md },
  legend: { flexDirection: 'row', flexWrap: 'wrap', gap: 12, marginTop: spacing.sm },
  legendItem: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  dot: { width: 8, height: 8, borderRadius: 4 },
  legendText: { fontSize: 12, color: colors.muted },
  cards: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  cc: { flexGrow: 1, flexBasis: 150, minHeight: 108, borderRadius: 18, padding: 14, justifyContent: 'space-between', gap: 8 },
  ccFilled: { backgroundColor: '#3B47A8' },
  ccOutline: { backgroundColor: colors.card, borderWidth: 1, borderColor: colors.border },
  ccName: { fontSize: 15, fontWeight: '700', color: colors.text },
  ccTag: { fontSize: 11, borderRadius: 999, paddingHorizontal: 8, paddingVertical: 2, overflow: 'hidden', flexShrink: 0 },
  ccTagFilled: { color: '#FFFFFF', backgroundColor: 'rgba(255,255,255,0.18)' },
  ccTagOutline: { color: colors.muted, borderWidth: 1, borderStyle: 'dashed', borderColor: colors.muted },
  ccSmall: { fontSize: 11, color: colors.muted },
  ccAmount: { fontFamily: fonts.display, fontWeight: '700', fontSize: 20, color: colors.text, fontVariant: ['tabular-nums'] },
});
