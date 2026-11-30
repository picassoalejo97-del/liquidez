import { router, Stack } from 'expo-router';
import React, { useMemo, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { Text } from '../ui/Text';
import { newId } from '../domain/factory';
import { formatMoney, formatPlain, parseCents } from '../domain/money';
import { addMonths, capitalize, formatPeriodLong, formatPeriodShort } from '../domain/period';
import { lastPaymentPeriod, monthlyAmount, simulate, toItem, type Hypothetical, type HypoKind } from '../domain/simulate';
import type { Currency } from '../domain/types';
import { useStore } from '../state/store';
import { CardPicker } from '../ui/CardPicker';
import { MarginSummary } from '../ui/MarginEditor';
import { Button, Card, Chips, Field, MoneyField, Muted, PeriodPicker, Screen, Title } from '../ui/components';
import { CURRENCY_OPTIONS } from '../ui/labels';
import { colors, spacing, fonts } from '../ui/theme';
import { toast } from '../ui/Toast';
import { success } from '../ui/feedback';

const KIND_OPTIONS: { value: HypoKind; label: string }[] = [
  { value: 'cuotas', label: 'En cuotas' },
  { value: 'unico', label: 'Un solo pago' },
  { value: 'mensual', label: 'Gasto mensual' },
];

/** "¿Me lo puedo permitir?": simula una compra o gasto nuevo sin guardarlo. */
export default function Permitir() {
  const { data, startPeriod, viewRange, upsert } = useStore();
  const cards = data.cards ?? [];
  const cur = data.settings.displayCurrency;
  const [kind, setKind] = useState<HypoKind>('cuotas');
  const [name, setName] = useState('');
  const [currency, setCurrency] = useState<Currency>('ARS');
  const [amount, setAmount] = useState('');
  const [count, setCount] = useState('12');
  const [first, setFirst] = useState(addMonths(startPeriod, 1));
  const [cardId, setCardId] = useState(cards[0]?.id ?? '');
  const [saved, setSaved] = useState(false);

  const cents = parseCents(amount);
  const n = Number(count);
  const countOk = kind === 'unico' || (Number.isInteger(n) && (kind === 'mensual' ? n >= 0 : n >= 1) && n <= 120);
  const h: Hypothetical | null = cents && cents > 0 && countOk
    ? { kind, name: name.trim() || 'Compra simulada', currency, amountCents: cents, count: kind === 'unico' ? 1 : n, firstPeriod: first, cardId: kind === 'cuotas' && cardId ? cardId : undefined }
    : null;
  const result = useMemo(
    () => (h ? simulate(data, h, viewRange, startPeriod, new Date().getDate(), cur) : null),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [data, viewRange, startPeriod, cur, h?.kind, h?.currency, h?.amountCents, h?.count, h?.firstPeriod, h?.cardId],
  );
  const fmt = (c: number) => formatMoney(c, cur, { decimals: false });
  const last = h ? lastPaymentPeriod(h) : undefined;

  const add = () => {
    if (!h) return;
    const x = toItem({ ...h, name: name.trim() || 'Compra' }, newId(h.kind === 'cuotas' ? 'ins' : 'exp'));
    if (x.collection === 'installments') upsert('installments', x.item);
    else upsert('fixedExpenses', x.item);
    setSaved(true);
    toast('Agregado a tus gastos');
    success();
  };

  const tone = result?.verdict === 'ok' ? { bg: colors.positiveSoft, fg: colors.positive, icon: '✓' }
    : result?.verdict === 'tight' ? { bg: colors.warningSoft, fg: colors.warning, icon: '!' }
      : { bg: colors.negativeSoft, fg: colors.negative, icon: '✕' };
  const months = (ps: string[]) => ps.map(formatPeriodShort).join(', ');
  const tightest = result ? result.rows.filter((r) => result.short.includes(r.period)).reduce<typeof result.rows[number] | null>((a, b) => (!a || b.after - b.margin < a.after - a.margin ? b : a), null) : null;

  return (
    <Screen>
      <Stack.Screen options={{ title: '¿Me lo puedo permitir?' }} />
      <Card>
        <Title>¿Qué querés comprar?</Title>
        <Muted style={{ marginBottom: spacing.sm }}>Probá antes de decidir: no se guarda nada hasta que lo agregues.</Muted>
        <Chips value={kind} onChange={(k) => { setKind(k); setSaved(false); }} options={KIND_OPTIONS} />
        <Field label="¿Qué es? (opcional)" value={name} onChangeText={setName} placeholder={kind === 'mensual' ? 'Ej: Gimnasio, cochera' : 'Ej: Heladera, viaje'} />
        <Chips label="Moneda" value={currency} onChange={setCurrency} options={CURRENCY_OPTIONS} />
        <MoneyField label={kind === 'cuotas' ? `Precio total (${currency})` : kind === 'mensual' ? `Importe por mes (${currency})` : `Importe (${currency})`}
          value={amount} onChangeText={(v) => { setAmount(v); setSaved(false); }} placeholder="0" />
        {kind === 'cuotas' ? (
          <>
            <Field label="Cantidad de cuotas" value={count} onChangeText={setCount} keyboardType="number-pad"
              error={!countOk ? 'Entre 1 y 120.' : undefined}
              hint={h ? `${h.count} cuota(s) de ${formatMoney(monthlyAmount(h), currency, { decimals: false })}. Si tiene interés, poné el total con interés.` : undefined} />
            {cards.length ? <CardPicker label="¿Con qué tarjeta?" cards={cards} value={cardId} onChange={setCardId} noneLabel="Sin tarjeta" /> : null}
          </>
        ) : null}
        {kind === 'mensual' ? (
          <Field label="¿Durante cuántos meses? (0 = sin fin)" value={count} onChangeText={setCount} keyboardType="number-pad"
            error={!countOk ? 'Entre 0 y 120.' : undefined} />
        ) : null}
        <PeriodPicker label={kind === 'cuotas' ? 'Primera cuota (mes en que se paga)' : kind === 'mensual' ? 'Desde' : 'Mes en que se paga'} value={first} onChange={setFirst} />
        <View style={s.marginBox}><MarginSummary /></View>
      </Card>

      {result ? (
        <>
          <View style={[s.verdict, { backgroundColor: tone.bg }]}>
            <View style={[s.icon, { backgroundColor: tone.fg }]}><Text style={s.iconText}>{tone.icon}</Text></View>
            <View style={{ flex: 1 }}>
              <Text style={[s.verdictTitle, { color: tone.fg }]}>
                {result.verdict === 'ok' ? 'Sí, te lo podés permitir' : result.verdict === 'tight' ? 'Te alcanza, pero queda corto' : 'Así no te alcanza'}
              </Text>
              <Text style={s.verdictText}>
                {result.verdict === 'no'
                  ? `${result.negative.length === 1 ? 'Un mes queda' : `${result.negative.length} meses quedan`} en negativo: ${months(result.negative)}.${result.alreadyNegative.length ? ` (${months(result.alreadyNegative)} ya estaba${result.alreadyNegative.length > 1 ? 'n' : ''} en negativo sin la compra.)` : ''}${result.worst ? ` En ${formatPeriodLong(result.worst.period)} te faltarían ${fmt(-result.worst.after)}.` : ''}`
                  : result.verdict === 'tight' && tightest
                    ? (result.short.length === 1
                      ? `En ${formatPeriodLong(tightest.period)} te quedarían ${fmt(tightest.after)} libres para imprevistos, menos que tu margen de seguridad de ${fmt(tightest.margin)}.`
                      : `En ${months(result.short)} te quedaría menos que tu margen de seguridad. El peor: ${formatPeriodLong(tightest.period)}, con ${fmt(tightest.after)} libres para imprevistos (tu margen es ${fmt(tightest.margin)}).`)
                    : `Todos los meses te dejan al menos tu margen de seguridad.${result.worst ? ` El más justo es ${formatPeriodLong(result.worst.period)}: te quedarían ${fmt(result.worst.after)}.` : ''}`}
              </Text>
              {result.lowestBalance && data.settings.showAccumulated ? (
                <Text style={s.verdictText}>Tu saldo acumulado más bajo sería {fmt(result.lowestBalance.cents)} ({formatPeriodShort(result.lowestBalance.period)}).</Text>
              ) : null}
            </View>
          </View>

          <Card>
            <Title>Mes a mes</Title>
            <Muted style={{ fontSize: 12, marginBottom: 6 }}>
              Resultado de cada mes con pagos{last ? ` (hasta ${formatPeriodShort(last)})` : ''}, en {cur === 'ARS' ? 'pesos' : 'dólares'}.
            </Muted>
            <View style={s.head}>
              <Text style={[s.th, { flex: 1 }]}>Mes</Text>
              <Text style={[s.th, s.num]}>Hoy</Text>
              <Text style={[s.th, s.num]}>Con la compra</Text>
            </View>
            {result.rows.map((r) => (
              <View key={r.period} style={[s.row, r.after < 0 ? s.rowNeg : r.after < r.margin ? s.rowShort : null]}>
                <Text style={[s.month, { flex: 1 }]}>{capitalize(formatPeriodShort(r.period))}{r.after >= 0 && r.after < r.margin ? <Text style={s.shortTag}>  corto</Text> : null}</Text>
                <Text style={[s.td, s.num, { color: colors.muted }]}>{formatPlain(r.before)}</Text>
                <Text style={[s.td, s.num, { fontWeight: '700', color: r.after < 0 ? colors.negative : colors.text }]}>{formatPlain(r.after)}</Text>
              </View>
            ))}
          </Card>

          {saved ? (
            <Card>
              <Text style={{ color: colors.positive, fontWeight: '600' }}>Listo: lo agregaste a tus gastos.</Text>
              <View style={{ gap: spacing.sm, marginTop: spacing.sm }}>
                <Button variant="secondary" title="Ver la proyección" onPress={() => router.replace('/proyeccion')} />
              </View>
            </Card>
          ) : (
            <View style={{ gap: spacing.sm }}>
              <Button title={kind === 'cuotas' ? 'Lo compro: agregar las cuotas' : 'Lo hago: agregarlo a mis gastos'} onPress={add} />
              <Muted style={{ fontSize: 12, textAlign: 'center' }}>
                {kind === 'cuotas' ? (h?.cardId ? 'Se suma a las compras en cuotas de la tarjeta.' : 'Se suma a "Otras compras en cuotas".') : 'Se suma como gasto fijo.'} Lo podés editar o borrar después.
              </Muted>
            </View>
          )}
        </>
      ) : (
        <Muted style={{ textAlign: 'center' }}>Cargá el importe para ver cómo quedan tus meses.</Muted>
      )}
    </Screen>
  );
}

const s = StyleSheet.create({
  marginBox: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.border, paddingTop: spacing.md, marginTop: spacing.xs },
  verdict: { flexDirection: 'row', gap: spacing.md, borderRadius: 20, padding: spacing.lg },
  icon: { width: 32, height: 32, borderRadius: 16, alignItems: 'center', justifyContent: 'center' },
  iconText: { color: colors.bg, fontWeight: '700', fontSize: 16 },
  verdictTitle: { fontFamily: fonts.display, fontSize: 18, fontWeight: '700' },
  verdictText: { fontSize: 14, color: colors.text, marginTop: 4, lineHeight: 20 },
  head: { flexDirection: 'row', paddingHorizontal: spacing.sm, paddingBottom: 6 },
  th: { fontSize: 11, letterSpacing: 0.4, textTransform: 'uppercase', color: colors.muted, fontWeight: '600' },
  num: { flex: 1.3, textAlign: 'right' },
  row: { flexDirection: 'row', alignItems: 'center', paddingVertical: 9, paddingHorizontal: spacing.sm, borderRadius: 10, marginVertical: 1 },
  rowNeg: { backgroundColor: colors.negativeSoft },
  rowShort: { backgroundColor: colors.warningSoft },
  shortTag: { fontSize: 11, color: colors.warning, fontWeight: '600' },
  month: { fontFamily: fonts.display, fontSize: 14, fontWeight: '600', color: colors.text },
  td: { fontSize: 13, fontVariant: ['tabular-nums'] },
});
