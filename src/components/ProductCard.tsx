import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Check, Phone, Plus, Scale } from 'lucide-react';
import type { Product } from '../types';
import {
  AVAILABILITY_LABELS,
  AVAILABILITY_STYLES,
  formatDimensions,
  formatINR,
  formatThickness,
  formatWeight,
} from '../lib/format';
import { lineSubtotal, NO_PRICE_MESSAGE, parseWeight } from '../lib/quote';
import { useQuoteCart } from '../context/QuoteCartContext';

interface ProductCardProps {
  product: Product;
}

export function ProductCard({ product }: ProductCardProps) {
  const { addOrUpdateLine, getLineWeight } = useQuoteCart();
  const existingWeight = getLineWeight(product.id);

  const [weightInput, setWeightInput] = useState<string>(existingWeight ? String(existingWeight) : '');
  const [fieldError, setFieldError] = useState<string | null>(null);
  const [justAdded, setJustAdded] = useState(false);

  const hasPrice = product.price_per_kg !== null && product.price_per_kg > 0;
  const parsed = parseWeight(weightInput);
  const previewSubtotal = hasPrice && parsed ? lineSubtotal(parsed, product.price_per_kg) : null;
  const isOutOfStock = product.availability === 'out_of_stock';

  function handleAdd(e: React.FormEvent) {
    e.preventDefault();
    if (isOutOfStock || !hasPrice) return;
    const validWeight = parseWeight(weightInput);
    if (!validWeight) {
      setFieldError('Enter a valid weight in kg (greater than 0).');
      return;
    }
    setFieldError(null);
    addOrUpdateLine(product, validWeight, 'set');
    setJustAdded(true);
    window.setTimeout(() => setJustAdded(false), 1800);
  }

  return (
    <div className="group relative flex flex-col justify-between rounded-xl border border-steel-200 bg-white p-5 shadow-card transition duration-200 hover:-translate-y-0.5 hover:border-navy-600/40 hover:shadow-lift">
      {existingWeight !== null && hasPrice && (
        <div className="mb-3 flex items-center justify-between rounded-md bg-accent-50 px-2.5 py-1 text-xs font-semibold text-accent-700 ring-1 ring-accent-500/25">
          <span>In Quotation: {formatWeight(existingWeight)} kg</span>
          <span>{formatINR(lineSubtotal(existingWeight, product.price_per_kg))}</span>
        </div>
      )}

      <div>
        <div className="flex items-start justify-between gap-2">
          <div>
            <div className="flex items-center gap-1.5">
              <span className="font-mono text-[11px] font-medium uppercase tracking-wider text-steel-500">
                {product.product_code}
              </span>
              {product.material && (
                <span className="rounded bg-steel-100 px-1.5 py-0.5 text-[10px] font-bold uppercase text-navy-800">
                  {product.material}
                </span>
              )}
            </div>
            <h3 className="mt-0.5 font-display text-2xl font-bold tracking-tight text-navy-900">
              {formatDimensions(product)}
            </h3>
          </div>
          <span
            className={`inline-flex shrink-0 items-center rounded-full px-2.5 py-0.5 text-xs font-semibold ring-1 ring-inset ${
              AVAILABILITY_STYLES[product.availability]
            }`}
          >
            {AVAILABILITY_LABELS[product.availability]}
          </span>
        </div>

        <div className="mt-3 grid grid-cols-3 gap-2 rounded-lg bg-steel-50 p-2.5 text-xs ring-1 ring-steel-200/70">
          <div>
            <div className="text-[10px] font-medium uppercase text-steel-500">Width</div>
            <div className="font-semibold text-navy-900">{product.width_mm} mm</div>
          </div>
          <div>
            <div className="text-[10px] font-medium uppercase text-steel-500">Height</div>
            <div className="font-semibold text-navy-900">{product.height_mm} mm</div>
          </div>
          <div>
            <div className="text-[10px] font-medium uppercase text-steel-500">Thickness</div>
            <div className="font-semibold text-navy-900">{formatThickness(product.thickness_mm)} mm thick</div>
          </div>
        </div>

        <div className="mt-3 flex items-baseline justify-between border-t border-steel-100 pt-3">
          <span className="text-xs font-medium text-steel-500">Product Price</span>
          {hasPrice ? (
            <span className="text-sm font-bold text-navy-900">{formatINR(product.price_per_kg!)}/kg</span>
          ) : (
            <span className="text-xs font-semibold text-amber-700">On Request</span>
          )}
        </div>
      </div>

      {hasPrice ? (
        <form onSubmit={handleAdd} className="mt-4 space-y-2.5">
          <div>
            <label htmlFor={`weight-${product.id}`} className="sr-only">
              Enter weight in kg for {formatDimensions(product)}
            </label>
            <div className="relative">
              <Scale className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-steel-400" />
              <input
                id={`weight-${product.id}`}
                type="number"
                inputMode="decimal"
                step="0.001"
                min="0.001"
                max="100000"
                disabled={isOutOfStock}
                value={weightInput}
                onChange={(e) => {
                  setWeightInput(e.target.value);
                  if (fieldError) setFieldError(null);
                }}
                placeholder="Enter weight in kg"
                className="input-field pl-9 pr-11"
              />
              <span className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-xs font-semibold text-steel-500">
                kg
              </span>
            </div>
            {fieldError && <p className="mt-1 text-xs font-medium text-red-600">{fieldError}</p>}
            {previewSubtotal !== null && !fieldError && (
              <p className="mt-1 flex items-center justify-between text-xs text-steel-600">
                <span>Est. Subtotal:</span>
                <span className="font-semibold text-navy-900">{formatINR(previewSubtotal)}</span>
              </p>
            )}
          </div>

          <button
            type="submit"
            disabled={isOutOfStock}
            className={`w-full ${
              justAdded
                ? 'inline-flex items-center justify-center gap-2 rounded-md bg-emerald-600 px-4 py-2.5 text-sm font-semibold text-white shadow-sm'
                : existingWeight !== null
                  ? 'btn-navy'
                  : 'btn-primary'
            }`}
          >
            {justAdded ? (
              <>
                <Check className="h-4 w-4" />
                Added to Quotation
              </>
            ) : existingWeight !== null ? (
              <>
                <Check className="h-4 w-4" />
                Update in Quotation
              </>
            ) : (
              <>
                <Plus className="h-4 w-4" />
                Add to Quotation
              </>
            )}
          </button>
        </form>
      ) : (
        <div className="mt-4 space-y-2.5 rounded-lg border border-amber-200 bg-amber-50/70 p-3 text-center">
          <p className="text-xs font-medium leading-relaxed text-amber-950">{NO_PRICE_MESSAGE}</p>
          <Link to="/contact" className="btn-outline w-full py-2 text-xs">
            <Phone className="h-3.5 w-3.5 text-accent-600" />
            <span>Contact for Quotation</span>
          </Link>
        </div>
      )}
    </div>
  );
}
