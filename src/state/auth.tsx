import type { Session } from '@supabase/supabase-js';
import React, { createContext, useContext, useEffect, useMemo, useState } from 'react';
import { AppState, Platform } from 'react-native';
import { supabase } from '../cloud/supabase';

interface AuthValue {
  status: 'loading' | 'signed-out' | 'signed-in';
  session: Session | null;
  /** El usuario llegó desde el link de "recuperar contraseña" y tiene que elegir una nueva. */
  recovering: boolean;
  signIn(email: string, password: string): Promise<void>;
  /** Devuelve true si la cuenta quedó activa; false si hay que confirmar el email. */
  signUp(email: string, password: string): Promise<boolean>;
  sendPasswordReset(email: string): Promise<void>;
  updatePassword(password: string): Promise<void>;
  signOut(): Promise<void>;
}

const AuthContext = createContext<AuthValue | null>(null);

/** Traduce los mensajes de error más comunes de Supabase Auth. */
export function authErrorMessage(e: unknown): string {
  const msg = e instanceof Error ? e.message : String(e);
  const m = msg.toLowerCase();
  if (m.includes('invalid login credentials')) return 'Email o contraseña incorrectos.';
  if (m.includes('email not confirmed')) return 'Todavía no confirmaste tu email. Revisá tu casilla (y el spam).';
  if (m.includes('user already registered')) return 'Ya existe una cuenta con ese email. Probá iniciar sesión.';
  if (m.includes('password should be at least')) return 'La contraseña es muy corta.';
  if (m.includes('rate limit') || m.includes('too many')) return 'Demasiados intentos. Esperá unos minutos y volvé a probar.';
  if (m.includes('network') || m.includes('fetch')) return 'No hay conexión con el servidor. Revisá tu internet.';
  if (m.includes('same as the old') || m.includes('different from the old')) return 'La nueva contraseña tiene que ser distinta de la anterior.';
  return msg;
}

function redirectUrl(): string | undefined {
  return Platform.OS === 'web' && typeof window !== 'undefined' ? window.location.origin : undefined;
}

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [status, setStatus] = useState<AuthValue['status']>('loading');
  const [session, setSession] = useState<Session | null>(null);
  const [recovering, setRecovering] = useState(false);

  useEffect(() => {
    if (!supabase) return;
    const sb = supabase;
    sb.auth.getSession().then(({ data }) => {
      setSession(data.session);
      setStatus(data.session ? 'signed-in' : 'signed-out');
    });
    const { data: sub } = sb.auth.onAuthStateChange((event, s) => {
      if (event === 'PASSWORD_RECOVERY') setRecovering(true);
      setSession(s);
      setStatus(s ? 'signed-in' : 'signed-out');
    });
    // En el celular, refrescar el token solo mientras la app está en primer plano.
    const appSub = Platform.OS === 'web' ? null : AppState.addEventListener('change', (st) => {
      if (st === 'active') sb.auth.startAutoRefresh();
      else sb.auth.stopAutoRefresh();
    });
    return () => {
      sub.subscription.unsubscribe();
      appSub?.remove();
    };
  }, []);

  const value = useMemo<AuthValue>(() => {
    const sb = () => {
      if (!supabase) throw new Error('Supabase no está configurado.');
      return supabase;
    };
    return {
      status, session, recovering,
      signIn: async (email, password) => {
        const { error } = await sb().auth.signInWithPassword({ email: email.trim(), password });
        if (error) throw error;
      },
      signUp: async (email, password) => {
        const { data, error } = await sb().auth.signUp({ email: email.trim(), password, options: { emailRedirectTo: redirectUrl() } });
        if (error) throw error;
        // Supabase no revela si el email ya existía: devuelve un usuario sin identidades.
        if (data.user && data.user.identities && data.user.identities.length === 0) {
          throw new Error('User already registered');
        }
        return !!data.session;
      },
      sendPasswordReset: async (email) => {
        const { error } = await sb().auth.resetPasswordForEmail(email.trim(), { redirectTo: redirectUrl() });
        if (error) throw error;
      },
      updatePassword: async (password) => {
        const { error } = await sb().auth.updateUser({ password });
        if (error) throw error;
        setRecovering(false);
      },
      signOut: async () => {
        setRecovering(false);
        await sb().auth.signOut();
      },
    };
  }, [status, session, recovering]);

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthValue {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth debe usarse dentro de AuthProvider');
  return ctx;
}
