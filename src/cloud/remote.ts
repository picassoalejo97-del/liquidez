/** Lectura y escritura de los datos del usuario en Supabase (tabla public.user_data). */
import { migrateData } from '../domain/migrate';
import type { AppData } from '../domain/types';
import { supabase } from './supabase';

export interface RemoteRecord {
  data: AppData;
  updatedAt: string;
}

function client() {
  if (!supabase) throw new Error('Supabase no está configurado.');
  return supabase;
}

export async function fetchRemote(userId: string): Promise<RemoteRecord | null> {
  const { data, error } = await client().from('user_data').select('data, updated_at').eq('user_id', userId).maybeSingle();
  if (error) throw new Error(error.message);
  return data ? { data: migrateData(data.data), updatedAt: data.updated_at as string } : null;
}

/** La nube cambió desde la última sincronización (otro dispositivo guardó antes). */
export class SyncConflictError extends Error {
  constructor() {
    super('Los datos cambiaron en otro dispositivo.');
    this.name = 'SyncConflictError';
  }
}

/**
 * Guarda el documento completo solo si la nube sigue como en la última
 * sincronización (`expectedUpdatedAt`); si cambió, lanza SyncConflictError para
 * combinar en vez de pisar. Sin sincronización previa, solo crea la fila si no
 * existe. Devuelve la fecha de actualización que asignó el servidor.
 */
export async function pushRemote(userId: string, appData: AppData, expectedUpdatedAt: string | null, force = false): Promise<string> {
  const row = { user_id: userId, data: appData, schema_version: appData.schemaVersion };
  if (force) {
    const { data, error } = await client().from('user_data').upsert(row, { onConflict: 'user_id' }).select('updated_at').single();
    if (error) throw new Error(error.message);
    return data.updated_at as string;
  }
  if (expectedUpdatedAt) {
    const { data, error } = await client()
      .from('user_data')
      .update(row)
      .eq('user_id', userId)
      .eq('updated_at', expectedUpdatedAt)
      .select('updated_at');
    if (error) throw new Error(error.message);
    if (!data || data.length === 0) throw new SyncConflictError();
    return data[0].updated_at as string;
  }
  const { data, error } = await client().from('user_data').insert(row).select('updated_at').single();
  if (error) {
    if (error.code === '23505') throw new SyncConflictError(); // ya existe una fila: no se pisa
    throw new Error(error.message);
  }
  return data.updated_at as string;
}

/** Una versión anterior de los datos, guardada en la nube (tabla user_data_history). */
export interface CloudVersion {
  id: number;
  savedAt: string;
  reason: string;
  data: AppData;
}

/**
 * Versiones anteriores guardadas en la nube (la más reciente primero). null si el
 * historial no está activado en el proyecto (falta ejecutar la migración 0003).
 */
export async function fetchHistory(userId: string): Promise<CloudVersion[] | null> {
  const { data, error } = await client()
    .from('user_data_history')
    .select('id, data, saved_at, reason')
    .eq('user_id', userId)
    .order('saved_at', { ascending: false })
    .limit(30);
  if (error) {
    if (error.code === '42P01' || error.code === 'PGRST205' || /does not exist|could not find the table/i.test(error.message)) return null;
    throw new Error(error.message);
  }
  return (data ?? []).flatMap((r) => {
    try {
      return [{ id: r.id as number, savedAt: r.saved_at as string, reason: r.reason as string, data: migrateData(r.data) }];
    } catch {
      return [];
    }
  });
}

export async function deleteRemote(userId: string): Promise<void> {
  const { error } = await client().from('user_data').delete().eq('user_id', userId);
  if (error) throw new Error(error.message);
}

export async function deleteMyAccount(): Promise<void> {
  const { error } = await client().rpc('delete_my_account');
  if (error) throw new Error(error.message);
}
