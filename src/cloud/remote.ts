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

export async function deleteRemote(userId: string): Promise<void> {
  const { error } = await client().from('user_data').delete().eq('user_id', userId);
  if (error) throw new Error(error.message);
}

export async function deleteMyAccount(): Promise<void> {
  const { error } = await client().rpc('delete_my_account');
  if (error) throw new Error(error.message);
}
