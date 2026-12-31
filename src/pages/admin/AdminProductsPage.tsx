import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Edit3,
  Layers,
  Plus,
  RefreshCw,
  Search,
  Trash2,
  X,
} from 'lucide-react';
import type { Availability, Product } from '../../types';
import { useAppData } from '../../context/AppDataContext';
import {
  bulkCreateProducts,
  createProduct,
  deleteProduct,
  fetchAllProducts,
  updateProduct,
  type ProductInput,
} from '../../lib/api';
import { uniqueSorted } from '../../lib/catalogue';
import { AVAILABILITY_LABELS, formatDimensions, formatThickness } from '../../lib/format';
import { errorMessage } from '../../lib/supabase';

const AVAILABILITIES: Availability[] = ['in_stock', 'limited_stock', 'made_to_order', 'out_of_stock'];

export function AdminProductsPage() {
  const { refreshPublicData } = useAppData();
  const [products, setProducts] = useState<Product[]>([]);
  const [loading, setLoading] = useState(true);
  const [err, setErr] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  // Filters
  const [search, setSearch] = useState('');
  const [heightFilter, setHeightFilter] = useState<number | 'all'>('all');
  const [thicknessFilter, setThicknessFilter] = useState<number | 'all'>('all');
  const [statusFilter, setStatusFilter] = useState<'all' | 'active' | 'inactive'>('all');

  // Single Product Add / Edit Modal
  const [modalOpen, setModalOpen] = useState(false);
  const [editingProduct, setEditingProduct] = useState<Product | null>(null);
  const [formCategory, setFormCategory] = useState('Perforated Cable Tray');
  const [formMaterial, setFormMaterial] = useState('');
  const [formName, setFormName] = useState('');
  const [formHeight, setFormHeight] = useState('50');
  const [formWidth, setFormWidth] = useState('100');
  const [formThickness, setFormThickness] = useState('1.8');
  const [formAvailability, setFormAvailability] = useState<Availability>('made_to_order');
  const [formActive, setFormActive] = useState(true);
  const [saving, setSaving] = useState(false);

  // Bulk Add Height Category Modal
  const [bulkOpen, setBulkOpen] = useState(false);
  const [bulkHeight, setBulkHeight] = useState('125');
  const [bulkWidths, setBulkWidths] = useState('100, 150, 200, 300, 450, 600, 750, 900, 1000');
  const [bulkT18, setBulkT18] = useState(true);
  const [bulkT20, setBulkT20] = useState(true);
  const [bulkCustomT, setBulkCustomT] = useState('');
  const [bulkAvailability, setBulkAvailability] = useState<Availability>('made_to_order');

  const load = useCallback(async () => {
    setLoading(true);
    setErr(null);
    try {
      const all = await fetchAllProducts();
      setProducts(all);
    } catch (e) {
      setErr(errorMessage(e, 'Failed to fetch products.'));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const heights = useMemo(() => uniqueSorted(products.map((p) => p.height_mm)), [products]);
  const thicknesses = useMemo(() => uniqueSorted(products.map((p) => Number(p.thickness_mm))), [products]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return products.filter((p) => {
      if (heightFilter !== 'all' && p.height_mm !== heightFilter) return false;
      if (thicknessFilter !== 'all' && Number(p.thickness_mm) !== thicknessFilter) return false;
      if (statusFilter === 'active' && !p.is_active) return false;
      if (statusFilter === 'inactive' && p.is_active) return false;
      if (q) {
        const dim = `${p.width_mm}x${p.height_mm}`;
        const dimSpaced = `${p.width_mm} × ${p.height_mm}`;
        const match =
          p.product_code.toLowerCase().includes(q) ||
          p.name.toLowerCase().includes(q) ||
          String(p.width_mm).includes(q) ||
          dim.includes(q.replace(/\s+/g, '')) ||
          dimSpaced.includes(q);
        if (!match) return false;
      }
      return true;
    });
  }, [products, search, heightFilter, thicknessFilter, statusFilter]);

  function openAddModal() {
    setEditingProduct(null);
    setFormCategory('Perforated Cable Tray');
    setFormMaterial('');
    setFormName('');
    setFormHeight(String(heights[0] ?? 50));
    setFormWidth('100');
    setFormThickness('1.8');
    setFormAvailability('made_to_order');
    setFormActive(true);
    setModalOpen(true);
  }

  function openEditModal(p: Product) {
    setEditingProduct(p);
    setFormCategory(p.category);
    setFormMaterial(p.material ?? '');
    setFormName(p.name);
    setFormHeight(String(p.height_mm));
    setFormWidth(String(p.width_mm));
    setFormThickness(formatThickness(p.thickness_mm));
    setFormAvailability(p.availability);
    setFormActive(p.is_active);
    setModalOpen(true);
  }

  async function handleSaveProduct(e: React.FormEvent) {
    e.preventDefault();
    setErr(null);
    setNotice(null);

    const h = Math.round(Number(formHeight));
    const w = Math.round(Number(formWidth));
    const t = Number(formThickness);

    if (!Number.isFinite(h) || h < 10 || h > 1000) {
      setErr('Height must be between 10 and 1000 mm.');
      return;
    }
    if (!Number.isFinite(w) || w < 10 || w > 3000) {
      setErr('Width must be between 10 and 3000 mm.');
      return;
    }
    if (!Number.isFinite(t) || t <= 0 || t > 10) {
      setErr('Thickness must be between 0.1 and 10 mm.');
      return;
    }

    setSaving(true);
    try {
      const payload: ProductInput = {
        category: formCategory.trim() || 'Perforated Cable Tray',
        material: formMaterial.trim() || null,
        name: formName.trim() || undefined,
        width_mm: w,
        height_mm: h,
        thickness_mm: t,
        availability: formAvailability,
        is_active: formActive,
      };
      if (editingProduct) {
        await updateProduct(editingProduct.id, payload);
        setNotice(`Updated configuration ${w} × ${h} mm (${t} mm).`);
      } else {
        await createProduct(payload);
        setNotice(`Added configuration ${w} × ${h} mm (${t} mm).`);
      }
      setModalOpen(false);
      await Promise.all([load(), refreshPublicData()]);
    } catch (error) {
      setErr(errorMessage(error, 'Failed to save product.'));
    } finally {
      setSaving(false);
    }
  }

  async function handleBulkCreate(e: React.FormEvent) {
    e.preventDefault();
    setErr(null);
    setNotice(null);

    const h = Math.round(Number(bulkHeight));
    if (!Number.isFinite(h) || h < 10 || h > 1000) {
      setErr('Height category must be between 10 and 1000 mm.');
      return;
    }

    const parsedWidths = uniqueSorted(
      bulkWidths
        .split(/[\s,]+/)
        .map((s) => Math.round(Number(s)))
        .filter((n) => Number.isFinite(n) && n >= 10 && n <= 3000),
    );
    if (parsedWidths.length === 0) {
      setErr('Enter at least one valid width between 10 and 3000 mm.');
      return;
    }

    const chosenThicknesses: number[] = [];
    if (bulkT18) chosenThicknesses.push(1.8);
    if (bulkT20) chosenThicknesses.push(2.0);
    if (bulkCustomT.trim()) {
      const ct = Number(bulkCustomT);
      if (!Number.isFinite(ct) || ct <= 0 || ct > 10) {
        setErr('Custom thickness must be between 0.1 and 10 mm.');
        return;
      }
      if (!chosenThicknesses.includes(ct)) chosenThicknesses.push(ct);
    }
    if (chosenThicknesses.length === 0) {
      setErr('Select at least one thickness.');
      return;
    }

    setSaving(true);
    try {
      const rows: ProductInput[] = [];
      for (const t of chosenThicknesses) {
        for (const w of parsedWidths) {
          rows.push({
            category: 'Perforated Cable Tray',
            width_mm: w,
            height_mm: h,
            thickness_mm: t,
            availability: bulkAvailability,
            is_active: true,
          });
        }
      }
      const inserted = await bulkCreateProducts(rows);
      setNotice(`Added ${inserted} new configuration(s) under ${h} mm height category.`);
      setBulkOpen(false);
      await Promise.all([load(), refreshPublicData()]);
    } catch (error) {
      setErr(errorMessage(error, 'Bulk creation failed.'));
    } finally {
      setSaving(false);
    }
  }

  async function handleQuickAvailability(p: Product, availability: Availability) {
    setErr(null);
    try {
      await updateProduct(p.id, { availability });
      setProducts((prev) => prev.map((x) => (x.id === p.id ? { ...x, availability } : x)));
      await refreshPublicData();
    } catch (error) {
      setErr(errorMessage(error, 'Could not update availability.'));
    }
  }

  async function handleToggleActive(p: Product) {
    setErr(null);
    try {
      await updateProduct(p.id, { is_active: !p.is_active });
      setProducts((prev) => prev.map((x) => (x.id === p.id ? { ...x, is_active: !p.is_active } : x)));
      await refreshPublicData();
    } catch (error) {
      setErr(errorMessage(error, 'Could not toggle product active status.'));
    }
  }

  async function handleDelete(p: Product) {
    if (!window.confirm(`Permanently delete ${formatDimensions(p)} (${formatThickness(p.thickness_mm)} mm)?`)) {
      return;
    }
    setErr(null);
    try {
      await deleteProduct(p.id);
      setNotice(`Deleted ${formatDimensions(p)} (${formatThickness(p.thickness_mm)} mm).`);
      await Promise.all([load(), refreshPublicData()]);
    } catch (error) {
      setErr(errorMessage(error, 'Could not delete product.'));
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="font-display text-2xl font-bold uppercase text-navy-900">Product Management</h2>
          <p className="text-sm text-steel-600">
            Manage perforated cable tray dimensions, thicknesses, availability, and height categories ({products.length}{' '}
            total configurations).
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          <button type="button" onClick={() => setBulkOpen(true)} className="btn-navy py-2 text-xs">
            <Layers className="h-4 w-4 text-accent-400" />
            <span>Add Height Category / Bulk Widths</span>
          </button>
          <button type="button" onClick={openAddModal} className="btn-primary py-2 text-xs">
            <Plus className="h-4 w-4" />
            <span>Add Product</span>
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
      <div className="grid gap-3 rounded-xl border border-steel-200 bg-white p-4 shadow-xs sm:grid-cols-2 lg:grid-cols-5">
        <div className="relative lg:col-span-2">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-steel-400" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search width, dimension (e.g. 300), or code..."
            className="input-field py-2 pl-9"
          />
        </div>

        <select
          value={heightFilter}
          onChange={(e) => setHeightFilter(e.target.value === 'all' ? 'all' : Number(e.target.value))}
          className="input-field py-2"
          aria-label="Filter by height"
        >
          <option value="all">All Heights ({heights.length} categories)</option>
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

        <div className="flex gap-2">
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value as 'all' | 'active' | 'inactive')}
            className="input-field py-2"
            aria-label="Filter by status"
          >
            <option value="all">Active &amp; Inactive</option>
            <option value="active">Active Only</option>
            <option value="inactive">Inactive Only</option>
          </select>
          <button
            type="button"
            onClick={load}
            className="rounded-md border border-steel-300 bg-white px-2.5 text-steel-700 hover:bg-steel-50"
            title="Refresh list"
          >
            <RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} />
          </button>
        </div>
      </div>

      {/* Table */}
      <div className="overflow-hidden rounded-xl border border-steel-200 bg-white shadow-card">
        <div className="overflow-x-auto">
          <table className="min-w-full divide-y divide-steel-200 text-left text-xs">
            <thead className="bg-navy-900 font-semibold uppercase tracking-wider text-white">
              <tr>
                <th className="px-4 py-3">Code</th>
                <th className="px-4 py-3">Dimensions (W × H)</th>
                <th className="px-4 py-3">Thickness</th>
                <th className="px-4 py-3">Availability</th>
                <th className="px-4 py-3">Catalogue Status</th>
                <th className="px-4 py-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-steel-100">
              {loading ? (
                <tr>
                  <td colSpan={6} className="px-4 py-8 text-center text-steel-500">
                    Loading products...
                  </td>
                </tr>
              ) : filtered.length === 0 ? (
                <tr>
                  <td colSpan={6} className="px-4 py-8 text-center text-steel-500">
                    No products match the current search/filters.
                  </td>
                </tr>
              ) : (
                filtered.map((p) => (
                  <tr key={p.id} className={!p.is_active ? 'bg-steel-50/80 opacity-70' : 'hover:bg-steel-50/50'}>
                    <td className="whitespace-nowrap px-4 py-3 font-mono text-[11px] text-steel-600">
                      {p.product_code}
                    </td>
                    <td className="whitespace-nowrap px-4 py-3 font-bold text-navy-900">
                      {formatDimensions(p)}
                    </td>
                    <td className="whitespace-nowrap px-4 py-3 font-semibold text-navy-900">
                      {formatThickness(p.thickness_mm)} mm
                    </td>
                    <td className="whitespace-nowrap px-4 py-2.5">
                      <select
                        value={p.availability}
                        onChange={(e) => handleQuickAvailability(p, e.target.value as Availability)}
                        aria-label={`Availability for ${p.product_code}`}
                        className="rounded border border-steel-300 bg-white px-2 py-1 text-xs font-medium text-navy-900 focus:border-navy-700 focus:outline-none"
                      >
                        {AVAILABILITIES.map((av) => (
                          <option key={av} value={av}>
                            {AVAILABILITY_LABELS[av]}
                          </option>
                        ))}
                      </select>
                    </td>
                    <td className="whitespace-nowrap px-4 py-2.5">
                      <button
                        type="button"
                        onClick={() => handleToggleActive(p)}
                        className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${
                          p.is_active
                            ? 'bg-emerald-50 text-emerald-700 ring-1 ring-emerald-600/20'
                            : 'bg-steel-200 text-steel-700'
                        }`}
                      >
                        {p.is_active ? 'Active' : 'Deactivated'}
                      </button>
                    </td>
                    <td className="whitespace-nowrap px-4 py-2.5 text-right">
                      <div className="inline-flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => openEditModal(p)}
                          className="rounded p-1.5 text-steel-600 hover:bg-navy-50 hover:text-navy-900"
                          title="Edit configuration"
                        >
                          <Edit3 className="h-4 w-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDelete(p)}
                          className="rounded p-1.5 text-steel-500 hover:bg-red-50 hover:text-red-600"
                          title="Delete configuration"
                        >
                          <Trash2 className="h-4 w-4" />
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

      {/* Single Add / Edit Modal */}
      {modalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-navy-950/70 p-4">
          <div className="w-full max-w-lg rounded-xl border border-steel-200 bg-white shadow-2xl">
            <div className="flex items-center justify-between border-b border-steel-200 bg-navy-900 px-5 py-3.5 text-white">
              <h3 className="font-display text-lg font-bold uppercase">
                {editingProduct ? 'Edit Product Configuration' : 'Add Product Configuration'}
              </h3>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="rounded p-1 text-steel-300 hover:bg-navy-800"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={handleSaveProduct} className="space-y-4 p-5 text-xs">
              <div className="grid grid-cols-3 gap-3">
                <div>
                  <label className="mb-1 block font-semibold uppercase text-steel-700">Width (mm)</label>
                  <input
                    type="number"
                    min="10"
                    max="3000"
                    required
                    value={formWidth}
                    onChange={(e) => setFormWidth(e.target.value)}
                    className="input-field py-2"
                  />
                </div>
                <div>
                  <label className="mb-1 block font-semibold uppercase text-steel-700">Height (mm)</label>
                  <input
                    type="number"
                    min="10"
                    max="1000"
                    required
                    value={formHeight}
                    onChange={(e) => setFormHeight(e.target.value)}
                    className="input-field py-2"
                  />
                </div>
                <div>
                  <label className="mb-1 block font-semibold uppercase text-steel-700">Thickness (mm)</label>
                  <input
                    type="number"
                    step="0.1"
                    min="0.1"
                    max="10"
                    required
                    value={formThickness}
                    onChange={(e) => setFormThickness(e.target.value)}
                    className="input-field py-2"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="mb-1 block font-semibold uppercase text-steel-700">Availability</label>
                  <select
                    value={formAvailability}
                    onChange={(e) => setFormAvailability(e.target.value as Availability)}
                    className="input-field py-2"
                  >
                    {AVAILABILITIES.map((av) => (
                      <option key={av} value={av}>
                        {AVAILABILITY_LABELS[av]}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="mb-1 block font-semibold uppercase text-steel-700">Category</label>
                  <input
                    type="text"
                    value={formCategory}
                    onChange={(e) => setFormCategory(e.target.value)}
                    className="input-field py-2"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="mb-1 block font-semibold uppercase text-steel-700">Material (Optional)</label>
                  <input
                    type="text"
                    value={formMaterial}
                    onChange={(e) => setFormMaterial(e.target.value)}
                    placeholder="e.g. MS, GI"
                    className="input-field py-2"
                  />
                </div>
                <div>
                  <label className="mb-1 block font-semibold uppercase text-steel-700">
                    Product Display Name (Blank = Auto)
                  </label>
                  <input
                    type="text"
                    value={formName}
                    onChange={(e) => setFormName(e.target.value)}
                    placeholder="Auto: Perforated Cable Tray <W> × <H> mm"
                    className="input-field py-2"
                  />
                </div>
              </div>

              <label className="flex items-center gap-2 pt-1 text-xs font-semibold text-navy-900">
                <input
                  type="checkbox"
                  checked={formActive}
                  onChange={(e) => setFormActive(e.target.checked)}
                  className="h-4 w-4 rounded border-steel-300"
                />
                <span>Active (visible in public catalogue and price calculator)</span>
              </label>

              <div className="flex justify-end gap-2 border-t border-steel-200 pt-4">
                <button type="button" onClick={() => setModalOpen(false)} className="btn-outline py-2 text-xs">
                  Cancel
                </button>
                <button type="submit" disabled={saving} className="btn-primary py-2 text-xs">
                  {saving ? 'Saving...' : editingProduct ? 'Update Product' : 'Create Product'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Bulk Height Category Modal */}
      {bulkOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-navy-950/70 p-4">
          <div className="w-full max-w-lg rounded-xl border border-steel-200 bg-white shadow-2xl">
            <div className="flex items-center justify-between border-b border-steel-200 bg-navy-900 px-5 py-3.5 text-white">
              <h3 className="font-display text-lg font-bold uppercase">Add Height Category / Bulk Widths</h3>
              <button
                type="button"
                onClick={() => setBulkOpen(false)}
                className="rounded p-1 text-steel-300 hover:bg-navy-800"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={handleBulkCreate} className="space-y-4 p-5 text-xs">
              <p className="text-steel-600">
                Create an entire new height category (or add widths to an existing height) across multiple thicknesses.
                The public catalogue automatically adds a new height category card without code changes.
              </p>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="mb-1 block font-semibold uppercase text-steel-700">Height Category (mm)</label>
                  <input
                    type="number"
                    min="10"
                    max="1000"
                    required
                    value={bulkHeight}
                    onChange={(e) => setBulkHeight(e.target.value)}
                    placeholder="e.g. 125 or 150"
                    className="input-field py-2"
                  />
                </div>
                <div>
                  <label className="mb-1 block font-semibold uppercase text-steel-700">Default Availability</label>
                  <select
                    value={bulkAvailability}
                    onChange={(e) => setBulkAvailability(e.target.value as Availability)}
                    className="input-field py-2"
                  >
                    {AVAILABILITIES.map((av) => (
                      <option key={av} value={av}>
                        {AVAILABILITY_LABELS[av]}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <label className="mb-1 block font-semibold uppercase text-steel-700">
                  Widths in mm (Comma-separated)
                </label>
                <textarea
                  rows={2}
                  required
                  value={bulkWidths}
                  onChange={(e) => setBulkWidths(e.target.value)}
                  className="input-field py-2"
                />
              </div>

              <div>
                <span className="mb-1.5 block font-semibold uppercase text-steel-700">Thicknesses to Generate</span>
                <div className="flex flex-wrap items-center gap-4">
                  <label className="inline-flex items-center gap-2 font-semibold text-navy-900">
                    <input
                      type="checkbox"
                      checked={bulkT18}
                      onChange={(e) => setBulkT18(e.target.checked)}
                      className="h-4 w-4 rounded border-steel-300"
                    />
                    <span>1.8 mm</span>
                  </label>
                  <label className="inline-flex items-center gap-2 font-semibold text-navy-900">
                    <input
                      type="checkbox"
                      checked={bulkT20}
                      onChange={(e) => setBulkT20(e.target.checked)}
                      className="h-4 w-4 rounded border-steel-300"
                    />
                    <span>2.0 mm</span>
                  </label>
                  <input
                    type="number"
                    step="0.1"
                    min="0.1"
                    max="10"
                    value={bulkCustomT}
                    onChange={(e) => setBulkCustomT(e.target.value)}
                    placeholder="Other mm (optional)"
                    className="input-field w-40 py-1.5"
                  />
                </div>
              </div>

              <div className="flex justify-end gap-2 border-t border-steel-200 pt-4">
                <button type="button" onClick={() => setBulkOpen(false)} className="btn-outline py-2 text-xs">
                  Cancel
                </button>
                <button type="submit" disabled={saving} className="btn-primary py-2 text-xs">
                  {saving ? 'Generating...' : 'Create Configurations'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
