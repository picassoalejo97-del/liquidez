import { router } from 'expo-router';
import React, { useState } from 'react';
import { View } from 'react-native';
import { Text } from './Text';
import { parseCents, parseDecimal } from '../domain/money';
import { Button, Muted } from './components';
import { colors, spacing } from './theme';
import { toast } from './Toast';
import { success } from './feedback';

export const isNew = (id: string | undefined) => !id || id === 'nuevo';

/**
 * Volver a la pantalla anterior (si se entró con un enlace directo, a Inicio) y
 * avisar brevemente que se guardó.
 */
export function goBack(message: string | null = 'Guardado') {
  if (router.canGoBack()) router.back();
  else router.replace('/');
  if (message) {
    toast(message);
    success();
  }
}

/** Botones Guardar / Eliminar (con confirmación en dos pasos, que funciona igual en iOS, Android y web). */
export function FormActions({ onSave, onDelete, saveLabel = 'Guardar', errors, labels }: {
  onSave: () => void; onDelete?: () => void; saveLabel?: string;
  /** Errores del formulario: si hay, se avisa junto al botón (los campos pueden estar más arriba). */
  errors?: Errors;
  /** Nombre legible de cada campo, para decir cuál falta. */
  labels?: Record<string, string>;
}) {
  const [confirm, setConfirm] = useState(false);
  const failed = errors ? Object.keys(errors).filter((k) => errors[k]) : [];
  const named = failed.map((k) => labels?.[k]).filter(Boolean);
  return (
    <View style={{ gap: spacing.sm, marginTop: spacing.sm }}>
      {failed.length ? (
        <Text accessibilityRole="alert" style={{ color: colors.negative, fontWeight: '600' }}>
          No se guardó: {named.length ? `revisá ${named.join(', ')}` : 'revisá los datos marcados en rojo'} (más arriba).
        </Text>
      ) : null}
      <Button title={saveLabel} onPress={onSave} />
      {onDelete ? (
        confirm ? (
          <>
            <Muted>¿Seguro? Se eliminará y dejará de contarse en la proyección.</Muted>
            <Button variant="danger" title="Sí, eliminar" onPress={() => { onDelete(); goBack('Eliminado'); }} />
            <Button variant="ghost" title="Cancelar" onPress={() => setConfirm(false)} />
          </>
        ) : (
          <Button variant="danger" title="Eliminar" onPress={() => setConfirm(true)} />
        )
      ) : null}
    </View>
  );
}

export type Errors = Record<string, string | undefined>;

export function requireText(v: string, errors: Errors, key: string, msg = 'Completá este dato.') {
  if (!v.trim()) errors[key] = msg;
  return v.trim();
}

export function requireCents(v: string, errors: Errors, key: string, opts: { allowZero?: boolean } = {}): number {
  const c = parseCents(v);
  if (c === null || c < 0 || (!opts.allowZero && c === 0)) {
    errors[key] = opts.allowZero ? 'Ingresá un importe válido.' : 'Ingresá un importe mayor a 0.';
    return 0;
  }
  return c;
}

export function requireInt(v: string, errors: Errors, key: string, min: number, max = 1000): number {
  const n = Number(v.trim());
  if (!Number.isInteger(n) || n < min || n > max) {
    errors[key] = `Ingresá un número entero entre ${min} y ${max}.`;
    return min;
  }
  return n;
}

export function optionalInt(v: string, errors: Errors, key: string, min: number, max: number): number | undefined {
  if (!v.trim()) return undefined;
  return requireInt(v, errors, key, min, max);
}

export function requireNumber(v: string, errors: Errors, key: string, min: number, max: number): number {
  const n = parseDecimal(v);
  if (n === null || n < min || n > max) {
    errors[key] = `Ingresá un número entre ${min} y ${max}.`;
    return 0;
  }
  return n;
}

export const hasErrors = (e: Errors) => Object.values(e).some(Boolean);
