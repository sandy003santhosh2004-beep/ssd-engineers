import type { QuoteLine } from '../types';

/**
 * Product-wise independent estimate maths.
 * Every line uses ONLY its own `product.price_per_kg`. No global/default price
 * is ever substituted. Authoritative calculation is performed on the server
 * in `public.create_quotation`.
 */

export const MAX_WEIGHT_KG = 100000;
export const NO_PRICE_MESSAGE = 'Price not available. Please contact us for a quotation.';

export function roundWeight(kg: number): number {
  return Math.round(kg * 1000) / 1000;
}

/** Subtotal = weight (kg) × that product's price (₹/kg), computed in integer paise to avoid float drift. */
export function lineSubtotal(weightKg: number, pricePerKg: number | null | undefined): number {
  if (!(weightKg > 0) || !(pricePerKg && pricePerKg > 0)) return 0;
  const grams = Math.round(weightKg * 1000);
  const paisePerKg = Math.round(pricePerKg * 100);
  const paise = Math.round((grams * paisePerKg) / 1000);
  return paise / 100;
}

export interface QuoteTotals {
  totalWeightKg: number;
  grandTotal: number;
  lines: { productId: string; weightKg: number; pricePerKg: number; subtotal: number }[];
}

export function quoteTotals(lines: QuoteLine[]): QuoteTotals {
  const computed = lines.map((l) => {
    const price = l.product.price_per_kg ?? 0;
    return {
      productId: l.product.id,
      weightKg: roundWeight(l.weightKg),
      pricePerKg: price,
      subtotal: lineSubtotal(l.weightKg, price),
    };
  });
  const grams = computed.reduce((s, l) => s + Math.round(l.weightKg * 1000), 0);
  const paise = computed.reduce((s, l) => s + Math.round(l.subtotal * 100), 0);
  return { totalWeightKg: grams / 1000, grandTotal: paise / 100, lines: computed };
}

/** Parses a user-entered weight; returns null when invalid. */
export function parseWeight(input: string | number): number | null {
  const n = typeof input === 'number' ? input : Number(String(input).replace(/,/g, '').trim());
  if (!Number.isFinite(n) || n <= 0 || n > MAX_WEIGHT_KG) return null;
  const rounded = roundWeight(n);
  return rounded > 0 ? rounded : null;
}
