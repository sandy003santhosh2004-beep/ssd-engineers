import type { CustomerDetails, QuoteLine } from '../types';
import { formatDimensions, formatINR, formatThickness, formatWeight } from './format';
import { lineSubtotal, quoteTotals } from './quote';

/** "+91 63829 12011" -> "916382912011" (wa.me requires digits only, with country code). */
export function normalizePhoneDigits(phone: string, defaultCountryCode = '91'): string {
  let digits = phone.replace(/\D/g, '');
  if (digits.startsWith('00')) digits = digits.slice(2);
  if (digits.length === 11 && digits.startsWith('0')) digits = digits.slice(1);
  if (digits.length === 10) digits = defaultCountryCode + digits;
  return digits;
}

export function whatsappLink(phone: string, message?: string): string {
  const base = `https://wa.me/${normalizePhoneDigits(phone)}`;
  return message ? `${base}?text=${encodeURIComponent(message)}` : base;
}

export function telLink(phone: string): string {
  return `tel:+${normalizePhoneDigits(phone)}`;
}

export interface QuoteMessageInput {
  customer: Pick<CustomerDetails, 'name' | 'phone' | 'company'>;
  lines: QuoteLine[];
  quotationNumber?: string;
  companyName?: string;
}

/** Prepares the WhatsApp enquiry text using each product's independent price per kg. */
export function buildQuoteWhatsAppMessage({
  customer,
  lines,
  quotationNumber,
  companyName = 'SSD Engineers',
}: QuoteMessageInput): string {
  const totals = quoteTotals(lines);
  const out: string[] = [];
  out.push(`Hello ${companyName}, I would like a quotation for perforated cable trays.`);
  out.push('');
  if (quotationNumber) out.push(`Estimate No: ${quotationNumber}`);
  out.push(`Customer Name: ${customer.name?.trim() || '-'}`);
  if (customer.company?.trim()) out.push(`Company: ${customer.company.trim()}`);
  if (customer.phone?.trim()) out.push(`Phone: ${customer.phone.trim()}`);
  out.push('');
  out.push('Selected Products:');
  lines.forEach((l, i) => {
    const p = l.product;
    const rateText = p.price_per_kg !== null ? `${formatINR(p.price_per_kg)}/kg` : 'Price on request';
    const subText = p.price_per_kg !== null ? formatINR(lineSubtotal(l.weightKg, p.price_per_kg)) : '-';
    out.push(
      `${i + 1}. ${p.name || `Perforated Cable Tray ${formatDimensions(p)}`}${p.material ? ` (${p.material})` : ''}` +
        `\n   Width: ${p.width_mm} mm | Height: ${p.height_mm} mm | Thickness: ${formatThickness(p.thickness_mm)} mm` +
        `\n   Weight: ${formatWeight(l.weightKg)} kg | Price: ${rateText} | Est.: ${subText}`,
    );
  });
  out.push('');
  out.push(`Total Weight: ${formatWeight(totals.totalWeightKg)} kg`);
  out.push(`Estimated Amount: ${formatINR(totals.grandTotal)} (excl. GST)`);
  out.push('');
  out.push('Please confirm the final price and availability.');
  return out.join('\n');
}
