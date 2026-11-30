import { Stack, useLocalSearchParams } from 'expo-router';
import React, { useState } from 'react';
import { Switch } from 'react-native';
import { Text } from '../../ui/Text';
import { newId } from '../../domain/factory';
import { centsToInput, numberToInput } from '../../domain/money';
import { addMonths } from '../../domain/period';
import type { Currency, FxChoice, Income, IncomeUpdateRule, SalaryAgreement } from '../../domain/types';
import { findCatalogAgreement } from '../../data/convenios';
import { AgreementPicker, keyForAgreement, type AgreementKey } from '../../ui/AgreementPicker';
import { FxChoicePicker } from '../../ui/FxChoicePicker';
import { useStore } from '../../state/store';
import { MoneyField, Banner, Card, Chips, Field, Muted, PeriodPicker, Row, Screen, Title } from '../../ui/components';
import { Errors, FormActions, hasErrors, isNew, optionalInt, requireCents, requireInt, requireNumber, requireText, goBack } from '../../ui/form';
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
  const [aguinaldo, setAguinaldo] = useState<'' | 'si' | 'no'>(existing?.aguinaldo === true ? 'si' : existing?.aguinaldo === false ? 'no' : '');
  const [salaryLag, setSalaryLag] = useState<'0' | '1'>(existing?.salaryLag === 0 ? '0' : '1');
  const [start, setStart] = useState(existing?.startPeriod ?? startPeriod);
  const [end, setEnd] = useState(existing?.endPeriod);
  const [fx, setFx] = useState<FxChoice>(existing?.fx ?? data.settings.displayFx);
  const [rule, setRule] = useState<RuleType>(existing?.update.type ?? 'none');
  const [agreementKey, setAgreementKey] = useState<AgreementKey>(
    keyForAgreement(existing?.update.type === 'agreement' ? data.agreements.find((a) => a.id === (existing.update as { agreementId: string }).agreementId) : undefined),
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
    ];
  const effectiveRule: RuleType = ruleOptions.some((o) => o.value === rule) ? rule : 'none';

  const save = () => {
    const e: Errors = {};
    let newAgreement: SalaryAgreement | null = null;
    const item: Income = {
      id: existing?.id ?? newId('inc'),
      name: requireText(name, e, 'name'),
      kind,
      currency,
      amountCents: requireCents(amount, e, 'amount'),
      frequency,
      // En los mensuales el día es obligatorio: indica si el cobro de este mes ya pasó.
      payDay: frequency === 'monthly' ? requireInt(payDay, e, 'payDay', 1, 31) : optionalInt(payDay, e, 'payDay', 1, 31),
      salaryLag: salaryLag === '0' ? 0 : undefined,
      aguinaldo: frequency === 'monthly' ? aguinaldo === 'si' : undefined,
      startPeriod: start,
      endPeriod: frequency === 'monthly' ? end : undefined,
      fx: currency === 'USD' ? fx : undefined,
      update: { type: 'none' },
      amountChanges: existing?.amountChanges ?? [],
      overrides: existing?.overrides ?? {},
      isDemo: existing?.isDemo,
    };
    if (end && end < start) e.end = 'La fecha de fin no puede ser anterior al inicio.';
    if (frequency === 'monthly' && !aguinaldo) e.aguinaldo = 'Indicá si cobrás aguinaldo.';
    if (effectiveRule === 'agreement') {
      let agreementId = '';
      if (agreementKey.startsWith('own:')) agreementId = agreementKey.slice(4);
      else if (agreementKey.startsWith('cat:')) {
        const catalogId = agreementKey.slice(4);
        const mine = data.agreements.find((a) => a.catalogId === catalogId);
        if (mine) agreementId = mine.id;
        else {
          const cat = findCatalogAgreement(catalogId);
          agreementId = newId('agr');
          newAgreement = { id: agreementId, name: cat?.name ?? catalogId, catalogId, includeBonuses: true, increases: [], futureEstimate: null };
        }
      }
      if (!agreementId) e.agreement = 'Elegí tu convenio de la lista o cargalo a mano.';
      item.update = { type: 'agreement', agreementId };
    } else if (effectiveRule === 'percent') {
      item.update = { type: 'percent', percent: requireNumber(pct, e, 'pct', -100, 1000), everyMonths: requireInt(every, e, 'every', 1, 24), firstPeriod };
    }
    setErrors(e);
    if (hasErrors(e)) return;
    if (newAgreement) upsert('agreements', newAgreement);
    upsert('incomes', item);
    goBack();
  };

  return (
    <Screen footer={<FormActions errors={errors} labels={{ name: 'el nombre', amount: 'el importe', payDay: 'el día de cobro', aguinaldo: '«¿Cobrás aguinaldo?»', end: 'la fecha de fin', agreement: 'el convenio', pct: 'el aumento', every: 'cada cuántos meses' }} onSave={save} onDelete={existing ? () => remove('incomes', existing.id) : undefined} />}>
      <Stack.Screen options={{ title: existing ? 'Editar ingreso' : 'Nuevo ingreso' }} />
      <Card>
        <Field label="Nombre" value={name} onChangeText={setName} placeholder="Ej: Sueldo, trabajo freelance" error={errors.name} />
        <Chips label="Tipo" value={kind} onChange={setKind}
          options={[{ value: 'fixed', label: 'Fijo' }, { value: 'variable', label: 'Variable' }]}
          hint={kind === 'variable' ? 'Se muestra siempre como estimado.' : 'Un ingreso que cobrás regularmente por un importe conocido.'} />
        <Chips label="Moneda" value={currency} onChange={setCurrency} options={CURRENCY_OPTIONS} />
        <MoneyField label={`Importe (${currency})`} value={amount} onChangeText={setAmount} placeholder="0" error={errors.amount}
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
        <Field
          label={frequency === 'monthly' ? 'Día de cobro' : 'Día de cobro (opcional)'}
          value={payDay} onChangeText={setPayDay} keyboardType="number-pad" placeholder="Ej: 5" error={errors.payDay}
          hint={frequency === 'monthly' ? 'Si el día de cobro de este mes ya pasó, ese sueldo se toma como cobrado y la proyección arranca en el próximo.' : undefined}
        />
        {frequency === 'monthly' ? (
          <>
            <Chips label="¿Cobrás aguinaldo?" value={aguinaldo} onChange={setAguinaldo}
              options={[{ value: 'si', label: 'Sí' }, { value: 'no', label: 'No' }]}
              hint={aguinaldo === 'si'
                ? 'Se suma medio sueldo en junio (hasta el 30) y en diciembre (hasta el 18): el 50% del mejor sueldo de cada semestre, sin bonos ni sumas no remunerativas.'
                : 'Si sos empleado/a en relación de dependencia, lo normal es que sí.'} />
            {errors.aguinaldo ? <Text style={{ color: colors.negative, marginTop: -8, marginBottom: 8 }}>{errors.aguinaldo}</Text> : null}
          </>
        ) : null}
      </Card>

      <Card>
        <Title>¿Cómo se actualiza?</Title>
        <Chips value={effectiveRule} onChange={setRule} options={ruleOptions} />
        {currency === 'USD' ? (
          <FxChoicePicker
            label="¿A qué dólar se te paga?"
            value={fx}
            onChange={setFx}
            hint="El importe queda en USD y se pasa a pesos con la cotización actualizada de este dólar."
          />
        ) : null}
        {effectiveRule === 'agreement' ? (
          <>
            <AgreementPicker value={agreementKey} onChange={setAgreementKey} own={data.agreements} error={errors.agreement} startPeriod={start} lag={salaryLag === '0' ? 0 : 1} />
            <Chips
              label="¿Cuándo cobrás el sueldo de cada mes?"
              value={salaryLag}
              onChange={setSalaryLag}
              options={[{ value: '1', label: 'A mes vencido (mes siguiente)' }, { value: '0', label: 'En el mismo mes' }]}
              hint={salaryLag === '1'
                ? 'Lo más común: el sueldo de noviembre se cobra en los primeros días de diciembre. Un aumento "de noviembre" lo ves en lo que cobrás en diciembre.'
                : 'El aumento de cada mes se aplica en lo que cobrás ese mismo mes.'}
            />
          </>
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

    </Screen>
  );
}
