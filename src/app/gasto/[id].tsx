import { router, Stack, useLocalSearchParams } from 'expo-router';
import React, { useState } from 'react';
import { Switch, Text } from 'react-native';
import { newId } from '../../domain/factory';
import { centsToInput, formatNumber, numberToInput } from '../../domain/money';
import { addMonths } from '../../domain/period';
import type { Currency, ExpenseFrequency, ExpenseUpdateRule, FixedExpense, FxChoice } from '../../domain/types';
import { FxChoicePicker } from '../../ui/FxChoicePicker';
import { effectiveInflationPct, usesAutoInflation } from '../../domain/inflation';
import { useStore } from '../../state/store';
import { Banner, Card, Chips, Field, Muted, PeriodPicker, Row, Screen, Title } from '../../ui/components';
import { Errors, FormActions, hasErrors, isNew, optionalInt, requireCents, requireInt, requireNumber, requireText } from '../../ui/form';
import { CURRENCY_OPTIONS, EXPENSE_FREQ_LABEL } from '../../ui/labels';
import { MonthlyAdjustments } from '../../ui/MonthlyAdjustments';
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
  const [rule, setRule] = useState<ExpenseUpdateRule['type']>(existing?.update.type ?? 'fixed');
  const pr = existing?.update.type === 'percent' ? existing.update : undefined;
  const [pct, setPct] = useState(pr ? numberToInput(pr.percent) : '');
  const [every, setEvery] = useState(pr ? String(pr.everyMonths) : '3');
  const [firstPeriod, setFirstPeriod] = useState(pr?.firstPeriod ?? addMonths(startPeriod, 1));
  const [errors, setErrors] = useState<Errors>({});

  if (!isNew(id) && !existing) return <Screen><Banner tone="warning">Este gasto ya no existe.</Banner></Screen>;

  const save = () => {
    const e: Errors = {};
    let update: ExpenseUpdateRule = { type: 'fixed' };
    if (rule === 'percent') {
      update = { type: 'percent', percent: requireNumber(pct, e, 'pct', -100, 1000), everyMonths: requireInt(every, e, 'every', 1, 24), firstPeriod };
    } else if (rule === 'inflation') update = { type: 'inflation' };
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
      isDemo: existing?.isDemo,
    };
    setErrors(e);
    if (hasErrors(e)) return;
    upsert('fixedExpenses', item);
    router.back();
  };

  return (
    <Screen>
      <Stack.Screen options={{ title: existing ? 'Editar gasto fijo' : 'Nuevo gasto fijo' }} />
      <Card>
        <Field label="Nombre" value={name} onChangeText={setName} placeholder="Ej: Alquiler, internet" error={errors.name} />
        <Chips label="Categoría" value={category} onChange={setCategory} options={CATEGORIES.map((c) => ({ value: c, label: c }))} />
        <Chips label="Moneda" value={currency} onChange={setCurrency} options={CURRENCY_OPTIONS} />
        {currency === 'USD' ? (
          <FxChoicePicker label="¿Con qué dólar se paga?" value={fx} onChange={setFx}
            hint="Se pasa a pesos con la cotización actualizada de este dólar." />
        ) : null}
        <Field label={`Importe (${currency})`} value={amount} onChangeText={setAmount} keyboardType="decimal-pad" placeholder="0" error={errors.amount} />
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
        <Chips value={rule} onChange={setRule} options={[
          { value: 'fixed', label: 'Importe fijo' },
          { value: 'percent', label: 'Ajuste % manual' },
          { value: 'inflation', label: 'Evolución estimada' },
        ]} />
        {rule === 'percent' ? (
          <>
            <Field label="Aumento (%)" value={pct} onChangeText={setPct} keyboardType="decimal-pad" placeholder="Ej: 10" error={errors.pct}
              hint="Ej.: un alquiler que se ajusta 10% cada 4 meses." />
            <Field label="Cada cuántos meses" value={every} onChangeText={setEvery} keyboardType="number-pad" error={errors.every} />
            <PeriodPicker label="Primer ajuste" value={firstPeriod} onChange={setFirstPeriod} />
          </>
        ) : null}
        {rule === 'inflation' ? (
          <Muted>Usa la inflación mensual estimada de Supuestos (hoy {formatNumber(effectiveInflationPct(data.settings))}%{usesAutoInflation(data.settings) ? ', promedio del último año según el INDEC' : ''}).</Muted>
        ) : null}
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

      <FormActions onSave={save} onDelete={existing ? () => remove('fixedExpenses', existing.id) : undefined} />
    </Screen>
  );
}
