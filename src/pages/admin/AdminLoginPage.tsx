import { useState } from 'react';
import { Link, Navigate, useLocation, useNavigate } from 'react-router-dom';
import { AlertCircle, ArrowLeft, Database, Eye, EyeOff, Lock, ShieldCheck } from 'lucide-react';
import { BrandLogo } from '../../components/BrandLogo';
import { SupabaseSetupModal } from '../../components/SupabaseSetupModal';
import { useAppData } from '../../context/AppDataContext';
import { useAuth } from '../../context/AuthContext';
import { isSupabaseConfigured } from '../../lib/supabase';
import { validateEmail } from '../../lib/validation';

export function AdminLoginPage() {
  const { isAdmin, loading, signIn, authError } = useAuth();
  const { openSetupModal } = useAppData();
  const navigate = useNavigate();
  const location = useLocation();

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const redirectTo = (location.state as { from?: string } | null)?.from || '/admin';

  if (!loading && isAdmin) {
    return <Navigate to={redirectTo} replace />;
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setFormError(null);

    const emailErr = validateEmail(email, true);
    if (emailErr) {
      setFormError(emailErr);
      return;
    }
    if (!password) {
      setFormError('Password is required.');
      return;
    }

    setSubmitting(true);
    try {
      await signIn(email, password);
      navigate(redirectTo, { replace: true });
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Sign-in failed.');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="industrial-grid-bg flex min-h-screen flex-col justify-between bg-navy-950 px-4 py-8 text-white">
      <div className="mx-auto w-full max-w-7xl">
        <Link
          to="/"
          className="inline-flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-steel-300 transition hover:text-white"
        >
          <ArrowLeft className="h-4 w-4 text-accent-400" />
          <span>Back to Public Website</span>
        </Link>
      </div>

      <div className="mx-auto my-10 w-full max-w-md">
        <div className="mb-6 flex flex-col items-center text-center">
          <BrandLogo variant="light" />
          <span className="mt-4 inline-flex items-center gap-1.5 rounded-full border border-accent-500/40 bg-accent-500/15 px-3 py-0.5 text-[11px] font-bold uppercase tracking-[0.18em] text-accent-300">
            <ShieldCheck className="h-3.5 w-3.5" />
            Authorized Personnel Only
          </span>
        </div>

        <div className="rounded-2xl border border-white/10 bg-white p-7 text-navy-900 shadow-2xl sm:p-8">
          <div className="flex items-center gap-2.5 border-b border-steel-200 pb-4">
            <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-navy-900 text-accent-400">
              <Lock className="h-4 w-4" />
            </span>
            <div>
              <h1 className="font-display text-2xl font-bold uppercase text-navy-900">Administrator Login</h1>
              <p className="text-xs text-steel-600">Supabase Authentication &amp; Role Verification</p>
            </div>
          </div>

          {!isSupabaseConfigured && (
            <div className="mt-5 rounded-xl border border-amber-300 bg-amber-50 p-4 text-xs text-amber-950">
              <div className="flex items-start gap-2">
                <Database className="mt-0.5 h-4 w-4 shrink-0 text-amber-700" />
                <div>
                  <div className="font-bold">Supabase Credentials Not Configured</div>
                  <p className="mt-1 leading-relaxed text-amber-900">
                    Administrator login connects directly to Supabase Auth and verifies{' '}
                    <code className="font-mono">public.admin_profiles</code>. Add{' '}
                    <code className="font-mono">VITE_SUPABASE_URL</code> and{' '}
                    <code className="font-mono">VITE_SUPABASE_ANON_KEY</code> in{' '}
                    <code className="font-mono">.env.local</code> to sign in.
                  </p>
                  <button
                    type="button"
                    onClick={openSetupModal}
                    className="mt-2.5 rounded bg-navy-900 px-3 py-1.5 text-xs font-semibold text-white hover:bg-navy-800"
                  >
                    View Setup Instructions
                  </button>
                </div>
              </div>
            </div>
          )}

          {(formError || authError) && (
            <div className="mt-5 flex items-start gap-2 rounded-xl border border-red-300 bg-red-50 p-3.5 text-xs text-red-900">
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-600" />
              <span>{formError || authError}</span>
            </div>
          )}

          <form onSubmit={handleSubmit} noValidate className="mt-5 space-y-4">
            <div>
              <label htmlFor="admin-email" className="mb-1.5 block text-xs font-semibold uppercase text-steel-700">
                Administrator Email
              </label>
              <input
                id="admin-email"
                type="email"
                autoComplete="email"
                disabled={!isSupabaseConfigured || submitting}
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="admin@primelinetrays.com"
                className="input-field"
              />
            </div>

            <div>
              <label htmlFor="admin-password" className="mb-1.5 block text-xs font-semibold uppercase text-steel-700">
                Password
              </label>
              <div className="relative">
                <input
                  id="admin-password"
                  type={showPassword ? 'text' : 'password'}
                  autoComplete="current-password"
                  disabled={!isSupabaseConfigured || submitting}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Enter your password"
                  className="input-field pr-10"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((s) => !s)}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded p-1 text-steel-500 hover:text-navy-900"
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                >
                  {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              </div>
            </div>

            <button
              type="submit"
              disabled={!isSupabaseConfigured || submitting}
              className="btn-primary w-full py-3"
            >
              <Lock className="h-4 w-4" />
              <span>{submitting ? 'Verifying Credentials...' : 'Sign In to Dashboard'}</span>
            </button>
          </form>

          <p className="mt-5 border-t border-steel-200 pt-4 text-center text-[11px] leading-relaxed text-steel-500">
            Public registration is disabled. Administrator accounts are provisioned exclusively by the company owner in
            Supabase Authentication and <code className="font-mono">public.admin_profiles</code>.
          </p>
        </div>
      </div>

      <div className="text-center text-xs text-steel-500">
        Primeline Trays — Manufacturing &amp; Quotation Management Portal
      </div>

      <SupabaseSetupModal />
    </div>
  );
}
