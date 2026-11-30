import { router } from 'expo-router';
import React, { useState } from 'react';
import { Text, View } from 'react-native';
import { formatMoney, formatNumber, numberToInput, parseDecimal } from '../../domain/money';
import { FX_CASA_LABEL } from '../../domain/assumptions';
import { formatPeriodShort } from '../../domain/period';
import { useStore } from '../../state/store';
import { FxChoicePicker } from '../../ui/FxChoicePicker';
import { AccountCard } from '../../ui/AccountCard';
import { MarginEditor } from '../../ui/MarginEditor';
import { Button, Card, Chips, DemoBadge, Field, ListItem, Money, Muted, Screen, Title } from '../../ui/components';
import { BALANCE_KIND_LABEL, formatQuoteDate } from '../../ui/labels';
import { colors, spacing } from '../../ui/theme';

export default function Supuestos() {
  const { data, projection, updateSettings, hasDemo, loadDemo, clearDemo, resetAll, quotesStatus, quotesError, refreshQuotes, inflationError } = useStore();
  const [inflation, setInflation] = useState(numberToInput(data.settings.inflationMonthlyPct));
  const [inflErr, setInflErr] = useState<string>();
  const [confirmReset, setConfirmReset] = useState(false);
  const [resetErr, setResetErr] = useState<string>();

  // Si la inflación cambia desde otro lado (otro dispositivo), refrescar el campo.
  const [seenInflation, setSeenInflation] = useState(data.settings.inflationMonthlyPct);
  if (seenInflation !== data.settings.inflationMonthlyPct) {
    setSeenInflation(data.settings.inflationMonthlyPct);
    setInflation(numberToInput(data.settings.inflationMonthlyPct));
  }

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
        <Title right={<Button small variant="secondary" title={quotesStatus === 'loading' ? 'Actualizando…' : 'Actualizar'} onPress={refreshQuotes} disabled={quotesStatus === 'loading'} />}>
          Cotizaciones del dólar
        </Title>
        <Muted style={{ marginBottom: spacing.sm }}>
          Se actualizan solas desde DolarApi (dolarapi.com). Tocá una para ajustar cuánto estimás que varía por mes o fijar valores de meses futuros.
        </Muted>
        {quotesStatus === 'error' ? (
          <Muted style={{ color: colors.warning, marginBottom: spacing.sm }}>No se pudieron actualizar ({quotesError}). Se muestran los últimos valores guardados.</Muted>
        ) : null}
        {data.fxQuotes.map((q) => (
          <ListItem key={q.casa} title={`Dólar ${FX_CASA_LABEL[q.casa]}`}
            subtitle={q.current
              ? `Compra $ ${formatNumber(q.current.compra)} · Venta $ ${formatNumber(q.current.venta)} · ${q.source === 'api' ? `al ${formatQuoteDate(q.quotedAt)}` : 'cargado a mano'}`
              : 'Sin datos todavía'}
            right={<Text style={{ color: colors.primary }}>Ver ›</Text>} onPress={() => router.push(`/cotizacion/${q.casa}`)} />
        ))}
        <View style={{ marginTop: spacing.md }}>
          <FxChoicePicker
            label="Dólar para consolidar y ver en USD"
            value={data.settings.displayFx}
            onChange={(c) => updateSettings({ displayFx: c })}
            hint="Se usa para pasar gastos y saldos entre pesos y dólares. Cada ingreso en USD usa el dólar que elijas en ese ingreso."
          />
        </View>
      </Card>

      <Card>
        <Title right={<Button small variant="secondary" title="+ Agregar" onPress={() => router.push('/convenio/nuevo')} />}>Convenios y aumentos salariales</Title>
        <Muted style={{ marginBottom: spacing.sm }}>
          Elegí tu convenio desde el ingreso (sueldo → «Convenio / sindicato»): la app aplica los aumentos y bonos publicados de los principales convenios, revisados a fin de cada mes. Si el tuyo no está, cargalo a mano.
        </Muted>
        {data.agreements.length === 0 ? <Muted>No cargaste convenios.</Muted> : data.agreements.map((a) => (
          <ListItem key={a.id} title={a.name} badges={a.isDemo ? <DemoBadge /> : null}
            subtitle={a.catalogId ? `Del catálogo · se actualiza solo${a.includeBonuses === false ? ' · sin bonos' : ''}` : `${a.increases.filter((i) => i.status === 'published').length} publicado(s) · ${a.increases.filter((i) => i.status === 'estimated').length} estimado(s)${a.futureEstimate ? ` · luego ${formatNumber(a.futureEstimate.percent)}% c/${a.futureEstimate.everyMonths} meses` : ''}`}
            right={<Text style={{ color: colors.primary }}>Editar ›</Text>} onPress={() => router.push(`/convenio/${a.id}`)} />
        ))}
      </Card>

      <Card>
        <Title>Inflación estimada</Title>
        <Muted style={{ marginBottom: spacing.sm }}>Se aplica a los gastos fijos con regla «Evolución estimada».</Muted>
        <Chips
          value={data.settings.inflationSource === 'manual' ? 'manual' : 'auto'}
          onChange={(v) => updateSettings({ inflationSource: v })}
          options={[{ value: 'auto', label: 'Automática (INDEC)' }, { value: 'manual', label: 'A mano' }]}
        />
        {data.settings.inflationSource === 'manual' ? (
          <>
            <Field
              label="Aumento mensual estimado (%)"
              value={inflation}
              onChangeText={setInflation}
              onBlur={saveInflation}
              onSubmitEditing={saveInflation}
              keyboardType="decimal-pad"
              error={inflErr}
              hint="Es un supuesto, no un dato oficial."
            />
            <Button small variant="secondary" title="Aplicar" onPress={saveInflation} />
          </>
        ) : data.settings.inflationAuto ? (
          <>
            <Text style={{ color: colors.text }}>
              Se usa <Text style={{ fontWeight: '700' }}>{formatNumber(data.settings.inflationAuto.monthlyPct)}% mensual</Text>.
            </Text>
            <Muted style={{ fontSize: 12, marginTop: 4 }}>
              Es el promedio de la inflación interanual de los últimos 12 meses publicados ({formatPeriodShort(data.settings.inflationAuto.fromPeriod)} a {formatPeriodShort(data.settings.inflationAuto.toPeriod)}): {formatNumber(data.settings.inflationAuto.annualAvgPct)}% anual, que equivale a {formatNumber(data.settings.inflationAuto.monthlyPct)}% por mes. Fuente: INDEC, vía ArgentinaDatos. Se actualiza sola cuando hay un dato nuevo.
            </Muted>
            {inflationError ? <Muted style={{ fontSize: 12, color: colors.warning, marginTop: 4 }}>No se pudo actualizar ({inflationError}). Se usa el último valor.</Muted> : null}
          </>
        ) : (
          <Muted style={{ color: colors.warning }}>
            Todavía no se pudo obtener la inflación del INDEC{inflationError ? ` (${inflationError})` : ''}. Mientras tanto se usa {formatNumber(data.settings.inflationMonthlyPct)}% mensual; podés cargarla a mano.
          </Muted>
        )}
      </Card>

      <Card>
        <Title>Margen de seguridad</Title>
        <MarginEditor />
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
