import { useCallback, useEffect, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Eye,
  MessageCircle,
  Phone,
  RefreshCw,
  Save,
  Search,
  X,
} from 'lucide-react';
import type { Enquiry, EnquiryStatus } from '../../types';
import { fetchEnquiries, updateEnquiry } from '../../lib/api';
import { formatDateTimeIST, formatThickness, formatWeight } from '../../lib/format';
import { errorMessage } from '../../lib/supabase';
import { telLink, whatsappLink } from '../../lib/whatsapp';

const ENQUIRY_STATUSES: EnquiryStatus[] = ['new', 'in_progress', 'responded', 'closed'];

const STATUS_STYLE: Record<EnquiryStatus, string> = {
  new: 'bg-amber-50 text-amber-800 ring-amber-600/25',
  in_progress: 'bg-blue-50 text-blue-800 ring-blue-600/25',
  responded: 'bg-emerald-50 text-emerald-800 ring-emerald-600/25',
  closed: 'bg-steel-100 text-steel-700 ring-steel-500/20',
};

export function AdminEnquiriesPage() {
  const [enquiries, setEnquiries] = useState<Enquiry[]>([]);
  const [loading, setLoading] = useState(true);
  const [err, setErr] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<string>('all');

  const [selected, setSelected] = useState<Enquiry | null>(null);
  const [editStatus, setEditStatus] = useState<EnquiryStatus>('new');
  const [editNotes, setEditNotes] = useState('');
  const [saving, setSaving] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setErr(null);
    try {
      const rows = await fetchEnquiries({ search, status: statusFilter });
      setEnquiries(rows);
    } catch (e) {
      setErr(errorMessage(e, 'Failed to fetch customer enquiries.'));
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

  function openDetail(enq: Enquiry) {
    setSelected(enq);
    setEditStatus(enq.status);
    setEditNotes(enq.admin_notes ?? '');
  }

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    if (!selected) return;
    setSaving(true);
    setErr(null);
    setNotice(null);
    try {
      await updateEnquiry(selected.id, {
        status: editStatus,
        admin_notes: editNotes.trim() || null,
      });
      setNotice(`Updated enquiry for ${selected.customer_name}.`);
      setSelected((prev) =>
        prev ? { ...prev, status: editStatus, admin_notes: editNotes.trim() || null } : null,
      );
      await load();
    } catch (error) {
      setErr(errorMessage(error, 'Failed to update enquiry.'));
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="font-display text-2xl font-bold uppercase text-navy-900">Customer Enquiries</h2>
          <p className="text-sm text-steel-600">
            Review product and custom sheet-metal enquiries submitted from the Contact page and Price Calculator.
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
            placeholder="Search customer name, company, mobile, or email..."
            className="input-field py-2 pl-9"
          />
        </div>
        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          className="input-field py-2"
          aria-label="Filter enquiries by status"
        >
          <option value="all">All Statuses</option>
          {ENQUIRY_STATUSES.map((st) => (
            <option key={st} value={st}>
              {st.replace('_', ' ').toUpperCase()}
            </option>
          ))}
        </select>
      </div>

      {/* Table */}
      <div className="overflow-hidden rounded-xl border border-steel-200 bg-white shadow-card">
        <div className="overflow-x-auto">
          <table className="min-w-full divide-y divide-steel-200 text-left text-xs">
            <thead className="bg-navy-900 font-semibold uppercase tracking-wider text-white">
              <tr>
                <th className="px-4 py-3">Date (IST)</th>
                <th className="px-4 py-3">Customer</th>
                <th className="px-4 py-3">Contact</th>
                <th className="px-4 py-3">Product Requirement</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3 text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-steel-100">
              {loading ? (
                <tr>
                  <td colSpan={6} className="px-4 py-8 text-center text-steel-500">
                    Loading enquiries...
                  </td>
                </tr>
              ) : enquiries.length === 0 ? (
                <tr>
                  <td colSpan={6} className="px-4 py-8 text-center text-steel-500">
                    No customer enquiries found.
                  </td>
                </tr>
              ) : (
                enquiries.map((enq) => (
                  <tr key={enq.id} className="hover:bg-steel-50/70">
                    <td className="whitespace-nowrap px-4 py-3 text-steel-600">
                      {formatDateTimeIST(enq.created_at)}
                    </td>
                    <td className="px-4 py-3">
                      <div className="font-bold text-navy-900">{enq.customer_name}</div>
                      {enq.company_name && <div className="text-steel-600">{enq.company_name}</div>}
                    </td>
                    <td className="px-4 py-3">
                      <div className="font-medium text-navy-900">{enq.mobile}</div>
                      {enq.email && <div className="text-steel-500">{enq.email}</div>}
                    </td>
                    <td className="px-4 py-3 text-steel-700">
                      <div className="font-semibold text-navy-900">{enq.product_type}</div>
                      <div className="text-[11px] text-steel-600">
                        {[
                          enq.width_mm || enq.height_mm
                            ? `${enq.width_mm ?? '—'} × ${enq.height_mm ?? '—'} mm`
                            : null,
                          enq.thickness_mm ? `${formatThickness(enq.thickness_mm)} mm` : null,
                          enq.required_weight_kg ? `${formatWeight(enq.required_weight_kg)} kg` : null,
                        ]
                          .filter(Boolean)
                          .join(' · ') || 'See message details'}
                      </div>
                    </td>
                    <td className="whitespace-nowrap px-4 py-3">
                      <span
                        className={`inline-flex rounded-full px-2.5 py-0.5 text-[11px] font-semibold uppercase ring-1 ring-inset ${STATUS_STYLE[enq.status]}`}
                      >
                        {enq.status.replace('_', ' ')}
                      </span>
                    </td>
                    <td className="whitespace-nowrap px-4 py-3 text-right">
                      <button
                        type="button"
                        onClick={() => openDetail(enq)}
                        className="inline-flex items-center gap-1 rounded-md bg-navy-900 px-2.5 py-1.5 text-xs font-semibold text-white hover:bg-navy-800"
                      >
                        <Eye className="h-3.5 w-3.5" />
                        <span>View</span>
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Enquiry Detail Modal */}
      {selected && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-navy-950/70 p-4">
          <div className="max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-xl border border-steel-200 bg-white shadow-2xl">
            <div className="flex items-center justify-between border-b border-steel-200 bg-navy-900 px-6 py-4 text-white">
              <div>
                <span className="text-xs uppercase tracking-wider text-accent-400">
                  Source: {selected.source.replace('_', ' ')}
                </span>
                <h3 className="font-display text-xl font-bold uppercase">Customer Enquiry Details</h3>
              </div>
              <button
                type="button"
                onClick={() => setSelected(null)}
                className="rounded p-1.5 text-steel-300 hover:bg-navy-800"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="space-y-5 p-6 text-xs">
              <div className="grid gap-4 rounded-xl border border-steel-200 bg-steel-50 p-4 sm:grid-cols-2">
                <div className="space-y-1">
                  <div className="text-[11px] font-bold uppercase text-steel-500">Contact Details</div>
                  <div className="text-sm font-bold text-navy-900">{selected.customer_name}</div>
                  {selected.company_name && <div>Company: {selected.company_name}</div>}
                  <div>Mobile: {selected.mobile}</div>
                  {selected.email && <div>Email: {selected.email}</div>}
                  <div className="text-steel-500">Submitted: {formatDateTimeIST(selected.created_at)} IST</div>
                  <div className="flex gap-2 pt-2">
                    <a href={telLink(selected.mobile)} className="btn-outline px-2.5 py-1 text-xs">
                      <Phone className="h-3.5 w-3.5" />
                      Call
                    </a>
                    <a
                      href={whatsappLink(
                        selected.mobile,
                        `Hello ${selected.customer_name}, thank you for your enquiry with Primeline Trays regarding ${selected.product_type}.`,
                      )}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 rounded-md bg-emerald-600 px-2.5 py-1 text-xs font-semibold text-white hover:bg-emerald-700"
                    >
                      <MessageCircle className="h-3.5 w-3.5" />
                      WhatsApp
                    </a>
                  </div>
                </div>

                <div className="space-y-1">
                  <div className="text-[11px] font-bold uppercase text-steel-500">Product Requirements</div>
                  <div>
                    Product Type: <strong>{selected.product_type}</strong>
                  </div>
                  <div>
                    Width: <strong>{selected.width_mm ? `${selected.width_mm} mm` : '—'}</strong>
                  </div>
                  <div>
                    Height: <strong>{selected.height_mm ? `${selected.height_mm} mm` : '—'}</strong>
                  </div>
                  <div>
                    Thickness:{' '}
                    <strong>{selected.thickness_mm ? `${formatThickness(selected.thickness_mm)} mm` : '—'}</strong>
                  </div>
                  <div>
                    Required Weight:{' '}
                    <strong>
                      {selected.required_weight_kg ? `${formatWeight(selected.required_weight_kg)} kg` : '—'}
                    </strong>
                  </div>
                </div>
              </div>

              {selected.message && (
                <div className="rounded-lg border border-steel-200 bg-white p-4">
                  <div className="mb-1 text-[11px] font-bold uppercase text-steel-500">Customer Message</div>
                  <pre className="whitespace-pre-wrap font-sans text-xs leading-relaxed text-navy-900">
                    {selected.message}
                  </pre>
                </div>
              )}

              <form onSubmit={handleSave} className="space-y-3 border-t border-steel-200 pt-4">
                <div className="grid gap-4 sm:grid-cols-3">
                  <div>
                    <label className="mb-1 block font-semibold uppercase text-steel-700">Enquiry Status</label>
                    <select
                      value={editStatus}
                      onChange={(e) => setEditStatus(e.target.value as EnquiryStatus)}
                      className="input-field py-2"
                    >
                      {ENQUIRY_STATUSES.map((st) => (
                        <option key={st} value={st}>
                          {st.replace('_', ' ').toUpperCase()}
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
                      placeholder="Follow-up notes, quoted amount..."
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
                    <span>{saving ? 'Saving...' : 'Update Enquiry'}</span>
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
