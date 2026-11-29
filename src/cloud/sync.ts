/**
 * Reglas de sincronización (puras, testeables). La nube es la fuente de verdad;
 * el dispositivo guarda una copia por usuario para abrir rápido y para no perder
 * cambios hechos sin conexión. Conflictos: gana la última modificación.
 */
import type { AppData } from '../domain/types';
import type { RemoteRecord } from './remote';

export interface LocalCache {
  data: AppData;
  /** updated_at del servidor de la última versión sincronizada (null si nunca se sincronizó). */
  syncedAt: string | null;
  /** Hay cambios locales sin subir. */
  dirty: boolean;
  /** Momento (ISO, reloj del dispositivo) del último cambio local. */
  editedAt: string;
}

export type InitialDecision =
  | { kind: 'use-remote'; data: AppData; syncedAt: string }
  | { kind: 'use-local'; data: AppData; push: boolean }
  | { kind: 'first-run' };

/**
 * Decide con qué datos arrancar después de iniciar sesión.
 * @param legacy datos guardados antes de existir las cuentas (sin usuario).
 */
export function decideInitial(cache: LocalCache | null, remote: RemoteRecord | null, legacy: AppData | null): InitialDecision {
  if (remote) {
    if (cache?.dirty) {
      const remoteIsNewer = Date.parse(remote.updatedAt) > Date.parse(cache.editedAt);
      const remoteChangedSinceSync = cache.syncedAt !== remote.updatedAt;
      if (!remoteChangedSinceSync || !remoteIsNewer) return { kind: 'use-local', data: cache.data, push: true };
    }
    return { kind: 'use-remote', data: remote.data, syncedAt: remote.updatedAt };
  }
  if (cache) return { kind: 'use-local', data: cache.data, push: true };
  if (legacy) return { kind: 'use-local', data: legacy, push: true };
  return { kind: 'first-run' };
}

/** Al volver a la app: ¿hay que reemplazar lo local por lo remoto? */
export function shouldAdoptRemote(cache: Pick<LocalCache, 'dirty' | 'syncedAt'>, remote: RemoteRecord | null): boolean {
  if (!remote || cache.dirty) return false;
  return cache.syncedAt === null || Date.parse(remote.updatedAt) > Date.parse(cache.syncedAt);
}
