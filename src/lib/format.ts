import type { Availability, Product } from '../types';

export const TIMEZONE = 'Asia/Kolkata';

const inr = new Intl.NumberFormat('en-IN', {
  style: 'currency',
  currency: 'INR',
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

const inrNumber = new Intl.NumberFormat('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const weightFmt = new Intl.NumberFormat('en-IN', { minimumFractionDigits: 0, maximumFractionDigits: 3 });

/** ₹3,000.00 */
export function formatINR(value: number): string {
  return inr.format(Number.isFinite(value) ? value : 0);
}

/** "Rs. 3,000.00" - for PDF output (standard PDF fonts have no ₹ glyph). */
export function formatINRText(value: number): string {
  return `Rs. ${inrNumber.format(Number.isFinite(value) ? value : 0)}`;
}

/** 1,234.5 */
export function formatWeight(kg: number): string {
  return weightFmt.format(Number.isFinite(kg) ? kg : 0);
}

/** 1.8 / 2 (trailing zeros removed) */
export function formatThickness(t: number | string): string {
  return String(Number(t));
}

/** "300 × 50 mm" (width × height) */
export function formatDimensions(p: Pick<Product, 'width_mm' | 'height_mm'>): string {
  return `${p.width_mm} × ${p.height_mm} mm`;
}

function partsIST(iso: string | Date) {
  const d = typeof iso === 'string' ? new Date(iso) : iso;
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone: TIMEZONE,
    day: '2-digit',
    month: 'long',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    hour12: true,
  }).formatToParts(d);
  const get = (t: string) => parts.find((p) => p.type === t)?.value ?? '';
  return {
    day: get('day'),
    month: get('month'),
    year: get('year'),
    hour: get('hour'),
    minute: get('minute'),
    dayPeriod: get('dayPeriod').toUpperCase(),
  };
}

/** "15 December 2026, 05:30 PM" in Asia/Kolkata */
export function formatDateTimeIST(iso: string | Date | null | undefined): string {
  if (!iso) return '—';
  const d = typeof iso === 'string' ? new Date(iso) : iso;
  if (Number.isNaN(d.getTime())) return '—';
  const p = partsIST(d);
  return `${Number(p.day)} ${p.month} ${p.year}, ${p.hour}:${p.minute} ${p.dayPeriod}`;
}

/** "15 December 2026" in Asia/Kolkata */
export function formatDateIST(iso: string | Date | null | undefined): string {
  if (!iso) return '—';
  const d = typeof iso === 'string' ? new Date(iso) : iso;
  if (Number.isNaN(d.getTime())) return '—';
  const p = partsIST(d);
  return `${Number(p.day)} ${p.month} ${p.year}`;
}

/** Value for <input type="datetime-local"> expressed in IST. */
export function toISTInputValue(date: Date = new Date()): string {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: TIMEZONE,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).formatToParts(date);
  const get = (t: string) => parts.find((p) => p.type === t)?.value ?? '00';
  const hour = get('hour') === '24' ? '00' : get('hour');
  return `${get('year')}-${get('month')}-${get('day')}T${hour}:${get('minute')}`;
}

/** Interprets a datetime-local value as IST and returns an ISO string. */
export function istInputToISO(value: string): string {
  return new Date(`${value}:00+05:30`).toISOString();
}

export const AVAILABILITY_LABELS: Record<Availability, string> = {
  in_stock: 'In Stock',
  limited_stock: 'Limited Stock',
  made_to_order: 'Made to Order',
  out_of_stock: 'Out of Stock',
};

export const AVAILABILITY_STYLES: Record<Availability, string> = {
  in_stock: 'bg-emerald-50 text-emerald-700 ring-emerald-600/20',
  limited_stock: 'bg-amber-50 text-amber-700 ring-amber-600/25',
  made_to_order: 'bg-navy-50 text-navy-700 ring-navy-600/20',
  out_of_stock: 'bg-red-50 text-red-700 ring-red-600/20',
};
