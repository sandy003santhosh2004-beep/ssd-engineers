import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import type { Session, User } from '@supabase/supabase-js';
import type { AdminProfile } from '../types';
import { fetchAdminProfile } from '../lib/api';
import { errorMessage, isSupabaseConfigured, supabase } from '../lib/supabase';

interface AuthContextValue {
  session: Session | null;
  user: User | null;
  adminProfile: AdminProfile | null;
  isAdmin: boolean;
  loading: boolean;
  authError: string | null;
  signIn: (email: string, password: string) => Promise<void>;
  signOut: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

const ADMIN_IDLE_TIMEOUT_MS = 30 * 60 * 1000; // 30 minutes inactivity timeout

export function AuthProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null>(null);
  const [adminProfile, setAdminProfile] = useState<AdminProfile | null>(null);
  const [loading, setLoading] = useState<boolean>(isSupabaseConfigured);
  const [authError, setAuthError] = useState<string | null>(null);

  const verifyAdminRole = useCallback(async (activeSession: Session | null) => {
    if (!supabase || !activeSession?.user) {
      setSession(null);
      setAdminProfile(null);
      setLoading(false);
      return;
    }

    try {
      const profile = await fetchAdminProfile(activeSession.user.id);
      if (profile && profile.is_active) {
        setSession(activeSession);
        setAdminProfile(profile);
        setAuthError(null);
      } else {
        await supabase.auth.signOut();
        setSession(null);
        setAdminProfile(null);
        setAuthError('Access denied: this account does not have active administrator privileges.');
      }
    } catch (err) {
      setSession(null);
      setAdminProfile(null);
      setAuthError(errorMessage(err, 'Unable to verify administrator role.'));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (!supabase) {
      setLoading(false);
      return;
    }

    let mounted = true;

    supabase.auth.getSession().then(({ data }) => {
      if (mounted) void verifyAdminRole(data.session);
    });

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((_event, nextSession) => {
      if (!mounted) return;
      if (!nextSession) {
        setSession(null);
        setAdminProfile(null);
        setLoading(false);
      } else {
        void verifyAdminRole(nextSession);
      }
    });

    return () => {
      mounted = false;
      subscription.unsubscribe();
    };
  }, [verifyAdminRole]);

  const signIn = useCallback(async (email: string, password: string) => {
    if (!supabase || !isSupabaseConfigured) {
      throw new Error(
        'Supabase Authentication is not configured yet. Add VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY in .env.local.',
      );
    }

    setAuthError(null);
    setLoading(true);
    try {
      const { data, error } = await supabase.auth.signInWithPassword({
        email: email.trim(),
        password,
      });
      if (error) throw error;
      if (!data.session?.user) throw new Error('Authentication failed: no session returned.');

      const profile = await fetchAdminProfile(data.session.user.id);
      if (!profile || !profile.is_active) {
        await supabase.auth.signOut();
        setSession(null);
        setAdminProfile(null);
        throw new Error(
          'Access denied: your account is not listed as an active administrator in public.admin_profiles.',
        );
      }

      setSession(data.session);
      setAdminProfile(profile);
    } catch (err) {
      const msg = errorMessage(err, 'Invalid email or password.');
      setAuthError(msg);
      throw new Error(msg);
    } finally {
      setLoading(false);
    }
  }, []);

  const signOut = useCallback(async () => {
    if (supabase) {
      try {
        await supabase.auth.signOut({ scope: 'global' });
      } catch {
        await supabase.auth.signOut();
      }
    }
    setSession(null);
    setAdminProfile(null);
  }, []);

  // Automatically expire idle administrator sessions after 30 minutes of inactivity
  useEffect(() => {
    if (!session?.user || !adminProfile?.is_active) return;

    let timerId: number;
    const resetTimer = () => {
      window.clearTimeout(timerId);
      timerId = window.setTimeout(() => {
        setAuthError('Your administrator session expired due to inactivity. Please sign in again.');
        void signOut();
      }, ADMIN_IDLE_TIMEOUT_MS);
    };

    const events: (keyof WindowEventMap)[] = ['pointerdown', 'keydown', 'mousemove', 'scroll'];
    events.forEach((ev) => window.addEventListener(ev, resetTimer, { passive: true }));
    resetTimer();

    return () => {
      window.clearTimeout(timerId);
      events.forEach((ev) => window.removeEventListener(ev, resetTimer));
    };
  }, [session, adminProfile, signOut]);

  const value = useMemo<AuthContextValue>(
    () => ({
      session,
      user: session?.user ?? null,
      adminProfile,
      isAdmin: Boolean(session?.user && adminProfile?.is_active),
      loading,
      authError,
      signIn,
      signOut,
    }),
    [session, adminProfile, loading, authError, signIn, signOut],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
}
