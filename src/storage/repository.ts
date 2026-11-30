/**
 * Copia local en el dispositivo (AsyncStorage), una por usuario. La fuente de
 * verdad son los datos en la nube (src/cloud); esta copia permite abrir rápido
 * y conservar cambios hechos sin conexión hasta poder subirlos.
 */
import AsyncStorage from '@react-native-async-storage/async-storage';
import type { LocalCache } from '../cloud/sync';
import { isStoredData, migrateData } from '../domain/migrate';
import type { AppData } from '../domain/types';

/** Clave usada antes de existir las cuentas (datos sin usuario). */
const LEGACY_KEY = 'liquidez:data:v1';
const cacheKey = (userId: string) => `liquidez:cache:v1:${userId}`;
const backupKey = (userId: string) => `liquidez:backups:v1:${userId}`;
const MAX_BACKUPS = 5;

/** Copia de los datos que había en este dispositivo antes de reemplazarlos. */
export interface LocalBackup {
  savedAt: string;
  reason: string;
  data: AppData;
}

export async function loadBackups(userId: string): Promise<LocalBackup[]> {
  const raw = await safeGet(backupKey(userId));
  if (!raw) return [];
  try {
    const list = JSON.parse(raw) as LocalBackup[];
    return Array.isArray(list) ? list.filter((b) => isStoredData(b?.data)).map((b) => ({ ...b, data: migrateData(b.data) })) : [];
  } catch {
    return [];
  }
}

/** Guarda una copia (se conservan las últimas 5). No duplica si es igual a la última. */
export async function saveBackup(userId: string, data: AppData, reason: string): Promise<LocalBackup[]> {
  const list = await loadBackups(userId);
  if (list[0] && JSON.stringify(list[0].data) === JSON.stringify(data)) return list;
  const next = [{ savedAt: new Date().toISOString(), reason, data }, ...list].slice(0, MAX_BACKUPS);
  try {
    await AsyncStorage.setItem(backupKey(userId), JSON.stringify(next));
  } catch {
    /* sin almacenamiento local */
  }
  return next;
}


async function safeGet(key: string): Promise<string | null> {
  try {
    return await AsyncStorage.getItem(key);
  } catch {
    // Almacenamiento no disponible (p. ej. navegador en modo privado): se trabaja solo con la nube.
    return null;
  }
}

export async function loadCache(userId: string): Promise<LocalCache | null> {
  const raw = await safeGet(cacheKey(userId));
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw) as LocalCache;
    return isStoredData(parsed?.data) ? { ...parsed, data: migrateData(parsed.data) } : null;
  } catch {
    return null;
  }
}

export async function saveCache(userId: string, cache: LocalCache): Promise<void> {
  try {
    await AsyncStorage.setItem(cacheKey(userId), JSON.stringify(cache));
  } catch {
    // Sin almacenamiento local: los datos igual se guardan en la nube.
  }
}

export async function clearCache(userId: string): Promise<void> {
  try {
    await AsyncStorage.removeItem(cacheKey(userId));
  } catch {
    /* nada que limpiar */
  }
}

/** Datos cargados antes de existir las cuentas, para subirlos al primer inicio de sesión. */
export async function loadLegacyData(): Promise<AppData | null> {
  const raw = await safeGet(LEGACY_KEY);
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw);
    return isStoredData(parsed) ? migrateData(parsed) : null;
  } catch {
    return null;
  }
}

export async function clearLegacyData(): Promise<void> {
  try {
    await AsyncStorage.removeItem(LEGACY_KEY);
  } catch {
    /* nada que limpiar */
  }
}
