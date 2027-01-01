import { Copy, Download, Edit3, Package, Printer, X } from 'lucide-react';
import type { Product } from '../../../types';
import {
  AVAILABILITY_LABELS,
  AVAILABILITY_STYLES,
  formatDateTimeIST,
  formatINR,
  formatThickness,
  formatWeight,
} from '../../../lib/format';
import {
  downloadBarcodeLabel,
  getStockLevel,
  printBarcodeLabel,
  STOCK_LEVEL_LABELS,
  STOCK_LEVEL_STYLES,
} from '../../../lib/productManagement';
import { getHeightCategoryImage } from '../../../lib/seedSpec';
import { InlineBarcodeSvg } from './BarcodeLabelModal';

interface ProductDetailModalProps {
  product: Product;
  onClose: () => void;
  onEdit: (p: Product) => void;
  onDuplicate: (p: Product) => void;
  onManageStock: (p: Product) => void;
}

export function ProductDetailModal({
  product,
  onClose,
  onEdit,
  onDuplicate,
  onManageStock,
}: ProductDetailModalProps) {
  const stockLevel = getStockLevel(product);

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-navy-950/75 p-4">
      <div className="max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-xl border border-steel-200 bg-white shadow-2xl">
        <div className="flex items-center justify-between border-b border-steel-200 bg-navy-900 px-6 py-4 text-white">
          <div>
            <span className="font-mono text-xs text-accent-400">{product.sku}</span>
            <h3 className="font-display text-xl font-bold uppercase">{product.name}</h3>
          </div>
          <button type="button" onClick={onClose} className="rounded p-1.5 text-steel-300 hover:bg-navy-800">
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="space-y-5 p-6 text-xs">
          <div className="grid gap-5 sm:grid-cols-12">
            <div className="sm:col-span-5">
              <div className="overflow-hidden rounded-xl border border-steel-200 bg-steel-50">
                <img
                  src={product.image_url || getHeightCategoryImage(product.height_mm)}
                  alt={product.name}
                  className="aspect-[4/3] w-full object-cover"
                />
              </div>
              <div className="mt-3 rounded-lg border border-steel-200 bg-white p-3 text-center">
                <div className="text-[10px] font-bold uppercase tracking-wider text-steel-500">Code 128 Barcode</div>
                <div className="mt-1">
                  <InlineBarcodeSvg value={product.barcode || product.sku} />
                </div>
                <div className="mt-2 flex justify-center gap-2">
                  <button
                    type="button"
                    onClick={() => printBarcodeLabel(product)}
                    className="btn-outline px-2.5 py-1 text-[11px]"
                  >
                    <Printer className="h-3 w-3" />
                    Print
                  </button>
                  <button
                    type="button"
                    onClick={() => downloadBarcodeLabel(product)}
                    className="btn-outline px-2.5 py-1 text-[11px]"
                  >
                    <Download className="h-3 w-3" />
                    Download
                  </button>
                </div>
              </div>
            </div>

            <div className="space-y-4 sm:col-span-7">
              <div className="flex flex-wrap gap-2">
                <span
                  className={`inline-flex rounded-full px-2.5 py-0.5 text-[11px] font-bold uppercase ${
                    product.is_active
                      ? 'bg-emerald-50 text-emerald-700 ring-1 ring-emerald-600/20'
                      : 'bg-steel-200 text-steel-700'
                  }`}
                >
                  {product.is_active ? 'Active' : 'Inactive'}
                </span>
                <span
                  className={`inline-flex rounded-full px-2.5 py-0.5 text-[11px] font-semibold ring-1 ring-inset ${
                    AVAILABILITY_STYLES[product.availability]
                  }`}
                >
                  {AVAILABILITY_LABELS[product.availability]}
                </span>
                <span
                  className={`inline-flex rounded-full px-2.5 py-0.5 text-[11px] font-bold uppercase ring-1 ring-inset ${STOCK_LEVEL_STYLES[stockLevel]}`}
                >
                  {STOCK_LEVEL_LABELS[stockLevel]}
                </span>
              </div>

              <dl className="grid grid-cols-2 gap-3 rounded-xl border border-steel-200 bg-steel-50 p-4">
                <div>
                  <dt className="text-steel-500">Permanent SKU</dt>
                  <dd className="font-mono font-bold text-navy-900">{product.sku}</dd>
                </div>
                <div>
                  <dt className="text-steel-500">Category</dt>
                  <dd className="font-bold text-navy-900">{product.category}</dd>
                </div>
                <div>
                  <dt className="text-steel-500">Product Type</dt>
                  <dd className="font-semibold text-navy-900">{product.product_type || product.category}</dd>
                </div>
                <div>
                  <dt className="text-steel-500">Material</dt>
                  <dd className="font-semibold text-navy-900">{product.material || '—'}</dd>
                </div>
                <div>
                  <dt className="text-steel-500">Finish</dt>
                  <dd className="font-semibold text-navy-900">{product.finish || '—'}</dd>
                </div>
                <div>
                  <dt className="text-steel-500">Dimensions (H × W × T)</dt>
                  <dd className="font-bold text-navy-900">
                    {product.height_mm} × {product.width_mm} × {formatThickness(product.thickness_mm)} mm
                    {product.length_mm ? ` × ${product.length_mm} mm L` : ''}
                  </dd>
                </div>
                <div>
                  <dt className="text-steel-500">Selling Price</dt>
                  <dd className="font-bold text-navy-900">
                    {product.price_per_kg !== null ? `${formatINR(product.price_per_kg)}/kg` : 'Not Set'}
                  </dd>
                </div>
                <div>
                  <dt className="text-steel-500">Current Stock</dt>
                  <dd className="font-bold text-navy-900">
                    {formatWeight(product.current_stock)} {product.stock_unit}
                  </dd>
                </div>
                <div>
                  <dt className="text-steel-500">Opening / Min Stock</dt>
                  <dd className="font-semibold text-navy-900">
                    {formatWeight(product.opening_stock)} / {formatWeight(product.minimum_stock)} {product.stock_unit}
                  </dd>
                </div>
              </dl>

              {product.specifications_notes && (
                <div className="rounded-lg border border-steel-200 bg-white p-3">
                  <div className="text-[11px] font-bold uppercase text-steel-500">Specifications Notes</div>
                  <p className="mt-1 text-navy-900">{product.specifications_notes}</p>
                </div>
              )}

              <div className="text-[11px] text-steel-500">
                Created: {formatDateTimeIST(product.created_at)} · Updated: {formatDateTimeIST(product.updated_at)}
              </div>
            </div>
          </div>

          <div className="flex flex-wrap justify-end gap-2 border-t border-steel-200 pt-4">
            <button
              type="button"
              onClick={() => {
                onClose();
                onManageStock(product);
              }}
              className="btn-outline py-2 text-xs"
            >
              <Package className="h-3.5 w-3.5" />
              Manage Stock
            </button>
            <button
              type="button"
              onClick={() => {
                onClose();
                onDuplicate(product);
              }}
              className="btn-outline py-2 text-xs"
            >
              <Copy className="h-3.5 w-3.5" />
              Duplicate
            </button>
            <button
              type="button"
              onClick={() => {
                onClose();
                onEdit(product);
              }}
              className="btn-primary py-2 text-xs"
            >
              <Edit3 className="h-3.5 w-3.5" />
              Edit Product
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
