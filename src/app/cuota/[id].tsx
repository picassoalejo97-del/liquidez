import { Stack, useLocalSearchParams } from 'expo-router';
import React, { useState } from 'react';
import { CARD_FX_DEFAULT } from '../../domain/assumptions';
import { newId } from '../../domain/factory';
import { centsToInput, formatMoney, parseCents } from '../../domain/money';
import { addMonths, formatPeriodLong } from '../../domain/period';
import type { CardInstallment, Currency, FxChoice } from '../../domain/types';
import { FxChoicePicker } from '../../ui/FxChoicePicker';
import { CardPicker } from '../../ui/CardPicker';
import { useStore } from '../../state/store';
import { MoneyField, Banner, Card, Chips, Field, Muted, PeriodPicker, Screen } from '../../ui/components';
import { Errors, FormActions, hasErrors, isNew, optionalInt, requireCents, requireInt, requireText, goBack } from '../../ui/form';
import { CURRENCY_OPTIONS } from '../../ui/labels';

export default function InstallmentForm() {
  const { id, cardId: paramCard } = useLocalSearchParams<{ id: string; cardId?: string }>();
  const { data, startPeriod, upsert, remove } = useStore();
  const existing = isNew(id) ? undefined : data.installments.find((x) => x.id === id);

  const [description, setDescription] = useState(existing?.description ?? '');
  const [currency, setCurrency] = useState<Currency>(existing?.currency ?? 'ARS');
  const [fx, setFx] = useState<FxChoice>(existing?.fx ?? CARD_FX_DEFAULT);
  const [amount, setAmount] = useState(existing ? centsToInput(existing.installmentCents) : '');
  const [total, setTotal] = useState(existing ? String(existing.totalInstallments) : '');
  const [paid, setPaid] = useState(existing ? String(existing.paidInstallments) : '0');
  const [next, setNext] = useState(existing?.nextPeriod ?? startPeriod);
  const cards = data.cards ?? [];
  const [cardId, setCardId] = useState(existing ? existing.cardId ?? '' : paramCard ?? '');
  const [card, setCard] = useState(existing?.card ?? '');
  const [dueDay, setDueDay] = useState(existing?.dueDay ? String(existing.dueDay) : '');
  const [errors, setErrors] = useState<Errors>({});

  if (!isNew(id) && !existing) return <Screen><Banner tone="warning">Esta compra ya no existe.</Banner></Screen>;

  const totalN = Number(total);
  const paidN = Number(paid);
  const remaining = Number.isInteger(totalN) && Number.isInteger(paidN) ? totalN - paidN : NaN;
  const cents = parseCents(amount);

  const save = () => {
    const e: Errors = {};
    const item: CardInstallment = {
      id: existing?.id ?? newId('ins'),
      description: requireText(description, e, 'description'),
      currency,
      fx: currency === 'USD' ? fx : undefined,
      installmentCents: requireCents(amount, e, 'amount'),
      totalInstallments: requireInt(total, e, 'total', 1, 120),
      paidInstallments: requireInt(paid, e, 'paid', 0, 120),
      nextPeriod: next,
      cardId: cardId || undefined,
      origin: existing?.origin,
      card: cardId ? undefined : card.trim() || undefined,
      dueDay: cardId ? undefined : optionalInt(dueDay, e, 'dueDay', 1, 31),
      isDemo: existing?.isDemo,
    };
    if (!e.paid && !e.total && item.paidInstallments > item.totalInstallments) e.paid = 'No puede haber más cuotas pagadas que el total.';
    setErrors(e);
    if (hasErrors(e)) return;
    upsert('installments', item);
    goBack();
  };

  return (
    <Screen footer={<FormActions errors={errors} onSave={save} onDelete={existing ? () => remove('installments', existing.id) : undefined} />}>
      <Stack.Screen options={{ title: existing ? 'Editar compra en cuotas' : 'Nueva compra en cuotas' }} />
      <Card>
        <Field label="Descripción" value={description} onChangeText={setDescription} placeholder="Ej: Heladera" error={errors.description} />
        <Chips label="Moneda" value={currency} onChange={setCurrency} options={CURRENCY_OPTIONS} />
        {cards.length ? (
          <CardPicker label="¿Con qué tarjeta?" cards={cards} value={cardId} onChange={setCardId} noneLabel="Ninguna (otra entidad)" />
        ) : null}
        {currency === 'USD' && !cardId ? (
          <FxChoicePicker label="¿Con qué dólar se paga?" value={fx} onChange={setFx}
            hint="Se pasa a pesos con la cotización actualizada de este dólar." />
        ) : null}
        <MoneyField label={`Importe de cada cuota (${currency})`} value={amount} onChangeText={setAmount} error={errors.amount} />
        <Field label="Cantidad total de cuotas" value={total} onChangeText={setTotal} keyboardType="number-pad" placeholder="Ej: 12" error={errors.total} />
        <Field label="Cuotas ya pagadas" value={paid} onChangeText={setPaid} keyboardType="number-pad" error={errors.paid} />
        <PeriodPicker label={cardId ? 'Resumen en que se paga la próxima cuota (mes de vencimiento)' : 'Mes de la próxima cuota'} value={next} onChange={setNext} />
        {cardId ? (
          <Muted style={{ fontSize: 12, marginBottom: 8 }}>Se suma al resumen de la tarjeta. Los dólares se pagan como dice la tarjeta.</Muted>
        ) : (
          <>
            <Field label="Entidad (opcional)" value={card} onChangeText={setCard} placeholder="Ej: comercio, financiera" />
            <Field label="Día de vencimiento (opcional)" value={dueDay} onChangeText={setDueDay} keyboardType="number-pad" placeholder="Ej: 10" error={errors.dueDay}
              hint="Para ordenar tus próximos pagos y saber si vence antes de tu cobro." />
          </>
        )}
        {remaining > 0 && cents ? (
          <Muted>
            Faltan {remaining} cuota(s): {formatMoney(cents * remaining, currency)} en total. La última se paga en {formatPeriodLong(addMonths(next, remaining - 1))}.
          </Muted>
        ) : null}
      </Card>
    </Screen>
  );
}
