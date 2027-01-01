import { useEffect, useRef } from 'react';
import { Download, Printer, X } from 'lucide-react';
import type { Product } from '../../../types';
import {
  downloadBarcodeLabel,
  formatSpecLine,
  printBarcodeLabel,
  renderCode128Svg,
} from '../../../lib/productManagement';

export function InlineBarcodeSvg({ value, compact = false }: { value: string; compact?: boolean }) {
  const ref = useRef<SVGSVGElement | null>(null);

  useEffect(() => {
    if (ref.current && value) {
      try {
        renderCode128Svg(ref.current, value, compact);
      } catch {
        // ignore invalid barcode characters gracefully
      }
    }
  }, [value, compact]);

  return <svg ref={ref} className={compact ? 'h-8 max-w-[130px]' : 'mx-auto max-w-full'} />;
}

interface BarcodeLabelModalProps {
  product: Product;
  onClose: () => void;
}

export function BarcodeLabelModal({ product, onClose }: BarcodeLabelModalProps) {
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-navy-950/75 p-4">
      <div className="w-full max-w-md rounded-xl border border-steel-200 bg-white shadow-2xl">
        <div className="flex items-center justify-between border-b border-steel-200 bg-navy-900 px-5 py-3.5 text-white">
          <h3 className="font-display text-lg font-bold uppercase">Code 128 Barcode Label</h3>
          <button type="button" onClick={onClose} className="rounded p-1 text-steel-300 hover:bg-navy-800">
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="p-6">
          {/* Actual Barcode Label Layout */}
          <div className="overflow-hidden rounded-lg border-2 border-navy-900 bg-white text-center shadow-sm">
            <div className="bg-navy-900 py-2 font-display text-lg font-bold uppercase tracking-widest text-white">
              SSD ENGINEERS
            </div>
            <div className="space-y-1.5 p-4">
              <div className="text-sm font-bold text-navy-900">{product.name}</div>
              <div className="text-xs text-steel-600">{formatSpecLine(product)}</div>
              <div className="font-mono text-xs font-bold text-navy-900">SKU: {product.sku}</div>
              <div className="pt-2">
                <InlineBarcodeSvg value={product.barcode || product.sku} />
              </div>
            </div>
          </div>

          <div className="mt-5 grid grid-cols-2 gap-3">
            <button type="button" onClick={() => printBarcodeLabel(product)} className="btn-navy py-2.5 text-xs">
              <Printer className="h-4 w-4 text-accent-400" />
              <span>Print Barcode</span>
            </button>
            <button type="button" onClick={() => downloadBarcodeLabel(product)} className="btn-primary py-2.5 text-xs">
              <Download className="h-4 w-4" />
              <span>Download PNG</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
