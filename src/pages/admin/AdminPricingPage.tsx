import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Edit3,
  History,
  IndianRupee,
  RefreshCw,
  Save,
  Search,
  X,
} from 'lucide-react';
import type { Product, ProductPriceHistoryEntry } from '../../types';
import { useAppData } from '../../context/AppDataContext';
import { fetchAllProducts, fetchProductCategories, fetchProductPriceHistory, setProductPrice } from '../../lib/api';
import { uniqueSorted } from '../../lib/catalogue';
import { formatDateTimeIST, formatINR, formatThickness } from '../../lib/format';
import { errorMessage } from '../../lib/supabase';

export function AdminPricingPage() {
  const { refreshPublicData } = useAppData();
  const [products, setProducts] = useState<Product[]>([]);
  const [categoryNamesDb, setCategoryNamesDb] = useState<string[]>([]);
  const [loading, setLoading] = useState(true);
  const [err, setErr] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  // Search & filters
  const [search, setSearch] = useState('');
  const [categoryFilter, setCategoryFilter] = useState<string>('all');
  const [heightFilter, setHeightFilter] = useState<number | 'all'>('all');
  const [thicknessFilter, setThicknessFilter] = useState<number | 'all'>('all');
  const [materialFilter, setMaterialFilter] = useState<string>('all');
  const [priceStatusFilter, setPriceStatusFilter] = useState<'all' | 'priced' | 'unpriced'>('all');

  // Edit Price Modal
  const [editing, setEditing] = useState<Product | null>(null);
  const [newPriceInput, setNewPriceInput] = useState('');
  const [saving, setSaving] = useState(false);

  // Price History Modal
  const [historyProduct, setHistoryProduct] = useState<Product | null>(null);
  const [historyRows, setHistoryRows] = useState<ProductPriceHistoryEntry[]>([]);
  const [historyLoading, setHistoryLoading] = useState(false);

  const loadProducts = useCallback(async () => {
    setLoading(true);
    setErr(null);
    try {
      const [all, cats] = await Promise.all([fetchAllProducts(), fetchProductCategories().catch(() => [])]);
      setProducts(all);
      setCategoryNamesDb(cats.map((c) => c.name));
    } catch (e) {
      setErr(errorMessage(e, 'Unable to load products and prices.'));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadProducts();
  }, [loadProducts]);

  const heights = useMemo(() => uniqueSorted(products.map((p) => p.height_mm)), [products]);
  // Every product type / category: all defined categories plus any used by products (e.g. Cable Raceway, Perforated Cable Tray)
  const categoryOptions = useMemo(() => {
    const names = [...new Set([...categoryNamesDb, ...products.map((p) => p.category)])].sort();
    return names.map((name) => ({ name, count: products.filter((p) => p.category === name).length }));
  }, [categoryNamesDb, products]);
  const thicknesses = useMemo(() => uniqueSorted(products.map((p) => Number(p.thickness_mm))), [products]);
  const materials = useMemo(
    () => [...new Set(products.map((p) => p.material).filter((m): m is string => Boolean(m)))].sort(),
    [products],
  );

  const pricedCount = useMemo(() => products.filter((p) => p.price_per_kg !== null).length, [products]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return products.filter((p) => {
      if (categoryFilter !== 'all' && p.category !== categoryFilter) return false;
      if (heightFilter !== 'all' && p.height_mm !== heightFilter) return false;
      if (thicknessFilter !== 'all' && Number(p.thickness_mm) !== thicknessFilter) return false;
      if (materialFilter !== 'all' && (p.material ?? '') !== materialFilter) return false;
      if (priceStatusFilter === 'priced' && p.price_per_kg === null) return false;
      if (priceStatusFilter === 'unpriced' && p.price_per_kg !== null) return false;
      if (q) {
        const dim = `${p.width_mm}x${p.height_mm}`;
        const hit =
          p.name.toLowerCase().includes(q) ||
          p.sku.toLowerCase().includes(q) ||
          p.category.toLowerCase().includes(q) ||
          p.product_code.toLowerCase().includes(q) ||
          (p.material ?? '').toLowerCase().includes(q) ||
          String(p.width_mm).includes(q) ||
          dim.includes(q.replace(/\s+/g, ''));
        if (!hit) return false;
      }
      return true;
    });
  }, [products, search, categoryFilter, heightFilter, thicknessFilter, materialFilter, priceStatusFilter]);

  function openEditPrice(p: Product) {
    setErr(null);
    setEditing(p);
    setNewPriceInput(p.price_per_kg !== null ? String(p.price_per_kg) : '');
  }

  async function handleSavePrice(e: React.FormEvent) {
    e.preventDefault();
    if (!editing) return;
    setErr(null);
    setNotice(null);

    const parsed = Number(newPriceInput);
    if (!Number.isFinite(parsed) || parsed <= 0 || parsed >= 100000) {
      setErr('Enter a valid price per kg greater than ₹0 and under ₹1,00,000.');
      return;
    }

    setSaving(true);
    try {
      await setProductPrice(editing.id, parsed);
      setNotice(
        `Updated price for ${editing.name} [${editing.sku}] (${editing.width_mm} × ${editing.height_mm} mm, ${formatThickness(editing.thickness_mm)} mm) to ${formatINR(parsed)}/kg.`,
      );
      setEditing(null);
      await Promise.all([loadProducts(), refreshPublicData()]);
    } catch (error) {
      setErr(errorMessage(error, 'Failed to update product price.'));
    } finally {
      setSaving(false);
    }
  }

  async function openHistory(p: Product) {
    setHistoryProduct(p);
    setHistoryRows([]);
    setHistoryLoading(true);
    try {
      const rows = await fetchProductPriceHistory(p.id, 100);
      setHistoryRows(rows);
    } catch (error) {
      setErr(errorMessage(error, 'Unable to load product price history.'));
    } finally {
      setHistoryLoading(false);
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="font-display text-2xl font-bold uppercase text-navy-900">Product Price Management</h2>
          <p className="text-sm text-steel-600">
            Manually set and update each product&apos;s independent price per kg. Updating one product never changes any
            other product&apos;s price.
          </p>
        </div>

        <div className="flex items-center gap-3">
          <div className="rounded-lg border border-steel-200 bg-white px-3.5 py-2 text-xs shadow-xs">
            <span className="font-semibold text-steel-500">Priced Products: </span>
            <span className="font-bold text-navy-900">
              {pricedCount} / {products.length}
            </span>
          </div>
          <button type="button" onClick={loadProducts} disabled={loading} className="btn-outline py-2 text-xs">
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
            <span>Refresh</span>
          </button>
        </div>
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

      {/* Search & Filters */}
      <div className="grid gap-3 rounded-xl border border-steel-200 bg-white p-4 shadow-xs sm:grid-cols-2 lg:grid-cols-7">
        <div className="relative lg:col-span-2">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-steel-400" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search product name, SKU, type, width, or material..."
            className="input-field py-2 pl-9"
          />
        </div>

        <select
          value={categoryFilter}
          onChange={(e) => setCategoryFilter(e.target.value)}
          className="input-field py-2"
          aria-label="Filter by product type"
        >
          <option value="all">All Product Types ({products.length})</option>
          {categoryOptions.map((c) => (
            <option key={c.name} value={c.name}>
              {c.name} ({c.count})
            </option>
          ))}
        </select>

        <select
          value={heightFilter}
          onChange={(e) => setHeightFilter(e.target.value === 'all' ? 'all' : Number(e.target.value))}
          className="input-field py-2"
          aria-label="Filter by height"
        >
          <option value="all">All Heights</option>
          {heights.map((h) => (
            <option key={h} value={h}>
              Height: {h} mm
            </option>
          ))}
        </select>

        <select
          value={thicknessFilter}
          onChange={(e) => setThicknessFilter(e.target.value === 'all' ? 'all' : Number(e.target.value))}
          className="input-field py-2"
          aria-label="Filter by thickness"
        >
          <option value="all">All Thicknesses</option>
          {thicknesses.map((t) => (
            <option key={t} value={t}>
              Thickness: {formatThickness(t)} mm
            </option>
          ))}
        </select>

        <select
          value={materialFilter}
          onChange={(e) => setMaterialFilter(e.target.value)}
          className="input-field py-2"
          aria-label="Filter by material"
        >
          <option value="all">All Materials</option>
          {materials.map((m) => (
            <option key={m} value={m}>
              Material: {m}
            </option>
          ))}
        </select>

        <select
          value={priceStatusFilter}
          onChange={(e) => setPriceStatusFilter(e.target.value as 'all' | 'priced' | 'unpriced')}
          className="input-field py-2"
          aria-label="Filter by pricing status"
        >
          <option value="all">All Prices</option>
          <option value="priced">Priced Only</option>
          <option value="unpriced">Not Set Only</option>
        </select>
      </div>

      {/* Product-Wise Price Table */}
      <div className="overflow-hidden rounded-xl border border-steel-200 bg-white shadow-card">
        <div className="overflow-x-auto">
          <table className="min-w-full divide-y divide-steel-200 text-left text-xs">
            <thead className="bg-navy-900 font-semibold uppercase tracking-wider text-white">
              <tr>
                <th className="px-4 py-3">Product Name</th>
                <th className="px-4 py-3">SKU</th>
                <th className="px-4 py-3">Material</th>
                <th className="px-4 py-3">Height</th>
                <th className="px-4 py-3">Width</th>
                <th className="px-4 py-3">Thickness</th>
                <th className="px-4 py-3">Current Price / kg</th>
                <th className="px-4 py-3">Last Updated (IST)</th>
                <th className="px-4 py-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-steel-100">
              {loading ? (
                <tr>
                  <td colSpan={9} className="px-4 py-8 text-center text-steel-500">
                    Loading product prices...
                  </td>
                </tr>
              ) : filtered.length === 0 ? (
                <tr>
                  <td colSpan={9} className="px-4 py-8 text-center text-steel-500">
                    No products match the current search/filters.
                  </td>
                </tr>
              ) : (
                filtered.map((p) => (
                  <tr key={p.id} className={!p.is_active ? 'bg-steel-50/70 opacity-70' : 'hover:bg-steel-50/60'}>
                    <td className="px-4 py-3">
                      <div className="font-bold text-navy-900">{p.name}</div>
                      <div className="text-[11px] text-steel-500">
                        {p.category} · {formatThickness(p.thickness_mm)} mm thick
                      </div>
                    </td>
                    <td className="whitespace-nowrap px-4 py-3 font-mono text-[11px] font-bold text-navy-900">
                      {p.sku}
                    </td>
                    <td className="whitespace-nowrap px-4 py-3 font-medium text-steel-700">
                      {p.material || '—'}
                    </td>
                    <td className="whitespace-nowrap px-4 py-3 font-semibold text-navy-900">{p.height_mm} mm</td>
                    <td className="whitespace-nowrap px-4 py-3 font-semibold text-navy-900">{p.width_mm} mm</td>
                    <td className="whitespace-nowrap px-4 py-3 font-semibold text-navy-900">
                      {formatThickness(p.thickness_mm)} mm
                    </td>
                    <td className="whitespace-nowrap px-4 py-3">
                      {p.price_per_kg !== null ? (
                        <span className="inline-flex items-center rounded-md bg-emerald-50 px-2.5 py-1 font-bold text-emerald-800 ring-1 ring-emerald-600/20">
                          {formatINR(p.price_per_kg)}/kg
                        </span>
                      ) : (
                        <span className="inline-flex items-center rounded-md bg-amber-50 px-2.5 py-1 font-semibold text-amber-800 ring-1 ring-amber-600/20">
                          Not Set
                        </span>
                      )}
                    </td>
                    <td className="whitespace-nowrap px-4 py-3 text-steel-600">
                      {p.price_updated_at ? formatDateTimeIST(p.price_updated_at) : '—'}
                    </td>
                    <td className="whitespace-nowrap px-4 py-2.5 text-right">
                      <div className="inline-flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => openEditPrice(p)}
                          className="inline-flex items-center gap-1 rounded-md bg-accent-500 px-2.5 py-1.5 text-xs font-semibold text-white transition hover:bg-accent-600"
                        >
                          <Edit3 className="h-3.5 w-3.5" />
                          <span>Edit Price</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => openHistory(p)}
                          className="inline-flex items-center gap-1 rounded-md border border-steel-300 bg-white px-2.5 py-1.5 text-xs font-semibold text-navy-900 transition hover:border-navy-700 hover:bg-steel-50"
                        >
                          <History className="h-3.5 w-3.5" />
                          <span>Price History</span>
                        </button>
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Edit Product Price Modal */}
      {editing && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-navy-950/70 p-4">
          <div className="w-full max-w-md rounded-xl border border-steel-200 bg-white shadow-2xl">
            <div className="flex items-center justify-between border-b border-steel-200 bg-navy-900 px-5 py-4 text-white">
              <div className="flex items-center gap-2">
                <IndianRupee className="h-4 w-4 text-accent-400" />
                <h3 className="font-display text-lg font-bold uppercase">Edit Product Price</h3>
              </div>
              <button
                type="button"
                onClick={() => setEditing(null)}
                className="rounded p-1 text-steel-300 hover:bg-navy-800"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={handleSavePrice} className="space-y-4 p-5 text-xs">
              {/* Read-only product details */}
              <div className="space-y-1.5 rounded-lg border border-steel-200 bg-steel-50 p-4">
                <div className="text-[11px] font-semibold uppercase text-steel-500">Product Name</div>
                <div className="text-sm font-bold text-navy-900">{editing.name}</div>
                <div className="font-mono text-[11px] font-semibold text-steel-500">SKU: {editing.sku}</div>
                <div className="grid grid-cols-2 gap-2 pt-2 text-xs text-steel-700">
                  <div>
                    Material: <strong>{editing.material || '—'}</strong>
                  </div>
                  <div>
                    Height: <strong>{editing.height_mm} mm</strong>
                  </div>
                  <div>
                    Width: <strong>{editing.width_mm} mm</strong>
                  </div>
                  <div>
                    Thickness: <strong>{formatThickness(editing.thickness_mm)} mm</strong>
                  </div>
                </div>
              </div>

              <div className="flex items-center justify-between rounded-lg border border-steel-200 bg-white px-4 py-2.5">
                <span className="font-semibold uppercase text-steel-600">Current Price per kg</span>
                <span className="text-sm font-bold text-navy-900">
                  {editing.price_per_kg !== null ? `${formatINR(editing.price_per_kg)}/kg` : 'Not Set'}
                </span>
              </div>

              <div>
                <label htmlFor="new-product-price" className="mb-1.5 block font-semibold uppercase text-steel-700">
                  New Price per kg (INR) <span className="text-red-600">*</span>
                </label>
                <input
                  id="new-product-price"
                  type="number"
                  step="0.01"
                  min="0.01"
                  max="99999.99"
                  required
                  autoFocus
                  value={newPriceInput}
                  onChange={(e) => setNewPriceInput(e.target.value)}
                  placeholder="Enter manual price per kg"
                  className="input-field"
                />
                <p className="mt-1 text-[11px] text-steel-500">
                  Applies only to this exact product. No other product&apos;s price will be affected.
                </p>
              </div>

              <div className="flex justify-end gap-2 border-t border-steel-200 pt-4">
                <button type="button" onClick={() => setEditing(null)} className="btn-outline py-2 text-xs">
                  Cancel
                </button>
                <button type="submit" disabled={saving} className="btn-primary py-2 text-xs">
                  <Save className="h-3.5 w-3.5" />
                  <span>{saving ? 'Saving...' : 'Save'}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Per-Product Price History Modal */}
      {historyProduct && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-navy-950/70 p-4">
          <div className="max-h-[85vh] w-full max-w-2xl overflow-y-auto rounded-xl border border-steel-200 bg-white shadow-2xl">
            <div className="flex items-center justify-between border-b border-steel-200 bg-navy-900 px-5 py-4 text-white">
              <div>
                <span className="font-mono text-[11px] text-accent-400">{historyProduct.sku}</span>
                <div className="text-sm font-semibold normal-case text-white">{historyProduct.name}</div>
                <h3 className="font-display text-lg font-bold uppercase">
                  Price History — {historyProduct.width_mm} × {historyProduct.height_mm} mm (
                  {formatThickness(historyProduct.thickness_mm)} mm)
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setHistoryProduct(null)}
                className="rounded p-1 text-steel-300 hover:bg-navy-800"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="p-5">
              {historyLoading ? (
                <p className="py-8 text-center text-xs text-steel-500">Loading price history...</p>
              ) : historyRows.length === 0 ? (
                <p className="py-8 text-center text-xs text-steel-500">
                  No price changes have been recorded for this product yet.
                </p>
              ) : (
                <div className="overflow-x-auto rounded-lg border border-steel-200">
                  <table className="min-w-full divide-y divide-steel-200 text-left text-xs">
                    <thead className="bg-steel-100 font-semibold uppercase text-navy-900">
                      <tr>
                        <th className="px-3.5 py-2.5">Changed At (IST)</th>
                        <th className="px-3.5 py-2.5">Previous Price</th>
                        <th className="px-3.5 py-2.5">New Price</th>
                        <th className="px-3.5 py-2.5">Changed By</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-steel-100">
                      {historyRows.map((row) => (
                        <tr key={row.id}>
                          <td className="whitespace-nowrap px-3.5 py-2.5 text-steel-700">
                            {formatDateTimeIST(row.changed_at)}
                          </td>
                          <td className="whitespace-nowrap px-3.5 py-2.5 text-steel-600">
                            {row.previous_price !== null ? `${formatINR(row.previous_price)}/kg` : 'Not Set'}
                          </td>
                          <td className="whitespace-nowrap px-3.5 py-2.5 font-bold text-navy-900">
                            {formatINR(row.new_price)}/kg
                          </td>
                          <td className="whitespace-nowrap px-3.5 py-2.5 text-steel-600">
                            {row.changed_by_email || row.changed_by || 'Admin'}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>

            <div className="flex justify-end border-t border-steel-200 bg-steel-50 px-5 py-3">
              <button type="button" onClick={() => setHistoryProduct(null)} className="btn-navy py-2 text-xs">
                Close
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
