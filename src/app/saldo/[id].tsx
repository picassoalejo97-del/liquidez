import { Stack, useLocalSearchParams } from 'expo-router';
import React, { useState } from 'react';
import { newId } from '../../domain/factory';
import { centsToInput, parseCents } from '../../domain/money';
import type { Balance, BalanceKind, Currency } from '../../domain/types';
import { useStore } from '../../state/store';
import { MoneyField, Banner, Card, Chips, Field, Muted, Screen } from '../../ui/components';
import { Errors, FormActions, hasErrors, isNew, requireText, goBack } from '../../ui/form';
import { BALANCE_KIND_LABEL, CURRENCY_OPTIONS } from '../../ui/labels';

export default function BalanceForm() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { data, upsert, remove } = useStore();
  const existing = isNew(id) ? undefined : data.balances.find((x) => x.id === id);

  const [name, setName] = useState(existing?.name ?? '');
  const [kind, setKind] = useState<BalanceKind>(existing?.kind ?? 'bank');
  const [currency, setCurrency] = useState<Currency>(existing?.currency ?? 'ARS');
  const [amount, setAmount] = useState(existing ? centsToInput(existing.amountCents) : '');
  const [errors, setErrors] = useState<Errors>({});

  if (!isNew(id) && !existing) return <Screen><Banner tone="warning">Este saldo ya no existe.</Banner></Screen>;

  const save = () => {
    const e: Errors = {};
    const cents = parseCents(amount);
    if (cents === null) e.amount = 'Ingresá un importe válido (puede ser negativo si está en rojo).';
    const item: Balance = {
      id: existing?.id ?? newId('bal'),
      name: requireText(name, e, 'name'),
      kind, currency, amountCents: cents ?? 0, isDemo: existing?.isDemo,
      updatedAt: existing && existing.amountCents === cents && existing.currency === currency ? existing.updatedAt : new Date().toISOString(),
    };
    setErrors(e);
    if (hasErrors(e)) return;
    upsert('balances', item);
    goBack();
  };

  return (
    <Screen footer={<FormActions errors={errors} onSave={save} onDelete={existing ? () => remove('balances', existing.id) : undefined} />}>
      <Stack.Screen options={{ title: existing ? 'Editar saldo' : 'Nuevo saldo' }} />
      <Card>
        <Field label="Nombre" value={name} onChangeText={setName} placeholder="Ej: Caja de ahorro, billetera" error={errors.name} />
        <Chips label="Tipo" value={kind} onChange={setKind}
          options={(Object.keys(BALANCE_KIND_LABEL) as BalanceKind[]).map((k) => ({ value: k, label: BALANCE_KIND_LABEL[k] }))} />
        <Chips label="Moneda" value={currency} onChange={setCurrency} options={CURRENCY_OPTIONS} />
        <MoneyField label={`Saldo actual (${currency})`} value={amount} onChangeText={setAmount} allowNegative error={errors.amount} />
        <Muted>
          Cargá lo que tenés hoy. Si este mes ya cobraste o pagaste algo, marcalo como “ya ocurrió” en ese concepto para que no se cuente dos veces.
        </Muted>
      </Card>
    </Screen>
  );
}
