import { router } from 'expo-router';
import React, { useState } from 'react';
import { View } from 'react-native';
import { Text } from './Text';
import type { Alert } from '../domain/alerts';
import type { Period } from '../domain/types';
import { Button, Card, Divider, Muted, Row, Title } from './components';
import { colors } from './theme';
import { animateNext, tap } from './feedback';
import { toast } from './Toast';

const DOT: Record<Alert['kind'], string> = { overdue: colors.negative, due: colors.warning, income: colors.positive, cardClosed: colors.primary };

/** Avisos de Inicio, cada uno con su acción de un toque. */
export function AlertsCard({ alerts, onPaid }: { alerts: Alert[]; onPaid: (period: Period, key: string) => void }) {
  const [all, setAll] = useState(false);
  if (alerts.length === 0) return null;
  const shown = all ? alerts : alerts.slice(0, 4);
  return (
    <Card>
      <Title>Avisos</Title>
      {shown.map((a, i) => (
        <View key={a.id}>
          {i > 0 ? <Divider /> : null}
          <Row>
            <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: DOT[a.kind], marginRight: 10 }} />
            <View style={{ flex: 1 }}>
              <Text style={{ color: colors.text, fontWeight: '600' }}>{a.title}</Text>
              <Muted style={{ fontSize: 12 }}>{a.detail}</Muted>
            </View>
            {a.item ? (
              <Button small variant="secondary" title={a.kind === 'income' ? 'Ya lo cobré' : 'Ya lo pagué'} onPress={() => { tap(); animateNext(); onPaid(a.item!.period, a.item!.key); toast(a.kind === 'income' ? 'Marcado como cobrado' : 'Marcado como pagado'); }} />
            ) : a.cardId ? (
              <Button small variant="secondary" title="Importar" onPress={() => router.push(`/importar-resumen?cardId=${a.cardId}`)} />
            ) : null}
          </Row>
        </View>
      ))}
      {alerts.length > 4 ? <Button small variant="ghost" title={all ? 'Ver menos' : `Ver los ${alerts.length} avisos`} onPress={() => setAll(!all)} /> : null}
    </Card>
  );
}
