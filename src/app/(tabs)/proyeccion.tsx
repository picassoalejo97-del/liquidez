import { router } from 'expo-router';
import React, { useMemo, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { Text } from '../../ui/Text';
import { fxChoiceLabel } from '../../domain/assumptions';
import { effectiveInflationPct } from '../../domain/inflation';
import { formatMoney, formatNumber, formatPlain, parseDecimal } from '../../domain/money';
import { addMonths, capitalize, comparePeriods, formatPeriodShort } from '../../domain/period';
import { explainChanges, type MonthChanges } from '../../domain/changes';
import { fxFor, projectRange } from '../../domain/projection';
import type { MonthProjection } from '../../domain/types';
import { useStore } from '../../state/store';
import { Banner, Button, Field, Muted, Screen, StatusBadge } from '../../ui/components';
import { Disclosure } from '../../ui/Disclosure';
import { MarginSummary } from '../../ui/MarginEditor';
import { marginLabel, monthHealth } from '../../domain/margin';
import { RangeBar } from '../../ui/RangeBar';
import { animateNext } from '../../ui/feedback';
import { colors, spacing, fonts } from '../../ui/theme';

const hasEstimates = (m: MonthProjection, cur: 'ARS' | 'USD') =>
  m.totals[cur].incomeByStatus.estimated + m.totals[cur].expenseByStatus.estimated > 0;

export default function Proyeccion() {
  const { data, projection: real, startPeriod, viewRange } = useStore();
  const cur = data.settings.displayCurrency;
  const showAcc = !!data.settings.showAccumulated;
  const today = fxFor(data, data.settings.displayFx, real.todayPeriod, real.todayPeriod);

  // Simulación: solo en esta pantalla, no se guarda ni cambia el resto de la app.
  const [simInput, setSimInput] = useState('');
  const simPct = parseDecimal(simInput);
  const simValid = simPct !== null && simPct >= -50 && simPct <= 100;
  const simulating = simValid && simPct !== 0;
  const projection = useMemo(
    () => (simulating ? projectRange(data, viewRange, startPeriod, new Date().getDate(), simPct!) : real),
    [simulating, data, startPeriod, simPct, real, viewRange],
  );
  // ¿Por qué cambia? Cada mes contra el anterior (el mes en curso no se compara: está a medias).
  const changes = useMemo(() => {
    const ms = projection.months;
    const firstPrev = addMonths(viewRange.from, -1);
    const extra = comparePeriods(firstPrev, projection.todayPeriod) > 0
      ? projectRange(data, { from: firstPrev, to: firstPrev }, startPeriod, new Date().getDate(), simulating ? simPct! : 0).months[0]
      : undefined;
    const out: Record<string, MonthChanges | undefined> = {};
    ms.forEach((m, i) => {
      const prev = i > 0 ? ms[i - 1] : extra;
      if (!prev || prev.period === projection.todayPeriod || m.period === projection.todayPeriod) return;
      out[m.period] = explainChanges(data, prev, m, cur, projection.todayPeriod);
    });
    return out;
  }, [projection, data, cur, viewRange.from, startPeriod, simulating, simPct]);
  const [openMonth, setOpenMonth] = useState<string | null>(null);

  const hasUsd = [...data.incomes, ...data.fixedExpenses, ...data.installments, ...data.debts, ...data.variableExpenses]
    .some((x) => x.currency === 'USD');

  const months = projection.months;
  const total = months.reduce(
    (a, m) => ({ income: a.income + m.totals[cur].income, expense: a.expense + m.totals[cur].expense, result: a.result + m.totals[cur].result }),
    { income: 0, expense: 0, result: 0 },
  );
  const n = Math.max(1, months.length);
  const negatives = months.filter((m) => m.totals[cur].result < 0);
  const tight = months.filter((m) => monthHealth(data.settings, m, cur) === 'tight');
  const maxAbs = Math.max(1, ...months.map((m) => Math.abs(m.totals[cur].result)));
  const withAcc = showAcc && projection.hasInitialBalance;
  const fmt = (c: number) => formatMoney(c, cur, { decimals: false });

  return (
    <Screen>
      <RangeBar />

      {/* Resumen del período */}
      <View style={s.hero}>
        <Text style={s.overline}>Resultado del período</Text>
        <Text style={[s.heroValue, { color: total.result < 0 ? colors.negative : colors.text }]}>{fmt(total.result)}</Text>
        <View style={s.stats}>
          <Stat label="Ingresos" value={fmt(total.income)} color={colors.income} />
          <Stat label="Gastos" value={fmt(total.expense)} color={colors.expense} />
          <Stat label="Promedio / mes" value={fmt(Math.round(total.result / n))} color={total.result < 0 ? colors.negative : colors.text} />
        </View>
        <View style={s.heroFoot}>
          <View style={[s.chip, { backgroundColor: negatives.length ? colors.negativeSoft : colors.positiveSoft }]}>
            <Text style={[s.chipText, { color: negatives.length ? colors.negative : colors.positive }]}>
              {negatives.length
                ? `${negatives.length} ${negatives.length === 1 ? 'mes' : 'meses'} en negativo`
                : tight.length ? 'Ningún mes en negativo' : 'Todos los meses en positivo'}
            </Text>
          </View>
          {tight.length ? (
            <View style={[s.chip, { backgroundColor: colors.warningSoft }]}>
              <Text style={[s.chipText, { color: colors.warning }]}>{tight.length} {tight.length === 1 ? 'mes queda corto' : 'meses quedan cortos'}</Text>
            </View>
          ) : null}
          {simulating ? (
            <View style={[s.chip, { backgroundColor: colors.warningSoft }]}>
              <Text style={[s.chipText, { color: colors.warning }]}>Simulando dólar +{formatNumber(simPct!)}%/mes</Text>
            </View>
          ) : null}
        </View>
        <Text style={s.fxLine}>
          US$ 1 = {today ? `$ ${formatNumber(today.rate)}` : 'sin datos'} · {fxChoiceLabel(data.settings.displayFx)}, hoy
        </Text>
      </View>

      <Pressable accessibilityRole="button" onPress={() => router.push('/permitir')} style={({ pressed }) => [s.afford, pressed && { opacity: 0.85 }]}>
        <View style={s.affordIcon}><Text style={{ color: colors.primary, fontSize: 18, fontWeight: '700' }}>?</Text></View>
        <View style={{ flex: 1 }}>
          <Text style={s.affordTitle}>¿Me lo puedo permitir?</Text>
          <Text style={s.small}>Simulá una compra o un gasto nuevo y mirá cómo quedan tus meses.</Text>
        </View>
        <Text style={{ color: colors.primary, fontSize: 18 }}>›</Text>
      </Pressable>

      {showAcc && !projection.hasInitialBalance ? (
        <Banner tone="info">Sin saldos cargados no hay saldo acumulado: cargá tus saldos de hoy.</Banner>
      ) : null}

      {/* Mes a mes */}
      <View style={s.table}>
        <View style={s.headRow}>
          <Text style={[s.th, { flex: 1.1 }]}>Mes</Text>
          <Text style={[s.th, s.num]}>Ingresos</Text>
          <Text style={[s.th, s.num]}>Gastos</Text>
          <Text style={[s.th, s.num]}>Resultado</Text>
          {withAcc ? <Text style={[s.th, s.num]}>Acumulado</Text> : null}
        </View>
        {months.map((m) => {
          const t = m.totals[cur];
          const neg = t.result < 0;
          const past = m.period < projection.todayPeriod;
          const est = hasEstimates(m, cur);
          const ch = changes[m.period];
          const top = ch?.reasons[0];
          const open = openMonth === m.period;
          return (
            <View key={m.period} style={[s.rowWrap, neg && s.rowNeg, !neg && monthHealth(data.settings, m, cur) === 'tight' && s.rowShort, open && s.rowOpen]}>
            <Pressable accessibilityRole="button" accessibilityState={{ expanded: open }} accessibilityLabel={`${formatPeriodShort(m.period)}: ver por qué cambia`}
              onPress={() => { animateNext(); setOpenMonth(open ? null : m.period); }}
              style={({ pressed }) => [s.row, pressed && { opacity: 0.7 }]}>
              <View style={{ flex: 1.1, flexDirection: 'row', alignItems: 'center', gap: 5 }}>
                <Text style={[s.month, past && { color: colors.muted }]}>{capitalize(formatPeriodShort(m.period))}</Text>
                {est ? <View style={s.estDot} accessibilityLabel="Incluye estimados" /> : null}
                {m.period === projection.todayPeriod ? <Text style={s.todayTag}>hoy</Text> : null}
              </View>
              <Text style={[s.td, s.num, { color: colors.muted }]}>{formatPlain(t.income)}</Text>
              <Text style={[s.td, s.num, { color: colors.muted }]}>{formatPlain(t.expense)}</Text>
              <View style={s.num}>
                <Text style={[s.td, s.result, { color: neg ? colors.negative : colors.text }]}>{formatPlain(t.result)}</Text>
                <View style={s.barTrack}>
                  <View style={[s.bar, { width: `${Math.max(4, (Math.abs(t.result) / maxAbs) * 100)}%`, backgroundColor: neg ? colors.negative : colors.positive }]} />
                </View>
              </View>
              {withAcc ? (
                <Text style={[s.td, s.num, { color: (t.balance ?? 0) < 0 ? colors.negative : colors.primary, fontWeight: '600' }]}>
                  {t.balance !== null ? formatPlain(t.balance) : '—'}
                </Text>
              ) : null}
            </Pressable>
            {top && !open ? (
              <Pressable onPress={() => { animateNext(); setOpenMonth(m.period); }} style={s.hintRow}>
                <Text style={[s.hintArrow, { color: top.deltaCents >= 0 ? colors.positive : colors.negative }]}>{top.deltaCents >= 0 ? '▲' : '▼'}</Text>
                <Text style={s.hintText} numberOfLines={1}>{top.text}{ch!.reasons.length > 1 ? ` · y ${ch!.reasons.length - 1} más` : ''}</Text>
              </Pressable>
            ) : null}
            {open ? (
              <View style={s.why}>
                <Text style={s.whyTitle}>
                  {ch ? (ch.deltaCents === 0 ? 'Igual que el mes anterior' : `${ch.deltaCents > 0 ? 'Mejora' : 'Empeora'} ${formatMoney(Math.abs(ch.deltaCents), cur, { decimals: false })} contra ${formatPeriodShort(addMonths(m.period, -1))}`) : 'Primer mes proyectado'}
                </Text>
                {ch?.reasons.map((r) => (
                  <View key={r.key} style={s.whyRow}>
                    <Text style={[s.hintArrow, { color: r.deltaCents >= 0 ? colors.positive : colors.negative }]}>{r.deltaCents >= 0 ? '▲' : '▼'}</Text>
                    <Text style={s.whyText}>{r.text}</Text>
                    <Text style={[s.whyAmt, { color: r.deltaCents >= 0 ? colors.positive : colors.negative }]}>
                      {r.deltaCents >= 0 ? '+' : '−'}{formatPlain(Math.abs(r.deltaCents))}
                    </Text>
                  </View>
                ))}
                {ch && Math.abs(ch.restCents) >= 100_00 ? (
                  <View style={s.whyRow}>
                    <Text style={[s.hintArrow, { color: colors.muted }]}>·</Text>
                    <Text style={[s.whyText, { color: colors.muted }]}>Cambios menores</Text>
                    <Text style={[s.whyAmt, { color: colors.muted }]}>{ch.restCents >= 0 ? '+' : '−'}{formatPlain(Math.abs(ch.restCents))}</Text>
                  </View>
                ) : null}
                {!ch ? <Text style={s.whyText}>Se compara desde el mes siguiente: el mes en curso está a medias.</Text> : null}
                <Pressable accessibilityRole="button" onPress={() => router.push(`/mes/${m.period}`)} style={{ alignSelf: 'flex-start', marginTop: 6 }}>
                  <Text style={s.link}>Ver todos los conceptos del mes ›</Text>
                </Pressable>
              </View>
            ) : null}
            </View>
          );
        })}
        <View style={s.totalRow}>
          <Text style={[s.month, { flex: 1.1 }]}>Total</Text>
          <Text style={[s.td, s.num, s.totalNum]}>{formatPlain(total.income)}</Text>
          <Text style={[s.td, s.num, s.totalNum]}>{formatPlain(total.expense)}</Text>
          <Text style={[s.td, s.num, s.totalNum, { color: total.result < 0 ? colors.negative : colors.text }]}>{formatPlain(total.result)}</Text>
          {withAcc ? <View style={s.num} /> : null}
        </View>
        <View style={[s.totalRow, { borderTopWidth: 0, paddingTop: 2 }]}>
          <Text style={[s.small, { flex: 1.1 }]}>Promedio</Text>
          <Text style={[s.small, s.num]}>{formatPlain(Math.round(total.income / n))}</Text>
          <Text style={[s.small, s.num]}>{formatPlain(Math.round(total.expense / n))}</Text>
          <Text style={[s.small, s.num]}>{formatPlain(Math.round(total.result / n))}</Text>
          {withAcc ? <View style={s.num} /> : null}
        </View>
        <View style={s.legend}>
          <View style={s.estDot} />
          <Text style={s.small}>El mes incluye importes estimados</Text>
          <Text style={[s.small, { marginLeft: 'auto' }]}>{cur === 'ARS' ? 'En pesos' : 'En dólares'}, sin centavos</Text>
        </View>
        {tight.length ? (
          <View style={[s.legend, { marginTop: 4 }]}>
            <View style={[s.estDot, { backgroundColor: colors.warningSoft, borderWidth: 1, borderColor: colors.warning, width: 10, height: 10, borderRadius: 3 }]} />
            <Text style={s.small}>Queda corto: positivo, pero menos que tu margen de seguridad ({marginLabel(data.settings)})</Text>
          </View>
        ) : null}
        <Text style={[s.small, { marginTop: 4 }]}>Tocá un mes para ver por qué cambia y el detalle de cada concepto.</Text>
      </View>

      <Disclosure
        title="Simular suba del dólar"
        initiallyOpen={simulating}
        badge={simulating ? <Text style={[s.chipText, { color: colors.warning }]}>+{formatNumber(simPct!)}%/mes</Text> : <Text style={s.small}>Desactivada</Text>}
      >
        <Field
          label="Suba mensual del dólar (%)"
          value={simInput}
          onChangeText={setSimInput}
          keyboardType="numbers-and-punctuation"
          placeholder="0"
          error={simInput.trim() && !simValid ? 'Ingresá un porcentaje entre -50 y 100.' : undefined}
          hint="Solo para simular: no se guarda ni cambia el resto de la app. Vacío o 0 = el dólar se mantiene en el valor de hoy."
        />
        {simulating ? (
          <Banner tone="warning" action={<Button small variant="secondary" title="Quitar" onPress={() => setSimInput('')} />}>
            El dólar sube {formatNumber(simPct!)}% por mes desde el mes siguiente a cada próximo cobro o pago.
          </Banner>
        ) : null}
        {!hasUsd ? <Muted style={{ fontSize: 12 }}>No tenés ingresos ni gastos en dólares: la simulación solo cambia la vista en USD.</Muted> : null}
      </Disclosure>

      <Disclosure title="¿Cómo se calcula?">
        <View style={{ gap: 8 }}>
          <MarginSummary />
          <Text style={s.body}>
            <Text style={{ fontWeight: '600' }}>Dólar:</Text> cada ingreso o gasto en USD usa la cotización de hoy del dólar que elegiste en él (no se proyecta una suba). Saldos y vista en USD: {fxChoiceLabel(data.settings.displayFx)}{today ? ` ($ ${formatNumber(today.rate)})` : ''}.
          </Text>
          <Text style={s.body}>
            <Text style={{ fontWeight: '600' }}>Inflación estimada para gastos:</Text> {formatNumber(effectiveInflationPct(data.settings))}% mensual.
          </Text>
          {data.agreements.map((a) => (
            <Text key={a.id} style={s.body}>
              <Text style={{ fontWeight: '600' }}>Convenio {a.name}:</Text> {a.increases.length} aumento(s) cargado(s)
              {a.futureEstimate ? ` · después, ${formatNumber(a.futureEstimate.percent)}% cada ${a.futureEstimate.everyMonths} mes(es) (estimado)` : ''}
            </Text>
          ))}
          <View style={{ flexDirection: 'row', gap: 8, flexWrap: 'wrap', marginTop: 4 }}>
            <StatusBadge status="real" />
            <StatusBadge status="confirmed" />
            <StatusBadge status="estimated" />
          </View>
          <Text style={s.small}>Real: ya ocurrió · Confirmado: compromiso conocido · Estimado: surge de un supuesto.</Text>
          <View style={{ alignSelf: 'flex-start', marginTop: 4 }}>
            <Button small variant="secondary" title="Editar parámetros" onPress={() => router.push('/parametros')} />
          </View>
        </View>
      </Disclosure>
    </Screen>
  );
}

function Stat({ label, value, color }: { label: string; value: string; color: string }) {
  return (
    <View style={{ flex: 1 }}>
      <Text style={s.statLabel}>{label}</Text>
      <Text style={[s.statValue, { color }]} numberOfLines={1} adjustsFontSizeToFit>{value}</Text>
    </View>
  );
}

const s = StyleSheet.create({
  hero: {
    backgroundColor: colors.card, borderRadius: 20, padding: spacing.lg,
    borderWidth: StyleSheet.hairlineWidth, borderColor: colors.border,
  },
  overline: { fontSize: 12, letterSpacing: 0.6, textTransform: 'uppercase', color: colors.muted, fontWeight: '600' },
  heroValue: { fontFamily: fonts.display, fontSize: 32, fontWeight: '700', marginTop: 2, fontVariant: ['tabular-nums'] },
  stats: { flexDirection: 'row', gap: spacing.md, marginTop: spacing.md },
  statLabel: { fontSize: 12, color: colors.muted },
  statValue: { fontFamily: fonts.display, fontSize: 15, fontWeight: '600', marginTop: 2, fontVariant: ['tabular-nums'] },
  heroFoot: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: spacing.md },
  chip: { borderRadius: 999, paddingVertical: 4, paddingHorizontal: 10 },
  chipText: { fontSize: 12, fontWeight: '600' },
  fxLine: { fontSize: 11, color: colors.muted, marginTop: spacing.sm },
  table: {
    backgroundColor: colors.card, borderRadius: 20, paddingVertical: spacing.md, paddingHorizontal: spacing.sm,
    borderWidth: StyleSheet.hairlineWidth, borderColor: colors.border,
  },
  headRow: { flexDirection: 'row', paddingHorizontal: spacing.sm, paddingBottom: 8 },
  th: { fontSize: 11, letterSpacing: 0.4, textTransform: 'uppercase', color: colors.muted, fontWeight: '600' },
  num: { flex: 1.35, textAlign: 'right', alignItems: 'flex-end' },
  afford: {
    flexDirection: 'row', alignItems: 'center', gap: spacing.md, backgroundColor: colors.primarySoft, borderRadius: 16,
    paddingVertical: spacing.md, paddingHorizontal: spacing.lg,
  },
  affordIcon: { width: 34, height: 34, borderRadius: 17, backgroundColor: colors.card, alignItems: 'center', justifyContent: 'center' },
  affordTitle: { fontSize: 15, fontWeight: '700', color: colors.primary },
  rowWrap: { borderRadius: 10, marginVertical: 1 },
  row: { flexDirection: 'row', alignItems: 'center', paddingTop: 10, paddingBottom: 6, paddingHorizontal: spacing.sm },
  rowNeg: { backgroundColor: colors.negativeSoft },
  rowShort: { backgroundColor: colors.warningSoft },
  rowOpen: { backgroundColor: colors.subtle },
  hintRow: { flexDirection: 'row', alignItems: 'center', gap: 5, paddingHorizontal: spacing.sm, paddingBottom: 8, marginTop: -2 },
  hintArrow: { fontSize: 9, width: 10 },
  hintText: { fontSize: 11, color: colors.muted, flex: 1 },
  why: { paddingHorizontal: spacing.sm, paddingBottom: spacing.md, gap: 6 },
  whyTitle: { fontSize: 12, fontWeight: '600', color: colors.text, marginBottom: 2 },
  whyRow: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  whyText: { fontSize: 13, color: colors.text, flex: 1 },
  whyAmt: { fontSize: 13, fontWeight: '600', fontVariant: ['tabular-nums'] },
  link: { fontSize: 13, color: colors.primary, fontWeight: '600' },
  month: { fontFamily: fonts.display, fontSize: 14, fontWeight: '600', color: colors.text },
  todayTag: { fontSize: 10, color: colors.primary, fontWeight: '600' },
  estDot: { width: 6, height: 6, borderRadius: 3, backgroundColor: colors.estimated },
  td: { fontSize: 13, fontVariant: ['tabular-nums'] },
  result: { fontFamily: fonts.display, fontWeight: '700' },
  barTrack: { width: '100%', height: 3, marginTop: 4, alignItems: 'flex-end' },
  bar: { height: 3, borderRadius: 2, opacity: 0.55 },
  totalRow: {
    flexDirection: 'row', alignItems: 'center', paddingVertical: 10, paddingHorizontal: spacing.sm,
    borderTopWidth: 1, borderTopColor: colors.border, marginTop: 4,
  },
  totalNum: { fontFamily: fonts.display, fontWeight: '700', color: colors.text },
  legend: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: spacing.sm, marginTop: spacing.sm },
  small: { fontSize: 11, color: colors.muted },
  body: { color: colors.text, fontSize: 14, lineHeight: 20 },
});
