import { Stack, useLocalSearchParams } from 'expo-router';
import React, { useState } from 'react';
import { chargePaymentPeriod } from '../../domain/cards';
import { newId } from '../../domain/factory';
import { centsToInput } from '../../domain/money';
import { formatPeriodLong, makePeriod } from '../../domain/period';
import type { CardCharge, Currency, Period } from '../../domain/types';
import { useStore } from '../../state/store';
import { MoneyField, Banner, Card, Chips, Field, Muted, PeriodPicker, Screen } from '../../ui/components';
import { Errors, FormActions, hasErrors, isNew, requireCents, requireInt, requireText, goBack } from '../../ui/form';
import { CURRENCY_OPTIONS } from '../../ui/labels';
import { CardPicker } from '../../ui/CardPicker';

export default function ChargeForm() {
  const { id, cardId: paramCard } = useLocalSearchParams<{ id: string; cardId?: string }>();
  const { data, upsert, remove } = useStore();
  const cards = data.cards ?? [];
  const existing = isNew(id) ? undefined : (data.cardCharges ?? []).find((x) => x.id === id);
  const today = new Date();

  const [cardId, setCardId] = useState(existing?.cardId ?? paramCard ?? cards[0]?.id ?? '');
  const [description, setDescription] = useState(existing?.description ?? '');
  const [currency, setCurrency] = useState<Currency>(existing?.currency ?? 'ARS');
  const [amount, setAmount] = useState(existing ? centsToInput(existing.amountCents) : '');
  const [month, setMonth] = useState<Period>(existing ? existing.date.slice(0, 7) : makePeriod(today.getFullYear(), today.getMonth() + 1));
  const [day, setDay] = useState(existing ? String(Number(existing.date.slice(8))) : String(today.getDate()));
  const [errors, setErrors] = useState<Errors>({});

  if (!isNew(id) && !existing) return <Screen><Banner tone="warning">Este consumo ya no existe.</Banner></Screen>;
  if (cards.length === 0) return <Screen><Banner tone="info">Primero agregá una tarjeta en Gastos.</Banner></Screen>;

  const card = cards.find((c) => c.id === cardId);
  const dayN = Number(day);
  const validDay = Number.isInteger(dayN) && dayN >= 1 && dayN <= 31;
  const date = validDay ? `${month}-${String(dayN).padStart(2, '0')}` : null;

  const save = () => {
    const e: Errors = {};
    const d = requireInt(day, e, 'day', 1, 31);
    const item: CardCharge = {
      id: existing?.id ?? newId('chg'),
      cardId,
      description: requireText(description, e, 'description'),
      currency,
      amountCents: requireCents(amount, e, 'amount'),
      date: `${month}-${String(d).padStart(2, '0')}`,
      isDemo: existing?.isDemo,
    };
    if (!card) e.card = 'Elegí la tarjeta.';
    setErrors(e);
    if (hasErrors(e)) return;
    upsert('cardCharges', item);
    goBack();
  };

  return (
    <Screen footer={<FormActions errors={errors} onSave={save} onDelete={existing ? () => remove('cardCharges', existing.id) : undefined} />}>
      <Stack.Screen options={{ title: existing ? 'Editar consumo' : 'Consumo en un pago' }} />
      <Card>
        <CardPicker cards={cards} value={cardId} onChange={setCardId} error={errors.card} />
        <Field label="Descripción" value={description} onChangeText={setDescription} placeholder="Ej: Cena, zapatillas" error={errors.description} />
        <Chips label="Moneda" value={currency} onChange={setCurrency} options={CURRENCY_OPTIONS} />
        <MoneyField label={`Importe (${currency})`} value={amount} onChangeText={setAmount} error={errors.amount} />
        <PeriodPicker label="Mes del consumo" value={month} onChange={setMonth} />
        <Field label="Día" value={day} onChangeText={setDay} keyboardType="number-pad" error={errors.day} />
        {card && date ? (
          <Muted>Entra en el resumen que vence en {formatPeriodLong(chargePaymentPeriod(card, { id: '', cardId, description: '', amountCents: 0, currency, date }))}.</Muted>
        ) : null}
      </Card>
    </Screen>
  );
}
