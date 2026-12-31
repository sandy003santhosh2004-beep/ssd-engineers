import { useCallback, useEffect, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Download,
  Eye,
  MessageCircle,
  Phone,
  RefreshCw,
  Save,
  Search,
  X,
} from 'lucide-react';
import type { Quotation, QuotationStatus } from '../../types';
import { useAppData } from '../../context/AppDataContext';
import { fetchQuotations, updateQuotation } from '../../lib/api';
import { formatDateTimeIST, formatINR, formatThickness, formatWeight } from '../../lib/format';
import { downloadQuotationPdf, loadImageAsDataUrl } from '../../lib/pdf';
import { errorMessage } from '../../lib/supabase';
import { telLink, whatsappLink } from '../../lib/whatsapp';

const STATUSES: QuotationStatus[] = ['new', 'contacted', 'negotiating', 'confirmed', 'closed', 'cancelled'];

const STATUS_BADGE: Record<QuotationStatus, string> = {
  new: 'bg-amber-50 text-amber-800 ring-amber-600/25',
  contacted: 'bg-blue-50 text-blue-800 ring-blue-600/25',
  negotiating: 'bg-purple-50 text-purple-800 ring-purple-600/25',
  confirmed: 'bg-emerald-50 text-emerald-800 ring-emerald-600/25',
  closed: 'bg-steel-100 text-steel-700 ring-steel-500/20',
  cancelled: 'bg-red-50 text-red-800 ring-red-600/20',
};

export function AdminQuotationsPage() {
  const { company } = useAppData();
  const [quotations, setQuotations] = useState<Quotation[]>([]);
  const [loading, setLoading] = useState(true);
  const [err, setErr] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<string>('all');

  const [selected, setSelected] = useState<Quotation | null>(null);
  const [editStatus, setEditStatus] = useState<QuotationStatus>('new');
  const [editNotes, setEditNotes] = useState('');
  const [saving, setSaving] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setErr(null);
    try {
      const rows = await fetchQuotations({ search, status: statusFilter });
      setQuotations(rows);
    } catch (e) {
      setErr(errorMessage(e, 'Failed to fetch quotations.'));
    } finally {
      setLoading(false);
    }
  }, [search, statusFilter]);

  useEffect(() => {
    const t = window.setTimeout(() => {
      void load();
    }, 220);
    return () => window.clearTimeout(t);
  }, [load]);

  function openDetail(q: Quotation) {
    setSelected(q);
    setEditStatus(q.status ?? 'new');
    setEditNotes(q.admin_notes ?? '');
  }

  async function handleSaveStatus(e: React.FormEvent) {
    e.preventDefault();
    if (!selected) return;
    setSaving(true);
    setErr(null);
    setNotice(null);
    try {
      await updateQuotation(selected.id, {
        status: editStatus,
        admin_notes: editNotes.trim() || null,
      });
      setNotice(`Updated quotation ${selected.quotation_number}.`);
      setSelected((prev) =>
        prev ? { ...prev, status: editStatus, admin_notes: editNotes.trim() || null } : null,
      );
      await load();
    } catch (error) {
      setErr(errorMessage(error, 'Failed to update quotation.'));
    } finally {
      setSaving(false);
    }
  }

  async function handleDownloadPdf(q: Quotation) {
    const logoDataUrl = await loadImageAsDataUrl(company.logo_url);
    await downloadQuotationPdf({ quotation: q, company, logoDataUrl });
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="font-display text-2xl font-bold uppercase text-navy-900">Quotation Management</h2>
          <p className="text-sm text-steel-600">
            Search quotations by estimate number or customer, inspect product snapshots, download PDFs, and update
            follow-up status.
          </p>
        </div>
        <button type="button" onClick={load} className="btn-outline py-2 text-xs">
          <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
          <span>Refresh</span>
        </button>
      </div>

      {notice && (
        <div className="flex items-center gap-2 rounded-xl border border-emerald-300 bg-emerald-50 p-3.5 text-xs text-emerald-900">
          <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600" />
          <span>{notice}</span>
        </div>
      )}

      {err && (
        <div className="flex items-center gap-2 rounded-xl border border-red-300 bg-red-50 p-3.5 text-xs text-red-900">
          <AlertCircle className="h-4 w-4 shrink-0 text-red-600" />
          <span>{err}</span>
        </div>
      )}

      {/* Search & Status Filter */}
      <div className="grid gap-3 rounded-xl border border-steel-200 bg-white p-4 shadow-xs sm:grid-cols-3">
        <div className="relative sm:col-span-2">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-steel-400" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search by quotation number (PLT-...), customer name, phone, or company..."
            className="input-field py-2 pl-9"
          />
        </div>
        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          className="input-field py-2"
          aria-label="Filter quotations by status"
        >
          <option value="all">All Statuses</option>
          {STATUSES.map((st) => (
            <option key={st} value={st}>
              {st.toUpperCase()}
            </option>
          ))}
        </select>
      </div>

      {/* Quotations Table */}
      <div className="overflow-hidden rounded-xl border border-steel-200 bg-white shadow-card">
        <div className="overflow-x-auto">
          <table className="min-w-full divide-y divide-steel-200 text-left text-xs">
            <thead className="bg-navy-900 font-semibold uppercase tracking-wider text-white">
              <tr>
                <th className="px-4 py-3">Quotation No.</th>
                <th className="px-4 py-3">Date (IST)</th>
                <th className="px-4 py-3">Customer</th>
                <th className="px-4 py-3">Items / Weight</th>
                <th className="px-4 py-3">Rate Snapshot</th>
                <th className="px-4 py-3">Estimated Total</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3 text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-steel-100">
              {loading ? (
                <tr>
                  <td colSpan={8} className="px-4 py-8 text-center text-steel-500">
                    Loading quotations...
                  </td>
                </tr>
              ) : quotations.length === 0 ? (
                <tr>
                  <td colSpan={8} className="px-4 py-8 text-center text-steel-500">
                    No quotations found.
                  </td>
                </tr>
              ) : (
                quotations.map((q) => {
                  const st = q.status ?? 'new';
                  return (
                    <tr key={q.id} className="hover:bg-steel-50/70">
                      <td className="whitespace-nowrap px-4 py-3 font-mono font-bold text-navy-900">
                        {q.quotation_number}
                      </td>
                      <td className="whitespace-nowrap px-4 py-3 text-steel-600">
                        {formatDateTimeIST(q.created_at)}
                      </td>
                      <td className="px-4 py-3">
                        <div className="font-bold text-navy-900">{q.customer_name}</div>
                        <div className="text-steel-600">{q.customer_phone}</div>
                      </td>
                      <td className="whitespace-nowrap px-4 py-3 text-steel-700">
                        {q.items.length} item(s) · <strong>{formatWeight(q.total_weight_kg)} kg</strong>
                      </td>
                      <td className="whitespace-nowrap px-4 py-3 text-steel-700">
                        {q.rate_per_kg !== null ? `${formatINR(q.rate_per_kg)}/kg` : 'Product-wise'}
                      </td>
                      <td className="whitespace-nowrap px-4 py-3 font-bold text-navy-900">
                        {formatINR(q.grand_total)}
                      </td>
                      <td className="whitespace-nowrap px-4 py-3">
                        <span
                          className={`inline-flex rounded-full px-2.5 py-0.5 text-[11px] font-semibold uppercase ring-1 ring-inset ${STATUS_BADGE[st]}`}
                        >
                          {st}
                        </span>
                      </td>
                      <td className="whitespace-nowrap px-4 py-3 text-right">
                        <button
                          type="button"
                          onClick={() => openDetail(q)}
                          className="inline-flex items-center gap-1 rounded-md bg-navy-900 px-2.5 py-1.5 text-xs font-semibold text-white hover:bg-navy-800"
                        >
                          <Eye className="h-3.5 w-3.5" />
                          <span>View</span>
                        </button>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Quotation Detail Modal */}
      {selected && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-navy-950/70 p-4">
          <div className="max-h-[90vh] w-full max-w-3xl overflow-y-auto rounded-xl border border-steel-200 bg-white shadow-2xl">
            <div className="flex items-center justify-between border-b border-steel-200 bg-navy-900 px-6 py-4 text-white">
              <div>
                <span className="font-mono text-xs text-accent-400">{selected.quotation_number}</span>
                <h3 className="font-display text-xl font-bold uppercase">Quotation Details</h3>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => handleDownloadPdf(selected)}
                  className="inline-flex items-center gap-1.5 rounded-md bg-accent-500 px-3 py-1.5 text-xs font-semibold text-white hover:bg-accent-600"
                >
                  <Download className="h-3.5 w-3.5" />
                  <span>Download PDF</span>
                </button>
                <button
                  type="button"
                  onClick={() => setSelected(null)}
                  className="rounded p-1.5 text-steel-300 hover:bg-navy-800"
                >
                  <X className="h-5 w-5" />
                </button>
              </div>
            </div>

            <div className="space-y-5 p-6 text-xs">
              <div className="grid gap-4 rounded-xl border border-steel-200 bg-steel-50 p-4 sm:grid-cols-2">
                <div className="space-y-1">
                  <div className="text-[11px] font-bold uppercase text-steel-500">Customer Details</div>
                  <div className="text-sm font-bold text-navy-900">{selected.customer_name}</div>
                  {selected.customer_company && (
                    <div className="text-steel-700">Company: {selected.customer_company}</div>
                  )}
                  <div className="text-steel-700">Phone: {selected.customer_phone}</div>
                  {selected.customer_email && <div className="text-steel-700">Email: {selected.customer_email}</div>}
                  {selected.customer_notes && (
                    <div className="pt-1 text-steel-600">Notes: {selected.customer_notes}</div>
                  )}
                  <div className="flex gap-2 pt-2">
                    <a href={telLink(selected.customer_phone)} className="btn-outline px-2.5 py-1 text-xs">
                      <Phone className="h-3.5 w-3.5" />
                      Call
                    </a>
                    <a
                      href={whatsappLink(
                        selected.customer_phone,
                        `Hello ${selected.customer_name}, regarding your Primeline Trays quotation ${selected.quotation_number} (${formatINR(selected.grand_total)}):`,
                      )}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 rounded-md bg-emerald-600 px-2.5 py-1 text-xs font-semibold text-white hover:bg-emerald-700"
                    >
                      <MessageCircle className="h-3.5 w-3.5" />
                      WhatsApp Customer
                    </a>
                  </div>
                </div>

                <div className="space-y-1">
                  <div className="text-[11px] font-bold uppercase text-steel-500">Estimate Snapshot</div>
                  <div>
                    Created: <strong>{formatDateTimeIST(selected.created_at)} IST</strong>
                  </div>
                  <div>
                    Pricing: <strong>{selected.rate_per_kg !== null ? `${formatINR(selected.rate_per_kg)}/kg` : 'Product-wise snapshot'}</strong>
                  </div>
                  <div>
                    Total Weight: <strong>{formatWeight(selected.total_weight_kg)} kg</strong>
                  </div>
                  <div className="pt-1 text-base font-extrabold text-navy-900">
                    Estimated Total: {formatINR(selected.grand_total)}
                  </div>
                </div>
              </div>

              {/* Line Items */}
              <div className="overflow-x-auto rounded-lg border border-steel-200">
                <table className="min-w-full divide-y divide-steel-200 text-left text-xs">
                  <thead className="bg-steel-100 font-semibold uppercase text-navy-900">
                    <tr>
                      <th className="px-3 py-2">#</th>
                      <th className="px-3 py-2">Product</th>
                      <th className="px-3 py-2">Dimensions</th>
                      <th className="px-3 py-2">Thickness</th>
                      <th className="px-3 py-2 text-right">Weight (kg)</th>
                      <th className="px-3 py-2 text-right">Rate</th>
                      <th className="px-3 py-2 text-right">Subtotal</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-steel-100">
                    {selected.items.map((item) => (
                      <tr key={item.line_no}>
                        <td className="px-3 py-2">{item.line_no}</td>
                        <td className="px-3 py-2 font-mono text-[11px] text-steel-600">
                          {item.product_code || item.product_name}
                        </td>
                        <td className="px-3 py-2 font-bold text-navy-900">
                          {item.width_mm} × {item.height_mm} mm
                        </td>
                        <td className="px-3 py-2">{formatThickness(item.thickness_mm)} mm</td>
                        <td className="px-3 py-2 text-right">{formatWeight(item.weight_kg)}</td>
                        <td className="px-3 py-2 text-right">{formatINR(item.rate_per_kg)}</td>
                        <td className="px-3 py-2 text-right font-bold text-navy-900">{formatINR(item.subtotal)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              {/* Status & Internal Notes */}
              <form onSubmit={handleSaveStatus} className="space-y-3 border-t border-steel-200 pt-4">
                <div className="grid gap-4 sm:grid-cols-3">
                  <div>
                    <label className="mb-1 block font-semibold uppercase text-steel-700">Quotation Status</label>
                    <select
                      value={editStatus}
                      onChange={(e) => setEditStatus(e.target.value as QuotationStatus)}
                      className="input-field py-2"
                    >
                      {STATUSES.map((st) => (
                        <option key={st} value={st}>
                          {st.toUpperCase()}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className="sm:col-span-2">
                    <label className="mb-1 block font-semibold uppercase text-steel-700">Internal Admin Notes</label>
                    <input
                      type="text"
                      value={editNotes}
                      onChange={(e) => setEditNotes(e.target.value)}
                      placeholder="Final confirmed price, call summary, dispatch schedule..."
                      className="input-field py-2"
                    />
                  </div>
                </div>

                <div className="flex justify-end gap-2">
                  <button type="button" onClick={() => setSelected(null)} className="btn-outline py-2 text-xs">
                    Close
                  </button>
                  <button type="submit" disabled={saving} className="btn-primary py-2 text-xs">
                    <Save className="h-3.5 w-3.5" />
                    <span>{saving ? 'Saving...' : 'Update Status'}</span>
                  </button>
                </div>
              </form>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
