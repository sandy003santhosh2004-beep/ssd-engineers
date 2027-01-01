import { useCallback, useEffect, useState } from 'react';
import { AlertCircle, CheckCircle2, History, Package, Save, X } from 'lucide-react';
import type { Product, ProductStockHistoryEntry } from '../../../types';
import { fetchProductStockHistory, updateProductStock } from '../../../lib/api';
import { formatDateTimeIST, formatWeight } from '../../../lib/format';
import { getStockLevel, STOCK_LEVEL_LABELS, STOCK_LEVEL_STYLES } from '../../../lib/productManagement';
import { errorMessage } from '../../../lib/supabase';

interface StockManagerModalProps {
  product: Product;
  onClose: () => void;
  onUpdated: (message: string) => Promise<void>;
}

export function StockManagerModal({ product, onClose, onUpdated }: StockManagerModalProps) {
  const [currentStock, setCurrentStock] = useState(String(product.current_stock));
  const [minStock, setMinStock] = useState(String(product.minimum_stock));
  const [stockUnit, setStockUnit] = useState(product.stock_unit || 'pcs');
  const [reason, setReason] = useState('');

  const [history, setHistory] = useState<ProductStockHistoryEntry[]>([]);
  const [loadingHist, setLoadingHist] = useState(true);
  const [saving, setSaving] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [ok, setOk] = useState<string | null>(null);

  const loadHistory = useCallback(async () => {
    setLoadingHist(true);
    try {
      const rows = await fetchProductStockHistory(product.id, 50);
      setHistory(rows);
    } catch (e) {
      setErr(errorMessage(e, 'Unable to load stock history.'));
    } finally {
      setLoadingHist(false);
    }
  }, [product.id]);

  useEffect(() => {
    void loadHistory();
  }, [loadHistory]);

  const stockLevel = getStockLevel({
    current_stock: Number(currentStock) || 0,
    minimum_stock: Number(minStock) || 0,
  });

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    setErr(null);
    setOk(null);

    const nextStock = Number(currentStock);
    const nextMin = Number(minStock);
    if (!Number.isFinite(nextStock) || nextStock < 0) {
      setErr('Current stock must be 0 or greater.');
      return;
    }
    if (!Number.isFinite(nextMin) || nextMin < 0) {
      setErr('Minimum stock must be 0 or greater.');
      return;
    }

    setSaving(true);
    try {
      await updateProductStock(product.id, nextStock, {
        minimumStock: nextMin,
        stockUnit: stockUnit.trim() || 'pcs',
        reason: reason.trim() || 'Manual stock update',
      });
      setReason('');
      setOk('Stock quantity updated and recorded in stock history.');
      await Promise.all([loadHistory(), onUpdated(`Updated stock for ${product.sku} to ${formatWeight(nextStock)} ${stockUnit}.`)]);
    } catch (error) {
      setErr(errorMessage(error, 'Failed to update stock quantity.'));
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-navy-950/75 p-4">
      <div className="max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-xl border border-steel-200 bg-white shadow-2xl">
        <div className="flex items-center justify-between border-b border-steel-200 bg-navy-900 px-6 py-4 text-white">
          <div className="flex items-center gap-2.5">
            <Package className="h-5 w-5 text-accent-400" />
            <div>
              <span className="font-mono text-[11px] text-accent-400">{product.sku}</span>
              <h3 className="font-display text-xl font-bold uppercase">Stock Quantity Management</h3>
            </div>
          </div>
          <button type="button" onClick={onClose} className="rounded p-1.5 text-steel-300 hover:bg-navy-800">
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="space-y-5 p-6 text-xs">
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-steel-200 bg-steel-50 p-3.5">
            <div>
              <div className="text-sm font-bold text-navy-900">{product.name}</div>
              <div className="text-steel-600">
                Opening Stock: <strong>{formatWeight(product.opening_stock)} {product.stock_unit}</strong>
              </div>
            </div>
            <span
              className={`inline-flex rounded-full px-3 py-1 text-xs font-bold uppercase ring-1 ring-inset ${STOCK_LEVEL_STYLES[stockLevel]}`}
            >
              {STOCK_LEVEL_LABELS[stockLevel]}
            </span>
          </div>

          {ok && (
            <div className="flex items-center gap-2 rounded-lg border border-emerald-300 bg-emerald-50 p-3 text-emerald-900">
              <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600" />
              <span>{ok}</span>
            </div>
          )}

          {err && (
            <div className="flex items-center gap-2 rounded-lg border border-red-300 bg-red-50 p-3 text-red-900">
              <AlertCircle className="h-4 w-4 shrink-0 text-red-600" />
              <span>{err}</span>
            </div>
          )}

          <form onSubmit={handleSave} className="space-y-3 rounded-xl border border-steel-200 bg-white p-4">
            <div className="grid gap-3 sm:grid-cols-3">
              <div>
                <label className="mb-1 block font-semibold uppercase text-steel-700">Current Stock</label>
                <input
                  type="number"
                  step="0.001"
                  min="0"
                  required
                  value={currentStock}
                  onChange={(e) => setCurrentStock(e.target.value)}
                  className="input-field py-2"
                />
              </div>
              <div>
                <label className="mb-1 block font-semibold uppercase text-steel-700">Minimum Stock</label>
                <input
                  type="number"
                  step="0.001"
                  min="0"
                  required
                  value={minStock}
                  onChange={(e) => setMinStock(e.target.value)}
                  className="input-field py-2"
                />
              </div>
              <div>
                <label className="mb-1 block font-semibold uppercase text-steel-700">Stock Unit</label>
                <select value={stockUnit} onChange={(e) => setStockUnit(e.target.value)} className="input-field py-2">
                  <option value="pcs">pcs</option>
                  <option value="kg">kg</option>
                  <option value="rm">rm</option>
                  <option value="lengths">lengths</option>
                </select>
              </div>
            </div>

            <div>
              <label className="mb-1 block font-semibold uppercase text-steel-700">Reason / Note</label>
              <input
                type="text"
                maxLength={300}
                value={reason}
                onChange={(e) => setReason(e.target.value)}
                placeholder="e.g. Production batch completed, customer dispatch..."
                className="input-field py-2"
              />
            </div>

            <div className="flex justify-end">
              <button type="submit" disabled={saving} className="btn-primary py-2 text-xs">
                <Save className="h-3.5 w-3.5" />
                <span>{saving ? 'Updating Stock...' : 'Update Stock'}</span>
              </button>
            </div>
          </form>

          {/* Stock History */}
          <div>
            <div className="mb-2 flex items-center gap-1.5 font-display text-base font-bold uppercase text-navy-900">
              <History className="h-4 w-4 text-accent-600" />
              <span>Stock Change History</span>
            </div>

            {loadingHist ? (
              <p className="py-4 text-center text-steel-500">Loading stock history...</p>
            ) : history.length === 0 ? (
              <p className="rounded-lg border border-steel-200 bg-steel-50 py-6 text-center text-steel-500">
                No stock quantity changes recorded for this product yet.
              </p>
            ) : (
              <div className="overflow-x-auto rounded-lg border border-steel-200">
                <table className="min-w-full divide-y divide-steel-200 text-left text-xs">
                  <thead className="bg-steel-100 font-semibold uppercase text-navy-900">
                    <tr>
                      <th className="px-3 py-2">Changed At (IST)</th>
                      <th className="px-3 py-2">Prev</th>
                      <th className="px-3 py-2">New</th>
                      <th className="px-3 py-2">Delta</th>
                      <th className="px-3 py-2">Reason</th>
                      <th className="px-3 py-2">By</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-steel-100">
                    {history.map((h) => (
                      <tr key={h.id}>
                        <td className="whitespace-nowrap px-3 py-2 text-steel-700">
                          {formatDateTimeIST(h.changed_at)}
                        </td>
                        <td className="whitespace-nowrap px-3 py-2 text-steel-600">
                          {formatWeight(h.previous_stock)}
                        </td>
                        <td className="whitespace-nowrap px-3 py-2 font-bold text-navy-900">
                          {formatWeight(h.new_stock)}
                        </td>
                        <td
                          className={`whitespace-nowrap px-3 py-2 font-bold ${
                            h.change_qty > 0
                              ? 'text-emerald-700'
                              : h.change_qty < 0
                                ? 'text-red-700'
                                : 'text-steel-500'
                          }`}
                        >
                          {h.change_qty > 0 ? `+${formatWeight(h.change_qty)}` : formatWeight(h.change_qty)}
                        </td>
                        <td className="px-3 py-2 text-steel-700">{h.reason || '—'}</td>
                        <td className="whitespace-nowrap px-3 py-2 text-steel-600">
                          {h.changed_by_email || 'Admin'}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
