import { router } from 'expo-router';
import React, { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { Text } from '../../ui/Text';
import { FX_CASA_LABEL, fxChoiceLabel } from '../../domain/assumptions';
import { effectiveInflationPct } from '../../domain/inflation';
import { marginLabel } from '../../domain/margin';
import { formatNumber, numberToInput, parseDecimal } from '../../domain/money';
import { agreementsImpact, fxImpact, inflationImpact, marginImpact, quotesAge } from '../../domain/params';
import { formatPeriodShort } from '../../domain/period';
import { fxFor } from '../../domain/projection';
import { useStore } from '../../state/store';
import { Button, Chips, DemoBadge, Field, ListItem, Muted, Screen } from '../../ui/components';
import { FxChoicePicker } from '../../ui/FxChoicePicker';
import { MarginEditor } from '../../ui/MarginEditor';
import { ParamRow } from '../../ui/ParamRow';
import { animateNext } from '../../ui/feedback';
import { formatQuoteDate } from '../../ui/labels';
import { colors, spacing } from '../../ui/theme';

type Key = 'fx' | 'quotes' | 'inflation' | 'agreements' | 'margin';

export default function Parametros() {
  const { data, projection, updateSettings, quotesStatus, quotesError, refreshQuotes, inflationError } = useStore();
  const [open, setOpen] = useState<Key | null>(null);
  const toggle = (k: Key) => { animateNext(); setOpen(open === k ? null : k); };
  const cur = data.settings.displayCurrency;
  const s = data.settings;

  // Inflación a mano.
  const [inflation, setInflation] = useState(numberToInput(s.inflationMonthlyPct));
  const [inflErr, setInflErr] = useState<string>();
  const [why, setWhy] = useState(false);
  const [seenInflation, setSeenInflation] = useState(s.inflationMonthlyPct);
  if (seenInflation !== s.inflationMonthlyPct) {
    setSeenInflation(s.inflationMonthlyPct);
    setInflation(numberToInput(s.inflationMonthlyPct));
  }
  const saveInflation = () => {
    const n = parseDecimal(inflation);
    if (n === null || n < -50 || n > 100) return setInflErr('Ingresá un porcentaje entre -50 y 100.');
    setInflErr(undefined);
    updateSettings({ inflationMonthlyPct: n });
  };

  const ref = fxFor(data, s.displayFx, projection.todayPeriod, projection.todayPeriod);
  const auto = s.inflationSource !== 'manual';
  const agreementNames = data.agreements.map((a) => a.name);

  return (
    <Screen>
      <Muted style={{ paddingHorizontal: spacing.xs }}>
        Lo que la app asume para proyectar. Tocá uno para ver de dónde sale y cambiarlo.
      </Muted>

      <View style={st.list}>
        <ParamRow title="Dólar de referencia" open={open === 'fx'} onToggle={() => toggle('fx')}
          value={`${fxChoiceLabel(s.displayFx)}${ref ? ` · $ ${formatNumber(ref.rate)}` : ' · sin datos'}`}
          impact={fxImpact(data)}>
          <FxChoicePicker label="Dólar para consolidar y ver en USD" value={s.displayFx} onChange={(c) => updateSettings({ displayFx: c })}
            hint="Cada ingreso o gasto en USD puede usar su propio dólar (se elige en ese concepto)." />
        </ParamRow>

        <ParamRow title={quotesStatus === 'loading' ? 'Actualizando…' : quotesAge(data, new Date())} open={open === 'quotes'} onToggle={() => toggle('quotes')}
          actionLabel="Ver" value="Cotizaciones del dólar"
          impact="Se actualizan solas desde DolarApi (dolarapi.com). Se usa siempre el valor de hoy: no se proyecta una suba.">
          <View style={st.qHead}>
            <Text style={[st.qTh, { flex: 1 }]}>Dólar</Text>
            <Text style={[st.qTh, st.qNum]}>Compra</Text>
            <Text style={[st.qTh, st.qNum]}>Venta</Text>
          </View>
          {data.fxQuotes.map((q) => {
            const isRef = q.casa === s.displayFx.casa;
            return (
              <Pressable key={q.casa} accessibilityRole="button" accessibilityLabel={`Dólar ${FX_CASA_LABEL[q.casa]}`} onPress={() => router.push(`/cotizacion/${q.casa}`)}
                style={({ pressed }) => [st.qRow, isRef && st.qRef, pressed && { opacity: 0.7 }]}>
                <View style={{ flex: 1 }}>
                  <Text style={st.qName}>{FX_CASA_LABEL[q.casa]}{isRef ? <Text style={st.refTag}>  referencia</Text> : null}</Text>
                  {q.source === 'manual' ? <Text style={st.qSmall}>cargado a mano</Text> : q.quotedAt ? <Text style={st.qSmall}>al {formatQuoteDate(q.quotedAt)}</Text> : null}
                </View>
                <Text style={[st.qVal, st.qNum]}>{q.current ? `$ ${formatNumber(q.current.compra)}` : '—'}</Text>
                <Text style={[st.qVal, st.qNum]}>{q.current ? `$ ${formatNumber(q.current.venta)}` : '—'}</Text>
              </Pressable>
            );
          })}
          {quotesStatus === 'error' ? (
            <Muted style={{ color: colors.warning, marginTop: spacing.sm, fontSize: 12 }}>No se pudieron actualizar ({quotesError}). Se muestran los últimos valores guardados.</Muted>
          ) : null}
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm, marginTop: spacing.sm }}>
            <Button small variant="secondary" title={quotesStatus === 'loading' ? 'Actualizando…' : 'Actualizar ahora'} onPress={refreshQuotes} disabled={quotesStatus === 'loading'} />
            <Muted style={{ fontSize: 12, flex: 1 }}>Tocá una para cargarla a mano si la fuente no responde.</Muted>
          </View>
        </ParamRow>

        <ParamRow title="Inflación estimada" open={open === 'inflation'} onToggle={() => toggle('inflation')}
          value={`${formatNumber(effectiveInflationPct(s))}% por mes · ${!auto ? 'a mano' : s.inflationAuto ? 'automática (INDEC)' : 'automática, sin datos aún'}`}
          impact={inflationImpact(data)}>
          <Chips value={auto ? 'auto' : 'manual'} onChange={(v) => updateSettings({ inflationSource: v })}
            options={[{ value: 'auto', label: 'Automática (INDEC)' }, { value: 'manual', label: 'A mano' }]} />
          {!auto ? (
            <>
              <Field label="Aumento mensual estimado (%)" value={inflation} onChangeText={setInflation} onBlur={saveInflation} onSubmitEditing={saveInflation}
                keyboardType="decimal-pad" error={inflErr} hint="Es un supuesto, no un dato oficial." />
              <Button small variant="secondary" title="Aplicar" onPress={saveInflation} />
            </>
          ) : s.inflationAuto ? (
            <>
              <Pressable accessibilityRole="button" onPress={() => setWhy(!why)}>
                <Text style={st.link}>{why ? 'Ocultar' : '¿De dónde sale?'}</Text>
              </Pressable>
              {why ? (
                <Muted style={{ fontSize: 12, marginTop: 4 }}>
                  Es el promedio de la inflación interanual de los últimos 12 meses publicados ({formatPeriodShort(s.inflationAuto.fromPeriod)} a {formatPeriodShort(s.inflationAuto.toPeriod)}): {formatNumber(s.inflationAuto.annualAvgPct)}% anual, que equivale a {formatNumber(s.inflationAuto.monthlyPct)}% por mes. Fuente: INDEC, vía ArgentinaDatos. Se actualiza sola cuando hay un dato nuevo.
                </Muted>
              ) : null}
              {inflationError ? <Muted style={{ fontSize: 12, color: colors.warning, marginTop: 4 }}>No se pudo actualizar ({inflationError}). Se usa el último valor.</Muted> : null}
            </>
          ) : (
            <Muted style={{ color: colors.warning }}>
              Todavía no se pudo obtener la inflación del INDEC{inflationError ? ` (${inflationError})` : ''}. Mientras tanto se usa {formatNumber(s.inflationMonthlyPct)}% mensual; podés cargarla a mano.
            </Muted>
          )}
        </ParamRow>

        <ParamRow title="Convenios y aumentos salariales" open={open === 'agreements'} onToggle={() => toggle('agreements')}
          value={agreementNames.length ? agreementNames.join(', ') : 'Ninguno'}
          impact={agreementsImpact(data)}>
          <Muted style={{ marginBottom: spacing.sm, fontSize: 13 }}>
            Se eligen desde el ingreso (sueldo → «Convenio / sindicato»). Los del catálogo se actualizan solos a fin de cada mes; si el tuyo no está, cargalo a mano.
          </Muted>
          {data.agreements.map((a) => (
            <ListItem key={a.id} title={a.name} badges={a.isDemo ? <DemoBadge /> : null}
              subtitle={a.catalogId ? `Del catálogo · se actualiza solo${a.includeBonuses === false ? ' · sin bonos' : ''}` : `${a.increases.filter((i) => i.status === 'published').length} publicado(s) · ${a.increases.filter((i) => i.status === 'estimated').length} estimado(s)${a.futureEstimate ? ` · luego ${formatNumber(a.futureEstimate.percent)}% c/${a.futureEstimate.everyMonths} meses` : ''}`}
              right={<Text style={{ color: colors.primary }}>Editar ›</Text>} onPress={() => router.push(`/convenio/${a.id}`)} />
          ))}
          <View style={{ marginTop: spacing.sm, alignSelf: 'flex-start' }}>
            <Button small variant="secondary" title="+ Cargar un convenio a mano" onPress={() => router.push('/convenio/nuevo')} />
          </View>
        </ParamRow>

        <ParamRow title="Margen de seguridad" open={open === 'margin'} onToggle={() => toggle('margin')} last
          value={marginLabel(s)}
          impact={marginImpact(data, projection, cur)}>
          <MarginEditor />
        </ParamRow>
      </View>

      <View style={st.links}>
        <Pressable accessibilityRole="button" onPress={() => router.push('/saldos')} style={st.linkRow}>
          <Text style={st.linkTitle}>Tus saldos</Text>
          <Text style={st.linkText}>Se actualizan en «Actualizar saldos» ›</Text>
        </Pressable>
        <Pressable accessibilityRole="button" onPress={() => router.push('/cuenta')} style={[st.linkRow, { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.border }]}>
          <Text style={st.linkTitle}>Cuenta y datos</Text>
          <Text style={st.linkText}>Demo, borrar datos, cuenta ›</Text>
        </Pressable>
      </View>
    </Screen>
  );
}

const st = StyleSheet.create({
  list: { backgroundColor: colors.card, borderRadius: 20, borderWidth: StyleSheet.hairlineWidth, borderColor: colors.border, overflow: 'hidden' },
  qHead: { flexDirection: 'row', paddingHorizontal: spacing.sm, paddingBottom: 6 },
  qTh: { fontSize: 11, letterSpacing: 0.4, textTransform: 'uppercase', color: colors.muted, fontWeight: '600' },
  qNum: { width: 92, textAlign: 'right' },
  qRow: { flexDirection: 'row', alignItems: 'center', paddingVertical: 9, paddingHorizontal: spacing.sm, borderRadius: 10 },
  qRef: { backgroundColor: colors.primarySoft },
  qName: { fontSize: 14, fontWeight: '600', color: colors.text },
  refTag: { fontSize: 11, color: colors.primary, fontWeight: '600' },
  qSmall: { fontSize: 11, color: colors.muted, marginTop: 1 },
  qVal: { fontSize: 13, color: colors.text, fontVariant: ['tabular-nums'] },
  link: { color: colors.primary, fontWeight: '600', fontSize: 13, marginTop: spacing.sm },
  links: { backgroundColor: colors.card, borderRadius: 16, borderWidth: StyleSheet.hairlineWidth, borderColor: colors.border },
  linkRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingVertical: 14, paddingHorizontal: spacing.lg, gap: spacing.sm },
  linkTitle: { fontSize: 15, fontWeight: '600', color: colors.text },
  linkText: { fontSize: 13, color: colors.primary },
});
