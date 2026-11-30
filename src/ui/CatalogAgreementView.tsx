import { router, Stack } from 'expo-router';
import React, { useState } from 'react';
import { Linking, Switch, View } from 'react-native';
import { Text } from './Text';
import { findCatalogAgreement, UPDATED_AT } from '../data/convenios';
import { bonusesFor, resolveAgreement, toPaymentSchedule } from '../domain/agreements';
import { agreementFactor } from '../domain/assumptions';
import { effectiveInflationPct } from '../domain/inflation';
import { formatMoney, formatNumber, numberToInput } from '../domain/money';
import { formatPeriodShort, periodRange } from '../domain/period';
import { HORIZON_MONTHS } from '../domain/projection';
import type { SalaryAgreement } from '../domain/types';
import { useStore } from '../state/store';
import { Banner, Button, Card, Divider, Field, Muted, Row, Screen, StatusBadge, Title } from './components';
import { Errors, FormActions, hasErrors, requireInt, requireNumber } from './form';
import { colors, spacing } from './theme';

/** Convenio elegido del catálogo: datos publicados (no editables) + opciones del usuario. */
export function CatalogAgreementView({ agreement }: { agreement: SalaryAgreement }) {
  const { data, startPeriod, upsert, remove } = useStore();
  const cat = findCatalogAgreement(agreement.catalogId);
  const [hasFuture, setHasFuture] = useState(!!agreement.futureEstimate);
  const [futurePct, setFuturePct] = useState(agreement.futureEstimate ? numberToInput(agreement.futureEstimate.percent) : '');
  const [futureEvery, setFutureEvery] = useState(agreement.futureEstimate ? String(agreement.futureEstimate.everyMonths) : '3');
  const [errors, setErrors] = useState<Errors>({});

  if (!cat) {
    return <Screen><Banner tone="warning">Este convenio ya no está en el catálogo. Sus aumentos no se aplican.</Banner></Screen>;
  }
  const usedByFirst = data.incomes.find((i) => i.update.type === 'agreement' && i.update.agreementId === agreement.id);
  const lag: 0 | 1 = usedByFirst?.salaryLag === 0 ? 0 : 1;
  // Vista previa por mes de cobro (los datos del convenio son por mes trabajado).
  const resolved = toPaymentSchedule(resolveAgreement(agreement), lag);
  const inflation = effectiveInflationPct(data.settings);
  const usedBy = data.incomes.filter((i) => i.update.type === 'agreement' && i.update.agreementId === agreement.id);

  const save = () => {
    const e: Errors = {};
    const futureEstimate = hasFuture
      ? { percent: requireNumber(futurePct, e, 'futurePct', -100, 1000), everyMonths: requireInt(futureEvery, e, 'futureEvery', 1, 24) }
      : null;
    setErrors(e);
    if (hasErrors(e)) return;
    upsert('agreements', { ...agreement, futureEstimate });
    router.back();
  };

  return (
    <Screen>
      <Stack.Screen options={{ title: cat.name }} />
      <Card>
        <Title>{cat.name}</Title>
        <Muted>CCT {cat.cct} · {cat.union}</Muted>
        <Text style={{ color: colors.text, marginTop: spacing.sm }}>{cat.coverage}</Text>
        {cat.notes ? <Muted style={{ fontSize: 13, marginTop: spacing.xs }}>{cat.notes}</Muted> : null}
        <Muted style={{ fontSize: 12, marginTop: spacing.sm }}>
          Datos del catálogo al {UPDATED_AT.split('-').reverse().join('/')}. Se revisan a fin de cada mes y se actualizan solos; no hace falta cargarlos.
        </Muted>
      </Card>

      <Card>
        <Title>Aumentos</Title>
        <Muted style={{ marginBottom: spacing.xs, fontSize: 12 }}>Por mes trabajado (como se informan en la paritaria).{lag ? ' Con cobro a mes vencido, cada aumento se ve en el cobro del mes siguiente.' : ''}</Muted>
        {cat.increases.map((i) => (
          <Row key={i.period} style={{ paddingVertical: 4 }}>
            <Text style={{ color: colors.text, width: 70, textTransform: 'capitalize' }}>{formatPeriodShort(i.period)}</Text>
            <Text style={{ color: colors.text, flex: 1 }}>+{formatNumber(i.pct, 2)}%{i.label ? ` · ${i.label}` : ''}</Text>
            <StatusBadge status={i.status === 'published' ? 'confirmed' : 'estimated'} />
          </Row>
        ))}
        {cat.inflationIndexedFrom ? (
          <Muted style={{ marginTop: spacing.sm }}>
            Desde {formatPeriodShort(cat.inflationIndexedFrom)}, el aumento de cada mes es igual a la inflación del INDEC. Para proyectar se usa la inflación estimada ({formatNumber(inflation)}% mensual).
          </Muted>
        ) : null}
      </Card>

      <Card>
        <Title right={<Switch value={agreement.includeBonuses !== false} onValueChange={(v) => upsert('agreements', { ...agreement, includeBonuses: v })} accessibilityLabel="Sumar bonos" />}>
          Bonos y sumas no remunerativas
        </Title>
        {cat.bonuses.length === 0 ? <Muted>Este acuerdo no tiene bonos.</Muted> : cat.bonuses.map((b, k) => (
          <Row key={`${b.period}-${k}`} style={{ paddingVertical: 4 }}>
            <Text style={{ color: colors.text, width: 70, textTransform: 'capitalize' }}>{formatPeriodShort(b.period)}</Text>
            <Text style={{ color: colors.text, flex: 1 }}>{formatMoney(b.amountCents, 'ARS', { decimals: false })} · {b.label}</Text>
            <StatusBadge status={b.status === 'published' ? 'confirmed' : 'estimated'} />
          </Row>
        ))}
        <Muted style={{ fontSize: 12, marginTop: spacing.sm }}>
          {agreement.includeBonuses === false
            ? 'Los bonos no se suman a tu sueldo.'
            : 'Se suman a tu sueldo en el mes que corresponde. Cargá tu sueldo sin estas sumas. Si tu categoría o jornada cobra otro monto, podés apagarlos y ajustar el mes a mano.'}
        </Muted>
      </Card>

      {!cat.inflationIndexedFrom ? (
        <Card>
          <Row>
            <Text style={{ color: colors.text, flex: 1 }}>Estimar aumentos después del último publicado</Text>
            <Switch value={hasFuture} onValueChange={setHasFuture} />
          </Row>
          {hasFuture ? (
            <View style={{ marginTop: spacing.md }}>
              <Field label="Aumento estimado (%)" value={futurePct} onChangeText={setFuturePct} keyboardType="decimal-pad" error={errors.futurePct} />
              <Field label="Cada cuántos meses" value={futureEvery} onChangeText={setFutureEvery} keyboardType="number-pad" error={errors.futureEvery}
                hint="Se muestran como estimados. Cuando se publique un acuerdo nuevo, el catálogo lo reemplaza." />
            </View>
          ) : null}
        </Card>
      ) : null}

      <Card>
        <Title>Vista previa</Title>
        <Muted style={{ marginBottom: spacing.sm }}>Cobrando $ 1.000.000 en {formatPeriodShort(startPeriod)}, lo que cobrarías cada mes{lag ? ' (a mes vencido)' : ''}, con bonos:</Muted>
        {periodRange(startPeriod, HORIZON_MONTHS).map((p) => {
          const f = agreementFactor(resolved, startPeriod, p, inflation);
          const bonus = bonusesFor(resolved, p).reduce((s, b) => s + b.amountCents, 0);
          return (
            <Row key={p} style={{ paddingVertical: 3 }}>
              <Text style={{ color: colors.text, textTransform: 'capitalize', width: 60 }}>{formatPeriodShort(p)}</Text>
              <Text style={{ color: colors.text, flex: 1, fontVariant: ['tabular-nums'] }}>
                {formatMoney(Math.round(1_000_000_00 * f.factor) + bonus, 'ARS', { decimals: false })}
                {bonus ? <Text style={{ color: colors.muted, fontSize: 12 }}> (incl. bono {formatMoney(bonus, 'ARS', { decimals: false })})</Text> : null}
              </Text>
              <StatusBadge status={f.estimated ? 'estimated' : 'confirmed'} />
            </Row>
          );
        })}
      </Card>

      <Card>
        <Title>Fuentes</Title>
        {cat.sources.map((s) => (
          <Text key={s.url} style={{ color: colors.primary, paddingVertical: 4 }} onPress={() => { void Linking.openURL(s.url); }}>
            {s.title} ›
          </Text>
        ))}
        <Muted style={{ fontSize: 12, marginTop: spacing.xs }}>Ante cualquier diferencia, vale el acuerdo homologado (Boletín Oficial) o tu recibo de sueldo.</Muted>
      </Card>

      {usedBy.length ? <Muted>Lo usan: {usedBy.map((i) => i.name).join(', ')}.</Muted> : null}
      <Divider />
      <FormActions
        onSave={save}
        onDelete={() => {
          for (const inc of usedBy) upsert('incomes', { ...inc, update: { type: 'none' } });
          remove('agreements', agreement.id);
        }}
      />
      <Button variant="ghost" title="Volver" onPress={() => router.back()} />
    </Screen>
  );
}
