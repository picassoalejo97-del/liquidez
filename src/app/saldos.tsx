import { router, Stack } from 'expo-router';
import React, { useState } from 'react';
import { Pressable, Switch, View } from 'react-native';
import { Text } from '../ui/Text';
import { centsToInput, formatMoney, parseCents } from '../domain/money';
import { overdueUnpaid } from '../domain/today';
import { useStore } from '../state/store';
import { Banner, Button, Card, Divider, MoneyField, Muted, Row, Screen, Title } from '../ui/components';
import { BALANCE_KIND_LABEL } from '../ui/labels';
import { colors, spacing } from '../ui/theme';
import { goBack } from '../ui/form';

/** Actualizar todos los saldos de una vez (y marcar lo que ya se pagó). */
export default function UpdateBalances() {
  const { data, near, upsert, togglePaid } = useStore();
  const [values, setValues] = useState<Record<string, string>>(() =>
    Object.fromEntries(data.balances.map((b) => [b.id, centsToInput(b.amountCents)])),
  );
  const cur = data.settings.displayCurrency;
  const todayDay = new Date().getDate();
  const overdue = overdueUnpaid(near, todayDay, cur);
  const [paid, setPaid] = useState<Record<string, boolean>>({});
  const [error, setError] = useState<string>();

  if (data.balances.length === 0) {
    return (
      <Screen>
        <Stack.Screen options={{ title: 'Actualizar saldos' }} />
        <Banner tone="info">Todavía no cargaste saldos. Con tu saldo de hoy, la app te dice cuánto te queda hasta cobrar.</Banner>
        <Button title="Cargar mi saldo de hoy" onPress={() => router.replace('/saldo/nuevo')} />
      </Screen>
    );
  }

  const save = () => {
    const parsed = data.balances.map((b) => ({ b, cents: parseCents(values[b.id] ?? '') }));
    const bad = parsed.find((x) => x.cents === null);
    if (bad) return setError(`Revisá el saldo de "${bad.b.name}".`);
    const now = new Date().toISOString();
    for (const { b, cents } of parsed) upsert('balances', { ...b, amountCents: cents!, updatedAt: now });
    for (const i of overdue) if (paid[i.key]) togglePaid(i.period, i.key);
    goBack('Saldos actualizados');
  };

  return (
    <Screen>
      <Stack.Screen options={{ title: 'Actualizar saldos' }} />
      <Card>
        <Title>¿Cuánto tenés hoy?</Title>
        <Muted style={{ marginBottom: spacing.sm }}>Mirá tu home banking o billetera y copiá los saldos. Puede ser negativo si estás en rojo.</Muted>
        {data.balances.map((b) => (
          <View key={b.id}>
            <MoneyField allowNegative label={`${b.name} · ${BALANCE_KIND_LABEL[b.kind]} (${b.currency})`}
              value={values[b.id] ?? ''} onChangeText={(v) => setValues((s) => ({ ...s, [b.id]: v }))} />
            <Pressable accessibilityRole="button" accessibilityLabel={`Editar ${b.name}`} onPress={() => router.push(`/saldo/${b.id}`)} style={{ alignSelf: 'flex-end', marginTop: -6, marginBottom: 6 }}>
              <Text style={{ color: colors.primary, fontSize: 12 }}>Renombrar o eliminar</Text>
            </Pressable>
          </View>
        ))}
        {near.initialBalance ? (
          <Muted style={{ fontSize: 12 }}>
            Total hoy: {formatMoney(near.initialBalance.ARS, 'ARS', { decimals: false })} / {formatMoney(near.initialBalance.USD, 'USD', { decimals: false })} (convertido con el dólar de referencia).
          </Muted>
        ) : null}
        <Button small variant="ghost" title="+ Agregar otra cuenta" onPress={() => router.push('/saldo/nuevo')} />
      </Card>

      {overdue.length ? (
        <Card>
          <Title>¿Ya pagaste esto?</Title>
          <Muted style={{ marginBottom: spacing.sm }}>
            Ya vencieron y no están marcados. Si ya se pagaron, tu saldo de hoy ya los descontó: marcalos para no restarlos dos veces.
          </Muted>
          {overdue.map((i, idx) => (
            <View key={`${i.key}-${i.line.currency}`}>
              {idx > 0 ? <Divider /> : null}
              <Row>
                <View style={{ flex: 1 }}>
                  <Text style={{ color: colors.text, fontWeight: '600' }}>{i.line.name}</Text>
                  <Muted style={{ fontSize: 12 }}>Venció el {i.day} · {formatMoney(i.amountCents, cur, { decimals: false })}</Muted>
                </View>
                <Switch value={!!paid[i.key]} onValueChange={(v) => setPaid((s) => ({ ...s, [i.key]: v }))} accessibilityLabel={`Ya pagué ${i.line.name}`} />
              </Row>
            </View>
          ))}
        </Card>
      ) : null}

      {error ? <Text style={{ color: colors.negative }}>{error}</Text> : null}
      <Button title="Guardar saldos" onPress={save} />
    </Screen>
  );
}
