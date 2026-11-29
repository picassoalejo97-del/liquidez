import { router } from 'expo-router';
import React from 'react';
import { Text, View } from 'react-native';
import { formatMoney } from '../../domain/money';
import { addMonths, formatPeriodShort } from '../../domain/period';
import { useStore } from '../../state/store';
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
  const { data } = useStore();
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
        title="Cuotas de tarjeta" addLabel="+ Agregar" onAdd={() => router.push('/cuota/nuevo')} empty={data.installments.length === 0}
        help="Compras en cuotas: se proyectan solo las cuotas que faltan pagar. Podés cargarlas a mano o importarlas desde el resumen de la tarjeta."
        footer={<View style={{ marginTop: 12 }}><Button small variant="secondary" title="Importar desde resumen (PDF)" onPress={() => router.push('/importar-resumen')} /></View>}
      >
        {data.installments.map((c) => {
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
        help="Lo que todavía no sabés con exactitud: consumos de tarjeta, compras, supermercado. Podés cambiar el importe de cada mes."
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
