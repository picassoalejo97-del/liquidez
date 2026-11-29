import { router, Stack, useLocalSearchParams } from 'expo-router';
import React, { useState } from 'react';
import { Switch, Text } from 'react-native';
import { newId } from '../../domain/factory';
import { centsToInput, numberToInput } from '../../domain/money';
import { addMonths } from '../../domain/period';
import type { Currency, Income, IncomeUpdateRule } from '../../domain/types';
import { useStore } from '../../state/store';
import { Banner, Button, Card, Chips, Field, Muted, PeriodPicker, Row, Screen, Title } from '../../ui/components';
import { Errors, FormActions, hasErrors, isNew, optionalInt, requireCents, requireInt, requireNumber, requireText } from '../../ui/form';
import { CURRENCY_OPTIONS } from '../../ui/labels';
import { MonthlyAdjustments } from '../../ui/MonthlyAdjustments';
import { colors, spacing } from '../../ui/theme';

type RuleType = IncomeUpdateRule['type'];

export default function IncomeForm() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { data, startPeriod, upsert, remove } = useStore();
  const existing = isNew(id) ? undefined : data.incomes.find((i) => i.id === id);

  const [name, setName] = useState(existing?.name ?? '');
  const [kind, setKind] = useState<Income['kind']>(existing?.kind ?? 'fixed');
  const [currency, setCurrency] = useState<Currency>(existing?.currency ?? 'ARS');
  const [amount, setAmount] = useState(existing ? centsToInput(existing.amountCents) : '');
  const [frequency, setFrequency] = useState<Income['frequency']>(existing?.frequency ?? 'monthly');
  const [payDay, setPayDay] = useState(existing?.payDay ? String(existing.payDay) : '');
  const [start, setStart] = useState(existing?.startPeriod ?? startPeriod);
  const [end, setEnd] = useState(existing?.endPeriod);
  const [fxRef, setFxRef] = useState(existing?.fxReferenceId ?? data.settings.displayFxReferenceId);
  const [rule, setRule] = useState<RuleType>(existing?.update.type ?? 'none');
  const [agreementId, setAgreementId] = useState(
    existing?.update.type === 'agreement' ? existing.update.agreementId : data.agreements[0]?.id ?? '',
  );
  const pr = existing?.update.type === 'percent' ? existing.update : undefined;
  const [pct, setPct] = useState(pr ? numberToInput(pr.percent) : '');
  const [every, setEvery] = useState(pr ? String(pr.everyMonths) : '3');
  const [firstPeriod, setFirstPeriod] = useState(pr?.firstPeriod ?? addMonths(startPeriod, 1));
  const [errors, setErrors] = useState<Errors>({});

  if (!isNew(id) && !existing) {
    return <Screen><Banner tone="warning">Este ingreso ya no existe.</Banner></Screen>;
  }

  const ruleOptions: { value: RuleType; label: string }[] = currency === 'USD'
    ? [{ value: 'none', label: 'Fijo en dólares' }, { value: 'percent', label: 'Aumento % manual' }]
    : [
      { value: 'none', label: 'Sin actualización' },
      { value: 'agreement', label: 'Convenio / sindicato' },
      { value: 'percent', label: 'Aumento % manual' },
      { value: 'fx', label: 'Sigue al dólar' },
    ];
  const effectiveRule: RuleType = ruleOptions.some((o) => o.value === rule) ? rule : 'none';

  const save = () => {
    const e: Errors = {};
    const item: Income = {
      id: existing?.id ?? newId('inc'),
      name: requireText(name, e, 'name'),
      kind,
      currency,
      amountCents: requireCents(amount, e, 'amount'),
      frequency,
      payDay: optionalInt(payDay, e, 'payDay', 1, 31),
      startPeriod: start,
      endPeriod: frequency === 'monthly' ? end : undefined,
      fxReferenceId: currency === 'USD' || effectiveRule === 'fx' ? fxRef : undefined,
      update: { type: 'none' },
      amountChanges: existing?.amountChanges ?? [],
      overrides: existing?.overrides ?? {},
      isDemo: existing?.isDemo,
    };
    if (end && end < start) e.end = 'La fecha de fin no puede ser anterior al inicio.';
    if (effectiveRule === 'agreement') {
      if (!agreementId) e.agreement = 'Elegí o creá un convenio.';
      item.update = { type: 'agreement', agreementId };
    } else if (effectiveRule === 'percent') {
      item.update = { type: 'percent', percent: requireNumber(pct, e, 'pct', -100, 1000), everyMonths: requireInt(every, e, 'every', 1, 24), firstPeriod };
    } else if (effectiveRule === 'fx') {
      item.update = { type: 'fx' };
    }
    setErrors(e);
    if (hasErrors(e)) return;
    upsert('incomes', item);
    router.back();
  };

  return (
    <Screen>
      <Stack.Screen options={{ title: existing ? 'Editar ingreso' : 'Nuevo ingreso' }} />
      <Card>
        <Field label="Nombre" value={name} onChangeText={setName} placeholder="Ej: Sueldo, trabajo freelance" error={errors.name} />
        <Chips label="Tipo" value={kind} onChange={setKind}
          options={[{ value: 'fixed', label: 'Fijo' }, { value: 'variable', label: 'Variable' }]}
          hint={kind === 'variable' ? 'Se muestra siempre como estimado.' : 'Un ingreso que cobrás regularmente por un importe conocido.'} />
        <Chips label="Moneda" value={currency} onChange={setCurrency} options={CURRENCY_OPTIONS} />
        <Field label={`Importe (${currency})`} value={amount} onChangeText={setAmount} keyboardType="decimal-pad" placeholder="0" error={errors.amount}
          hint={rule === 'agreement' ? 'El importe actual, ya con los aumentos vigentes en el mes de inicio.' : undefined} />
        <Chips label="Frecuencia" value={frequency} onChange={setFrequency} options={[{ value: 'monthly', label: 'Mensual' }, { value: 'once', label: 'Única vez' }]} />
        <PeriodPicker label={frequency === 'once' ? 'Mes de cobro' : 'Vigente desde'} value={start} onChange={setStart} />
        {frequency === 'monthly' ? (
          <>
            <Row style={{ marginBottom: spacing.sm }}>
              <Text style={{ color: colors.text }}>Tiene fecha de finalización</Text>
              <Switch value={!!end} onValueChange={(v) => setEnd(v ? addMonths(start, 11) : undefined)} />
            </Row>
            {end ? <PeriodPicker label="Último mes de cobro" value={end} onChange={setEnd} hint={errors.end} /> : null}
          </>
        ) : null}
        <Field label="Día estimado de cobro (opcional)" value={payDay} onChangeText={setPayDay} keyboardType="number-pad" placeholder="Ej: 5" error={errors.payDay} />
      </Card>

      <Card>
        <Title>¿Cómo se actualiza?</Title>
        <Chips value={effectiveRule} onChange={setRule} options={ruleOptions} />
        {currency === 'USD' || effectiveRule === 'fx' ? (
          <Chips
            label={currency === 'USD' ? 'Cotización para pasarlo a pesos' : 'Dólar de referencia'}
            value={fxRef}
            onChange={setFxRef}
            options={data.fxReferences.map((r) => ({ value: r.id, label: r.name }))}
            hint={currency === 'USD'
              ? 'El importe queda en USD; cada mes se convierte con la cotización (actual o estimada) de esta referencia.'
              : 'El importe en pesos acompaña la variación de esta cotización.'}
          />
        ) : null}
        {effectiveRule === 'agreement' ? (
          data.agreements.length ? (
            <Chips label="Convenio" value={agreementId} onChange={setAgreementId} options={data.agreements.map((a) => ({ value: a.id, label: a.name }))}
              hint={errors.agreement ?? 'Se aplican los aumentos publicados y, después, los estimados (marcados como tales).'} />
          ) : (
            <>
              <Muted>Todavía no cargaste ningún convenio.</Muted>
              <Button small variant="secondary" title="Crear convenio" onPress={() => router.push('/convenio/nuevo')} />
            </>
          )
        ) : null}
        {effectiveRule === 'percent' ? (
          <>
            <Field label="Aumento (%)" value={pct} onChangeText={setPct} keyboardType="decimal-pad" placeholder="Ej: 5" error={errors.pct} />
            <Field label="Cada cuántos meses" value={every} onChangeText={setEvery} keyboardType="number-pad" error={errors.every} />
            <PeriodPicker label="Primer aumento" value={firstPeriod} onChange={setFirstPeriod} />
          </>
        ) : null}
      </Card>

      {existing ? (
        <Card>
          <MonthlyAdjustments
            itemId={existing.id}
            currency={existing.currency}
            overrides={existing.overrides}
            amountChanges={existing.amountChanges}
            onSave={(next) => upsert('incomes', { ...existing, overrides: next.overrides, amountChanges: next.amountChanges ?? [] })}
          />
        </Card>
      ) : (
        <Muted>Después de guardar vas a poder ajustar el importe de meses puntuales.</Muted>
      )}

      <FormActions onSave={save} onDelete={existing ? () => remove('incomes', existing.id) : undefined} />
    </Screen>
  );
}
