import { Stack, useLocalSearchParams } from 'expo-router';
import React, { useState } from 'react';
import { newId } from '../../domain/factory';
import { centsToInput } from '../../domain/money';
import type { CardSubscription, Currency, Period } from '../../domain/types';
import { useStore } from '../../state/store';
import { MoneyField, Banner, Button, Card, Chips, Field, Muted, PeriodPicker, Screen, Title } from '../../ui/components';
import { colors } from '../../ui/theme';
import { Errors, FormActions, hasErrors, isNew, requireCents, requireInt, requireText, goBack } from '../../ui/form';
import { CURRENCY_OPTIONS } from '../../ui/labels';
import { CardPicker } from '../../ui/CardPicker';
import { ExpenseRuleEditor, useExpenseRule } from '../../ui/ExpenseRuleEditor';
import { formatPeriodLong } from '../../domain/period';

export default function SubscriptionForm() {
  const { id, cardId: paramCard } = useLocalSearchParams<{ id: string; cardId?: string }>();
  const { data, startPeriod, upsert, remove } = useStore();
  const cards = data.cards ?? [];
  const existing = isNew(id) ? undefined : (data.cardSubscriptions ?? []).find((x) => x.id === id);

  const [cardId, setCardId] = useState(existing?.cardId ?? paramCard ?? cards[0]?.id ?? '');
  const [name, setName] = useState(existing?.name ?? '');
  const [currency, setCurrency] = useState<Currency>(existing?.currency ?? 'ARS');
  const [amount, setAmount] = useState(existing ? centsToInput(existing.amountCents) : '');
  const [frequency, setFrequency] = useState<CardSubscription['frequency']>(existing?.frequency ?? 'monthly');
  const [chargeDay, setChargeDay] = useState(existing ? String(existing.chargeDay) : '');
  const [start, setStart] = useState<Period>(existing?.startPeriod ?? startPeriod);
  const [end, setEnd] = useState<Period | undefined>(existing?.endPeriod);
  const ruleState = useExpenseRule(existing?.update, startPeriod);
  const [errors, setErrors] = useState<Errors>({});

  if (!isNew(id) && !existing) return <Screen><Banner tone="warning">Esta suscripción ya no existe.</Banner></Screen>;
  if (cards.length === 0) return <Screen><Banner tone="info">Primero agregá una tarjeta en Gastos.</Banner></Screen>;

  const save = () => {
    const e: Errors = {};
    const item: CardSubscription = {
      id: existing?.id ?? newId('sub'),
      cardId,
      name: requireText(name, e, 'name'),
      currency,
      amountCents: requireCents(amount, e, 'amount'),
      frequency,
      chargeDay: requireInt(chargeDay, e, 'chargeDay', 1, 31),
      startPeriod: start,
      endPeriod: end,
      update: currency === 'ARS' ? ruleState.build(e) : undefined,
      isDemo: existing?.isDemo,
    };
    if (!cards.some((c) => c.id === cardId)) e.card = 'Elegí la tarjeta.';
    if (end && end < start) e.end = 'Tiene que ser después del primer cobro.';
    setErrors(e);
    if (hasErrors(e)) return;
    upsert('cardSubscriptions', item);
    goBack();
  };

  return (
    <Screen footer={<FormActions errors={errors} onSave={save} onDelete={existing ? () => remove('cardSubscriptions', existing.id) : undefined} />}>
      <Stack.Screen options={{ title: existing ? 'Editar suscripción' : 'Nueva suscripción' }} />
      <Card>
        <CardPicker cards={cards} value={cardId} onChange={setCardId} error={errors.card} />
        <Field label="Nombre" value={name} onChangeText={setName} placeholder="Ej: Streaming, música, nube" error={errors.name} />
        <Chips label="Moneda" value={currency} onChange={setCurrency} options={CURRENCY_OPTIONS} />
        <MoneyField label={`Importe (${currency})`} value={amount} onChangeText={setAmount} error={errors.amount}
          hint={currency === 'USD' ? 'En dólares: se paga según cómo pagás los dólares de esta tarjeta.' : undefined} />
        <Chips label="Se cobra" value={frequency} onChange={setFrequency} options={[{ value: 'monthly', label: 'Todos los meses' }, { value: 'annual', label: 'Una vez al año' }]} />
        <Field label="Día del cobro" value={chargeDay} onChangeText={setChargeDay} keyboardType="number-pad" placeholder="Ej: 3" error={errors.chargeDay} />
        <PeriodPicker label={frequency === 'annual' ? 'Mes del próximo cobro' : 'Desde'} value={start} onChange={setStart} />
        {end ? (
          <PeriodPicker label="Hasta (último cobro)" value={end} onChange={setEnd} onClear={() => setEnd(undefined)} />
        ) : (
          <Button small variant="ghost" title="Agregar fecha de fin (opcional)" onPress={() => setEnd(start)} />
        )}
        {errors.end ? <Muted style={{ color: colors.negative }}>{errors.end}</Muted> : null}
      </Card>
      {currency === 'ARS' ? (
        <Card>
          <Title>¿Cómo evoluciona el precio?</Title>
          <Muted style={{ marginBottom: 8 }}>El importe cargado es el del primer cobro ({formatPeriodLong(start)}). Desde ahí se proyecta con esta regla.</Muted>
          <ExpenseRuleEditor state={ruleState} errors={errors} settings={data.settings}
            percentHint="Ej.: un servicio que sube 15% cada 3 meses." />
        </Card>
      ) : null}
    </Screen>
  );
}
