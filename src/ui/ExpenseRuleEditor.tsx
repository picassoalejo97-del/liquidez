import React, { useState } from 'react';
import { effectiveInflationPct, usesAutoInflation } from '../domain/inflation';
import { formatNumber, numberToInput } from '../domain/money';
import { addMonths } from '../domain/period';
import type { ExpenseUpdateRule, Period, Settings } from '../domain/types';
import { Chips, Field, Muted, PeriodPicker } from './components';
import type { Errors } from './form';
import { requireInt, requireNumber } from './form';

/** Estado del editor "¿Cómo se actualiza?" (gastos fijos y suscripciones en pesos). */
export function useExpenseRule(initial: ExpenseUpdateRule | undefined, startPeriod: Period) {
  const [rule, setRule] = useState<ExpenseUpdateRule['type']>(initial?.type ?? 'fixed');
  const pr = initial?.type === 'percent' ? initial : undefined;
  const [pct, setPct] = useState(pr ? numberToInput(pr.percent) : '');
  const [every, setEvery] = useState(pr ? String(pr.everyMonths) : '3');
  const [firstPeriod, setFirstPeriod] = useState(pr?.firstPeriod ?? addMonths(startPeriod, 1));
  const build = (e: Errors): ExpenseUpdateRule => {
    if (rule === 'percent') return { type: 'percent', percent: requireNumber(pct, e, 'pct', -100, 1000), everyMonths: requireInt(every, e, 'every', 1, 24), firstPeriod };
    if (rule === 'inflation') return { type: 'inflation' };
    return { type: 'fixed' };
  };
  return { rule, setRule, pct, setPct, every, setEvery, firstPeriod, setFirstPeriod, build };
}

export function ExpenseRuleEditor({ state, errors, settings, percentHint = 'Ej.: un alquiler que se ajusta 10% cada 4 meses.' }: {
  state: ReturnType<typeof useExpenseRule>; errors: Errors; settings: Settings; percentHint?: string;
}) {
  const s = state;
  return (
    <>
      <Chips value={s.rule} onChange={s.setRule} options={[
        { value: 'fixed', label: 'Importe fijo' },
        { value: 'percent', label: 'Ajuste % manual' },
        { value: 'inflation', label: 'Evolución estimada' },
      ]} />
      {s.rule === 'percent' ? (
        <>
          <Field label="Aumento (%)" value={s.pct} onChangeText={s.setPct} keyboardType="decimal-pad" placeholder="Ej: 10" error={errors.pct} hint={percentHint} />
          <Field label="Cada cuántos meses" value={s.every} onChangeText={s.setEvery} keyboardType="number-pad" error={errors.every} />
          <PeriodPicker label="Primer ajuste" value={s.firstPeriod} onChange={s.setFirstPeriod} />
        </>
      ) : null}
      {s.rule === 'inflation' ? (
        <Muted>Usa la inflación mensual estimada de Parámetros (hoy {formatNumber(effectiveInflationPct(settings))}%{usesAutoInflation(settings) ? ', promedio del último año según el INDEC' : ''}).</Muted>
      ) : null}
    </>
  );
}
