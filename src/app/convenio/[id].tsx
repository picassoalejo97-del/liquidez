import { router, Stack, useLocalSearchParams } from 'expo-router';
import React, { useState } from 'react';
import { Switch, Text, View } from 'react-native';
import { agreementFactor } from '../../domain/assumptions';
import { newId } from '../../domain/factory';
import { formatNumber, numberToInput, parseDecimal } from '../../domain/money';
import { addMonths, formatPeriodShort, periodRange } from '../../domain/period';
import { HORIZON_MONTHS } from '../../domain/projection';
import type { AgreementIncrease, IncreaseStatus, SalaryAgreement } from '../../domain/types';
import { useStore } from '../../state/store';
import { CatalogAgreementView } from '../../ui/CatalogAgreementView';
import { Banner, Button, Card, Chips, Divider, Field, Muted, PeriodPicker, Row, Screen, StatusBadge, Title } from '../../ui/components';
import { Errors, FormActions, hasErrors, isNew, requireInt, requireNumber, requireText } from '../../ui/form';
import { colors, spacing } from '../../ui/theme';

interface DraftIncrease { id: string; period: string; percent: string; status: IncreaseStatus }

export default function AgreementForm() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { data, startPeriod, upsert, remove } = useStore();
  const existing = isNew(id) ? undefined : data.agreements.find((x) => x.id === id);

  const [name, setName] = useState(existing?.name ?? '');
  const [source, setSource] = useState(existing?.source ?? '');
  const [increases, setIncreases] = useState<DraftIncrease[]>(
    existing?.increases.map((i) => ({ id: i.id, period: i.period, percent: numberToInput(i.percent), status: i.status })) ?? [],
  );
  const [hasFuture, setHasFuture] = useState(!!existing?.futureEstimate);
  const [futurePct, setFuturePct] = useState(existing?.futureEstimate ? numberToInput(existing.futureEstimate.percent) : '');
  const [futureEvery, setFutureEvery] = useState(existing?.futureEstimate ? String(existing.futureEstimate.everyMonths) : '3');
  const [errors, setErrors] = useState<Errors>({});

  if (!isNew(id) && !existing) return <Screen><Banner tone="warning">Este convenio ya no existe.</Banner></Screen>;
  if (existing?.catalogId) return <CatalogAgreementView agreement={existing} />;

  const update = (i: number, patch: Partial<DraftIncrease>) => setIncreases((xs) => xs.map((x, k) => (k === i ? { ...x, ...patch } : x)));

  const build = (e: Errors): SalaryAgreement => ({
    id: existing?.id ?? newId('agr'),
    name: requireText(name, e, 'name'),
    source: source.trim() || undefined,
    increases: increases.map((d, k): AgreementIncrease => ({
      id: d.id, period: d.period, status: d.status, percent: requireNumber(d.percent, e, `inc${k}`, -100, 1000),
    })),
    futureEstimate: hasFuture
      ? { percent: requireNumber(futurePct, e, 'futurePct', -100, 1000), everyMonths: requireInt(futureEvery, e, 'futureEvery', 1, 24) }
      : null,
    isDemo: existing?.isDemo,
  });

  const save = () => {
    const e: Errors = {};
    const item = build(e);
    setErrors(e);
    if (hasErrors(e)) return;
    upsert('agreements', item);
    router.back();
  };

  // Vista previa con lo que está escrito (ignora campos inválidos).
  const preview: SalaryAgreement = {
    id: 'preview', name,
    increases: increases.map((d) => ({ id: d.id, period: d.period, status: d.status, percent: parseDecimal(d.percent) ?? 0 })),
    futureEstimate: hasFuture ? { percent: parseDecimal(futurePct) ?? 0, everyMonths: Math.max(1, Number(futureEvery) || 1) } : null,
  };
  const usedBy = existing ? data.incomes.filter((i) => i.update.type === 'agreement' && i.update.agreementId === existing.id) : [];

  return (
    <Screen>
      <Stack.Screen options={{ title: existing ? 'Editar convenio' : 'Nuevo convenio' }} />
      <Banner tone="info">
        No hay conexión automática con sindicatos ni fuentes oficiales. Cargá los aumentos publicados (por ejemplo, del acuerdo paritario) y marcá como “estimado” lo que no esté confirmado.
      </Banner>
      <Card>
        <Field label="Convenio o sindicato" value={name} onChangeText={setName} placeholder="Ej: Empleados de Comercio" error={errors.name} />
        <Field label="Fuente (opcional)" value={source} onChangeText={setSource} placeholder="Ej: acuerdo publicado en abril" />
      </Card>

      <Card>
        <Title right={<Button small variant="secondary" title="+ Aumento" onPress={() => setIncreases((xs) => [...xs, {
          id: newId('ai'), period: xs.length ? addMonths(xs[xs.length - 1].period, 1) : addMonths(startPeriod, 1), percent: '', status: 'published',
        }])} />}>Aumentos</Title>
        {increases.length === 0 ? <Muted>Agregá los aumentos con el mes desde el que aplican.</Muted> : null}
        {increases.map((inc, k) => (
          <View key={inc.id}>
            {k > 0 ? <Divider /> : null}
            <PeriodPicker label="Aplica desde el sueldo de" value={inc.period} onChange={(p) => update(k, { period: p })}
              hint="Mes trabajado, como lo informa la paritaria. Si cobrás a mes vencido, lo vas a ver en el cobro del mes siguiente." />
            <Field label="Aumento (%)" value={inc.percent} onChangeText={(v) => update(k, { percent: v })} keyboardType="decimal-pad" error={errors[`inc${k}`]} />
            <Chips value={inc.status} onChange={(v) => update(k, { status: v })}
              options={[{ value: 'published', label: 'Publicado / confirmado' }, { value: 'estimated', label: 'Estimado' }]} />
            <Button small variant="ghost" title="Quitar este aumento" onPress={() => setIncreases((xs) => xs.filter((_, j) => j !== k))} />
          </View>
        ))}
      </Card>

      <Card>
        <Row>
          <Text style={{ color: colors.text, flex: 1 }}>Estimar aumentos después del último cargado</Text>
          <Switch value={hasFuture} onValueChange={setHasFuture} />
        </Row>
        {hasFuture ? (
          <View style={{ marginTop: spacing.md }}>
            <Field label="Aumento estimado (%)" value={futurePct} onChangeText={setFuturePct} keyboardType="decimal-pad" error={errors.futurePct} />
            <Field label="Cada cuántos meses" value={futureEvery} onChangeText={setFutureEvery} keyboardType="number-pad" error={errors.futureEvery}
              hint="Siempre se muestran como estimaciones, nunca como aumentos garantizados." />
          </View>
        ) : null}
      </Card>

      <Card>
        <Title>Vista previa</Title>
        <Muted style={{ marginBottom: spacing.sm }}>Un sueldo de 100 en {formatPeriodShort(startPeriod)} quedaría así:</Muted>
        {periodRange(startPeriod, HORIZON_MONTHS).map((p) => {
          const f = agreementFactor(preview, startPeriod, p);
          return (
            <Row key={p} style={{ paddingVertical: 4 }}>
              <Text style={{ color: colors.text, textTransform: 'capitalize', width: 60 }}>{formatPeriodShort(p)}</Text>
              <Text style={{ color: colors.text, flex: 1, fontVariant: ['tabular-nums'] }}>{formatNumber(100 * f.factor)}</Text>
              <StatusBadge status={f.estimated ? 'estimated' : 'confirmed'} />
            </Row>
          );
        })}
      </Card>

      {usedBy.length ? <Muted>Lo usan: {usedBy.map((i) => i.name).join(', ')}. Si lo eliminás, esos ingresos quedan sin actualización.</Muted> : null}
      <FormActions
        onSave={save}
        onDelete={existing ? () => {
          for (const inc of usedBy) upsert('incomes', { ...inc, update: { type: 'none' } });
          remove('agreements', existing.id);
        } : undefined}
      />
    </Screen>
  );
}
