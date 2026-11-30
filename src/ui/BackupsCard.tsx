import React, { useState } from 'react';
import { View } from 'react-native';
import { Text } from './Text';
import { countItems } from '../cloud/sync';
import type { AppData } from '../domain/types';
import { useStore } from '../state/store';
import { Button, Card, Divider, Muted, Title } from './components';
import { colors, spacing } from './theme';

export function backupSummary(d: AppData): string {
  const parts: string[] = [];
  const add = (n: number, one: string, many: string) => { if (n) parts.push(`${n} ${n === 1 ? one : many}`); };
  add(d.incomes.length, 'ingreso', 'ingresos');
  add(d.fixedExpenses.length, 'gasto fijo', 'gastos fijos');
  add(d.installments.length, 'cuota', 'cuotas');
  add(d.debts.length, 'deuda', 'deudas');
  add(d.variableExpenses.length, 'gasto variable', 'gastos variables');
  add((d.cards ?? []).length, 'tarjeta', 'tarjetas');
  add(d.balances.length, 'saldo', 'saldos');
  return parts.length ? parts.join(', ') : 'sin conceptos';
}

const when = (iso: string) => new Date(iso).toLocaleString('es-AR', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' });

/** Copias de seguridad guardadas en este dispositivo, con opción de restaurar. */
export function BackupsCard() {
  const { backups, restoreBackup } = useStore();
  const [confirm, setConfirm] = useState<string | null>(null);
  const [done, setDone] = useState(false);
  const useful = backups.filter((b) => countItems(b.data) > 0);
  return (
    <Card>
      <Title>Copias en este dispositivo</Title>
      <Muted style={{ marginBottom: spacing.sm }}>
        Antes de reemplazar o borrar tus datos en este dispositivo, la app guarda una copia (las últimas 5). Si algo se perdió, podés volver a una.
      </Muted>
      {done ? <Text style={{ color: colors.positive, marginBottom: spacing.sm }}>Listo: restauraste la copia y se está guardando en tu cuenta.</Text> : null}
      {useful.length === 0 ? <Muted>No hay copias con datos en este dispositivo.</Muted> : useful.map((b, i) => (
        <View key={b.savedAt}>
          {i > 0 ? <Divider /> : null}
          <Text style={{ color: colors.text, fontWeight: '600' }}>{when(b.savedAt)}</Text>
          <Muted style={{ fontSize: 12 }}>{b.reason} · {backupSummary(b.data)}</Muted>
          {confirm === b.savedAt ? (
            <View style={{ gap: spacing.xs, marginTop: spacing.xs }}>
              <Muted style={{ fontSize: 12 }}>Tus datos actuales se reemplazan por esta copia (y también se guarda una copia de los actuales).</Muted>
              <Button small title="Sí, restaurar esta copia" onPress={() => { restoreBackup(b.savedAt); setConfirm(null); setDone(true); }} />
              <Button small variant="ghost" title="Cancelar" onPress={() => setConfirm(null)} />
            </View>
          ) : (
            <View style={{ alignSelf: 'flex-start', marginTop: spacing.xs }}>
              <Button small variant="secondary" title="Restaurar" onPress={() => setConfirm(b.savedAt)} />
            </View>
          )}
        </View>
      ))}
    </Card>
  );
}
