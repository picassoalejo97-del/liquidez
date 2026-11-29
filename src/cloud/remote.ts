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

/** Guarda el documento completo y devuelve la fecha de actualización que asignó el servidor. */
export async function pushRemote(userId: string, appData: AppData): Promise<string> {
  const { data, error } = await client()
    .from('user_data')
    .upsert({ user_id: userId, data: appData, schema_version: appData.schemaVersion }, { onConflict: 'user_id' })
    .select('updated_at')
    .single();
  if (error) throw new Error(error.message);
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
