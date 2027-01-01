import { createClient, type SupabaseClient } from '@supabase/supabase-js';

const url = (import.meta.env.VITE_SUPABASE_URL as string | undefined)?.trim() ?? '';
const anonKey = (import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined)?.trim() ?? '';

/** True only when real project credentials have been supplied via environment variables. */
export const isSupabaseConfigured =
  /^https:\/\/.+/.test(url) && anonKey.length > 20 && !url.includes('your-project-ref');

export const supabase: SupabaseClient | null = isSupabaseConfigured
  ? createClient(url, anonKey, {
      auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: false },
    })
  : null;

export class SupabaseNotConfiguredError extends Error {
  constructor() {
    super('Supabase is not configured. Set VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY in .env.local.');
    this.name = 'SupabaseNotConfiguredError';
  }
}

export function db(): SupabaseClient {
  if (!supabase) throw new SupabaseNotConfiguredError();
  return supabase;
}

/** Turns Supabase / PostgREST / network errors into a readable message. */
export function errorMessage(err: unknown, fallback = 'Something went wrong. Please try again.'): string {
  if (!err) return fallback;
  if (err instanceof SupabaseNotConfiguredError) return err.message;
  const e = err as { message?: string; code?: string; details?: string };
  if (e.code === '42501' || /permission denied|row-level security/i.test(e.message ?? '')) {
    return 'You are not authorised to perform this action.';
  }
  if (e.code === '23505') return 'This record already exists.';
  if (e.code === '23514') return 'Some values are outside the allowed range. Please check the form.';
  if (e.code === 'P0001' || e.code === '22023') {
    return e.message || fallback;
  }
  if (/Failed to fetch|NetworkError/i.test(e.message ?? '')) {
    return 'Unable to reach the server. Please check your internet connection.';
  }
  // Never leak raw Postgres/PostgREST schema internals to browser users
  if (/relation |column |constraint |syntax error|duplicate key value/i.test(e.message ?? '')) {
    return fallback;
  }
  return e.message || fallback;
}
