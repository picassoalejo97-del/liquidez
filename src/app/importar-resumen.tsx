import { router, Stack, useLocalSearchParams } from 'expo-router';
import React, { useState } from 'react';
import { Switch, View } from 'react-native';
import { Text } from '../ui/Text';
import { cardBill, findStatement, guessClosingDay, reconcileInstallments } from '../domain/cards';
import { newId } from '../domain/factory';
import { centsToInput, formatMoney, parseCents } from '../domain/money';
import { addMonths, formatPeriodLong } from '../domain/period';
import { defaultDuePeriod, dueAlreadyPassed, parseStatement, type DueDate, type StatementItem } from '../domain/statement';
import type { CardStatement, CreditCard, Currency } from '../domain/types';
import { CardPicker } from '../ui/CardPicker';
import { PDF_IMPORT_AVAILABLE, PdfPasswordError, pickPdfFile, readPdfRows } from '../pdf/readPdf';
import { readSheetFile, sheetToRows } from '../domain/sheet';
import { useStore } from '../state/store';
import { MoneyField, Banner, Button, Card, Chips, Divider, Field, Muted, PeriodPicker, Row, Screen, Title } from '../ui/components';
import { CURRENCY_OPTIONS } from '../ui/labels';
import { colors, spacing } from '../ui/theme';
import { goBack } from '../ui/form';

/** Una fila editable de la revisión. */
interface Draft {
  key: string;
  include: boolean;
  description: string;
  installment: string;
  total: string;
  amount: string;
  currency: Currency;
  raw: string;
}

const toDraft = (c: StatementItem, i: number): Draft => ({
  key: `${i}`, include: true, description: c.description, installment: String(c.installment), total: String(c.total),
  amount: centsToInput(c.amountCents), currency: c.currency, raw: c.raw,
});

const NEW_CARD = '__new';

/** Filas válidas como compras del resumen (o un mensaje de error). */
function toItems(ds: Draft[]): StatementItem[] | string {
  const out: StatementItem[] = [];
  for (const d of ds) {
    if (!d.include) continue;
    const n = Number(d.installment);
    const total = Number(d.total);
    const cents = parseCents(d.amount);
    if (!d.description.trim()) return 'Hay una compra sin descripción.';
    if (!Number.isInteger(n) || !Number.isInteger(total) || total < 1 || n < 1 || n > total) {
      return `Revisá la cuota de "${d.description}": tiene que ser un número entre 1 y el total.`;
    }
    if (cents === null || cents <= 0) return `Revisá el importe de "${d.description}".`;
    out.push({ description: d.description.trim(), installment: n, total, amountCents: cents, currency: d.currency, raw: d.raw });
  }
  return out;
}

export default function ImportStatement() {
  const { cardId: paramCard } = useLocalSearchParams<{ cardId?: string }>();
  const { data, startPeriod, upsert, saveStatement } = useStore();
  const cards = data.cards ?? [];
  const [file, setFile] = useState<{ name: string; data: ArrayBuffer } | null>(null);
  const [step, setStep] = useState<'pick' | 'password' | 'review'>('pick');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();
  const [drafts, setDrafts] = useState<Draft[]>([]);
  const [due, setDue] = useState(addMonths(startPeriod, 1));
  const [cardId, setCardId] = useState(paramCard ?? (cards.length === 1 ? cards[0].id : ''));
  const [newName, setNewName] = useState('');
  const [newClosing, setNewClosing] = useState('');
  const [newDue, setNewDue] = useState('');
  const [totalArs, setTotalArs] = useState('');
  const [totalUsd, setTotalUsd] = useState('');
  const [totalsFound, setTotalsFound] = useState(false);
  const [detectedDue, setDetectedDue] = useState<DueDate | undefined>();
  const [alreadyPaid, setAlreadyPaid] = useState(false);

  const read = async (f: { name: string; data: ArrayBuffer }, pwd?: string) => {
    setBusy(true);
    setError(undefined);
    try {
      const isPdf = /\.pdf$/i.test(f.name) || new TextDecoder().decode(new Uint8Array(f.data.slice(0, 5))) === '%PDF-';
      // pdf.js puede consumir el buffer: se le pasa una copia para poder reintentar con contraseña.
      const rows = isPdf ? await readPdfRows(f.data.slice(0), pwd) : sheetToRows(readSheetFile(f.name, f.data));
      const parsed = parseStatement(rows);
      setDrafts(parsed.items.map(toDraft));
      setDue(defaultDuePeriod(parsed, startPeriod));
      setDetectedDue(parsed.due);
      setAlreadyPaid(dueAlreadyPassed(parsed.due, new Date()));
      setTotalArs(parsed.totals ? centsToInput(parsed.totals.ars) : '');
      setTotalUsd(parsed.totals ? centsToInput(parsed.totals.usd) : '');
      setTotalsFound(!!parsed.totals);
      // Tarjeta: la que se eligió antes, la única, o una con la marca del resumen.
      if (!paramCard) {
        const byBrand = parsed.brand ? cards.filter((c) => c.name.toLowerCase().includes(parsed.brand!.toLowerCase())) : [];
        setCardId(cards.length === 1 ? cards[0].id : byBrand.length === 1 ? byBrand[0].id : cards.length === 0 ? NEW_CARD : '');
      }
      setNewName(parsed.brand ?? '');
      setNewDue(parsed.due ? String(parsed.due.day) : '');
      setNewClosing(parsed.due ? String(guessClosingDay(parsed.due.day)) : '');
      setStep('review');
    } catch (e) {
      if (e instanceof PdfPasswordError) {
        setStep('password');
        if (e.incorrect) setError('Contraseña incorrecta. Probá de nuevo.');
      } else {
        setError(e instanceof Error ? e.message : String(e));
      }
    } finally {
      setBusy(false);
    }
  };

  const choose = async () => {
    setError(undefined);
    try {
      const f = await pickPdfFile();
      if (!f) return;
      setFile(f);
      setPassword('');
      await read(f);
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    }
  };

  const update = (key: string, patch: Partial<Draft>) => setDrafts((ds) => ds.map((d) => (d.key === key ? { ...d, ...patch } : d)));

  /** Con este resumen ya pagado, la compra no tiene cuotas pendientes. */
  const finished = (d: Draft) => alreadyPaid && Number(d.installment) >= Number(d.total);
  const selected = drafts.filter((d) => d.include);
  const card = cards.find((c) => c.id === cardId);
  const items = toItems(drafts);
  const rec = card && typeof items !== 'string'
    ? reconcileInstallments(data.installments, items, card.id, due, alreadyPaid, detectedDue?.day, () => 'preview')
    : null;
  const estimated = card && !findStatement(data, card.id, due) ? cardBill(data, card, due, startPeriod) : null;
  const previous = card ? findStatement(data, card.id, due) : undefined;

  const save = () => {
    setError(undefined);
    if (typeof items === 'string') return setError(items);
    const ars = totalArs.trim() ? parseCents(totalArs) : 0;
    const usd = totalUsd.trim() ? parseCents(totalUsd) : 0;
    if (ars === null || ars < 0 || usd === null || usd < 0) return setError('Revisá el total del resumen.');
    let target = card;
    if (cardId === NEW_CARD) {
      const closing = Number(newClosing);
      const dueDay = Number(newDue);
      if (!newName.trim()) return setError('Poné un nombre para la tarjeta.');
      if (!Number.isInteger(closing) || closing < 1 || closing > 31 || !Number.isInteger(dueDay) || dueDay < 1 || dueDay > 31) {
        return setError('Revisá el día de cierre y de vencimiento de la tarjeta (entre 1 y 31).');
      }
      target = { id: newId('card'), name: newName.trim(), closingDay: closing, dueDay, usdPayment: 'pesos' } satisfies CreditCard;
      upsert('cards', target);
    }
    if (!target) return setError('Elegí a qué tarjeta corresponde el resumen.');
    const r = reconcileInstallments(data.installments, items, target.id, due, alreadyPaid, detectedDue?.day, () => newId('ins'));
    const statement: CardStatement = {
      id: newId('stm'),
      cardId: target.id,
      period: due,
      dueDay: detectedDue?.period === due ? detectedDue.day : undefined,
      totalArsCents: ars,
      totalUsdCents: usd,
      importedAt: new Date().toISOString(),
      fileName: file?.name,
      undoInstallments: data.installments.filter((i) => i.cardId === target.id),
    };
    saveStatement(statement, r, alreadyPaid);
    goBack('Resumen importado');
  };

  if (!PDF_IMPORT_AVAILABLE) {
    return (
      <Screen>
        <Banner tone="info">La importación de resúmenes (PDF o Excel) por ahora está disponible en la versión web de la app. Desde el celular podés cargar las cuotas a mano.</Banner>
        <Button title="Cargar una compra en cuotas a mano" onPress={() => router.replace('/cuota/nuevo')} />
      </Screen>
    );
  }

  return (
    <Screen>
      <Stack.Screen options={{ title: 'Importar resumen' }} />
      {step === 'pick' || (step !== 'review' && !file) ? (
        <Card>
          <Title>Resumen de tarjeta (PDF o Excel)</Title>
          <Muted>
            Elegí el resumen que descargás del home banking: PDF, Excel (.xlsx o .xls) o CSV. La app busca las compras en cuotas (por ejemplo «C.05/12» o «Cuota 5 de 12») y te las muestra para que las revises antes de guardarlas.
          </Muted>
          <Muted style={{ marginTop: spacing.sm, fontSize: 12 }}>
            El archivo se lee en tu dispositivo: no se sube a ningún servidor ni se guarda. Solo se guardan las compras que confirmes.
          </Muted>
          <View style={{ marginTop: spacing.md }}>
            <Button title={busy ? 'Leyendo el archivo…' : 'Elegir archivo'} onPress={choose} disabled={busy} />
          </View>
          {error ? <Text style={{ color: colors.negative, marginTop: spacing.sm }}>{error}</Text> : null}
        </Card>
      ) : null}

      {step === 'password' && file ? (
        <Card>
          <Title>El PDF tiene contraseña</Title>
          <Muted style={{ marginBottom: spacing.sm }}>Muchos bancos usan tu DNI u otro dato. La contraseña se usa solo para abrir el archivo y no se guarda.</Muted>
          <Field label="Contraseña del PDF" value={password} onChangeText={setPassword} secureTextEntry autoCapitalize="none" onSubmitEditing={() => read(file, password)} />
          {error ? <Text style={{ color: colors.negative, marginBottom: spacing.sm }}>{error}</Text> : null}
          <Button title={busy ? 'Abriendo…' : 'Abrir'} onPress={() => read(file, password)} disabled={busy || !password} />
          <View style={{ marginTop: spacing.sm }}><Button variant="ghost" title="Elegir otro archivo" onPress={choose} /></View>
        </Card>
      ) : null}

      {step === 'review' ? (
        <>
          <Card>
            <Title>{drafts.length ? `Encontramos ${drafts.length} compra(s) en cuotas` : 'No encontramos compras en cuotas'}</Title>
            <Muted>{file?.name}</Muted>
            {drafts.length === 0 ? (
              <Muted style={{ marginTop: spacing.sm }}>
                Puede que el resumen no tenga compras en cuotas, que tu banco use un formato que todavía no reconocemos o que el archivo sea una imagen escaneada. Igual podés importar el total a pagar; las cuotas se pueden cargar a mano en la tarjeta.
              </Muted>
            ) : null}
            {(
              <>
                <View style={{ marginTop: spacing.md }}>
                  <PeriodPicker label="Este resumen vence en" value={due} onChange={setDue}
                    hint={detectedDue ? `Lo leímos del resumen (vence el ${detectedDue.day}/${detectedDue.period.slice(5)}/${detectedDue.period.slice(0, 4)}).` : 'No lo encontramos en el resumen: revisalo.'} />
                </View>
                <Row style={{ marginBottom: spacing.xs }}>
                  <Text style={{ color: colors.text, flex: 1 }}>Ya pagué este resumen</Text>
                  <Switch value={alreadyPaid} onValueChange={setAlreadyPaid} accessibilityLabel="Ya pagué este resumen" />
                </Row>
                <Muted style={{ fontSize: 12, marginBottom: spacing.md }}>
                  {alreadyPaid
                    ? `La cuota de cada compra que figura en el resumen ya se pagó en ${formatPeriodLong(due)}; la próxima va en ${formatPeriodLong(addMonths(due, 1))}.`
                    : `La cuota de cada compra que figura en el resumen se paga en ${formatPeriodLong(due)}; las anteriores ya se pagaron.`}
                  {detectedDue && dueAlreadyPassed(detectedDue, new Date()) ? ' (El vencimiento ya pasó.)' : ''}
                </Muted>
                {cardId === NEW_CARD || cards.length === 0 ? null : (
                  <CardPicker label="¿De qué tarjeta es?" cards={cards} value={cardId} onChange={setCardId} />
                )}
                {cards.length ? (
                  <Button small variant={cardId === NEW_CARD ? 'secondary' : 'ghost'} title={cardId === NEW_CARD ? 'Elegir una tarjeta cargada' : '+ Es de otra tarjeta (nueva)'}
                    onPress={() => setCardId(cardId === NEW_CARD ? '' : NEW_CARD)} />
                ) : null}
                {cardId === NEW_CARD ? (
                  <View style={{ marginTop: spacing.sm }}>
                    <Field label="Nombre de la tarjeta nueva" value={newName} onChangeText={setNewName} placeholder="Ej: Visa Banco X" />
                    <Row style={{ alignItems: 'flex-start' }}>
                      <View style={{ flex: 1 }}><Field label="Día de cierre" value={newClosing} onChangeText={setNewClosing} keyboardType="number-pad" /></View>
                      <View style={{ flex: 1 }}><Field label="Día de vencimiento" value={newDue} onChangeText={setNewDue} keyboardType="number-pad" /></View>
                    </Row>
                  </View>
                ) : null}
              </>
            )}
          </Card>

          {step === 'review' ? (
            <Card>
              <Title>Total a pagar del resumen</Title>
              <Muted style={{ marginBottom: spacing.sm }}>
                {totalsFound ? 'Lo leímos del resumen: revisalo.' : 'No lo encontramos en el archivo: copialo del resumen («Saldo actual» o «Total a pagar»).'}
              </Muted>
              <Row style={{ alignItems: 'flex-start' }}>
                <View style={{ flex: 1 }}><MoneyField label="En pesos" value={totalArs} onChangeText={setTotalArs} placeholder="0" /></View>
                <View style={{ flex: 1 }}><MoneyField label="En dólares" value={totalUsd} onChangeText={setTotalUsd} placeholder="0" /></View>
              </Row>
              <Muted style={{ fontSize: 12 }}>
                Este total pasa a ser lo único que se cuenta para {formatPeriodLong(due)}: reemplaza lo estimado con tus cuotas, suscripciones y consumos cargados.
              </Muted>
            </Card>
          ) : null}

          {step === 'review' && card && rec ? (
            <Card>
              <Title>Qué cambia al importar</Title>
              {previous ? (
                <Muted>• Reemplaza el resumen de {formatPeriodLong(due)} importado antes ({formatMoney(previous.totalArsCents, 'ARS')}{previous.totalUsdCents ? ` + ${formatMoney(previous.totalUsdCents, 'USD')}` : ''}).</Muted>
              ) : estimated && (estimated.totals.ARS || estimated.totals.USD) ? (
                <Muted>• Lo estimado para {formatPeriodLong(due)} ({[estimated.totals.ARS ? formatMoney(estimated.totals.ARS, 'ARS') : '', estimated.totals.USD ? formatMoney(estimated.totals.USD, 'USD') : ''].filter(Boolean).join(' + ')}) se reemplaza por el total del resumen.</Muted>
              ) : null}
              {rec.updated.length ? <Muted>• Se actualiza la cuota de {rec.updated.length} compra(s): {rec.updated.map((u) => u.before.description).join(', ')}.</Muted> : null}
              {rec.created.length ? <Muted>• Se agregan {rec.created.length} compra(s) nueva(s) con el nombre del resumen.</Muted> : null}
              {rec.removed.length ? (
                <Muted>• Se quitan {rec.removed.length} compra(s) que ya no están en el resumen o terminaste de pagar: {rec.removed.map((r) => r.description).join(', ')}.</Muted>
              ) : null}
              <Muted style={{ fontSize: 12, marginTop: spacing.sm }}>Los meses siguientes se siguen estimando con las cuotas que quedan, tus suscripciones y consumos. Podés deshacer la importación desde la tarjeta.</Muted>
            </Card>
          ) : null}

          {drafts.length ? (
            <Card>
              <Title>Revisá antes de importar</Title>
              <Muted style={{ marginBottom: spacing.sm }}>Corregí lo que haga falta y destildá lo que no quieras cargar.</Muted>
              {drafts.map((d, i) => (
                <View key={d.key}>
                  {i > 0 ? <Divider /> : null}
                  <Row>
                    <Text style={{ flex: 1, fontWeight: '600', color: d.include ? colors.text : colors.muted }}>
                      {d.description || 'Sin descripción'}
                    </Text>
                    <Switch value={d.include} onValueChange={(v) => update(d.key, { include: v })} accessibilityLabel={`Importar ${d.description}`} />
                  </Row>
                  {d.include && finished(d) ? <Text style={{ color: colors.muted, fontSize: 12 }}>Con este resumen ya terminaste de pagarla: no queda nada por cargar.</Text> : null}
                  {d.include ? (
                    <View style={{ marginTop: spacing.sm }}>
                      <Field label="Descripción" value={d.description} onChangeText={(v) => update(d.key, { description: v })} />
                      <Row style={{ alignItems: 'flex-start' }}>
                        <View style={{ flex: 1 }}><Field label="Cuota" value={d.installment} onChangeText={(v) => update(d.key, { installment: v })} keyboardType="number-pad" /></View>
                        <View style={{ flex: 1 }}><Field label="de" value={d.total} onChangeText={(v) => update(d.key, { total: v })} keyboardType="number-pad" /></View>
                        <View style={{ flex: 2 }}><MoneyField label={`Importe (${d.currency})`} value={d.amount} onChangeText={(v) => update(d.key, { amount: v })} /></View>
                      </Row>
                      <Chips value={d.currency} onChange={(c) => update(d.key, { currency: c })} options={CURRENCY_OPTIONS} />
                      <Muted style={{ fontSize: 11 }}>Línea del resumen: {d.raw}</Muted>
                    </View>
                  ) : null}
                </View>
              ))}
            </Card>
          ) : null}

          {step === 'review' ? (
            <View style={{ gap: spacing.sm }}>
              {error ? <Text style={{ color: colors.negative }}>{error}</Text> : null}
              <Button title="Importar resumen" onPress={save} disabled={!card && cardId !== NEW_CARD} />
              {selected.length ? (
                <Muted style={{ textAlign: 'center', fontSize: 12 }}>
                  Cuotas de {formatPeriodLong(due)} en el resumen: {summarize(selected)}
                </Muted>
              ) : null}
              <Button variant="ghost" title="Elegir otro archivo" onPress={choose} />
            </View>
          ) : null}
        </>
      ) : null}
    </Screen>
  );
}

function summarize(ds: Draft[]): string {
  const sums: Record<Currency, number> = { ARS: 0, USD: 0 };
  for (const d of ds) sums[d.currency] += parseCents(d.amount) ?? 0;
  return (['ARS', 'USD'] as Currency[]).filter((c) => sums[c] > 0).map((c) => formatMoney(sums[c], c)).join(' + ');
}
