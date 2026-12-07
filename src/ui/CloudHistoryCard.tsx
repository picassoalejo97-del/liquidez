/** Versiones anteriores de los datos guardadas en la nube, con opción de restaurar. */
import React, { useEffect, useState } from 'react';
import { View } from 'react-native';
import { fetchHistory, type CloudVersion } from '../cloud/remote';
import { useAuth } from '../state/auth';
import { useStore } from '../state/store';
import { backupSummary } from './BackupsCard';
import { Button, Card, Divider, Muted, Title } from './components';
import { success } from './feedback';
import { Text } from './Text';
import { toast } from './Toast';
import { colors, spacing } from './theme';

const when = (iso: string) => new Date(iso).toLocaleString('es-AR', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' });
const REASON: Record<string, string> = { update: 'Antes de un cambio', delete: 'Antes de borrar todos los datos' };

export function CloudHistoryCard() {
  const { session } = useAuth();
  const { data, restoreData } = useStore();
  const [versions, setVersions] = useState<CloudVersion[] | null | undefined>(undefined);
  const [error, setError] = useState<string>();
  const [confirm, setConfirm] = useState<number | null>(null);
  const [all, setAll] = useState(false);
  const userId = session?.user.id;

  useEffect(() => {
    if (!userId) return;
    let alive = true;
    fetchHistory(userId).then((v) => { if (alive) setVersions(v); }).catch((e) => { if (alive) setError(e instanceof Error ? e.message : String(e)); });
    return () => { alive = false; };
  }, [userId]);

  const current = JSON.stringify(data);
  const list = (versions ?? []).filter((v) => JSON.stringify(v.data) !== current);
  const shown = all ? list : list.slice(0, 5);

  return (
    <Card>
      <Title>Versiones en la nube</Title>
      <Muted style={{ marginBottom: spacing.sm }}>
        Antes de cada cambio se guarda la versión anterior de tus datos (las últimas 30). Sirven en cualquier dispositivo, aunque hayas cerrado sesión.
      </Muted>
      {error ? <Muted style={{ color: colors.negative }}>No se pudo cargar el historial: {error}</Muted>
        : versions === undefined ? <Muted>Cargando…</Muted>
          : versions === null ? <Muted>El historial todavía no está activado en el servidor.</Muted>
            : list.length === 0 ? <Muted>Todavía no hay versiones anteriores.</Muted>
              : shown.map((v, i) => (
                <View key={v.id}>
                  {i > 0 ? <Divider /> : null}
                  <Text style={{ color: colors.text, fontWeight: '600' }}>{when(v.savedAt)}</Text>
                  <Muted style={{ fontSize: 12 }}>{REASON[v.reason] ?? v.reason} · {backupSummary(v.data)}</Muted>
                  {confirm === v.id ? (
                    <View style={{ gap: spacing.xs, marginTop: spacing.xs }}>
                      <Muted style={{ fontSize: 12 }}>Tus datos actuales se reemplazan por esta versión. Los actuales también quedan guardados como versión, por si querés volver.</Muted>
                      <Button small title="Sí, restaurar esta versión" onPress={() => {
                        restoreData(v.data, 'Antes de restaurar una versión de la nube');
                        setConfirm(null);
                        success();
                        toast('Versión restaurada');
                      }} />
                      <Button small variant="ghost" title="Cancelar" onPress={() => setConfirm(null)} />
                    </View>
                  ) : (
                    <View style={{ alignSelf: 'flex-start', marginTop: spacing.xs }}>
                      <Button small variant="secondary" title="Restaurar" onPress={() => setConfirm(v.id)} />
                    </View>
                  )}
                </View>
              ))}
      {list.length > 5 ? <Button small variant="ghost" title={all ? 'Ver menos' : `Ver las ${list.length} versiones`} onPress={() => setAll(!all)} /> : null}
    </Card>
  );
}
