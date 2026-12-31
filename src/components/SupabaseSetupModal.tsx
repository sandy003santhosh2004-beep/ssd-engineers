import { Database, ShieldCheck, Terminal, X } from 'lucide-react';
import { useAppData } from '../context/AppDataContext';

export function SupabaseSetupModal() {
  const { setupModalOpen, closeSetupModal, isLiveDatabase } = useAppData();

  if (!setupModalOpen) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-navy-950/75 p-4 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-labelledby="supabase-setup-title"
    >
      <div className="max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-xl border border-steel-200 bg-white shadow-2xl">
        <div className="flex items-center justify-between border-b border-steel-200 bg-navy-900 px-6 py-4 text-white">
          <div className="flex items-center gap-3">
            <Database className="h-5 w-5 text-accent-400" />
            <div>
              <h2 id="supabase-setup-title" className="font-display text-xl font-bold uppercase tracking-wide">
                Supabase Backend Configuration
              </h2>
              <p className="text-xs text-steel-300">
                Status:{' '}
                {isLiveDatabase ? (
                  <span className="font-semibold text-emerald-400">Connected to Live PostgreSQL</span>
                ) : (
                  <span className="font-semibold text-amber-300">
                    Not Connected (.env.local credentials required)
                  </span>
                )}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={closeSetupModal}
            className="rounded-md p-1.5 text-steel-300 transition hover:bg-navy-800 hover:text-white"
            aria-label="Close modal"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="space-y-5 p-6 text-sm text-steel-700">
          <p>
            Primeline Trays uses <strong>Supabase PostgreSQL, Row Level Security (RLS), Authentication, and Storage</strong>{' '}
            for dynamic pricing, product management, server-validated quotation saving, customer enquiries, and the
            secure administrator dashboard.
          </p>

          <div className="space-y-3 rounded-lg border border-steel-200 bg-steel-50 p-4">
            <h3 className="flex items-center gap-2 font-semibold text-navy-900">
              <Terminal className="h-4 w-4 text-accent-600" />
              1. Add Project Environment Variables
            </h3>
            <p className="text-xs text-steel-600">
              Copy <code className="rounded bg-white px-1.5 py-0.5 font-mono text-navy-900">.env.example</code> to{' '}
              <code className="rounded bg-white px-1.5 py-0.5 font-mono text-navy-900">.env.local</code> in the project
              root and paste your Supabase project URL and public <code>anon</code> key (never put the{' '}
              <code>service_role</code> key in browser variables):
            </p>
            <pre className="overflow-x-auto rounded-md bg-navy-950 p-3 font-mono text-xs text-steel-100">
{`VITE_SUPABASE_URL=https://<your-project-ref>.supabase.co
VITE_SUPABASE_ANON_KEY=<your-public-anon-key>`}
            </pre>
          </div>

          <div className="space-y-2 rounded-lg border border-steel-200 bg-steel-50 p-4">
            <h3 className="flex items-center gap-2 font-semibold text-navy-900">
              <Database className="h-4 w-4 text-accent-600" />
              2. Run SQL Migrations & Seed Data in Supabase SQL Editor
            </h3>
            <ol className="list-inside list-decimal space-y-1.5 text-xs text-steel-700">
              <li>
                Run{' '}
                <code className="rounded bg-white px-1.5 py-0.5 font-mono text-navy-900">
                  supabase/migrations/20261231000100_initial_schema.sql
                </code>{' '}
                (creates all 8 tables, indexes, RLS policies, and server-side quotation/rate RPCs).
              </li>
              <li>
                Run{' '}
                <code className="rounded bg-white px-1.5 py-0.5 font-mono text-navy-900">
                  supabase/migrations/20261231000200_storage.sql
                </code>{' '}
                (creates the <code>branding</code> logo bucket and admin storage policies).
              </li>
              <li>
                Run{' '}
                <code className="rounded bg-white px-1.5 py-0.5 font-mono text-navy-900">supabase/seed.sql</code>{' '}
                (inserts all perforated cable tray configurations, initial ₹120.00/kg rate, and company settings).
              </li>
            </ol>
          </div>

          <div className="space-y-2 rounded-lg border border-steel-200 bg-steel-50 p-4">
            <h3 className="flex items-center gap-2 font-semibold text-navy-900">
              <ShieldCheck className="h-4 w-4 text-accent-600" />
              3. Bootstrap Administrator Account
            </h3>
            <p className="text-xs text-steel-700">
              Create your owner account in <strong>Supabase Dashboard → Authentication → Users → Add User</strong>, then
              replace the email in{' '}
              <code className="rounded bg-white px-1.5 py-0.5 font-mono text-navy-900">
                supabase/admin_bootstrap.sql
              </code>{' '}
              and execute it in the SQL Editor. Restart <code>npm run dev</code> after saving <code>.env.local</code>.
            </p>
          </div>
        </div>

        <div className="flex justify-end border-t border-steel-200 bg-steel-50 px-6 py-3.5">
          <button type="button" onClick={closeSetupModal} className="btn-navy">
            Close
          </button>
        </div>
      </div>
    </div>
  );
}
