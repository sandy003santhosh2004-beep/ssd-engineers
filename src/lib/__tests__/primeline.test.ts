import { describe, expect, it } from 'vitest';
import { filterProducts, groupByHeight, groupByHeightAndThickness, DEFAULT_FILTERS } from '../catalogue';
import { formatDateTimeIST, formatDimensions, formatINR, formatINRText, istInputToISO, toISTInputValue } from '../format';
import { buildQuotationPdf, ESTIMATE_STAMP } from '../pdf';
import { lineSubtotal, NO_PRICE_MESSAGE, parseWeight, quoteTotals } from '../quote';
import { getStockLevel, parseImportRows, previewProductSku } from '../productManagement';
import { buildSeedSpecificationProducts, INITIAL_COMPANY } from '../seedSpec';
import { validateEmail, validateName, validateOptionalNumber, validatePhone } from '../validation';
import { buildQuoteWhatsAppMessage, normalizePhoneDigits, telLink, whatsappLink } from '../whatsapp';
import type { Product, Quotation } from '../../types';

describe('SSD Engineers catalogue & filtering', () => {
  const products = buildSeedSpecificationProducts();

  it('contains all supplied height categories (50, 75, 100 mm) and both thicknesses (1.8 & 2 mm)', () => {
    const categories = groupByHeight(products);
    expect(categories.map((c) => c.height)).toEqual([50, 75, 100]);

    expect(categories[0].widths).toEqual([50, 75, 100, 150, 200, 250, 300, 350, 400, 450, 600, 750, 900, 1000]);
    expect(categories[1].widths).toEqual([75, 100, 150, 200, 250, 300, 350, 400, 450, 500, 600, 750, 900, 1000]);
    expect(categories[2].widths).toEqual([100, 150, 200, 250, 300, 350, 400, 450, 500, 550, 600, 750, 900, 1000]);

    for (const cat of categories) {
      expect(cat.thicknesses).toEqual([1.8, 2]);
      expect(cat.products).toHaveLength(28);
    }
  });

  it('starts with no default/shared prices (price_per_kg = null) and displays exact contact message', () => {
    expect(products.every((p) => p.price_per_kg === null)).toBe(true);
    expect(NO_PRICE_MESSAGE).toBe('Price not available. Please contact us for a quotation.');
  });

  it('automatically derives new height categories added by admin without code changes', () => {
    const extra: Product = {
      id: 'custom-150',
      product_code: 'PT-H150-W300-T2',
      sku: 'SSD-PCT-150-020-300',
      barcode: 'SSD-PCT-150-020-300',
      name: 'Perforated Cable Tray 300 × 150 mm',
      category: 'Perforated Cable Tray',
      material: 'GI',
      width_mm: 300,
      height_mm: 150,
      thickness_mm: 2,
      availability: 'made_to_order',
      is_active: true,
      opening_stock: 0,
      current_stock: 0,
      minimum_stock: 0,
      stock_unit: 'pcs',
      price_per_kg: 145,
    };
    const cats = groupByHeight([...products, extra]);
    expect(cats.map((c) => c.height)).toEqual([50, 75, 100, 150]);
  });

  it('filters by height, thickness, width prefix, and availability accurately', () => {
    const h50t18 = filterProducts(products, { ...DEFAULT_FILTERS, height: 50, thickness: 1.8 });
    expect(h50t18).toHaveLength(14);
    expect(formatDimensions(h50t18[0])).toBe('50 × 50 mm');
    expect(formatDimensions(h50t18[13])).toBe('1000 × 50 mm');

    const w300 = filterProducts(products, { ...DEFAULT_FILTERS, width: '300' });
    expect(w300).toHaveLength(6);

    const limitedOnly = filterProducts(products, { ...DEFAULT_FILTERS, availability: 'limited_stock' });
    expect(limitedOnly).toHaveLength(1);

    const groups = groupByHeightAndThickness(w300);
    expect(groups).toHaveLength(6);
  });
});

describe('Product-wise independent pricing & calculations', () => {
  it('calculates each product independently with its own price_per_kg', () => {
    const products = buildSeedSpecificationProducts();
    const productA: Product = {
      ...products.find((p) => p.width_mm === 50 && p.height_mm === 50 && p.thickness_mm === 1.8)!,
      material: 'MS',
      price_per_kg: 120,
    };
    const productB: Product = {
      ...products.find((p) => p.width_mm === 75 && p.height_mm === 50 && p.thickness_mm === 1.8)!,
      material: 'MS',
      price_per_kg: 125,
    };

    expect(lineSubtotal(10, productA.price_per_kg)).toBe(1200);
    expect(lineSubtotal(20, productB.price_per_kg)).toBe(2500);

    const totals = quoteTotals([
      { product: productA, weightKg: 10 },
      { product: productB, weightKg: 20 },
    ]);
    expect(totals.totalWeightKg).toBe(30);
    expect(totals.grandTotal).toBe(3700);
    expect(totals.lines[0].pricePerKg).toBe(120);
    expect(totals.lines[1].pricePerKg).toBe(125);
  });

  it('never substitutes a default price when a product has no price', () => {
    expect(lineSubtotal(25, null)).toBe(0);
    expect(lineSubtotal(25, undefined)).toBe(0);
  });

  it('formats INR and IST timestamps accurately', () => {
    expect(formatINR(120000)).toBe('₹1,20,000.00');
    expect(formatINRText(3700)).toBe('Rs. 3,700.00');
    expect(formatDateTimeIST('2026-12-15T17:30:00+05:30')).toBe('15 December 2026, 05:30 PM');

    const iso = istInputToISO('2026-12-15T17:30');
    expect(toISTInputValue(new Date(iso))).toBe('2026-12-15T17:30');
  });

  it('validates user-entered weights cleanly', () => {
    expect(parseWeight('25')).toBe(25);
    expect(parseWeight('12.3456')).toBe(12.346);
    expect(parseWeight('0')).toBeNull();
    expect(parseWeight('-10')).toBeNull();
    expect(parseWeight('abc')).toBeNull();
    expect(parseWeight('100001')).toBeNull();
  });
});

describe('WhatsApp, validation, and multi-rate PDF quotation generation', () => {
  const products = buildSeedSpecificationProducts();
  const pA: Product = {
    ...products.find((p) => p.width_mm === 300 && p.height_mm === 50 && p.thickness_mm === 1.8)!,
    material: 'MS',
    price_per_kg: 120,
  };
  const pB: Product = {
    ...products.find((p) => p.width_mm === 100 && p.height_mm === 75 && p.thickness_mm === 2)!,
    material: 'GI',
    price_per_kg: 145,
  };

  it('generates WhatsApp message showing each product’s independent price', () => {
    expect(normalizePhoneDigits('+91 63829 12011')).toBe('916382912011');
    expect(telLink('+91 63829 12011')).toBe('tel:+916382912011');

    const msg = buildQuoteWhatsAppMessage({
      customer: { name: 'Ravi Kumar', phone: '+91 98765 43210', company: 'Kumar Electricals' },
      lines: [
        { product: pA, weightKg: 10 },
        { product: pB, weightKg: 10 },
      ],
      quotationNumber: 'PLT-20270101-01001',
      companyName: INITIAL_COMPANY.company_name,
    });
    expect(msg).toContain('₹120.00/kg');
    expect(msg).toContain('₹145.00/kg');
    expect(msg).toContain('Total Weight: 20 kg');
    expect(msg).toContain('₹2,650.00');
    expect(whatsappLink(INITIAL_COMPANY.whatsapp_number, msg)).toMatch(/^https:\/\/wa\.me\/916382912011\?text=/);
  });

  it('validates customer contact inputs', () => {
    expect(validateName('')).toBeTruthy();
    expect(validateName('Ravi Kumar')).toBeUndefined();
    expect(validatePhone('+91 98765 43210')).toBeUndefined();
    expect(validatePhone('12345')).toBeTruthy();
    expect(validateEmail('sales@ssdengineers.com')).toBeUndefined();
    expect(validateEmail('invalid-email')).toBeTruthy();
    expect(validateOptionalNumber('300', { min: 10, max: 3000, label: 'Width' })).toBeUndefined();
    expect(validateOptionalNumber('5000', { min: 10, max: 3000, label: 'Width' })).toBeTruthy();
  });

  it('generates a valid A4 PDF with per-product price snapshots', async () => {
    const quotation: Quotation = {
      id: '11111111-1111-4111-8111-111111111111',
      quotation_number: 'PLT-20270101-01001',
      customer_name: 'Ravi Kumar',
      customer_phone: '+91 98765 43210',
      customer_email: 'ravi@example.com',
      customer_company: 'Kumar Electricals',
      total_weight_kg: 20,
      rate_per_kg: null,
      rate_effective_at: null,
      currency: 'INR',
      grand_total: 2650,
      created_at: '2027-01-01T10:00:00+05:30',
      items: [
        {
          line_no: 1,
          product_id: pA.id,
          product_name: pA.name,
          product_code: pA.product_code,
          material: 'MS',
          width_mm: 300,
          height_mm: 50,
          thickness_mm: 1.8,
          availability: 'made_to_order',
          weight_kg: 10,
          rate_per_kg: 120,
          subtotal: 1200,
        },
        {
          line_no: 2,
          product_id: pB.id,
          product_name: pB.name,
          product_code: pB.product_code,
          material: 'GI',
          width_mm: 100,
          height_mm: 75,
          thickness_mm: 2,
          availability: 'made_to_order',
          weight_kg: 10,
          rate_per_kg: 145,
          subtotal: 1450,
        },
      ],
    };

    const doc = await buildQuotationPdf({ quotation, company: INITIAL_COMPANY });
    expect(doc.getNumberOfPages()).toBe(1);
    expect(doc.output().startsWith('%PDF-')).toBe(true);
    expect(ESTIMATE_STAMP).toBe('ESTIMATE – SUBJECT TO FINAL CONFIRMATION');
  });
});

describe('Product Management Upgrade (SKU, Stock Levels, Import Validation)', () => {
  it('generates exact SSD-CAT-HHH-TTT-WWW SKU format', () => {
    const cats = [{ id: '1', name: 'Perforated Cable Tray', code: 'PCT' }];
    expect(previewProductSku('Perforated Cable Tray', 50, 1.8, 50, cats)).toBe('SSD-PCT-050-018-050');
    expect(previewProductSku('Perforated Cable Tray', 50, 1.8, 100, cats)).toBe('SSD-PCT-050-018-100');
    expect(previewProductSku('Perforated Cable Tray', 75, 2, 150, cats)).toBe('SSD-PCT-075-020-150');
  });

  it('classifies In Stock, Low Stock, and Out of Stock accurately', () => {
    expect(getStockLevel({ current_stock: 0, minimum_stock: 5 })).toBe('out_of_stock');
    expect(getStockLevel({ current_stock: 5, minimum_stock: 10 })).toBe('low_stock');
    expect(getStockLevel({ current_stock: 25, minimum_stock: 10 })).toBe('in_stock');
  });

  it('validates Excel/CSV import rows for missing names, duplicate SKUs, invalid prices & stock', () => {
    const existing = buildSeedSpecificationProducts();
    const parsed = parseImportRows(
      [
        { 'Product Name': '', 'Height (mm)': 50, 'Width (mm)': 120, 'Thickness (mm)': 2 },
        {
          'Product Name': 'Dup SKU Tray',
          SKU: 'SSD-PCT-050-018-050',
          'Height (mm)': 125,
          'Width (mm)': 200,
          'Thickness (mm)': 2,
        },
        {
          'Product Name': 'Bad Price Tray',
          'Height (mm)': 125,
          'Width (mm)': 200,
          'Thickness (mm)': 2,
          'Price per kg (INR)': -10,
        },
        {
          'Product Name': 'Bad Stock Tray',
          'Height (mm)': 125,
          'Width (mm)': 200,
          'Thickness (mm)': 2,
          'Current Stock': -5,
        },
        {
          'Product Name': 'Bad Category Tray',
          Category: 'Cable Raceway',
          'Height (mm)': 125,
          'Width (mm)': 200,
          'Thickness (mm)': 2,
        },
        {
          'Product Name': 'Perforated Cable Tray 125 × 200 mm GI',
          Category: 'Perforated Cable Tray',
          Material: 'GI',
          Finish: 'Pre-Galvanized',
          'Length (mm)': 2500,
          'Height (mm)': 125,
          'Width (mm)': 200,
          'Thickness (mm)': 2,
          'Price per kg (INR)': 155,
          'Current Stock': 30,
          'Minimum Stock': 10,
        },
      ],
      existing,
    );
    expect(parsed.validItems).toHaveLength(1);
    expect(parsed.validationErrors).toHaveLength(5);
  });
});
