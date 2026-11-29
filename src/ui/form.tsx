import { router } from 'expo-router';
import React, { useState } from 'react';
import { View } from 'react-native';
import { parseCents, parseDecimal } from '../domain/money';
import { Button, Muted } from './components';
import { spacing } from './theme';

export const isNew = (id: string | undefined) => !id || id === 'nuevo';

/** Botones Guardar / Eliminar (con confirmación en dos pasos, que funciona igual en iOS, Android y web). */
export function FormActions({ onSave, onDelete, saveLabel = 'Guardar' }: { onSave: () => void; onDelete?: () => void; saveLabel?: string }) {
  const [confirm, setConfirm] = useState(false);
  return (
    <View style={{ gap: spacing.sm, marginTop: spacing.sm }}>
      <Button title={saveLabel} onPress={onSave} />
      {onDelete ? (
        confirm ? (
          <>
            <Muted>¿Seguro? Se eliminará y dejará de contarse en la proyección.</Muted>
            <Button variant="danger" title="Sí, eliminar" onPress={() => { onDelete(); router.back(); }} />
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
