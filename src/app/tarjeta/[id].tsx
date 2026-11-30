import { router, Stack, useLocalSearchParams } from 'expo-router';
import React, { useState } from 'react';
import { View } from 'react-native';
import { Text } from '../../ui/Text';
import { CARD_FX_DEFAULT } from '../../domain/assumptions';
import { chargePaymentPeriod, upcomingBills, type CardBill } from '../../domain/cards';
import { newId } from '../../domain/factory';
import { formatMoney } from '../../domain/money';
import { addMonths, comparePeriods, formatPeriodLong, formatPeriodShort } from '../../domain/period';
import type { CreditCard, Currency, FxChoice } from '../../domain/types';
import { useStore } from '../../state/store';
import { Banner, Button, Card, Chips, DemoBadge, Divider, Field, ListItem, Muted, Row, Screen, Title } from '../../ui/components';
import { Errors, FormActions, hasErrors, isNew, requireInt, requireText } from '../../ui/form';
import { FxChoicePicker } from '../../ui/FxChoicePicker';
import { expenseRuleLabel } from '../../ui/labels';
import { colors, spacing } from '../../ui/theme';

const amount = (cents: number, cur: Currency) => <Text style={{ fontWeight: '600', color: colors.text }}>{formatMoney(cents, cur)}</Text>;

function totalsText(b: CardBill): string {
  return (['ARS', 'USD'] as Currency[]).filter((c) => b.totals[c] !== 0).map((c) => formatMoney(b.totals[c], c)).join(' + ');
}

export default function CardScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { data, startPeriod, upsert, removeCard, undoStatement } = useStore();
  const existing = isNew(id) ? undefined : (data.cards ?? []).find((c) => c.id === id);

  const [name, setName] = useState(existing?.name ?? '');
  const [closingDay, setClosingDay] = useState(existing ? String(existing.closingDay) : '');
  const [dueDay, setDueDay] = useState(existing ? String(existing.dueDay) : '');
  const [usdPayment, setUsdPayment] = useState<CreditCard['usdPayment']>(existing?.usdPayment ?? 'pesos');
  const [usdFx, setUsdFx] = useState<FxChoice>(existing?.usdFx ?? CARD_FX_DEFAULT);
  const [errors, setErrors] = useState<Errors>({});
  const [editing, setEditing] = useState(!existing);
  const [undoing, setUndoing] = useState<string | null>(null);

  if (!isNew(id) && !existing) return <Screen><Banner tone="warning">Esta tarjeta ya no existe.</Banner></Screen>;

  const save = () => {
    const e: Errors = {};
    const card: CreditCard = {
      id: existing?.id ?? newId('card'),
      name: requireText(name, e, 'name'),
      closingDay: requireInt(closingDay, e, 'closingDay', 1, 31),
      dueDay: requireInt(dueDay, e, 'dueDay', 1, 31),
      usdPayment,
      usdFx: usdPayment === 'pesos' ? usdFx : undefined,
      isDemo: existing?.isDemo,
    };
    setErrors(e);
    if (hasErrors(e)) return;
    upsert('cards', card);
    if (existing) setEditing(false);
    else router.replace(`/tarjeta/${card.id}`);
  };

  const form = (
    <Card>
      <Title>{existing ? 'Datos de la tarjeta' : 'Nueva tarjeta'}</Title>
      <Field label="Nombre" value={name} onChangeText={setName} placeholder="Ej: Visa Banco X" error={errors.name} />
      <Row style={{ alignItems: 'flex-start' }}>
        <View style={{ flex: 1 }}>
          <Field label="Día de cierre" value={closingDay} onChangeText={setClosingDay} keyboardType="number-pad" placeholder="Ej: 25" error={errors.closingDay} />
        </View>
        <View style={{ flex: 1 }}>
          <Field label="Día de vencimiento" value={dueDay} onChangeText={setDueDay} keyboardType="number-pad" placeholder="Ej: 5" error={errors.dueDay} />
        </View>
      </Row>
      <Muted style={{ fontSize: 12, marginBottom: spacing.sm }}>
        Los consumos hasta el cierre entran en ese resumen; se paga al vencimiento. Si cambian mes a mes, poné los habituales: al importar cada resumen se toma su vencimiento real.
      </Muted>
      <Chips label="La parte en dólares del resumen la pagás…" value={usdPayment} onChange={setUsdPayment}
        options={[{ value: 'pesos', label: 'En pesos' }, { value: 'dolares', label: 'Con dólares' }]} />
      {usdPayment === 'pesos' ? (
        <FxChoicePicker label="Se pasa a pesos con" value={usdFx} onChange={setUsdFx}
          hint="Por defecto, dólar tarjeta venta (con impuestos). Si pagás con dólares MEP, elegí MEP." />
      ) : null}
      {existing ? (
        <View style={{ gap: spacing.sm }}>
          <Button title="Guardar" onPress={save} />
          <Button variant="ghost" title="Cancelar" onPress={() => setEditing(false)} />
        </View>
      ) : <FormActions errors={errors} onSave={save} />}
    </Card>
  );

  if (!existing) {
    return (
      <Screen>
        <Stack.Screen options={{ title: 'Nueva tarjeta' }} />
        {form}
      </Screen>
    );
  }

  const cardId = existing.id;
  const bills = upcomingBills(data, existing, startPeriod, 3);
  const installments = data.installments.filter((i) => i.cardId === cardId);
  const subs = (data.cardSubscriptions ?? []).filter((s) => s.cardId === cardId);
  const charges = (data.cardCharges ?? [])
    .filter((c) => c.cardId === cardId && comparePeriods(chargePaymentPeriod(existing, c), startPeriod) >= 0)
    .sort((a, b) => b.date.localeCompare(a.date));
  const statements = (data.cardStatements ?? []).filter((s) => s.cardId === cardId).sort((a, b) => b.period.localeCompare(a.period));

  return (
    <Screen>
      <Stack.Screen options={{ title: existing.name }} />
      {existing.needsReview ? (
        <Banner tone="warning" action={<Button small variant="secondary" title="Revisar" onPress={() => setEditing(true)} />}>
          Creamos esta tarjeta con las cuotas que ya tenías. Revisá el día de cierre y de vencimiento.
        </Banner>
      ) : null}

      {editing ? form : (
        <Card>
          <Title right={<Button small variant="ghost" title="Editar" onPress={() => setEditing(true)} />}>{existing.name}</Title>
          <Muted>
            Cierra el {existing.closingDay} · vence el {existing.dueDay} · dólares {existing.usdPayment === 'pesos' ? 'pagados en pesos' : 'pagados con dólares'}
          </Muted>
        </Card>
      )}

      <Card>
        <Title>Próximos resúmenes</Title>
        {bills.length === 0 ? <Muted>No hay nada cargado para pagar con esta tarjeta.</Muted> : bills.map((b, i) => (
          <View key={b.period}>
            {i > 0 ? <Divider /> : null}
            <Row>
              <Text style={{ flex: 1, fontWeight: '600', color: colors.text }}>Vence en {formatPeriodLong(b.period)}</Text>
              <Text style={{ fontWeight: '700', color: colors.text }}>{totalsText(b)}</Text>
            </Row>
            {b.statement ? (
              <Muted style={{ fontSize: 12 }}>Resumen importado: es el total real a pagar.</Muted>
            ) : (
              <>
                <Muted style={{ fontSize: 12 }}>Estimado con lo cargado. Al cerrar el resumen, importalo para reemplazarlo por el real.</Muted>
                {b.parts.map((p) => (
                  <Row key={`${p.kind}-${p.id}`}>
                    <Text style={{ flex: 1, color: colors.muted, fontSize: 13 }}>{p.name} · {p.detail}</Text>
                    <Text style={{ color: colors.muted, fontSize: 13 }}>{formatMoney(p.amountCents, p.currency)}</Text>
                  </Row>
                ))}
              </>
            )}
          </View>
        ))}
        <View style={{ marginTop: spacing.md }}>
          <Button title="Importar resumen (PDF o Excel)" onPress={() => router.push(`/importar-resumen?cardId=${cardId}`)} />
        </View>
      </Card>

      <Card>
        <Title right={<Button small variant="secondary" title="+ Agregar" onPress={() => router.push(`/cuota/nuevo?cardId=${cardId}`)} />}>Compras en cuotas</Title>
        {installments.length === 0 ? <Muted>Cargá las compras en cuotas o importá el resumen: desde ahí se toman los nombres y cada resumen nuevo solo avanza la cuota.</Muted> : installments.map((c) => {
          const remaining = c.totalInstallments - c.paidInstallments;
          return (
            <ListItem key={c.id} title={c.description} badges={c.isDemo ? <DemoBadge /> : null}
              subtitle={`Faltan ${remaining} de ${c.totalInstallments} · última en ${formatPeriodShort(addMonths(c.nextPeriod, remaining - 1))}${c.origin === 'statement' ? ' · del resumen' : ''}`}
              right={amount(c.installmentCents, c.currency)} onPress={() => router.push(`/cuota/${c.id}`)} />
          );
        })}
      </Card>

      <Card>
        <Title right={<Button small variant="secondary" title="+ Agregar" onPress={() => router.push(`/suscripcion/nuevo?cardId=${cardId}`)} />}>Suscripciones</Title>
        {subs.length === 0 ? <Muted>Streaming, música, software, gimnasio… lo que se debita todos los meses (o todos los años) de esta tarjeta.</Muted> : subs.map((s) => (
          <ListItem key={s.id} title={s.name} badges={s.isDemo ? <DemoBadge /> : null}
            subtitle={`${s.frequency === 'annual' ? 'Anual' : 'Mensual'} · se cobra el día ${s.chargeDay}${s.endPeriod ? ` · hasta ${formatPeriodShort(s.endPeriod)}` : ''}${s.currency === 'ARS' && s.update && s.update.type !== 'fixed' ? ` · ${expenseRuleLabel(s.update)}` : ''}`}
            right={amount(s.amountCents, s.currency)} onPress={() => router.push(`/suscripcion/${s.id}`)} />
        ))}
      </Card>

      <Card>
        <Title right={<Button small variant="secondary" title="+ Agregar" onPress={() => router.push(`/consumo/nuevo?cardId=${cardId}`)} />}>Consumos en un pago</Title>
        {charges.length === 0 ? <Muted>Compras en un solo pago que todavía no pagaste: entran en el resumen que corresponda según la fecha y el cierre.</Muted> : charges.map((c) => (
          <ListItem key={c.id} title={c.description} badges={c.isDemo ? <DemoBadge /> : null}
            subtitle={`${c.date.split('-').reverse().join('/')} · se paga en ${formatPeriodShort(chargePaymentPeriod(existing, c))}`}
            right={amount(c.amountCents, c.currency)} onPress={() => router.push(`/consumo/${c.id}`)} />
        ))}
      </Card>

      {statements.length ? (
        <Card>
          <Title>Resúmenes importados</Title>
          {statements.map((s, i) => (
            <View key={s.id}>
              {i > 0 ? <Divider /> : null}
              <Row>
                <View style={{ flex: 1 }}>
                  <Text style={{ fontWeight: '600', color: colors.text }}>Vence en {formatPeriodLong(s.period)}</Text>
                  <Muted style={{ fontSize: 12 }}>
                    {[s.totalArsCents ? formatMoney(s.totalArsCents, 'ARS') : '', s.totalUsdCents ? formatMoney(s.totalUsdCents, 'USD') : ''].filter(Boolean).join(' + ') || 'Sin saldo'}
                    {s.fileName ? ` · ${s.fileName}` : ''}
                  </Muted>
                </View>
                {undoing === s.id ? null : <Button small variant="ghost" title="Deshacer" onPress={() => setUndoing(s.id)} />}
              </Row>
              {undoing === s.id ? (
                <View style={{ gap: spacing.xs, marginTop: spacing.xs }}>
                  <Muted style={{ fontSize: 12 }}>Se quita el resumen y las cuotas vuelven a como estaban antes de importarlo.</Muted>
                  <Button small variant="danger" title="Sí, deshacer" onPress={() => { undoStatement(s.id); setUndoing(null); }} />
                  <Button small variant="ghost" title="Cancelar" onPress={() => setUndoing(null)} />
                </View>
              ) : null}
            </View>
          ))}
        </Card>
      ) : null}

      <Muted style={{ fontSize: 12 }}>Al eliminar la tarjeta se borran también sus cuotas, suscripciones, consumos y resúmenes.</Muted>
      <FormActions saveLabel="Listo" onSave={() => router.back()} onDelete={() => removeCard(cardId)} />
    </Screen>
  );
}
