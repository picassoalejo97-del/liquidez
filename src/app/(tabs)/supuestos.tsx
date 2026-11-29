import { router } from 'expo-router';
import React, { useEffect, useState } from 'react';
import { Text, View } from 'react-native';
import { formatMoney, formatNumber, numberToInput, parseDecimal } from '../../domain/money';
import { useStore } from '../../state/store';
import { AccountCard } from '../../ui/AccountCard';
import { Button, Card, Chips, DemoBadge, Field, ListItem, Money, Muted, Screen, Title } from '../../ui/components';
import { BALANCE_KIND_LABEL } from '../../ui/labels';
import { colors, spacing } from '../../ui/theme';

export default function Supuestos() {
  const { data, projection, updateSettings, hasDemo, loadDemo, clearDemo, resetAll } = useStore();
  const [inflation, setInflation] = useState(numberToInput(data.settings.inflationMonthlyPct));
  const [inflErr, setInflErr] = useState<string>();
  const [confirmReset, setConfirmReset] = useState(false);
  const [resetErr, setResetErr] = useState<string>();

  useEffect(() => setInflation(numberToInput(data.settings.inflationMonthlyPct)), [data.settings.inflationMonthlyPct]);

  const saveInflation = () => {
    const n = parseDecimal(inflation);
    if (n === null || n < -50 || n > 100) return setInflErr('Ingresá un porcentaje entre -50 y 100.');
    setInflErr(undefined);
    updateSettings({ inflationMonthlyPct: n });
  };

  return (
    <Screen>
      <Card>
        <Title right={<Button small variant="secondary" title="+ Agregar" onPress={() => router.push('/saldo/nuevo')} />}>Saldos actuales (opcional)</Title>
        {data.balances.length === 0 ? (
          <Muted>Si cargás cuánto tenés hoy (cuentas, billeteras, efectivo), la proyección muestra también el saldo acumulado.</Muted>
        ) : (
          <>
            {data.balances.map((b) => (
              <ListItem key={b.id} title={b.name} subtitle={`${BALANCE_KIND_LABEL[b.kind]} · ${b.currency}`} badges={b.isDemo ? <DemoBadge /> : null}
                right={<Money cents={b.amountCents} currency={b.currency} />} onPress={() => router.push(`/saldo/${b.id}`)} />
            ))}
            {projection.initialBalance ? (
              <Muted style={{ marginTop: 8 }}>
                Total: {formatMoney(projection.initialBalance.ARS, 'ARS')} / {formatMoney(projection.initialBalance.USD, 'USD')} (convertido con la cotización actual).
              </Muted>
            ) : null}
          </>
        )}
      </Card>

      <Card>
        <Title right={<Button small variant="secondary" title="+ Agregar" onPress={() => router.push('/cotizacion/nuevo')} />}>Cotizaciones del dólar</Title>
        <Muted style={{ marginBottom: spacing.sm }}>
          La app no descarga cotizaciones automáticamente: cargá el valor de hoy y cuánto estimás que varía por mes. Podés fijar a mano el valor de cualquier mes.
        </Muted>
        {data.fxReferences.map((r) => (
          <ListItem key={r.id} title={r.name} badges={r.isDemo ? <DemoBadge /> : null}
            subtitle={r.currentRate > 0
              ? `Hoy $${formatNumber(r.currentRate)} · ${formatNumber(r.monthlyChangePct)}% mensual estimado${Object.keys(r.overrides).length ? ` · ${Object.keys(r.overrides).length} mes(es) a mano` : ''}`
              : 'Sin configurar: tocá para cargar la cotización'}
            right={<Text style={{ color: colors.primary }}>Editar ›</Text>} onPress={() => router.push(`/cotizacion/${r.id}`)} />
        ))}
        {data.fxReferences.length > 1 ? (
          <View style={{ marginTop: spacing.md }}>
            <Chips
              label="Cotización para consolidar y ver en USD"
              value={data.settings.displayFxReferenceId}
              onChange={(id) => updateSettings({ displayFxReferenceId: id })}
              options={data.fxReferences.map((r) => ({ value: r.id, label: r.name }))}
              hint="Los ingresos en USD usan la cotización que elijas en cada ingreso."
            />
          </View>
        ) : null}
      </Card>

      <Card>
        <Title right={<Button small variant="secondary" title="+ Agregar" onPress={() => router.push('/convenio/nuevo')} />}>Convenios y aumentos salariales</Title>
        <Muted style={{ marginBottom: spacing.sm }}>
          Todavía no hay conexión automática con sindicatos o fuentes oficiales. Cargá los aumentos publicados de tu convenio y, si querés, una estimación para los meses sin información.
        </Muted>
        {data.agreements.length === 0 ? <Muted>No cargaste convenios.</Muted> : data.agreements.map((a) => (
          <ListItem key={a.id} title={a.name} badges={a.isDemo ? <DemoBadge /> : null}
            subtitle={`${a.increases.filter((i) => i.status === 'published').length} publicado(s) · ${a.increases.filter((i) => i.status === 'estimated').length} estimado(s)${a.futureEstimate ? ` · luego ${formatNumber(a.futureEstimate.percent)}% c/${a.futureEstimate.everyMonths} meses` : ''}`}
            right={<Text style={{ color: colors.primary }}>Editar ›</Text>} onPress={() => router.push(`/convenio/${a.id}`)} />
        ))}
      </Card>

      <Card>
        <Title>Inflación estimada</Title>
        <Field
          label="Aumento mensual estimado (%)"
          value={inflation}
          onChangeText={setInflation}
          onBlur={saveInflation}
          onSubmitEditing={saveInflation}
          keyboardType="decimal-pad"
          error={inflErr}
          hint="Se aplica a los gastos fijos con regla “Evolución estimada”. Es un supuesto, no un dato oficial."
        />
        <Button small variant="secondary" title="Aplicar" onPress={saveInflation} />
      </Card>

      <Card>
        <Title>Datos</Title>
        <View style={{ gap: spacing.sm }}>
          {hasDemo ? (
            <Button variant="secondary" title="Borrar datos de demostración" onPress={clearDemo} />
          ) : (
            <Button variant="secondary" title="Cargar datos de demostración" onPress={loadDemo} />
          )}
          {confirmReset ? (
            <>
              <Muted>Se borrarán todos los datos cargados en tu cuenta (en todos tus dispositivos). Tu cuenta sigue activa. No se puede deshacer.</Muted>
              <Button variant="danger" title="Sí, borrar todo" onPress={() => { setConfirmReset(false); resetAll().catch((e) => setResetErr(e instanceof Error ? e.message : String(e))); }} />
              <Button variant="ghost" title="Cancelar" onPress={() => setConfirmReset(false)} />
            </>
          ) : (
            <Button variant="danger" title="Borrar todos mis datos" onPress={() => setConfirmReset(true)} />
          )}
        </View>
        {resetErr ? <Muted style={{ color: colors.negative, marginTop: spacing.sm }}>No se pudo borrar: {resetErr}</Muted> : null}
        <Muted style={{ marginTop: spacing.sm, fontSize: 12 }}>Tus datos se guardan en tu cuenta. No se conectan bancos ni billeteras.</Muted>
      </Card>

      <AccountCard />
    </Screen>
  );
}
