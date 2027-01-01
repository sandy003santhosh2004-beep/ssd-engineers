import type { CompanySettings, Product } from '../types';

/**
 * Initial product specification fallback used ONLY if Supabase env vars are missing.
 * Notice: `price_per_kg` is strictly `null` — no default or shared prices are ever
 * substituted. Each product's price is manually entered per product in Supabase.
 */

export const INITIAL_COMPANY: CompanySettings = {
  company_name: 'SSD Engineers',
  phone: '+91 63829 12011',
  whatsapp_number: '+91 63829 12011',
  email: null,
  address: null,
  logo_url: null,
};

const HEIGHT_WIDTHS: ReadonlyArray<{ height: number; widths: readonly number[] }> = [
  { height: 50, widths: [50, 75, 100, 150, 200, 250, 300, 350, 400, 450, 600, 750, 900, 1000] },
  { height: 75, widths: [75, 100, 150, 200, 250, 300, 350, 400, 450, 500, 600, 750, 900, 1000] },
  { height: 100, widths: [100, 150, 200, 250, 300, 350, 400, 450, 500, 550, 600, 750, 900, 1000] },
];

const THICKNESSES = [1.8, 2.0] as const;

export function buildSeedSpecificationProducts(): Product[] {
  const out: Product[] = [];
  for (const { height, widths } of HEIGHT_WIDTHS) {
    for (const thickness of THICKNESSES) {
      const thkLabel = String(Number(thickness));
      for (const width of widths) {
        const code = `PT-H${height}-W${width}-T${thkLabel}`;
        const sku = `SSD-PCT-${String(height).padStart(3, '0')}-${String(Math.round(thickness * 10)).padStart(3, '0')}-${String(width).padStart(3, '0')}`;
        const isLimited = width === 50 && height === 50 && thickness === 1.8;
        out.push({
          id: `seed-${code.toLowerCase()}`,
          product_code: code,
          sku,
          barcode: sku,
          name: `Perforated Cable Tray ${width} × ${height} mm`,
          category: 'Perforated Cable Tray',
          product_type: 'Perforated Cable Tray',
          material: null,
          width_mm: width,
          height_mm: height,
          thickness_mm: thickness,
          availability: isLimited ? 'limited_stock' : 'made_to_order',
          is_active: true,
          image_url: null,
          opening_stock: 0,
          current_stock: 0,
          minimum_stock: 0,
          stock_unit: 'pcs',
          specifications_notes: null,
          price_per_kg: null,
          price_updated_at: null,
        });
      }
    }
  }
  return out;
}

export function getHeightCategoryImage(heightMm: number): string {
  if (heightMm === 50) return '/images/tray-50.jpg';
  if (heightMm === 75) return '/images/tray-75.jpg';
  if (heightMm === 100) return '/images/tray-100.jpg';
  return '/images/finished-trays.jpg';
}
