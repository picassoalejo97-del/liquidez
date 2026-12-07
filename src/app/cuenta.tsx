import { Stack } from 'expo-router';
import React, { useState } from 'react';
import { View } from 'react-native';
import { useStore } from '../state/store';
import { AccountCard } from '../ui/AccountCard';
import { BackupsCard } from '../ui/BackupsCard';
import { CloudHistoryCard } from '../ui/CloudHistoryCard';
import { Button, Card, Muted, Screen, Title } from '../ui/components';
import { colors, spacing } from '../ui/theme';

/** Cuenta y datos: demostración, borrar todo, sesión y cuenta. */
export default function Cuenta() {
  const { hasDemo, loadDemo, clearDemo, resetAll } = useStore();
  const [confirmReset, setConfirmReset] = useState(false);
  const [resetErr, setResetErr] = useState<string>();
  return (
    <Screen>
      <Stack.Screen options={{ title: 'Cuenta y datos' }} />
      <AccountCard />
      <CloudHistoryCard />
      <BackupsCard />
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
    </Screen>
  );
}
