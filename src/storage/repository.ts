/**
 * Copia local en el dispositivo (AsyncStorage), una por usuario. La fuente de
 * verdad son los datos en la nube (src/cloud); esta copia permite abrir rápido
 * y conservar cambios hechos sin conexión hasta poder subirlos.
 */
import AsyncStorage from '@react-native-async-storage/async-storage';
import type { LocalCache } from '../cloud/sync';
import type { AppData } from '../domain/types';

/** Clave usada antes de existir las cuentas (datos sin usuario). */
const LEGACY_KEY = 'liquidez:data:v1';
const cacheKey = (userId: string) => `liquidez:cache:v1:${userId}`;

function isAppData(x: unknown): x is AppData {
  return !!x && typeof x === 'object' && (x as AppData).schemaVersion === 1 && Array.isArray((x as AppData).incomes);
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
    return isAppData(parsed?.data) ? parsed : null;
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
    return isAppData(parsed) ? parsed : null;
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
