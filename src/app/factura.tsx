import { router, Stack, useLocalSearchParams } from 'expo-router';
import React, { useCallback, useState } from 'react';
import { Pressable, View } from 'react-native';
import { newId } from '../domain/factory';
import { applyInvoice, expenseFromInvoice, findExpenseByCuit, invoicePeriod, mergeInvoice, parseAfipQr, parseInvoiceText, type InvoiceData } from '../domain/invoice';
import { centsToInput, formatMoney, parseCents } from '../domain/money';
import { formatPeriodLong } from '../domain/period';
import type { Currency, Period } from '../domain/types';
import { PDF_IMPORT_AVAILABLE, pickInvoiceFile, readImageQr, readPdfQrCodes, readPdfRows } from '../pdf/readPdf';
import { useStore } from '../state/store';
import { Banner, Button, Card, Chips, Field, Icon, IconBubble, MoneyField, Muted, PeriodPicker, Screen, Title } from '../ui/components';
import { success } from '../ui/feedback';
import { categoryIcon } from '../ui/icons';
import { CURRENCY_OPTIONS } from '../ui/labels';
import { CAMERA_AVAILABLE, QrCamera } from '../ui/QrCamera';
import { Text } from '../ui/Text';
import { toast } from '../ui/Toast';
import { colors, spacing } from '../ui/theme';

const NEW = '__new';

/**
 * Escanear una factura (QR de AFIP/ARCA desde el PDF, una foto o la cámara) y
 * actualizar con ella un gasto fijo, o crear uno nuevo.
 */
export default function ScanInvoice() {
  const { id } = useLocalSearchParams<{ id?: string }>();
  const { data, startPeriod, upsert } = useStore();
  const [step, setStep] = useState<'choose' | 'camera' | 'review'>('choose');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();
  const [inv, setInv] = useState<InvoiceData | null>(null);
  const [fromQr, setFromQr] = useState(false);
  const [target, setTarget] = useState<string>(id ?? NEW);
  const [name, setName] = useState('');
  const [amount, setAmount] = useState('');
  const [currency, setCurrency] = useState<Currency>('ARS');
  const [dueDay, setDueDay] = useState('');
  const [from, setFrom] = useState<Period>(startPeriod);

  const review = useCallback((d: InvoiceData, qr: boolean) => {
    setInv(d);
    setFromQr(qr);
    const match = id ? data.fixedExpenses.find((e) => e.id === id) : findExpenseByCuit(data, d.cuit);
    setTarget(match?.id ?? NEW);
    setName(match?.name ?? d.provider ?? '');
    setAmount(d.amountCents !== undefined ? centsToInput(d.amountCents) : '');
    setCurrency(d.currency);
    setDueDay(d.due ? String(d.due.day) : match?.dueDay ? String(match.dueDay) : '');
    setFrom(invoicePeriod(d, startPeriod));
    setStep('review');
  }, [data, id, startPeriod]);

  const choose = async () => {
    setError(undefined);
    try {
      const f = await pickInvoiceFile();
      if (!f) return;
      setBusy(true);
      const isPdf = /\.pdf$/i.test(f.name) || f.type === 'application/pdf';
      let qrText: string | null = null;
      let text = null;
      if (isPdf) {
        const codes = await readPdfQrCodes(f.data.slice(0));
        qrText = codes.find((c) => parseAfipQr(c)) ?? null;
        text = parseInvoiceText(await readPdfRows(f.data.slice(0)));
      } else {
        qrText = await readImageQr(f.data, f.type);
      }
      const qr = qrText ? parseAfipQr(qrText) : null;
      const d = mergeInvoice(qr, text);
      if (!qr && d.amountCents === undefined) {
        setError(isPdf
          ? 'No encontramos el QR de AFIP ni el total en el PDF. Podés cargar los datos a mano en el gasto.'
          : 'No encontramos un QR en la foto. Probá con una foto más cerca y derecha, o con el PDF.');
        return;
      }
      review(d, !!qr);
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  };

  const onCamera = useCallback((textRead: string) => {
    const qr = parseAfipQr(textRead);
    if (!qr) {
      setError('Ese QR no es el de una factura electrónica (AFIP/ARCA). Probá con el QR de la factura.');
      setStep('choose');
      return;
    }
    review(mergeInvoice(qr, null), true);
  }, [review]);
  const onCameraError = useCallback((msg: string) => { setError(msg); setStep('choose'); }, []);

  const existing = target !== NEW ? data.fixedExpenses.find((e) => e.id === target) : undefined;

  const save = () => {
    const cents = parseCents(amount);
    if (cents === null || cents <= 0) return setError('Revisá el importe.');
    const day = dueDay.trim() ? Number(dueDay) : undefined;
    if (day !== undefined && (!Number.isInteger(day) || day < 1 || day > 31)) return setError('El día de vencimiento tiene que estar entre 1 y 31.');
    if (existing) {
      upsert('fixedExpenses', { ...applyInvoice(existing, cents, from, day, inv?.cuit), currency });
      success();
      toast('Gasto actualizado con la factura');
      router.replace(`/gasto/${existing.id}`);
    } else {
      if (!name.trim()) return setError('Poné un nombre para el gasto (ej.: Luz, Internet).');
      const e = expenseFromInvoice(newId('exp'), name.trim(), cents, currency, from, day, inv?.cuit);
      upsert('fixedExpenses', e);
      success();
      toast('Gasto creado con la factura');
      router.replace(`/gasto/${e.id}`);
    }
  };

  if (!PDF_IMPORT_AVAILABLE) {
    return (
      <Screen>
        <Stack.Screen options={{ title: 'Escanear factura' }} />
        <Banner tone="info">Escanear facturas por ahora está disponible en la versión web de la app (también desde el navegador del celular).</Banner>
      </Screen>
    );
  }

  return (
    <Screen footer={step === 'review' ? (
      <View style={{ gap: spacing.sm }}>
        {error ? <Text style={{ color: colors.negative, fontWeight: '600' }}>{error}</Text> : null}
        <Button title={existing ? `Actualizar «${existing.name}»` : 'Crear el gasto'} onPress={save} />
      </View>
    ) : undefined}>
      <Stack.Screen options={{ title: 'Escanear factura' }} />

      {step === 'choose' ? (
        <Card>
          <View style={{ alignItems: 'flex-start', marginBottom: spacing.md }}><IconBubble name="maximize" size={52} /></View>
          <Title>Leé tu factura</Title>
          <Muted>
            Usamos el QR de la factura electrónica (AFIP/ARCA): trae el importe exacto y la empresa. Desde el PDF también leemos el vencimiento. Todo se procesa en tu dispositivo.
          </Muted>
          <View style={{ gap: spacing.sm, marginTop: spacing.md }}>
            <Button title={busy ? 'Leyendo la factura…' : 'Elegir PDF o foto'} onPress={choose} disabled={busy} />
            {CAMERA_AVAILABLE ? <Button variant="secondary" title="Escanear el QR con la cámara" onPress={() => { setError(undefined); setStep('camera'); }} disabled={busy} /> : null}
          </View>
          {error ? <Text style={{ color: colors.negative, marginTop: spacing.sm }}>{error}</Text> : null}
        </Card>
      ) : null}

      {step === 'camera' ? (
        <Card>
          <QrCamera onResult={onCamera} onError={onCameraError} />
          <View style={{ marginTop: spacing.sm }}><Button variant="ghost" title="Cancelar" onPress={() => setStep('choose')} /></View>
        </Card>
      ) : null}

      {step === 'review' && inv ? (
        <>
          <Card>
            <Title>Lo que leímos</Title>
            <Muted style={{ fontSize: 13 }}>
              {fromQr ? 'Del QR de la factura electrónica' : 'Del texto de la factura'}
              {inv.cuit ? ` · CUIT ${inv.cuit.replace(/^(\d{2})(\d{8})(\d)$/, '$1-$2-$3')}` : ''}
              {inv.issueDate ? ` · emitida el ${inv.issueDate.split('-').reverse().join('/')}` : ''}
              {inv.provider ? ` · ${inv.provider}` : ''}
            </Muted>
            {!inv.due ? <Muted style={{ fontSize: 12, marginTop: 4, color: colors.warning }}>El QR no trae el vencimiento: revisá el día.</Muted> : null}
            {inv.invoiceCents !== undefined && inv.amountCents !== undefined ? (
              <View style={{ marginTop: spacing.sm, backgroundColor: colors.warningSoft, borderRadius: 12, padding: spacing.md, gap: 6 }}>
                <Text style={{ color: colors.text, fontSize: 13 }}>
                  La factura es de <Text style={{ fontWeight: '700' }}>{formatMoney(inv.invoiceCents, inv.currency)}</Text>, pero el total a pagar es{' '}
                  <Text style={{ fontWeight: '700' }}>{formatMoney(inv.amountCents, inv.currency)}</Text>: descuenta créditos o suma otros comprobantes. Usamos lo que pagás.
                </Text>
                <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm }}>
                  <Button small variant={parseCents(amount) === inv.amountCents ? 'primary' : 'secondary'} title="Total a pagar" onPress={() => setAmount(centsToInput(inv.amountCents!))} />
                  <Button small variant={parseCents(amount) === inv.invoiceCents ? 'primary' : 'secondary'} title="Importe de la factura" onPress={() => setAmount(centsToInput(inv.invoiceCents!))} />
                </View>
              </View>
            ) : null}
          </Card>

          <Card>
            <Title>¿A qué gasto corresponde?</Title>
            {!id && existing && inv.cuit && existing.cuit === inv.cuit ? (
              <Muted style={{ fontSize: 12, marginBottom: spacing.sm }}>La reconocimos: ya escaneaste una factura de esta empresa para «{existing.name}».</Muted>
            ) : null}
            <Option active={target === NEW} title="Gasto nuevo" subtitle="Se crea con estos datos" icon="plus" onPress={() => setTarget(NEW)} />
            {data.fixedExpenses.map((e) => {
              const ic = categoryIcon(e.category);
              return (
                <Option key={e.id} active={target === e.id} title={e.name} subtitle={`${formatMoney(e.amountCents, e.currency, { decimals: false })} · ${e.category}`}
                  icon={ic.icon} onPress={() => setTarget(e.id)} />
              );
            })}
          </Card>

          <Card>
            <Title>Datos de la factura</Title>
            {!existing ? <Field label="Nombre del gasto" value={name} onChangeText={setName} placeholder="Ej: Luz, Internet" /> : null}
            <Chips label="Moneda" value={currency} onChange={setCurrency} options={CURRENCY_OPTIONS} />
            <MoneyField label={`Importe (${currency})`} value={amount} onChangeText={setAmount} placeholder="0" />
            <Field label="Día de vencimiento" value={dueDay} onChangeText={setDueDay} keyboardType="number-pad" placeholder="Ej: 15" />
            <PeriodPicker label={existing ? 'El importe nuevo rige desde' : 'Primer vencimiento'} value={from} onChange={setFrom}
              hint={existing ? `Se guarda como «vigente desde ${formatPeriodLong(from)}»: los meses anteriores no cambian y la regla de aumento sigue desde este importe.` : 'Después podés ajustar la frecuencia, la vigencia y cómo se actualiza.'} />
          </Card>
        </>
      ) : null}
    </Screen>
  );
}

function Option({ active, title, subtitle, icon, onPress }: { active: boolean; title: string; subtitle: string; icon: React.ComponentProps<typeof Icon>['name']; onPress: () => void }) {
  return (
    <Pressable accessibilityRole="radio" accessibilityState={{ selected: active }} onPress={onPress}
      style={({ pressed }) => ({
        flexDirection: 'row', alignItems: 'center', gap: spacing.md, padding: spacing.sm, borderRadius: 14, marginBottom: 6,
        borderWidth: 1.5, borderColor: active ? colors.primary : colors.border, backgroundColor: active ? colors.primarySoft : colors.card, opacity: pressed ? 0.8 : 1,
      })}>
      <IconBubble name={icon} tone={active ? 'brand' : 'gray'} size={36} />
      <View style={{ flex: 1 }}>
        <Text style={{ fontWeight: '600', color: colors.text }}>{title}</Text>
        <Text style={{ fontSize: 12, color: colors.muted }}>{subtitle}</Text>
      </View>
      {active ? <Icon name="check-circle" color={colors.primary} /> : null}
    </Pressable>
  );
}
