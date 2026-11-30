import React, { useState } from 'react';
import { Modal, Pressable, View } from 'react-native';
import { Text } from './Text';
import { authErrorMessage, useAuth } from '../state/auth';
import { useStore } from '../state/store';
import { Button, Muted, Title, styles as s } from './components';
import { colors, spacing } from './theme';

/**
 * Botón "Salir" del encabezado. Pide confirmación y, antes de cerrar la sesión,
 * sube los cambios pendientes; si no puede (sin conexión), avisa que se perderían.
 */
export function SignOutButton({ trigger }: {
  /** Disparador propio (p. ej. una opción de menú); por defecto, el texto "Salir". */
  trigger?: (open: () => void) => React.ReactNode;
} = {}) {
  const { session, signOut } = useAuth();
  const { prepareSignOut } = useStore();
  const [open, setOpen] = useState(false);
  const [unsynced, setUnsynced] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();

  const close = () => {
    setOpen(false);
    setUnsynced(false);
    setError(undefined);
  };

  const doSignOut = async (force = false) => {
    setBusy(true);
    setError(undefined);
    try {
      const ok = await prepareSignOut(force);
      if (!ok) {
        setUnsynced(true);
        return;
      }
      await signOut();
    } catch (e) {
      setError(authErrorMessage(e));
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      {trigger ? trigger(() => setOpen(true)) : (
        <Pressable
          onPress={() => setOpen(true)}
          accessibilityRole="button"
          accessibilityLabel="Cerrar sesión"
          style={({ pressed }) => ({ paddingHorizontal: spacing.lg, paddingVertical: spacing.sm, opacity: pressed ? 0.6 : 1 })}
        >
          <Text style={{ color: colors.primary, fontSize: 15, fontWeight: '600' }}>Salir</Text>
        </Pressable>
      )}
      <Modal visible={open} transparent animationType="fade" onRequestClose={close}>
        <View style={{ flex: 1, backgroundColor: colors.overlay, justifyContent: 'center', padding: spacing.lg }}>
          <View style={[s.card, { maxWidth: 420, width: '100%', alignSelf: 'center' }]}>
            <Title>Cerrar sesión</Title>
            <Muted>{session?.user.email}</Muted>
            {unsynced ? (
              <Text style={{ color: colors.warning, marginTop: spacing.sm }}>
                Hay cambios que todavía no se subieron (sin conexión). Si cerrás sesión ahora, se pierden.
              </Text>
            ) : (
              <Muted style={{ marginTop: spacing.sm }}>Tus datos quedan guardados en tu cuenta. Para volver a verlos, iniciá sesión de nuevo.</Muted>
            )}
            {error ? <Text style={{ color: colors.negative, marginTop: spacing.sm }}>{error}</Text> : null}
            <View style={{ gap: spacing.sm, marginTop: spacing.md }}>
              {unsynced ? (
                <>
                  <Button variant="secondary" title="Reintentar y cerrar sesión" onPress={() => doSignOut()} disabled={busy} />
                  <Button variant="danger" title="Cerrar sesión igual" onPress={() => doSignOut(true)} disabled={busy} />
                </>
              ) : (
                <Button title={busy ? 'Cerrando sesión…' : 'Cerrar sesión'} onPress={() => doSignOut()} disabled={busy} />
              )}
              <Button variant="ghost" title="Cancelar" onPress={close} disabled={busy} />
            </View>
          </View>
        </View>
      </Modal>
    </>
  );
}
