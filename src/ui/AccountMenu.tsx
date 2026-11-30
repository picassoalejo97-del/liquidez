/** Ícono de perfil del encabezado: abre un menú con "Cuenta y datos" y "Salir". */
import { router } from 'expo-router';
import React, { useState } from 'react';
import { Modal, Pressable, StyleSheet, View } from 'react-native';
import { useAuth } from '../state/auth';
import { Icon } from './components';
import { SignOutButton } from './SignOutButton';
import { Text } from './Text';
import { colors, spacing } from './theme';

export function AccountMenu() {
  const { session } = useAuth();
  const [open, setOpen] = useState(false);
  const email = session?.user.email ?? '';
  const initials = (email.split('@')[0].replace(/[^a-zA-Z]/g, '').slice(0, 2) || 'TU').toUpperCase();
  return (
    <>
      <Pressable accessibilityRole="button" accessibilityLabel="Tu cuenta" onPress={() => setOpen(true)} style={({ pressed }) => [s.avatar, pressed && { opacity: 0.7 }]}>
        <Text style={s.initials}>{initials}</Text>
      </Pressable>
      <Modal visible={open} transparent animationType="fade" onRequestClose={() => setOpen(false)}>
        <Pressable style={s.backdrop} onPress={() => setOpen(false)} accessibilityLabel="Cerrar menú">
          <View style={s.menu}>
            <Text style={s.email} numberOfLines={1}>{email}</Text>
            <Pressable accessibilityRole="button" onPress={() => { setOpen(false); router.push('/cuenta'); }} style={({ pressed }) => [s.item, pressed && { backgroundColor: colors.subtle }]}>
              <Icon name="user" size={18} color={colors.primary} />
              <Text style={s.itemText}>Cuenta y datos</Text>
            </Pressable>
            <SignOutButton trigger={(openSignOut) => (
              <Pressable accessibilityRole="button" onPress={() => { setOpen(false); openSignOut(); }} style={({ pressed }) => [s.item, pressed && { backgroundColor: colors.subtle }]}>
                <Icon name="log-out" size={18} color={colors.negative} />
                <Text style={[s.itemText, { color: colors.negative }]}>Salir</Text>
              </Pressable>
            )} />
          </View>
        </Pressable>
      </Modal>
    </>
  );
}

const s = StyleSheet.create({
  avatar: { width: 38, height: 38, borderRadius: 19, backgroundColor: colors.primarySoft, alignItems: 'center', justifyContent: 'center', marginRight: spacing.md },
  initials: { color: colors.primary, fontWeight: '700', fontSize: 14 },
  backdrop: { flex: 1, backgroundColor: 'transparent', alignItems: 'flex-end', paddingTop: 56, paddingRight: spacing.md },
  menu: {
    backgroundColor: colors.card, borderRadius: 16, paddingVertical: 6, minWidth: 220, borderWidth: StyleSheet.hairlineWidth, borderColor: colors.border,
    shadowColor: colors.shadow, shadowOpacity: 0.18, shadowRadius: 14, shadowOffset: { width: 0, height: 6 }, elevation: 8,
  },
  email: { fontSize: 12, color: colors.muted, paddingHorizontal: spacing.lg, paddingVertical: spacing.sm },
  item: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: spacing.lg, paddingVertical: 12 },
  itemText: { fontSize: 15, color: colors.text, fontWeight: '500' },
});
