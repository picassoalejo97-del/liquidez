import { Stack, useLocalSearchParams, router } from 'expo-router';
import React, { useState } from 'react';
import { Switch, Pressable, View } from 'react-native';
import { Text } from '../../ui/Text';
import { newId } from '../../domain/factory';
import { centsToInput } from '../../domain/money';
import { addMonths } from '../../domain/period';
import type { Currency, ExpenseFrequency, FixedExpense, FxChoice } from '../../domain/types';
import { FxChoicePicker } from '../../ui/FxChoicePicker';
import { useStore } from '../../state/store';
import { MoneyField, Banner, Card, Chips, Field, Muted, PeriodPicker, Row, Screen, Title, Icon, IconBubble } from '../../ui/components';
import { Errors, FormActions, hasErrors, isNew, optionalInt, requireCents, requireText, goBack } from '../../ui/form';
import { CURRENCY_OPTIONS, EXPENSE_FREQ_LABEL } from '../../ui/labels';
import { MonthlyAdjustments } from '../../ui/MonthlyAdjustments';
import { ExpenseRuleEditor, useExpenseRule } from '../../ui/ExpenseRuleEditor';
import { colors, spacing } from '../../ui/theme';

const CATEGORIES = ['Vivienda', 'Impuestos', 'Servicios', 'Salud', 'Seguros', 'Suscripciones', 'Educación', 'Otros'];

export default function FixedExpenseForm() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { data, startPeriod, upsert, remove } = useStore();
  const existing = isNew(id) ? undefined : data.fixedExpenses.find((x) => x.id === id);

  const [name, setName] = useState(existing?.name ?? '');
  const [category, setCategory] = useState(existing?.category ?? 'Vivienda');
  const [currency, setCurrency] = useState<Currency>(existing?.currency ?? 'ARS');
  const [fx, setFx] = useState<FxChoice>(existing?.fx ?? data.settings.displayFx);
  const [amount, setAmount] = useState(existing ? centsToInput(existing.amountCents) : '');
  const [frequency, setFrequency] = useState<ExpenseFrequency>(existing?.frequency ?? 'monthly');
  const [dueDay, setDueDay] = useState(existing?.dueDay ? String(existing.dueDay) : '');
  const [start, setStart] = useState(existing?.startPeriod ?? startPeriod);
  const [end, setEnd] = useState(existing?.endPeriod);
  const ruleState = useExpenseRule(existing?.update, startPeriod);
  const [errors, setErrors] = useState<Errors>({});

  if (!isNew(id) && !existing) return <Screen><Banner tone="warning">Este gasto ya no existe.</Banner></Screen>;

  const save = () => {
    const e: Errors = {};
    const update = ruleState.build(e);
    if (end && end < start) e.end = 'La fecha de fin no puede ser anterior al inicio.';
    const item: FixedExpense = {
      id: existing?.id ?? newId('exp'),
      name: requireText(name, e, 'name'),
      category,
      currency,
      fx: currency === 'USD' ? fx : undefined,
      amountCents: requireCents(amount, e, 'amount'),
      frequency,
      dueDay: optionalInt(dueDay, e, 'dueDay', 1, 31),
      startPeriod: start,
      endPeriod: end,
      update,
      amountChanges: existing?.amountChanges ?? [],
      overrides: existing?.overrides ?? {},
      cuit: existing?.cuit,
      isDemo: existing?.isDemo,
    };
    setErrors(e);
    if (hasErrors(e)) return;
    upsert('fixedExpenses', item);
    goBack();
  };

  return (
    <Screen footer={<FormActions errors={errors} onSave={save} onDelete={existing ? () => remove('fixedExpenses', existing.id) : undefined} />}>
      <Stack.Screen options={{ title: existing ? 'Editar gasto fijo' : 'Nuevo gasto fijo' }} />
      <Pressable accessibilityRole="button" onPress={() => router.push(existing ? `/factura?id=${existing.id}` : '/factura')}
        style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: spacing.md, backgroundColor: colors.primarySoft, borderRadius: 16, padding: spacing.md, opacity: pressed ? 0.85 : 1 })}>
        <IconBubble name="maximize" size={38} />
        <View style={{ flex: 1 }}>
          <Text style={{ color: colors.primary, fontWeight: '700' }}>Escanear factura</Text>
          <Text style={{ color: colors.muted, fontSize: 12 }}>{existing ? 'Actualizá el importe y el vencimiento con la última factura.' : 'Cargá este gasto desde el QR de la factura.'}</Text>
        </View>
        <Icon name="chevron-right" color={colors.primary} />
      </Pressable>
      <Card>
        <Field label="Nombre" value={name} onChangeText={setName} placeholder="Ej: Alquiler, internet" error={errors.name} />
        <Chips label="Categoría" value={category} onChange={setCategory} options={CATEGORIES.map((c) => ({ value: c, label: c }))} />
        <Chips label="Moneda" value={currency} onChange={setCurrency} options={CURRENCY_OPTIONS} />
        {currency === 'USD' ? (
          <FxChoicePicker label="¿Con qué dólar se paga?" value={fx} onChange={setFx}
            hint="Se pasa a pesos con la cotización actualizada de este dólar." />
        ) : null}
        <MoneyField label={`Importe (${currency})`} value={amount} onChangeText={setAmount} placeholder="0" error={errors.amount} />
        <Chips label="Frecuencia" value={frequency} onChange={setFrequency}
          options={(Object.keys(EXPENSE_FREQ_LABEL) as ExpenseFrequency[]).map((f) => ({ value: f, label: EXPENSE_FREQ_LABEL[f] }))} />
        <PeriodPicker label="Primer vencimiento / vigente desde" value={start} onChange={setStart} />
        <Row style={{ marginBottom: spacing.sm }}>
          <Text style={{ color: colors.text }}>Tiene fecha de finalización</Text>
          <Switch value={!!end} onValueChange={(v) => setEnd(v ? addMonths(start, 11) : undefined)} />
        </Row>
        {end ? <PeriodPicker label="Último mes" value={end} onChange={setEnd} hint={errors.end} /> : null}
        <Field label="Día de vencimiento (opcional)" value={dueDay} onChangeText={setDueDay} keyboardType="number-pad" placeholder="Ej: 10" error={errors.dueDay} />
      </Card>

      <Card>
        <Title>¿Cómo se actualiza?</Title>
        <ExpenseRuleEditor state={ruleState} errors={errors} settings={data.settings} />
      </Card>

      {existing ? (
        <Card>
          <MonthlyAdjustments
            itemId={existing.id}
            currency={existing.currency}
            overrides={existing.overrides}
            amountChanges={existing.amountChanges}
            onSave={(next) => upsert('fixedExpenses', { ...existing, overrides: next.overrides, amountChanges: next.amountChanges ?? [] })}
          />
        </Card>
      ) : (
        <Muted>Después de guardar vas a poder cambiar el importe de un mes puntual o desde un mes en adelante.</Muted>
      )}

    </Screen>
  );
}
