import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  AlertCircle,
  ArrowRight,
  Boxes,
  FileSpreadsheet,
  IndianRupee,
  MessageSquareText,
  RefreshCw,
} from 'lucide-react';
import type { Enquiry, Quotation } from '../../types';
import { useAppData } from '../../context/AppDataContext';
import {
  fetchDashboardStats,
  fetchEnquiries,
  fetchQuotations,
  type DashboardStats,
} from '../../lib/api';
import { formatDateTimeIST, formatINR, formatWeight } from '../../lib/format';
import { errorMessage } from '../../lib/supabase';

export function AdminOverviewPage() {
  const { refreshPublicData } = useAppData();
  const [stats, setStats] = useState<DashboardStats | null>(null);
  const [recentEnquiries, setRecentEnquiries] = useState<Enquiry[]>([]);
  const [recentQuotations, setRecentQuotations] = useState<Quotation[]>([]);
  const [loading, setLoading] = useState(true);
  const [err, setErr] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setErr(null);
    try {
      const [s, enq, quo] = await Promise.all([
        fetchDashboardStats(),
        fetchEnquiries({ limit: 5 }),
        fetchQuotations({ limit: 5 }),
        refreshPublicData(),
      ]);
      setStats(s);
      setRecentEnquiries(enq);
      setRecentQuotations(quo);
    } catch (e) {
      setErr(errorMessage(e, 'Unable to load dashboard overview.'));
    } finally {
      setLoading(false);
    }
  }, [refreshPublicData]);

  useEffect(() => {
    void load();
  }, [load]);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="font-display text-2xl font-bold uppercase text-navy-900">Overview Dashboard</h2>
          <p className="text-sm text-steel-600">
            Live snapshot of your catalogue, product-wise pricing coverage, quotations, and customer enquiries.
          </p>
        </div>
        <button type="button" onClick={load} disabled={loading} className="btn-outline py-2 text-xs">
          <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
          <span>Refresh</span>
        </button>
      </div>

      {err && (
        <div className="flex items-start gap-2 rounded-xl border border-red-300 bg-red-50 p-4 text-xs text-red-900">
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-600" />
          <span>{err}</span>
        </div>
      )}

      {/* 4 Summary Cards */}
      <div className="grid gap-5 sm:grid-cols-2 xl:grid-cols-4">
        <Link
          to="/admin/products"
          className="rounded-xl border border-steel-200 bg-white p-5 shadow-card transition hover:border-navy-700/40"
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold uppercase tracking-wider text-steel-500">Total Products</span>
            <Boxes className="h-5 w-5 text-navy-700" />
          </div>
          <div className="mt-3 font-display text-3xl font-extrabold text-navy-900">
            {stats ? stats.products : '—'}
          </div>
          <div className="mt-1 text-xs text-steel-600">
            {stats ? `${stats.activeProducts} active in public catalogue` : 'Loading...'}
          </div>
        </Link>

        <Link
          to="/admin/quotations"
          className="rounded-xl border border-steel-200 bg-white p-5 shadow-card transition hover:border-navy-700/40"
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold uppercase tracking-wider text-steel-500">Total Quotations</span>
            <FileSpreadsheet className="h-5 w-5 text-navy-700" />
          </div>
          <div className="mt-3 font-display text-3xl font-extrabold text-navy-900">
            {stats ? stats.quotations : '—'}
          </div>
          <div className="mt-1 text-xs text-steel-600">Generated via online price calculator</div>
        </Link>

        <Link
          to="/admin/enquiries"
          className="rounded-xl border border-steel-200 bg-white p-5 shadow-card transition hover:border-navy-700/40"
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold uppercase tracking-wider text-steel-500">Total Enquiries</span>
            <MessageSquareText className="h-5 w-5 text-navy-700" />
          </div>
          <div className="mt-3 font-display text-3xl font-extrabold text-navy-900">
            {stats ? stats.enquiries : '—'}
          </div>
          <div className="mt-1 text-xs text-steel-600">
            {stats ? `${stats.newEnquiries} new awaiting response` : 'Loading...'}
          </div>
        </Link>

        <Link
          to="/admin/pricing"
          className="rounded-xl border border-navy-800 bg-navy-900 p-5 text-white shadow-card transition hover:bg-navy-800"
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold uppercase tracking-wider text-steel-300">Priced Products</span>
            <IndianRupee className="h-5 w-5 text-accent-400" />
          </div>
          <div className="mt-3 font-display text-3xl font-extrabold text-accent-400">
            {stats ? `${stats.pricedProducts} / ${stats.products}` : '—'}
          </div>
          <div className="mt-1 text-xs text-steel-300">
            Manage independent per-product prices
          </div>
        </Link>
      </div>

      {/* Recent Quotations + Recent Enquiries */}
      <div className="grid gap-6 xl:grid-cols-2">
        <div className="overflow-hidden rounded-xl border border-steel-200 bg-white shadow-card">
          <div className="flex items-center justify-between border-b border-steel-200 px-5 py-4">
            <h3 className="font-display text-lg font-bold uppercase text-navy-900">Recent Quotations</h3>
            <Link
              to="/admin/quotations"
              className="inline-flex items-center gap-1 text-xs font-semibold text-accent-600 hover:text-accent-700"
            >
              <span>View All</span>
              <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </div>

          {recentQuotations.length === 0 ? (
            <p className="p-6 text-center text-xs text-steel-500">No quotations recorded yet.</p>
          ) : (
            <div className="divide-y divide-steel-100">
              {recentQuotations.map((q) => (
                <div key={q.id} className="flex items-center justify-between gap-3 px-5 py-3.5 text-xs">
                  <div className="min-w-0">
                    <div className="font-mono font-bold text-navy-900">{q.quotation_number}</div>
                    <div className="truncate text-steel-600">
                      {q.customer_name} · {q.customer_phone}
                    </div>
                    <div className="text-[11px] text-steel-400">{formatDateTimeIST(q.created_at)}</div>
                  </div>
                  <div className="shrink-0 text-right">
                    <div className="font-bold text-navy-900">{formatINR(q.grand_total)}</div>
                    <div className="text-[11px] text-steel-500">{formatWeight(q.total_weight_kg)} kg</div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="overflow-hidden rounded-xl border border-steel-200 bg-white shadow-card">
          <div className="flex items-center justify-between border-b border-steel-200 px-5 py-4">
            <h3 className="font-display text-lg font-bold uppercase text-navy-900">Recent Customer Enquiries</h3>
            <Link
              to="/admin/enquiries"
              className="inline-flex items-center gap-1 text-xs font-semibold text-accent-600 hover:text-accent-700"
            >
              <span>View All</span>
              <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </div>

          {recentEnquiries.length === 0 ? (
            <p className="p-6 text-center text-xs text-steel-500">No customer enquiries submitted yet.</p>
          ) : (
            <div className="divide-y divide-steel-100">
              {recentEnquiries.map((enq) => (
                <div key={enq.id} className="flex items-center justify-between gap-3 px-5 py-3.5 text-xs">
                  <div className="min-w-0">
                    <div className="font-bold text-navy-900">
                      {enq.customer_name}
                      {enq.company_name ? ` (${enq.company_name})` : ''}
                    </div>
                    <div className="truncate text-steel-600">
                      {enq.mobile} · {enq.product_type}
                    </div>
                    <div className="text-[11px] text-steel-400">{formatDateTimeIST(enq.created_at)}</div>
                  </div>
                  <span className="shrink-0 rounded-full bg-navy-50 px-2.5 py-0.5 text-[11px] font-semibold uppercase text-navy-800">
                    {enq.status.replace('_', ' ')}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
