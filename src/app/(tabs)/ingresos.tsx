import { router } from 'expo-router';
import React from 'react';
import { View } from 'react-native';
import { Text } from '../../ui/Text';
import { formatMoney } from '../../domain/money';
import { fxChoiceLabel } from '../../domain/assumptions';
import { formatPeriodShort } from '../../domain/period';
import { useStore } from '../../state/store';
import { Banner, Button, Card, DemoBadge, EmptyState, ListItem, Muted, Screen, StatusBadge, Title } from '../../ui/components';
import { incomeRuleLabel } from '../../ui/labels';
import { spacing, fonts, colors } from '../../ui/theme';

export default function Ingresos() {
  const { data, projection } = useStore();
  const m0 = projection.months.find((m) => m.period === projection.todayPeriod);
  const unanswered = data.incomes.find((i) => i.frequency === 'monthly' && i.kind === 'fixed' && i.aguinaldo === undefined);
  return (
    <Screen>
      <Button title="+ Agregar ingreso" onPress={() => router.push('/ingreso/nuevo')} />
      {unanswered ? (
        <Banner tone="info" action={<Button small variant="secondary" title="Indicar" onPress={() => router.push(`/ingreso/${unanswered.id}`)} />}>
          ¿Cobrás aguinaldo con «{unanswered.name}»? Indicalo para sumarlo en junio y diciembre.
        </Banner>
      ) : null}
      {data.incomes.length === 0 ? (
        <EmptyState icon="briefcase" title="Todavía no cargaste ingresos" text="Por ejemplo: tu sueldo, un trabajo freelance en dólares o un ingreso extra." />
      ) : (
        <Card>
          <Title>Tus ingresos</Title>
          {data.incomes.map((i) => {
            const ag = i.update.type === 'agreement' ? data.agreements.find((a) => a.id === (i.update as { agreementId: string }).agreementId) : undefined;
            const fxName = fxChoiceLabel(i.fx ?? data.settings.displayFx);
            const line = m0?.lines.find((l) => l.itemId === i.id && l.itemType === 'income');
            return (
              <ListItem
                icon={i.currency === 'USD' ? 'dollar-sign' : 'briefcase'} tone="green"
                key={i.id}
                title={i.name}
                badges={<>{i.kind === 'variable' ? <StatusBadge status="estimated" /> : null}{i.isDemo ? <DemoBadge /> : null}</>}
                subtitle={`${i.frequency === 'once' ? `Único · ${formatPeriodShort(i.startPeriod)}` : 'Mensual'} · ${incomeRuleLabel(i, ag?.name, fxName)}${i.aguinaldo ? ' · con aguinaldo' : ''}${i.frequency === 'monthly' && i.aguinaldo === undefined ? ' · ¿cobrás aguinaldo? Tocá para indicarlo' : ''}`}
                onPress={() => router.push(`/ingreso/${i.id}`)}
                right={
                  <View style={{ alignItems: 'flex-end' }}>
                    <Text style={{ fontFamily: fonts.display, fontWeight: '600', fontSize: 16, color: colors.text }}>{formatMoney(i.amountCents, i.currency, { decimals: false })}</Text>
                    {line && i.currency === 'USD' ? <Muted style={{ fontSize: 12 }}>≈ {formatMoney(line.amounts.ARS, 'ARS', { decimals: false })} este mes</Muted> : null}
                  </View>
                }
              />
            );
          })}
        </Card>
      )}
      <Muted style={{ paddingHorizontal: spacing.xs }}>Los importes se guardan en su moneda original. La conversión a pesos usa la cotización elegida para cada ingreso.</Muted>
    </Screen>
  );
}
