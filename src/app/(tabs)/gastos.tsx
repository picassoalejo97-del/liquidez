import { router } from 'expo-router';
import React from 'react';
import { Text, View } from 'react-native';
import { formatMoney } from '../../domain/money';
import { addMonths, formatPeriodShort } from '../../domain/period';
import { upcomingBills } from '../../domain/cards';
import { useStore } from '../../state/store';
import { colors } from '../../ui/theme';
import { Button, Card, DemoBadge, ListItem, Muted, Screen, Title } from '../../ui/components';
import { EXPENSE_FREQ_LABEL, expenseRuleLabel } from '../../ui/labels';

function Section({ title, help, addLabel, onAdd, children, empty, footer }: {
  title: string; help: string; addLabel: string; onAdd: () => void; children: React.ReactNode; empty: boolean; footer?: React.ReactNode;
}) {
  return (
    <Card>
      <Title right={<Button small variant="secondary" title={addLabel} onPress={onAdd} />}>{title}</Title>
      {empty ? <Muted>{help}</Muted> : children}
      {footer}
    </Card>
  );
}

const amount = (cents: number, cur: 'ARS' | 'USD') => <Text style={{ fontWeight: '600' }}>{formatMoney(cents, cur)}</Text>;

export default function Gastos() {
  const { data, startPeriod } = useStore();
  const cards = data.cards ?? [];
  const loose = data.installments.filter((i) => !i.cardId);
  return (
    <Screen>
      <Section
        title="Gastos fijos" addLabel="+ Agregar" onAdd={() => router.push('/gasto/nuevo')} empty={data.fixedExpenses.length === 0}
        help="Alquiler, expensas, impuestos, servicios, obra social, seguros, suscripciones…"
      >
        {data.fixedExpenses.map((e) => (
          <ListItem key={e.id} title={e.name} badges={e.isDemo ? <DemoBadge /> : null}
            subtitle={`${e.category} · ${EXPENSE_FREQ_LABEL[e.frequency]} · ${expenseRuleLabel(e.update)}`}
            right={amount(e.amountCents, e.currency)} onPress={() => router.push(`/gasto/${e.id}`)} />
        ))}
      </Section>

      <Section
        title="Tarjetas de crédito" addLabel="+ Tarjeta" onAdd={() => router.push('/tarjeta/nuevo')} empty={cards.length === 0}
        help="Agregá cada tarjeta que uses y cargale compras en cuotas, suscripciones y consumos en un pago. Cuando cierre el resumen, importalo: pasa a ser el total real a pagar."
        footer={cards.length ? <View style={{ marginTop: 12 }}><Button small variant="secondary" title="Importar resumen (PDF)" onPress={() => router.push('/importar-resumen')} /></View> : null}
      >
        {cards.map((c) => {
          const next = upcomingBills(data, c, startPeriod, 3)[0];
          const total = next ? (['ARS', 'USD'] as const).filter((k) => next.totals[k] !== 0).map((k) => formatMoney(next.totals[k], k)).join(' + ') : '';
          return (
            <ListItem key={c.id} title={c.name}
              badges={<>{c.isDemo ? <DemoBadge /> : null}{c.needsReview ? <Text style={{ color: colors.warning, fontSize: 12 }}>Revisar cierre y vencimiento</Text> : null}</>}
              subtitle={next ? `Próximo resumen: vence ${formatPeriodShort(next.period)}${next.statement ? ' · importado' : ' · estimado'}` : `Cierra el ${c.closingDay} · vence el ${c.dueDay}`}
              right={next ? <Text style={{ fontWeight: '600' }}>{total}</Text> : undefined}
              onPress={() => router.push(`/tarjeta/${c.id}`)} />
          );
        })}
      </Section>

      <Section
        title={cards.length ? 'Otras compras en cuotas' : 'Compras en cuotas'} addLabel="+ Agregar" onAdd={() => router.push('/cuota/nuevo')} empty={loose.length === 0}
        help={cards.length ? 'Cuotas fuera de una tarjeta (por ejemplo, con un comercio o una financiera). Las de tarjeta se cargan dentro de cada tarjeta.' : 'Compras en cuotas: se proyectan solo las cuotas que faltan pagar.'}
      >
        {loose.map((c) => {
          const remaining = c.totalInstallments - c.paidInstallments;
          return (
            <ListItem key={c.id} title={c.description} badges={c.isDemo ? <DemoBadge /> : null}
              subtitle={`${remaining > 0 ? `Faltan ${remaining} de ${c.totalInstallments} · última en ${formatPeriodShort(addMonths(c.nextPeriod, remaining - 1))}` : 'Terminada'}${c.card ? ` · ${c.card}` : ''}`}
              right={amount(c.installmentCents, c.currency)} onPress={() => router.push(`/cuota/${c.id}`)} />
          );
        })}
      </Section>

      <Section
        title="Deudas y préstamos" addLabel="+ Agregar" onAdd={() => router.push('/deuda/nuevo')} empty={data.debts.length === 0}
        help="Préstamos bancarios u otras deudas que pagás en cuotas."
      >
        {data.debts.map((d) => (
          <ListItem key={d.id} title={d.name} badges={d.isDemo ? <DemoBadge /> : null}
            subtitle={`${d.remainingInstallments} cuota(s) pendiente(s) desde ${formatPeriodShort(d.nextPeriod)}`}
            right={amount(d.installmentCents, d.currency)} onPress={() => router.push(`/deuda/${d.id}`)} />
        ))}
      </Section>

      <Section
        title="Gastos variables estimados" addLabel="+ Agregar" onAdd={() => router.push('/variable/nuevo')} empty={data.variableExpenses.length === 0}
        help="Lo que todavía no sabés con exactitud: supermercado, salidas, compras sueltas. Podés cambiar el importe de cada mes."
      >
        {data.variableExpenses.map((v) => (
          <ListItem key={v.id} title={v.name} badges={v.isDemo ? <DemoBadge /> : null}
            subtitle={`Estimación mensual${Object.keys(v.overrides).length ? ` · ${Object.keys(v.overrides).length} mes(es) ajustado(s)` : ''}`}
            right={amount(v.defaultCents, v.currency)} onPress={() => router.push(`/variable/${v.id}`)} />
        ))}
      </Section>
    </Screen>
  );
}
