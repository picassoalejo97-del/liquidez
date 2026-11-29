import React, { useState } from 'react';
import { View } from 'react-native';
import { authErrorMessage, useAuth } from '../state/auth';
import { useStore } from '../state/store';
import { Button, Card, Muted, Row, Title } from './components';
import { colors, spacing } from './theme';

const SYNC_LABEL = { saved: 'Todo guardado en tu cuenta', saving: 'Guardando…', pending: 'Cambios pendientes de subir' } as const;

export function AccountCard() {
  const { session, signOut } = useAuth();
  const { syncStatus, prepareSignOut, deleteAccount } = useStore();
  const [step, setStep] = useState<'idle' | 'unsynced' | 'confirm-delete'>('idle');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();

  const doSignOut = async (force = false) => {
    setBusy(true);
    setError(undefined);
    try {
      const ok = await prepareSignOut(force);
      if (!ok) {
        setStep('unsynced');
        return;
      }
      await signOut();
    } catch (e) {
      setError(authErrorMessage(e));
    } finally {
      setBusy(false);
    }
  };

  const doDelete = async () => {
    setBusy(true);
    setError(undefined);
    try {
      await deleteAccount();
      await signOut();
    } catch (e) {
      setError(authErrorMessage(e));
      setBusy(false);
    }
  };

  return (
    <Card>
      <Title>Tu cuenta</Title>
      <Row>
        <Muted>{session?.user.email}</Muted>
        <Muted style={{ fontSize: 12, color: syncStatus === 'pending' ? colors.warning : colors.positive }}>{SYNC_LABEL[syncStatus]}</Muted>
      </Row>
      <View style={{ gap: spacing.sm, marginTop: spacing.md }}>
        {step === 'unsynced' ? (
          <>
            <Muted style={{ color: colors.warning }}>
              Hay cambios que todavía no se subieron (sin conexión). Si cerrás sesión ahora, se pierden.
            </Muted>
            <Button variant="secondary" title="Reintentar y cerrar sesión" onPress={() => doSignOut()} disabled={busy} />
            <Button variant="danger" title="Cerrar sesión igual" onPress={() => doSignOut(true)} disabled={busy} />
            <Button variant="ghost" title="Cancelar" onPress={() => setStep('idle')} />
          </>
        ) : step === 'confirm-delete' ? (
          <>
            <Muted>Se eliminará tu cuenta y todos tus datos de forma permanente. No se puede deshacer.</Muted>
            <Button variant="danger" title="Sí, eliminar mi cuenta" onPress={doDelete} disabled={busy} />
            <Button variant="ghost" title="Cancelar" onPress={() => setStep('idle')} />
          </>
        ) : (
          <>
            <Button variant="secondary" title={busy ? 'Cerrando sesión…' : 'Cerrar sesión'} onPress={() => doSignOut()} disabled={busy} />
            <Button variant="ghost" title="Eliminar mi cuenta" onPress={() => setStep('confirm-delete')} />
          </>
        )}
        {error ? <Muted style={{ color: colors.negative }}>{error}</Muted> : null}
      </View>
    </Card>
  );
}
