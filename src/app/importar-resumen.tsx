import { router, Stack } from 'expo-router';
import React, { useState } from 'react';
import { Switch, Text, View } from 'react-native';
import { CARD_FX_DEFAULT } from '../domain/assumptions';
import { newId } from '../domain/factory';
import { centsToInput, formatMoney, parseCents } from '../domain/money';
import { addMonths, formatPeriodLong } from '../domain/period';
import { defaultDuePeriod, dueAlreadyPassed, markDuplicates, parseStatement, toInstallment, type DueDate, type ImportCandidate } from '../domain/statement';
import type { Currency, FxChoice } from '../domain/types';
import { PDF_IMPORT_AVAILABLE, PdfPasswordError, pickPdfFile, readPdfRows } from '../pdf/readPdf';
import { useStore } from '../state/store';
import { Banner, Button, Card, Chips, Divider, Field, Muted, PeriodPicker, Row, Screen, Title } from '../ui/components';
import { FxChoicePicker } from '../ui/FxChoicePicker';
import { CURRENCY_OPTIONS } from '../ui/labels';
import { colors, spacing } from '../ui/theme';

/** Una fila editable de la revisión. */
interface Draft {
  key: string;
  include: boolean;
  description: string;
  installment: string;
  total: string;
  amount: string;
  currency: Currency;
  duplicate: boolean;
  raw: string;
}

const toDraft = (c: ImportCandidate, i: number): Draft => ({
  key: `${i}`, include: !c.duplicateOf, description: c.description, installment: String(c.installment), total: String(c.total),
  amount: centsToInput(c.amountCents), currency: c.currency, duplicate: !!c.duplicateOf, raw: c.raw,
});

export default function ImportStatement() {
  const { data, startPeriod, upsert } = useStore();
  const [file, setFile] = useState<{ name: string; data: ArrayBuffer } | null>(null);
  const [step, setStep] = useState<'pick' | 'password' | 'review'>('pick');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();
  const [drafts, setDrafts] = useState<Draft[]>([]);
  const [due, setDue] = useState(addMonths(startPeriod, 1));
  const [card, setCard] = useState('');
  // Las compras en dólares con tarjeta se pagan en pesos al dólar tarjeta.
  const [fx, setFx] = useState<FxChoice>(CARD_FX_DEFAULT);
  const [detectedDue, setDetectedDue] = useState<DueDate | undefined>();
  const [alreadyPaid, setAlreadyPaid] = useState(false);

  const read = async (f: { name: string; data: ArrayBuffer }, pwd?: string) => {
    setBusy(true);
    setError(undefined);
    try {
      // pdf.js puede consumir el buffer: se le pasa una copia para poder reintentar con contraseña.
      const rows = await readPdfRows(f.data.slice(0), pwd);
      const parsed = parseStatement(rows);
      const candidates = markDuplicates(parsed.items, data.installments);
      setDrafts(candidates.map(toDraft));
      setDue(defaultDuePeriod(parsed, startPeriod));
      setDetectedDue(parsed.due);
      setAlreadyPaid(dueAlreadyPassed(parsed.due, new Date()));
      setCard(parsed.brand ?? '');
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
  const selected = drafts.filter((d) => d.include && !finished(d));
  const save = () => {
    const out = [];
    for (const d of selected) {
      const n = Number(d.installment);
      const total = Number(d.total);
      const cents = parseCents(d.amount);
      if (!d.description.trim()) return setError('Hay una compra sin descripción.');
      if (!Number.isInteger(n) || !Number.isInteger(total) || total < 1 || n < 1 || n > total) {
        return setError(`Revisá la cuota de "${d.description}": tiene que ser un número entre 1 y el total.`);
      }
      if (cents === null || cents <= 0) return setError(`Revisá el importe de "${d.description}".`);
      const inst = toInstallment(
        { description: d.description.trim(), installment: n, total, amountCents: cents, currency: d.currency, raw: d.raw },
        due, card, newId('ins'), alreadyPaid, detectedDue?.day,
      );
      if (!inst) continue;
      out.push(d.currency === 'USD' ? { ...inst, fx } : inst);
    }
    for (const inst of out) upsert('installments', inst);
    router.back();
  };

  if (!PDF_IMPORT_AVAILABLE) {
    return (
      <Screen>
        <Banner tone="info">La importación de resúmenes en PDF por ahora está disponible en la versión web de la app. Desde el celular podés cargar las cuotas a mano.</Banner>
        <Button title="Cargar una compra en cuotas a mano" onPress={() => router.replace('/cuota/nuevo')} />
      </Screen>
    );
  }

  return (
    <Screen>
      <Stack.Screen options={{ title: 'Importar resumen' }} />
      {step === 'pick' || (step !== 'review' && !file) ? (
        <Card>
          <Title>Resumen de tarjeta en PDF</Title>
          <Muted>
            Elegí el PDF del resumen que descargás del home banking. La app busca las compras en cuotas (por ejemplo «C.05/12» o «Cuota 5 de 12») y te las muestra para que las revises antes de guardarlas.
          </Muted>
          <Muted style={{ marginTop: spacing.sm, fontSize: 12 }}>
            El archivo se lee en tu dispositivo: no se sube a ningún servidor ni se guarda. Solo se guardan las compras que confirmes.
          </Muted>
          <View style={{ marginTop: spacing.md }}>
            <Button title={busy ? 'Leyendo el PDF…' : 'Elegir PDF'} onPress={choose} disabled={busy} />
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
          <View style={{ marginTop: spacing.sm }}><Button variant="ghost" title="Elegir otro PDF" onPress={choose} /></View>
        </Card>
      ) : null}

      {step === 'review' ? (
        <>
          <Card>
            <Title>{drafts.length ? `Encontramos ${drafts.length} compra(s) en cuotas` : 'No encontramos compras en cuotas'}</Title>
            <Muted>{file?.name}</Muted>
            {drafts.length === 0 ? (
              <>
                <Muted style={{ marginTop: spacing.sm }}>
                  Puede que tu banco use un formato que todavía no reconocemos, o que el PDF sea una imagen escaneada. Podés cargar las cuotas a mano.
                </Muted>
                <View style={{ gap: spacing.sm, marginTop: spacing.md }}>
                  <Button title="Cargar a mano" onPress={() => router.replace('/cuota/nuevo')} />
                  <Button variant="secondary" title="Elegir otro PDF" onPress={choose} />
                </View>
              </>
            ) : (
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
                <Field label="Tarjeta (opcional)" value={card} onChangeText={setCard} placeholder="Ej: Visa Banco X" />
                {drafts.some((d) => d.currency === 'USD') ? (
                  <FxChoicePicker label="Las compras en dólares se pasan a pesos con" value={fx} onChange={setFx} />
                ) : null}
              </>
            )}
          </Card>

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
                  {d.duplicate ? <Text style={{ color: colors.warning, fontSize: 12 }}>Parece que ya está cargada. Por eso quedó destildada.</Text> : null}
                  {d.include && finished(d) ? <Text style={{ color: colors.muted, fontSize: 12 }}>Con este resumen ya terminaste de pagarla: no queda nada por cargar.</Text> : null}
                  {d.include ? (
                    <View style={{ marginTop: spacing.sm }}>
                      <Field label="Descripción" value={d.description} onChangeText={(v) => update(d.key, { description: v })} />
                      <Row style={{ alignItems: 'flex-start' }}>
                        <View style={{ flex: 1 }}><Field label="Cuota" value={d.installment} onChangeText={(v) => update(d.key, { installment: v })} keyboardType="number-pad" /></View>
                        <View style={{ flex: 1 }}><Field label="de" value={d.total} onChangeText={(v) => update(d.key, { total: v })} keyboardType="number-pad" /></View>
                        <View style={{ flex: 2 }}><Field label={`Importe (${d.currency})`} value={d.amount} onChangeText={(v) => update(d.key, { amount: v })} keyboardType="decimal-pad" /></View>
                      </Row>
                      <Chips value={d.currency} onChange={(c) => update(d.key, { currency: c })} options={CURRENCY_OPTIONS} />
                      <Muted style={{ fontSize: 11 }}>Línea del resumen: {d.raw}</Muted>
                    </View>
                  ) : null}
                </View>
              ))}
            </Card>
          ) : null}

          {drafts.length ? (
            <View style={{ gap: spacing.sm }}>
              {error ? <Text style={{ color: colors.negative }}>{error}</Text> : null}
              <Button
                title={selected.length ? `Importar ${selected.length} compra(s)` : 'No hay compras seleccionadas'}
                onPress={save}
                disabled={selected.length === 0}
              />
              {selected.length ? (
                <Muted style={{ textAlign: 'center', fontSize: 12 }}>
                  Total de cuotas de {formatPeriodLong(due)}: {summarize(selected)}
                </Muted>
              ) : null}
              <Button variant="ghost" title="Elegir otro PDF" onPress={choose} />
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
