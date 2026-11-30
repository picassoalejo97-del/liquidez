import { router, type Href } from 'expo-router';
import React, { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { Text } from './Text';
import type { CreditCard } from '../domain/types';
import { colors, spacing } from './theme';

/** Botón "+" flotante: carga rápida desde Inicio sin pasar por cada pestaña. */
export function QuickAdd({ cards }: { cards: CreditCard[] }) {
  const [open, setOpen] = useState(false);
  const go = (href: Href) => { setOpen(false); router.push(href); };
  const items: { label: string; href: Href; show?: boolean }[] = [
    { label: '¿Me lo puedo permitir?', href: '/permitir' },
    { label: 'Consumo con tarjeta', href: '/consumo/nuevo', show: cards.length > 0 },
    { label: 'Compra en cuotas', href: '/cuota/nuevo' },
    { label: 'Suscripción', href: '/suscripcion/nuevo', show: cards.length > 0 },
    { label: 'Escanear factura', href: '/factura' },
    { label: 'Gasto fijo', href: '/gasto/nuevo' },
    { label: 'Gasto variable', href: '/variable/nuevo' },
    { label: 'Ingreso', href: '/ingreso/nuevo' },
    { label: 'Actualizar saldos', href: '/saldos' },
  ];
  return (
    <>
      {open ? <Pressable accessibilityLabel="Cerrar" style={StyleSheet.absoluteFill} onPress={() => setOpen(false)} /> : null}
      <View style={s.wrap} pointerEvents="box-none">
        {open ? (
          <View style={s.menu}>
            {items.filter((i) => i.show !== false).map((i) => (
              <Pressable key={i.label} accessibilityRole="button" onPress={() => go(i.href)} style={({ pressed }) => [s.item, pressed && { backgroundColor: colors.subtle }]}>
                <Text style={s.itemText}>{i.label}</Text>
              </Pressable>
            ))}
          </View>
        ) : null}
        <Pressable accessibilityRole="button" accessibilityLabel={open ? 'Cerrar carga rápida' : 'Cargar algo'} onPress={() => setOpen(!open)}
          style={({ pressed }) => [s.fab, pressed && { opacity: 0.8 }]}>
          <Text style={s.fabText}>{open ? '×' : '+'}</Text>
        </Pressable>
      </View>
    </>
  );
}

const s = StyleSheet.create({
  wrap: { position: 'absolute', right: spacing.lg, bottom: spacing.lg, alignItems: 'flex-end', gap: spacing.sm },
  fab: {
    width: 56, height: 56, borderRadius: 28, backgroundColor: colors.primary, alignItems: 'center', justifyContent: 'center',
    shadowColor: colors.shadow, shadowOpacity: 0.2, shadowRadius: 6, shadowOffset: { width: 0, height: 3 }, elevation: 5,
  },
  fabText: { color: colors.onPrimary, fontSize: 30, marginTop: -2 },
  menu: {
    backgroundColor: colors.card, borderRadius: 12, paddingVertical: 4, minWidth: 210, borderWidth: 1, borderColor: colors.border,
    shadowColor: colors.shadow, shadowOpacity: 0.15, shadowRadius: 10, shadowOffset: { width: 0, height: 4 }, elevation: 6,
  },
  item: { paddingVertical: 12, paddingHorizontal: spacing.md },
  itemText: { fontSize: 15, color: colors.text },
});
