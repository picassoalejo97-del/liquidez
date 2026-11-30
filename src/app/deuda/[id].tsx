import { Stack, useLocalSearchParams } from 'expo-router';
import React, { useState } from 'react';
import { Switch } from 'react-native';
import { Text } from '../../ui/Text';
import { newId } from '../../domain/factory';
import { centsToInput } from '../../domain/money';
import { addMonths, formatPeriodLong } from '../../domain/period';
import type { Currency, Debt, FxChoice } from '../../domain/types';
import { FxChoicePicker } from '../../ui/FxChoicePicker';
import { useStore } from '../../state/store';
import { MoneyField, Banner, Card, Chips, Field, Muted, PeriodPicker, Row, Screen } from '../../ui/components';
import { Errors, FormActions, hasErrors, isNew, optionalInt, requireCents, requireInt, requireText, goBack } from '../../ui/form';
import { CURRENCY_OPTIONS } from '../../ui/labels';
import { colors, spacing } from '../../ui/theme';

export default function DebtForm() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { data, startPeriod, upsert, remove } = useStore();
  const existing = isNew(id) ? undefined : data.debts.find((x) => x.id === id);

  const [name, setName] = useState(existing?.name ?? '');
  const [currency, setCurrency] = useState<Currency>(existing?.currency ?? 'ARS');
  const [fx, setFx] = useState<FxChoice>(existing?.fx ?? data.settings.displayFx);
  const [amount, setAmount] = useState(existing ? centsToInput(existing.installmentCents) : '');
  const [remaining, setRemaining] = useState(existing ? String(existing.remainingInstallments) : '');
  const [next, setNext] = useState(existing?.nextPeriod ?? startPeriod);
  const [end, setEnd] = useState(existing?.endPeriod);
  const [dueDay, setDueDay] = useState(existing?.dueDay ? String(existing.dueDay) : '');
  const [errors, setErrors] = useState<Errors>({});

  if (!isNew(id) && !existing) return <Screen><Banner tone="warning">Esta deuda ya no existe.</Banner></Screen>;
  const n = Number(remaining);

  const save = () => {
    const e: Errors = {};
    const item: Debt = {
      id: existing?.id ?? newId('debt'),
      name: requireText(name, e, 'name'),
      currency,
      fx: currency === 'USD' ? fx : undefined,
      installmentCents: requireCents(amount, e, 'amount'),
      remainingInstallments: requireInt(remaining, e, 'remaining', 1, 600),
      nextPeriod: next,
      endPeriod: end,
      dueDay: optionalInt(dueDay, e, 'dueDay', 1, 31),
      isDemo: existing?.isDemo,
    };
    if (end && end < next) e.end = 'La finalización no puede ser anterior al próximo vencimiento.';
    setErrors(e);
    if (hasErrors(e)) return;
    upsert('debts', item);
    goBack();
  };

  return (
    <Screen footer={<FormActions errors={errors} onSave={save} onDelete={existing ? () => remove('debts', existing.id) : undefined} />}>
      <Stack.Screen options={{ title: existing ? 'Editar deuda' : 'Nueva deuda o préstamo' }} />
      <Card>
        <Field label="Entidad o descripción" value={name} onChangeText={setName} placeholder="Ej: Préstamo personal banco X" error={errors.name} />
        <Chips label="Moneda" value={currency} onChange={setCurrency} options={CURRENCY_OPTIONS} />
        {currency === 'USD' ? (
          <FxChoicePicker label="¿Con qué dólar se paga?" value={fx} onChange={setFx}
            hint="Se pasa a pesos con la cotización actualizada de este dólar." />
        ) : null}
        <MoneyField label={`Importe de la cuota (${currency})`} value={amount} onChangeText={setAmount} error={errors.amount}
          hint="El importe que te informa el banco. No se calculan intereses ni amortizaciones." />
        <Field label="Cuotas pendientes" value={remaining} onChangeText={setRemaining} keyboardType="number-pad" error={errors.remaining} />
        <PeriodPicker label="Próximo vencimiento" value={next} onChange={setNext} />
        <Field label="Día de vencimiento (opcional)" value={dueDay} onChangeText={setDueDay} keyboardType="number-pad" placeholder="Ej: 15" error={errors.dueDay} />
        {Number.isInteger(n) && n > 0 ? <Muted>Según las cuotas pendientes, termina en {formatPeriodLong(addMonths(next, n - 1))}.</Muted> : null}
        <Row style={{ marginVertical: spacing.sm }}>
          <Text style={{ color: colors.text }}>Conozco la fecha de finalización</Text>
          <Switch value={!!end} onValueChange={(v) => setEnd(v ? addMonths(next, Math.max(0, (Number.isInteger(n) ? n : 1) - 1)) : undefined)} />
        </Row>
        {end ? <PeriodPicker label="Mes de finalización" value={end} onChange={setEnd} hint={errors.end ?? 'No se proyectan cuotas después de este mes.'} /> : null}
      </Card>
    </Screen>
  );
}
