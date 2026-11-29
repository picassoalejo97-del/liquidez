import 'react-native-url-polyfill/auto';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { Platform } from 'react-native';

const url = process.env.EXPO_PUBLIC_SUPABASE_URL;
const anonKey = process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY;

/** null si la app se compiló sin configurar Supabase (ver .env.example). */
export const supabase: SupabaseClient | null =
  url && anonKey
    ? createClient(url, anonKey, {
        auth: {
          storage: AsyncStorage,
          autoRefreshToken: true,
          persistSession: true,
          // En web, los links de confirmación y de recuperación de contraseña vuelven a la app con el token en la URL.
          detectSessionInUrl: Platform.OS === 'web',
        },
      })
    : null;

export const isCloudConfigured = supabase !== null;
