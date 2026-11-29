/**
 * Persistencia local. Se guarda un único documento JSON versionado en el
 * dispositivo (AsyncStorage). No hay sincronización ni servidor.
 */
import AsyncStorage from '@react-native-async-storage/async-storage';
import type { AppData } from '../domain/types';

const KEY = 'liquidez:data:v1';

export type LoadResult = { status: 'empty' } | { status: 'ok'; data: AppData } | { status: 'error'; message: string };

export async function loadData(): Promise<LoadResult> {
  let raw: string | null;
  try {
    raw = await AsyncStorage.getItem(KEY);
  } catch {
    // Almacenamiento no disponible (p. ej. navegador en modo privado): la app funciona sin guardar.
    return { status: 'empty' };
  }
  try {
    if (!raw) return { status: 'empty' };
    const parsed = JSON.parse(raw) as AppData;
    if (parsed?.schemaVersion !== 1 || !Array.isArray(parsed.incomes)) {
      return { status: 'error', message: 'Los datos guardados tienen un formato desconocido.' };
    }
    return { status: 'ok', data: parsed };
  } catch (e) {
    return { status: 'error', message: e instanceof Error ? e.message : String(e) };
  }
}

export async function saveData(data: AppData): Promise<void> {
  await AsyncStorage.setItem(KEY, JSON.stringify(data));
}

export async function clearData(): Promise<void> {
  await AsyncStorage.removeItem(KEY);
}
