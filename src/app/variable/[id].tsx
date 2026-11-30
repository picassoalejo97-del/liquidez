import { Stack, useLocalSearchParams } from 'expo-router';
import React, { useState } from 'react';
import { newId } from '../../domain/factory';
import { centsToInput } from '../../domain/money';
import type { Currency, VariableExpense, FxChoice } from '../../domain/types';
import { FxChoicePicker } from '../../ui/FxChoicePicker';
import { useStore } from '../../state/store';
import { MoneyField, Banner, Card, Chips, Field, Muted, Screen } from '../../ui/components';
import { Errors, FormActions, hasErrors, isNew, requireCents, requireText, goBack } from '../../ui/form';
import { CURRENCY_OPTIONS } from '../../ui/labels';
import { MonthlyAdjustments } from '../../ui/MonthlyAdjustments';

export default function VariableExpenseForm() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { data, upsert, remove } = useStore();
  const existing = isNew(id) ? undefined : data.variableExpenses.find((x) => x.id === id);

  const [name, setName] = useState(existing?.name ?? '');
  const [currency, setCurrency] = useState<Currency>(existing?.currency ?? 'ARS');
  const [fx, setFx] = useState<FxChoice>(existing?.fx ?? data.settings.displayFx);
  const [amount, setAmount] = useState(existing ? centsToInput(existing.defaultCents) : '');
  const [errors, setErrors] = useState<Errors>({});

  if (!isNew(id) && !existing) return <Screen><Banner tone="warning">Este gasto ya no existe.</Banner></Screen>;

  const save = () => {
    const e: Errors = {};
    const item: VariableExpense = {
      id: existing?.id ?? newId('var'),
      name: requireText(name, e, 'name'),
      currency,
      fx: currency === 'USD' ? fx : undefined,
      defaultCents: requireCents(amount, e, 'amount', { allowZero: true }),
      overrides: existing?.overrides ?? {},
      startPeriod: existing?.startPeriod,
      endPeriod: existing?.endPeriod,
      isDemo: existing?.isDemo,
    };
    setErrors(e);
    if (hasErrors(e)) return;
    upsert('variableExpenses', item);
    goBack();
  };

  return (
    <Screen footer={<FormActions errors={errors} onSave={save} onDelete={existing ? () => remove('variableExpenses', existing.id) : undefined} />}>
      <Stack.Screen options={{ title: existing ? 'Editar gasto variable' : 'Nuevo gasto variable' }} />
      <Card>
        <Field label="Nombre" value={name} onChangeText={setName} placeholder="Ej: Consumos de tarjeta, supermercado" error={errors.name} />
        <Chips label="Moneda" value={currency} onChange={setCurrency} options={CURRENCY_OPTIONS} />
        {currency === 'USD' ? (
          <FxChoicePicker label="¿Con qué dólar se paga?" value={fx} onChange={setFx}
            hint="Se pasa a pesos con la cotización actualizada de este dólar." />
        ) : null}
        <MoneyField label={`Estimación mensual (${currency})`} value={amount} onChangeText={setAmount} error={errors.amount}
          hint="Se usa para todos los meses, salvo los que cambies abajo. Siempre se muestra como estimado." />
      </Card>
      {existing ? (
        <Card>
          <MonthlyAdjustments
            title="Estimación por mes"
            itemId={existing.id}
            currency={existing.currency}
            overrides={existing.overrides}
            onSave={(next) => upsert('variableExpenses', { ...existing, overrides: next.overrides })}
          />
        </Card>
      ) : (
        <Muted>Después de guardar vas a poder cargar un importe distinto para cada mes.</Muted>
      )}
    </Screen>
  );
}
