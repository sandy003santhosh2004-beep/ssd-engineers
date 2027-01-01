import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  ArrowUpDown,
  Boxes,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Copy,
  Download,
  Edit3,
  Eye,
  FileSpreadsheet,
  Grid3X3,
  Image as ImageIcon,
  Package,
  Plus,
  RefreshCw,
  ScanBarcode,
  Search,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import type { Availability, Product, ProductCategory } from '../../types';
import { useAppData } from '../../context/AppDataContext';
import {
  createProduct,
  deleteProduct,
  fetchAllProducts,
  fetchProductCategories,
  setProductPrice,
  updateProduct,
  uploadProductImage,
  type ProductInput,
} from '../../lib/api';
import { uniqueSorted } from '../../lib/catalogue';
import { AVAILABILITY_LABELS, formatDateTimeIST, formatINR, formatThickness, formatWeight } from '../../lib/format';
import {
  exportProductsCsv,
  exportProductsExcel,
  getStockLevel,
  previewProductSku,
  STOCK_LEVEL_LABELS,
  STOCK_LEVEL_STYLES,
  type StockLevel,
} from '../../lib/productManagement';
import { getHeightCategoryImage } from '../../lib/seedSpec';
import { errorMessage } from '../../lib/supabase';
import { BarcodeLabelModal, InlineBarcodeSvg } from '../../components/admin/products/BarcodeLabelModal';
import { MatrixProductEntryModal } from '../../components/admin/products/MatrixProductEntryModal';
import { ProductDetailModal } from '../../components/admin/products/ProductDetailModal';
import { ProductImportModal } from '../../components/admin/products/ProductImportModal';
import { StockManagerModal } from '../../components/admin/products/StockManagerModal';

const AVAILABILITIES: Availability[] = ['in_stock', 'limited_stock', 'made_to_order', 'out_of_stock'];
type SortField = 'newest' | 'sku' | 'name' | 'height' | 'width' | 'price' | 'stock';

export function AdminProductsPage() {
  const { refreshPublicData } = useAppData();
  const [products, setProducts] = useState<Product[]>([]);
  const [categories, setCategories] = useState<ProductCategory[]>([]);
  const [loading, setLoading] = useState(true);
  const [err, setErr] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  // USB Barcode Scanner quick-open input
  const [scanInput, setScanInput] = useState('');

  // Search, Filters, Sorting & Pagination
  const [search, setSearch] = useState('');
  const [categoryFilter, setCategoryFilter] = useState<string>('all');
  const [heightFilter, setHeightFilter] = useState<number | 'all'>('all');
  const [thicknessFilter, setThicknessFilter] = useState<number | 'all'>('all');
  const [stockFilter, setStockFilter] = useState<StockLevel | 'all'>('all');
  const [statusFilter, setStatusFilter] = useState<'all' | 'active' | 'inactive'>('all');
  const [sortBy, setSortBy] = useState<SortField>('height');
  const [sortAsc, setSortAsc] = useState(true);
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(20);

  // Modals
  const [matrixOpen, setMatrixOpen] = useState(false);
  const [importOpen, setImportOpen] = useState(false);
  const [viewProduct, setViewProduct] = useState<Product | null>(null);
  const [barcodeProduct, setBarcodeProduct] = useState<Product | null>(null);
  const [stockProduct, setStockProduct] = useState<Product | null>(null);

  // Single Product Add / Edit / Duplicate Modal
  const [modalOpen, setModalOpen] = useState(false);
  const [editingProduct, setEditingProduct] = useState<Product | null>(null);
  const [formCategory, setFormCategory] = useState('Perforated Cable Tray');
  const [formProductType, setFormProductType] = useState('Perforated Cable Tray');
  const [formMaterial, setFormMaterial] = useState('');
  const [formName, setFormName] = useState('');
  const [formSku, setFormSku] = useState('');
  const [formHeight, setFormHeight] = useState('50');
  const [formWidth, setFormWidth] = useState('100');
  const [formThickness, setFormThickness] = useState('1.8');
  const [formPrice, setFormPrice] = useState('');
  const [formOpeningStock, setFormOpeningStock] = useState('0');
  const [formCurrentStock, setFormCurrentStock] = useState('0');
  const [formMinStock, setFormMinStock] = useState('0');
  const [formStockUnit, setFormStockUnit] = useState('pcs');
  const [formAvailability, setFormAvailability] = useState<Availability>('made_to_order');
  const [formImageUrl, setFormImageUrl] = useState<string | null>(null);
  const [formSpecsNotes, setFormSpecsNotes] = useState('');
  const [formActive, setFormActive] = useState(true);
  const [uploadingImg, setUploadingImg] = useState(false);
  const [saving, setSaving] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setErr(null);
    try {
      const [all, cats] = await Promise.all([fetchAllProducts(), fetchProductCategories()]);
      setProducts(all);
      setCategories(cats);
    } catch (e) {
      setErr(errorMessage(e, 'Failed to fetch products.'));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  // Dashboard Metrics (Section 10 - live Supabase data)
  const metrics = useMemo(() => {
    const active = products.filter((p) => p.is_active).length;
    const distinctCats = new Set(products.map((p) => p.category)).size;
    const lowStock = products.filter((p) => getStockLevel(p) === 'low_stock').length;
    const outOfStock = products.filter((p) => getStockLevel(p) === 'out_of_stock').length;
    const recent = [...products]
      .sort((a, b) => new Date(b.created_at ?? 0).getTime() - new Date(a.created_at ?? 0).getTime())
      .slice(0, 4);
    return { total: products.length, active, categories: distinctCats, lowStock, outOfStock, recent };
  }, [products]);

  const heights = useMemo(() => uniqueSorted(products.map((p) => p.height_mm)), [products]);
  const thicknesses = useMemo(() => uniqueSorted(products.map((p) => Number(p.thickness_mm))), [products]);
  const categoryNames = useMemo(
    () => [...new Set([...categories.map((c) => c.name), ...products.map((p) => p.category)])].sort(),
    [categories, products],
  );

  // Filtering + Sorting
  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    const list = products.filter((p) => {
      if (categoryFilter !== 'all' && p.category !== categoryFilter) return false;
      if (heightFilter !== 'all' && p.height_mm !== heightFilter) return false;
      if (thicknessFilter !== 'all' && Number(p.thickness_mm) !== thicknessFilter) return false;
      if (stockFilter !== 'all' && getStockLevel(p) !== stockFilter) return false;
      if (statusFilter === 'active' && !p.is_active) return false;
      if (statusFilter === 'inactive' && p.is_active) return false;
      if (q) {
        const dim = `${p.width_mm}x${p.height_mm}`;
        const dimH = `${p.height_mm}x${p.width_mm}`;
        const match =
          p.sku.toLowerCase().includes(q) ||
          p.barcode.toLowerCase().includes(q) ||
          p.product_code.toLowerCase().includes(q) ||
          p.name.toLowerCase().includes(q) ||
          p.category.toLowerCase().includes(q) ||
          (p.material ?? '').toLowerCase().includes(q) ||
          String(p.width_mm).includes(q) ||
          dim.includes(q.replace(/\s+/g, '')) ||
          dimH.includes(q.replace(/\s+/g, ''));
        if (!match) return false;
      }
      return true;
    });

    const dir = sortAsc ? 1 : -1;
    return [...list].sort((a, b) => {
      switch (sortBy) {
        case 'newest':
          return (new Date(b.created_at ?? 0).getTime() - new Date(a.created_at ?? 0).getTime()) * dir;
        case 'sku':
          return a.sku.localeCompare(b.sku) * dir;
        case 'name':
          return a.name.localeCompare(b.name) * dir;
        case 'height':
          return (a.height_mm - b.height_mm || a.width_mm - b.width_mm || Number(a.thickness_mm) - Number(b.thickness_mm)) * dir;
        case 'width':
          return (a.width_mm - b.width_mm || a.height_mm - b.height_mm) * dir;
        case 'price':
          return ((a.price_per_kg ?? -1) - (b.price_per_kg ?? -1)) * dir;
        case 'stock':
          return (a.current_stock - b.current_stock) * dir;
        default:
          return 0;
      }
    });
  }, [products, search, categoryFilter, heightFilter, thicknessFilter, stockFilter, statusFilter, sortBy, sortAsc]);

  useEffect(() => {
    setPage(1);
  }, [search, categoryFilter, heightFilter, thicknessFilter, stockFilter, statusFilter, sortBy, sortAsc, pageSize]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / pageSize));
  const paginated = useMemo(() => {
    const start = (page - 1) * pageSize;
    return filtered.slice(start, start + pageSize);
  }, [filtered, page, pageSize]);

  function toggleSort(field: SortField) {
    if (sortBy === field) {
      setSortAsc((a) => !a);
    } else {
      setSortBy(field);
      setSortAsc(true);
    }
  }

  // USB Barcode Scanner submit handler
  function handleBarcodeScan(e: React.FormEvent) {
    e.preventDefault();
    const code = scanInput.trim().toUpperCase();
    if (!code) return;
    const match = products.find((p) => p.barcode.toUpperCase() === code || p.sku.toUpperCase() === code);
    if (match) {
      setErr(null);
      setViewProduct(match);
      setScanInput('');
    } else {
      setErr(`No product found matching scanned barcode / SKU "${code}".`);
    }
  }

  function openAddModal() {
    setEditingProduct(null);
    setFormCategory(categories[0]?.name ?? 'Perforated Cable Tray');
    setFormProductType(categories[0]?.name ?? 'Perforated Cable Tray');
    setFormMaterial('');
    setFormName('');
    setFormSku('');
    setFormHeight(String(heights[0] ?? 50));
    setFormWidth('100');
    setFormThickness('1.8');
    setFormPrice('');
    setFormOpeningStock('0');
    setFormCurrentStock('0');
    setFormMinStock('0');
    setFormStockUnit('pcs');
    setFormAvailability('made_to_order');
    setFormImageUrl(null);
    setFormSpecsNotes('');
    setFormActive(true);
    setModalOpen(true);
  }

  function openEditModal(p: Product) {
    setEditingProduct(p);
    setFormCategory(p.category);
    setFormProductType(p.product_type ?? p.category);
    setFormMaterial(p.material ?? '');
    setFormName(p.name);
    setFormSku(p.sku);
    setFormHeight(String(p.height_mm));
    setFormWidth(String(p.width_mm));
    setFormThickness(formatThickness(p.thickness_mm));
    setFormPrice(p.price_per_kg !== null ? String(p.price_per_kg) : '');
    setFormOpeningStock(String(p.opening_stock));
    setFormCurrentStock(String(p.current_stock));
    setFormMinStock(String(p.minimum_stock));
    setFormStockUnit(p.stock_unit || 'pcs');
    setFormAvailability(p.availability);
    setFormImageUrl(p.image_url ?? null);
    setFormSpecsNotes(p.specifications_notes ?? '');
    setFormActive(p.is_active);
    setModalOpen(true);
  }

  function openDuplicateModal(p: Product) {
    setEditingProduct(null);
    setFormCategory(p.category);
    setFormProductType(p.product_type ?? p.category);
    setFormMaterial(p.material ?? '');
    setFormName('');
    setFormSku(''); // auto-generate fresh unique SKU
    setFormHeight(String(p.height_mm));
    setFormWidth(String(p.width_mm));
    setFormThickness(formatThickness(p.thickness_mm));
    setFormPrice(p.price_per_kg !== null ? String(p.price_per_kg) : '');
    setFormOpeningStock(String(p.opening_stock));
    setFormCurrentStock(String(p.current_stock));
    setFormMinStock(String(p.minimum_stock));
    setFormStockUnit(p.stock_unit || 'pcs');
    setFormAvailability(p.availability);
    setFormImageUrl(p.image_url ?? null);
    setFormSpecsNotes(p.specifications_notes ?? '');
    setFormActive(true);
    setNotice(`Duplicating ${p.sku}. Adjust dimensions or category so the new product is unique, then click Create.`);
    setModalOpen(true);
  }

  async function handleImageUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    setErr(null);
    setUploadingImg(true);
    try {
      const url = await uploadProductImage(file);
      setFormImageUrl(url);
    } catch (error) {
      setErr(errorMessage(error, 'Failed to upload product image.'));
    } finally {
      setUploadingImg(false);
      e.target.value = '';
    }
  }

  async function handleSaveProduct(e: React.FormEvent) {
    e.preventDefault();
    setErr(null);
    setNotice(null);

    const h = Math.round(Number(formHeight));
    const w = Math.round(Number(formWidth));
    const t = Number(formThickness);
    const openStk = Number(formOpeningStock || 0);
    const currStk = Number(formCurrentStock || 0);
    const minStk = Number(formMinStock || 0);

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
    if (
      !Number.isFinite(openStk) ||
      openStk < 0 ||
      !Number.isFinite(currStk) ||
      currStk < 0 ||
      !Number.isFinite(minStk) ||
      minStk < 0
    ) {
      setErr('Stock quantities must be 0 or greater.');
      return;
    }

    let parsedPrice: number | null = null;
    if (formPrice.trim() !== '') {
      const p = Number(formPrice);
      if (!Number.isFinite(p) || p <= 0 || p >= 100000) {
        setErr('Selling price per kg must be greater than ₹0 and under ₹1,00,000.');
        return;
      }
      parsedPrice = Math.round(p * 100) / 100;
    }

    setSaving(true);
    try {
      const payload: ProductInput = {
        category: formCategory.trim() || 'Perforated Cable Tray',
        product_type: formProductType.trim() || formCategory.trim() || 'Perforated Cable Tray',
        material: formMaterial.trim() || null,
        name: formName.trim() || undefined,
        sku: editingProduct ? editingProduct.sku : formSku.trim() || undefined,
        width_mm: w,
        height_mm: h,
        thickness_mm: t,
        availability: formAvailability,
        is_active: formActive,
        image_url: formImageUrl,
        opening_stock: openStk,
        current_stock: currStk,
        minimum_stock: minStk,
        stock_unit: formStockUnit.trim() || 'pcs',
        specifications_notes: formSpecsNotes.trim() || null,
      };

      if (editingProduct) {
        await updateProduct(editingProduct.id, payload);
        if (parsedPrice !== null && parsedPrice !== editingProduct.price_per_kg) {
          await setProductPrice(editingProduct.id, parsedPrice);
        }
        setNotice(`Updated product ${editingProduct.sku}.`);
      } else {
        const created = await createProduct(payload);
        if (parsedPrice !== null) {
          await setProductPrice(created.id, parsedPrice);
        }
        setNotice(`Created product ${created.sku} with Code 128 barcode.`);
      }
      setModalOpen(false);
      await Promise.all([load(), refreshPublicData()]);
    } catch (error) {
      setErr(errorMessage(error, 'Failed to save product.'));
    } finally {
      setSaving(false);
    }
  }

  async function handleToggleActive(p: Product) {
    setErr(null);
    try {
      await updateProduct(p.id, { is_active: !p.is_active });
      setProducts((prev) => prev.map((x) => (x.id === p.id ? { ...x, is_active: !p.is_active } : x)));
      await refreshPublicData();
    } catch (error) {
      setErr(errorMessage(error, 'Could not toggle product status.'));
    }
  }

  async function handleDelete(p: Product) {
    if (!window.confirm(`Permanently delete ${p.name} (${p.sku})? Historical quotations will remain preserved.`)) {
      return;
    }
    setErr(null);
    try {
      await deleteProduct(p.id);
      setNotice(`Deleted product ${p.sku}.`);
      await Promise.all([load(), refreshPublicData()]);
    } catch (error) {
      setErr(errorMessage(error, 'Could not delete product.'));
    }
  }

  const autoSkuPreview = useMemo(() => {
    const h = Number(formHeight);
    const w = Number(formWidth);
    const t = Number(formThickness);
    if (!Number.isFinite(h) || !Number.isFinite(w) || !Number.isFinite(t)) return '';
    return previewProductSku(formCategory, h, t, w, categories);
  }, [formCategory, formHeight, formWidth, formThickness, categories]);

  return (
    <div className="space-y-6">
      {/* Header + Primary Actions */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="font-display text-2xl font-bold uppercase text-navy-900">Product Management</h2>
          <p className="text-sm text-steel-600">
            Manage products, Excel-style Matrix Entry, auto SKUs, Code 128 barcodes, independent prices, stock
            quantities, and Excel/CSV import &amp; export.
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          <button type="button" onClick={() => setMatrixOpen(true)} className="btn-navy py-2 text-xs">
            <Grid3X3 className="h-4 w-4 text-accent-400" />
            <span>Matrix Product Entry</span>
          </button>
          <button type="button" onClick={openAddModal} className="btn-primary py-2 text-xs">
            <Plus className="h-4 w-4" />
            <span>Add Product</span>
          </button>
          <button type="button" onClick={() => setImportOpen(true)} className="btn-outline py-2 text-xs">
            <Upload className="h-3.5 w-3.5" />
            <span>Import</span>
          </button>
          <button
            type="button"
            onClick={() => exportProductsExcel(filtered)}
            className="btn-outline py-2 text-xs"
            title="Export filtered products to Excel (.xlsx)"
          >
            <FileSpreadsheet className="h-3.5 w-3.5 text-emerald-700" />
            <span>Excel</span>
          </button>
          <button
            type="button"
            onClick={() => exportProductsCsv(filtered)}
            className="btn-outline py-2 text-xs"
            title="Export filtered products to CSV"
          >
            <Download className="h-3.5 w-3.5 text-navy-700" />
            <span>CSV</span>
          </button>
        </div>
      </div>

      {/* Product Management Dashboard Summary Cards (Section 10) */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
        <div className="rounded-xl border border-steel-200 bg-white p-4 shadow-xs">
          <div className="flex items-center justify-between text-xs font-bold uppercase text-steel-500">
            <span>Total Products</span>
            <Boxes className="h-4 w-4 text-navy-700" />
          </div>
          <div className="mt-2 font-display text-3xl font-extrabold text-navy-900">{metrics.total}</div>
        </div>

        <div className="rounded-xl border border-steel-200 bg-white p-4 shadow-xs">
          <div className="text-xs font-bold uppercase text-steel-500">Active Products</div>
          <div className="mt-2 font-display text-3xl font-extrabold text-emerald-700">{metrics.active}</div>
        </div>

        <div className="rounded-xl border border-steel-200 bg-white p-4 shadow-xs">
          <div className="text-xs font-bold uppercase text-steel-500">Categories</div>
          <div className="mt-2 font-display text-3xl font-extrabold text-navy-900">{metrics.categories}</div>
        </div>

        <button
          type="button"
          onClick={() => setStockFilter(stockFilter === 'low_stock' ? 'all' : 'low_stock')}
          className={`rounded-xl border p-4 text-left shadow-xs transition ${
            stockFilter === 'low_stock'
              ? 'border-amber-500 bg-amber-50'
              : 'border-steel-200 bg-white hover:border-amber-400'
          }`}
        >
          <div className="text-xs font-bold uppercase text-amber-700">Low Stock</div>
          <div className="mt-2 font-display text-3xl font-extrabold text-amber-700">{metrics.lowStock}</div>
        </button>

        <button
          type="button"
          onClick={() => setStockFilter(stockFilter === 'out_of_stock' ? 'all' : 'out_of_stock')}
          className={`rounded-xl border p-4 text-left shadow-xs transition ${
            stockFilter === 'out_of_stock'
              ? 'border-red-500 bg-red-50'
              : 'border-steel-200 bg-white hover:border-red-400'
          }`}
        >
          <div className="text-xs font-bold uppercase text-red-700">Out of Stock</div>
          <div className="mt-2 font-display text-3xl font-extrabold text-red-700">{metrics.outOfStock}</div>
        </button>
      </div>

      {/* Recently Added Products + USB Barcode Scanner Bar */}
      <div className="grid gap-4 lg:grid-cols-12">
        <form
          onSubmit={handleBarcodeScan}
          className="flex items-center gap-2 rounded-xl border border-navy-800 bg-navy-900 p-3.5 text-white shadow-xs lg:col-span-5"
        >
          <ScanBarcode className="h-5 w-5 shrink-0 text-accent-400" />
          <input
            type="text"
            value={scanInput}
            onChange={(e) => setScanInput(e.target.value)}
            placeholder="Scan barcode with USB scanner or enter SKU + Enter..."
            className="w-full rounded-md border border-white/15 bg-navy-950 px-3 py-1.5 font-mono text-xs text-white placeholder:text-steel-400 focus:border-accent-400 focus:outline-none"
          />
          <button type="submit" className="btn-primary shrink-0 px-3 py-1.5 text-xs">
            Open
          </button>
        </form>

        <div className="flex items-center gap-2 overflow-x-auto rounded-xl border border-steel-200 bg-white px-4 py-2.5 text-xs shadow-xs lg:col-span-7">
          <span className="shrink-0 font-bold uppercase tracking-wider text-steel-500">Recently Added:</span>
          {metrics.recent.length === 0 ? (
            <span className="text-steel-400">None</span>
          ) : (
            metrics.recent.map((rp) => (
              <button
                key={rp.id}
                type="button"
                onClick={() => setViewProduct(rp)}
                className="shrink-0 rounded-md border border-steel-200 bg-steel-50 px-2.5 py-1 text-left transition hover:border-navy-700 hover:bg-navy-50"
              >
                <span className="font-mono font-bold text-navy-900">{rp.sku}</span>
                <span className="ml-1.5 text-[10px] text-steel-500">
                  {rp.created_at ? formatDateTimeIST(rp.created_at).split(',')[0] : ''}
                </span>
              </button>
            ))
          )}
        </div>
      </div>

      {notice && (
        <div className="flex items-center justify-between gap-2 rounded-xl border border-emerald-300 bg-emerald-50 p-3.5 text-xs text-emerald-900">
          <span className="flex items-center gap-2">
            <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600" />
            <span>{notice}</span>
          </span>
          <button type="button" onClick={() => setNotice(null)} className="text-emerald-700 hover:text-emerald-950">
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}

      {err && (
        <div className="flex items-center justify-between gap-2 rounded-xl border border-red-300 bg-red-50 p-3.5 text-xs text-red-900">
          <span className="flex items-center gap-2">
            <AlertCircle className="h-4 w-4 shrink-0 text-red-600" />
            <span>{err}</span>
          </span>
          <button type="button" onClick={() => setErr(null)} className="text-red-700 hover:text-red-950">
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}

      {/* Search, Filters & Sort Controls */}
      <div className="grid gap-3 rounded-xl border border-steel-200 bg-white p-4 shadow-xs sm:grid-cols-2 lg:grid-cols-7">
        <div className="relative lg:col-span-2">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-steel-400" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search SKU, barcode, name, width, material..."
            className="input-field py-2 pl-9"
          />
        </div>

        <select
          value={categoryFilter}
          onChange={(e) => setCategoryFilter(e.target.value)}
          className="input-field py-2"
          aria-label="Filter by category"
        >
          <option value="all">All Categories</option>
          {categoryNames.map((c) => (
            <option key={c} value={c}>
              {c}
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
              {formatThickness(t)} mm
            </option>
          ))}
        </select>

        <select
          value={stockFilter}
          onChange={(e) => setStockFilter(e.target.value as StockLevel | 'all')}
          className="input-field py-2"
          aria-label="Filter by stock status"
        >
          <option value="all">All Stock Levels</option>
          <option value="in_stock">In Stock</option>
          <option value="low_stock">Low Stock</option>
          <option value="out_of_stock">Out of Stock</option>
        </select>

        <div className="flex gap-2">
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value as 'all' | 'active' | 'inactive')}
            className="input-field py-2"
            aria-label="Filter by status"
          >
            <option value="all">All Status</option>
            <option value="active">Active</option>
            <option value="inactive">Inactive</option>
          </select>
          <button
            type="button"
            onClick={load}
            className="rounded-md border border-steel-300 bg-white px-2.5 text-steel-700 hover:bg-steel-50"
            title="Refresh products"
          >
            <RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} />
          </button>
        </div>
      </div>

      {/* Upgraded Product Listing Table (Section 8) */}
      <div className="overflow-hidden rounded-xl border border-steel-200 bg-white shadow-card">
        <div className="overflow-x-auto">
          <table className="min-w-full divide-y divide-steel-200 text-left text-xs">
            <thead className="bg-navy-900 font-semibold uppercase tracking-wider text-white">
              <tr>
                <th className="px-3 py-3">Image</th>
                <th className="px-3 py-3">
                  <button type="button" onClick={() => toggleSort('name')} className="inline-flex items-center gap-1">
                    Product Name <ArrowUpDown className="h-3 w-3 opacity-70" />
                  </button>
                </th>
                <th className="px-3 py-3">Category</th>
                <th className="px-3 py-3">
                  <button type="button" onClick={() => toggleSort('sku')} className="inline-flex items-center gap-1">
                    SKU <ArrowUpDown className="h-3 w-3 opacity-70" />
                  </button>
                </th>
                <th className="px-3 py-3">
                  <button type="button" onClick={() => toggleSort('height')} className="inline-flex items-center gap-1">
                    Specifications <ArrowUpDown className="h-3 w-3 opacity-70" />
                  </button>
                </th>
                <th className="px-3 py-3">
                  <button type="button" onClick={() => toggleSort('price')} className="inline-flex items-center gap-1">
                    Selling Price <ArrowUpDown className="h-3 w-3 opacity-70" />
                  </button>
                </th>
                <th className="px-3 py-3">
                  <button type="button" onClick={() => toggleSort('stock')} className="inline-flex items-center gap-1">
                    Stock Qty <ArrowUpDown className="h-3 w-3 opacity-70" />
                  </button>
                </th>
                <th className="px-3 py-3">Barcode</th>
                <th className="px-3 py-3">Status</th>
                <th className="px-3 py-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-steel-100">
              {loading ? (
                <tr>
                  <td colSpan={10} className="px-4 py-8 text-center text-steel-500">
                    Loading products...
                  </td>
                </tr>
              ) : paginated.length === 0 ? (
                <tr>
                  <td colSpan={10} className="px-4 py-8 text-center text-steel-500">
                    No products match the current search/filters.
                  </td>
                </tr>
              ) : (
                paginated.map((p) => {
                  const stockLevel = getStockLevel(p);
                  return (
                    <tr key={p.id} className={!p.is_active ? 'bg-steel-50/80 opacity-70' : 'hover:bg-steel-50/60'}>
                      <td className="px-3 py-2">
                        <img
                          src={p.image_url || getHeightCategoryImage(p.height_mm)}
                          alt={p.name}
                          className="h-10 w-12 rounded border border-steel-200 object-cover"
                        />
                      </td>
                      <td className="px-3 py-2.5">
                        <div className="font-bold text-navy-900">{p.name}</div>
                        <div className="text-[11px] text-steel-500">
                          {p.material ? `${p.material} · ` : ''}
                          {AVAILABILITY_LABELS[p.availability]}
                        </div>
                      </td>
                      <td className="whitespace-nowrap px-3 py-2.5 text-steel-700">{p.category}</td>
                      <td className="whitespace-nowrap px-3 py-2.5 font-mono text-[11px] font-bold text-navy-900">
                        {p.sku}
                      </td>
                      <td className="whitespace-nowrap px-3 py-2.5 font-semibold text-navy-900">
                        {p.height_mm} × {p.width_mm} × {formatThickness(p.thickness_mm)} mm
                      </td>
                      <td className="whitespace-nowrap px-3 py-2.5">
                        {p.price_per_kg !== null ? (
                          <span className="font-bold text-navy-900">{formatINR(p.price_per_kg)}/kg</span>
                        ) : (
                          <span className="text-[11px] font-semibold text-amber-700">Not Set</span>
                        )}
                      </td>
                      <td className="whitespace-nowrap px-3 py-2.5">
                        <button
                          type="button"
                          onClick={() => setStockProduct(p)}
                          className="group flex flex-col items-start text-left"
                          title="Click to update stock & view stock history"
                        >
                          <span className="font-bold text-navy-900 group-hover:text-accent-600">
                            {formatWeight(p.current_stock)} {p.stock_unit}
                          </span>
                          <span
                            className={`mt-0.5 inline-flex rounded-full px-2 py-0.5 text-[10px] font-bold uppercase ring-1 ring-inset ${STOCK_LEVEL_STYLES[stockLevel]}`}
                          >
                            {STOCK_LEVEL_LABELS[stockLevel]}
                          </span>
                        </button>
                      </td>
                      <td className="px-3 py-2">
                        <button
                          type="button"
                          onClick={() => setBarcodeProduct(p)}
                          className="rounded border border-steel-200 bg-white p-1 transition hover:border-navy-700"
                          title="Click to view, print, or download Code 128 barcode label"
                        >
                          <InlineBarcodeSvg value={p.barcode || p.sku} compact />
                        </button>
                      </td>
                      <td className="whitespace-nowrap px-3 py-2.5">
                        <button
                          type="button"
                          onClick={() => handleToggleActive(p)}
                          className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${
                            p.is_active
                              ? 'bg-emerald-50 text-emerald-700 ring-1 ring-emerald-600/20'
                              : 'bg-steel-200 text-steel-700'
                          }`}
                        >
                          {p.is_active ? 'Active' : 'Inactive'}
                        </button>
                      </td>
                      <td className="whitespace-nowrap px-3 py-2.5 text-right">
                        <div className="inline-flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => setViewProduct(p)}
                            className="rounded p-1.5 text-steel-600 hover:bg-navy-50 hover:text-navy-900"
                            title="View product"
                          >
                            <Eye className="h-4 w-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => openEditModal(p)}
                            className="rounded p-1.5 text-steel-600 hover:bg-navy-50 hover:text-navy-900"
                            title="Edit product"
                          >
                            <Edit3 className="h-4 w-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => setStockProduct(p)}
                            className="rounded p-1.5 text-steel-600 hover:bg-navy-50 hover:text-navy-900"
                            title="Manage stock"
                          >
                            <Package className="h-4 w-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => openDuplicateModal(p)}
                            className="rounded p-1.5 text-steel-600 hover:bg-navy-50 hover:text-navy-900"
                            title="Duplicate product"
                          >
                            <Copy className="h-4 w-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDelete(p)}
                            className="rounded p-1.5 text-steel-500 hover:bg-red-50 hover:text-red-600"
                            title="Delete product"
                          >
                            <Trash2 className="h-4 w-4" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>

        {/* Pagination Bar */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-steel-200 bg-steel-50 px-4 py-3 text-xs text-steel-700">
          <div className="flex items-center gap-2">
            <span>
              Showing <strong>{filtered.length === 0 ? 0 : (page - 1) * pageSize + 1}</strong>–
              <strong>{Math.min(page * pageSize, filtered.length)}</strong> of <strong>{filtered.length}</strong>{' '}
              products
            </span>
            <select
              value={pageSize}
              onChange={(e) => setPageSize(Number(e.target.value))}
              className="rounded border border-steel-300 bg-white px-2 py-1 text-xs"
              aria-label="Rows per page"
            >
              <option value={20}>20 / page</option>
              <option value={50}>50 / page</option>
              <option value={100}>100 / page</option>
            </select>
          </div>

          <div className="flex items-center gap-1.5">
            <button
              type="button"
              disabled={page <= 1}
              onClick={() => setPage((p) => Math.max(1, p - 1))}
              className="inline-flex items-center gap-1 rounded border border-steel-300 bg-white px-2.5 py-1 font-semibold hover:bg-steel-100 disabled:opacity-50"
            >
              <ChevronLeft className="h-3.5 w-3.5" />
              Prev
            </button>
            <span className="px-2 font-semibold">
              Page {page} of {totalPages}
            </span>
            <button
              type="button"
              disabled={page >= totalPages}
              onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
              className="inline-flex items-center gap-1 rounded border border-steel-300 bg-white px-2.5 py-1 font-semibold hover:bg-steel-100 disabled:opacity-50"
            >
              Next
              <ChevronRight className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
      </div>

      {/* Add / Edit / Duplicate Product Modal */}
      {modalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-navy-950/75 p-4">
          <div className="max-h-[92vh] w-full max-w-2xl overflow-y-auto rounded-xl border border-steel-200 bg-white shadow-2xl">
            <div className="flex items-center justify-between border-b border-steel-200 bg-navy-900 px-6 py-4 text-white">
              <h3 className="font-display text-xl font-bold uppercase">
                {editingProduct ? `Edit Product (${editingProduct.sku})` : 'Add Product'}
              </h3>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="rounded p-1 text-steel-300 hover:bg-navy-800"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={handleSaveProduct} className="space-y-4 p-6 text-xs">
              <div className="grid gap-3 sm:grid-cols-3">
                <div>
                  <label className="mb-1 block font-semibold uppercase text-steel-700">Category</label>
                  <select
                    value={formCategory}
                    onChange={(e) => {
                      setFormCategory(e.target.value);
                      if (!editingProduct) setFormProductType(e.target.value);
                    }}
                    className="input-field py-2"
                  >
                    {categoryNames.map((c) => (
                      <option key={c} value={c}>
                        {c}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="mb-1 block font-semibold uppercase text-steel-700">Product Type</label>
                  <input
                    type="text"
                    value={formProductType}
                    onChange={(e) => setFormProductType(e.target.value)}
                    className="input-field py-2"
                  />
                </div>
                <div>
                  <label className="mb-1 block font-semibold uppercase text-steel-700">Material</label>
                  <input
                    type="text"
                    value={formMaterial}
                    onChange={(e) => setFormMaterial(e.target.value)}
                    placeholder="e.g. GI, MS, SS"
                    className="input-field py-2"
                  />
                </div>
              </div>

              <div className="grid gap-3 sm:grid-cols-3">
                <div>
                  <label className="mb-1 block font-semibold uppercase text-steel-700">Height (mm) *</label>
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
                  <label className="mb-1 block font-semibold uppercase text-steel-700">Width (mm) *</label>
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
                  <label className="mb-1 block font-semibold uppercase text-steel-700">Thickness (mm) *</label>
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

              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block font-semibold uppercase text-steel-700">
                    SKU {editingProduct ? '(Permanent)' : '(Blank = Auto)'}
                  </label>
                  <input
                    type="text"
                    disabled={Boolean(editingProduct)}
                    value={editingProduct ? editingProduct.sku : formSku}
                    onChange={(e) => setFormSku(e.target.value.toUpperCase())}
                    placeholder={autoSkuPreview || 'Auto-generated SKU'}
                    className="input-field py-2 font-mono uppercase"
                  />
                </div>
                <div>
                  <label className="mb-1 block font-semibold uppercase text-steel-700">
                    Product Name (Blank = Auto)
                  </label>
                  <input
                    type="text"
                    value={formName}
                    onChange={(e) => setFormName(e.target.value)}
                    placeholder={`Auto: ${formCategory} ${formWidth} × ${formHeight} mm`}
                    className="input-field py-2"
                  />
                </div>
              </div>

              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block font-semibold uppercase text-steel-700">
                    Independent Selling Price (₹/kg)
                  </label>
                  <input
                    type="number"
                    step="0.01"
                    min="0.01"
                    max="99999.99"
                    value={formPrice}
                    onChange={(e) => setFormPrice(e.target.value)}
                    placeholder="Leave blank if not set"
                    className="input-field py-2"
                  />
                </div>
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
              </div>

              <div className="grid gap-3 sm:grid-cols-4">
                <div>
                  <label className="mb-1 block font-semibold uppercase text-steel-700">Opening Stock</label>
                  <input
                    type="number"
                    step="0.001"
                    min="0"
                    value={formOpeningStock}
                    onChange={(e) => setFormOpeningStock(e.target.value)}
                    className="input-field py-2"
                  />
                </div>
                <div>
                  <label className="mb-1 block font-semibold uppercase text-steel-700">Current Stock</label>
                  <input
                    type="number"
                    step="0.001"
                    min="0"
                    value={formCurrentStock}
                    onChange={(e) => setFormCurrentStock(e.target.value)}
                    className="input-field py-2"
                  />
                </div>
                <div>
                  <label className="mb-1 block font-semibold uppercase text-steel-700">Minimum Stock</label>
                  <input
                    type="number"
                    step="0.001"
                    min="0"
                    value={formMinStock}
                    onChange={(e) => setFormMinStock(e.target.value)}
                    className="input-field py-2"
                  />
                </div>
                <div>
                  <label className="mb-1 block font-semibold uppercase text-steel-700">Unit</label>
                  <select
                    value={formStockUnit}
                    onChange={(e) => setFormStockUnit(e.target.value)}
                    className="input-field py-2"
                  >
                    <option value="pcs">pcs</option>
                    <option value="kg">kg</option>
                    <option value="rm">rm</option>
                    <option value="lengths">lengths</option>
                  </select>
                </div>
              </div>

              {/* Product Image Upload */}
              <div className="flex flex-wrap items-center gap-4 rounded-lg border border-steel-200 bg-steel-50 p-3">
                <div className="flex h-14 w-18 items-center justify-center overflow-hidden rounded border border-steel-200 bg-white">
                  {formImageUrl ? (
                    <img src={formImageUrl} alt="Product preview" className="h-full w-full object-cover" />
                  ) : (
                    <ImageIcon className="h-5 w-5 text-steel-400" />
                  )}
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <label className="btn-navy cursor-pointer py-1.5 text-xs">
                    <Upload className="h-3.5 w-3.5" />
                    <span>{uploadingImg ? 'Uploading...' : 'Upload Product Image'}</span>
                    <input
                      type="file"
                      accept="image/png,image/jpeg,image/webp"
                      disabled={uploadingImg}
                      onChange={handleImageUpload}
                      className="sr-only"
                    />
                  </label>
                  {formImageUrl && (
                    <button
                      type="button"
                      onClick={() => setFormImageUrl(null)}
                      className="btn-outline py-1.5 text-xs text-red-700"
                    >
                      Remove Image
                    </button>
                  )}
                </div>
              </div>

              <div>
                <label className="mb-1 block font-semibold uppercase text-steel-700">Specifications Notes</label>
                <textarea
                  rows={2}
                  value={formSpecsNotes}
                  onChange={(e) => setFormSpecsNotes(e.target.value)}
                  placeholder="Optional technical notes, finish, flange details..."
                  className="input-field py-2"
                />
              </div>

              <label className="flex items-center gap-2 pt-1 font-semibold text-navy-900">
                <input
                  type="checkbox"
                  checked={formActive}
                  onChange={(e) => setFormActive(e.target.checked)}
                  className="h-4 w-4 rounded border-steel-300"
                />
                <span>Active (visible in public catalogue and quotation calculator)</span>
              </label>

              <div className="flex justify-end gap-2 border-t border-steel-200 pt-4">
                <button type="button" onClick={() => setModalOpen(false)} className="btn-outline py-2 text-xs">
                  Cancel
                </button>
                <button type="submit" disabled={saving || uploadingImg} className="btn-primary py-2 text-xs">
                  {saving ? 'Saving...' : editingProduct ? 'Update Product' : 'Create Product'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Matrix Product Entry Modal */}
      {matrixOpen && (
        <MatrixProductEntryModal
          existingProducts={products}
          categories={categories}
          onClose={() => setMatrixOpen(false)}
          onCategoriesUpdated={async () => {
            const cats = await fetchProductCategories();
            setCategories(cats);
          }}
          onSuccess={async (msg) => {
            setNotice(msg);
            await Promise.all([load(), refreshPublicData()]);
          }}
        />
      )}

      {/* Excel / CSV Import Modal */}
      {importOpen && (
        <ProductImportModal
          existingProducts={products}
          onClose={() => setImportOpen(false)}
          onImported={async (msg) => {
            setNotice(msg);
            await Promise.all([load(), refreshPublicData()]);
          }}
        />
      )}

      {/* View Product Detail Modal (also opened by USB Barcode Scanner) */}
      {viewProduct && (
        <ProductDetailModal
          product={viewProduct}
          onClose={() => setViewProduct(null)}
          onEdit={(p) => openEditModal(p)}
          onDuplicate={(p) => openDuplicateModal(p)}
          onManageStock={(p) => setStockProduct(p)}
        />
      )}

      {/* Code 128 Barcode Label Modal */}
      {barcodeProduct && <BarcodeLabelModal product={barcodeProduct} onClose={() => setBarcodeProduct(null)} />}

      {/* Stock Quantity & History Modal */}
      {stockProduct && (
        <StockManagerModal
          product={stockProduct}
          onClose={() => setStockProduct(null)}
          onUpdated={async (msg) => {
            setNotice(msg);
            await Promise.all([load(), refreshPublicData()]);
          }}
        />
      )}
    </div>
  );
}
