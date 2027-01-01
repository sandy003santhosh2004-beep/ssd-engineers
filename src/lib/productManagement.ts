import JsBarcode from 'jsbarcode';
import * as XLSX from 'xlsx';
import type { Availability, BatchProductInput, Product, ProductCategory } from '../types';
import { formatThickness } from './format';

export type StockLevel = 'in_stock' | 'low_stock' | 'out_of_stock';

export function getStockLevel(p: Pick<Product, 'current_stock' | 'minimum_stock'>): StockLevel {
  if (p.current_stock <= 0) return 'out_of_stock';
  if (p.minimum_stock > 0 && p.current_stock <= p.minimum_stock) return 'low_stock';
  return 'in_stock';
}

export const STOCK_LEVEL_LABELS: Record<StockLevel, string> = {
  in_stock: 'In Stock',
  low_stock: 'Low Stock',
  out_of_stock: 'Out of Stock',
};

export const STOCK_LEVEL_STYLES: Record<StockLevel, string> = {
  in_stock: 'bg-emerald-50 text-emerald-700 ring-emerald-600/20',
  low_stock: 'bg-amber-50 text-amber-800 ring-amber-600/25',
  out_of_stock: 'bg-red-50 text-red-700 ring-red-600/20',
};

/** Client-side preview matching `public.generate_product_sku` in Postgres. */
export function previewProductSku(
  category: string,
  heightMm: number,
  thicknessMm: number,
  widthMm: number,
  categories: ProductCategory[] = [],
): string {
  const matched = categories.find((c) => c.name.toLowerCase() === category.trim().toLowerCase());
  let code = matched?.code ?? '';
  if (!code) {
    const clean = category.replace(/[^A-Za-z0-9 ]/g, '').trim().toUpperCase();
    const words = clean.split(/\s+/).filter(Boolean);
    code = words.map((w) => w[0]).join('');
    if (code.length < 2) code = clean.replace(/\s+/g, '').slice(0, 3);
    code = (code || 'PRD').slice(0, 6);
  }
  const h = String(Math.max(0, Math.round(heightMm))).padStart(3, '0');
  const t = String(Math.max(0, Math.round(thicknessMm * 10))).padStart(3, '0');
  const w = String(Math.max(0, Math.round(widthMm))).padStart(3, '0');
  return `SSD-${code}-${h}-${t}-${w}`;
}

export function formatSpecLine(
  p: Pick<Product, 'height_mm' | 'width_mm' | 'thickness_mm' | 'length_mm' | 'material' | 'finish'>,
): string {
  const dims = `${p.height_mm} × ${p.width_mm} × ${formatThickness(p.thickness_mm)} mm${p.length_mm ? ` × ${p.length_mm} mm L` : ''}`;
  return [p.material, p.finish, dims].filter(Boolean).join(' · ');
}

/** Renders a Code 128 barcode onto an SVG element. */
export function renderCode128Svg(svgEl: SVGSVGElement, value: string, compact = false) {
  JsBarcode(svgEl, value, {
    format: 'CODE128',
    displayValue: !compact,
    width: compact ? 1.15 : 1.8,
    height: compact ? 28 : 54,
    margin: compact ? 2 : 8,
    fontSize: 12,
    lineColor: '#0a1a33',
    background: '#ffffff',
  });
}

/** Generates a printable/downloadable PNG data URL containing the complete SSD ENGINEERS barcode label. */
export function createBarcodeLabelDataUrl(product: Product): string {
  const barcodeCanvas = document.createElement('canvas');
  JsBarcode(barcodeCanvas, product.barcode || product.sku, {
    format: 'CODE128',
    displayValue: false,
    width: 2.2,
    height: 76,
    margin: 6,
    lineColor: '#0a1a33',
    background: '#ffffff',
  });

  const width = Math.max(460, barcodeCanvas.width + 64);
  const height = 250;
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas 2D context unavailable.');

  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, width, height);

  ctx.strokeStyle = '#0a1a33';
  ctx.lineWidth = 3;
  ctx.strokeRect(8, 8, width - 16, height - 16);

  ctx.fillStyle = '#0a1a33';
  ctx.fillRect(8, 8, width - 16, 36);

  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 18px Inter, Arial, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('SSD ENGINEERS', width / 2, 32);

  ctx.fillStyle = '#0a1a33';
  ctx.font = 'bold 16px Inter, Arial, sans-serif';
  ctx.fillText(product.name.slice(0, 44), width / 2, 68);

  ctx.fillStyle = '#485364';
  ctx.font = '13px Inter, Arial, sans-serif';
  ctx.fillText(`Specs: ${formatSpecLine(product)}`, width / 2, 90);

  ctx.fillStyle = '#0a1a33';
  ctx.font = 'bold 13px monospace';
  ctx.fillText(`SKU: ${product.sku}`, width / 2, 112);

  const bx = Math.round((width - barcodeCanvas.width) / 2);
  ctx.drawImage(barcodeCanvas, bx, 124);

  ctx.fillStyle = '#0a1a33';
  ctx.font = '12px monospace';
  ctx.fillText(product.barcode || product.sku, width / 2, 224);

  return canvas.toDataURL('image/png');
}

export function downloadBarcodeLabel(product: Product) {
  const dataUrl = createBarcodeLabelDataUrl(product);
  const a = document.createElement('a');
  a.href = dataUrl;
  a.download = `${product.sku}-barcode-label.png`;
  a.click();
}

export function printBarcodeLabel(product: Product) {
  const dataUrl = createBarcodeLabelDataUrl(product);
  const win = window.open('', '_blank', 'noopener,noreferrer,width=540,height=380');
  if (!win) return;

  const doc = win.document;
  doc.title = `${product.sku} Barcode Label`;

  const style = doc.createElement('style');
  style.textContent =
    'body{margin:0;display:flex;align-items:center;justify-content:center;min-height:100vh;background:#fff}img{max-width:100%;height:auto}@media print{@page{margin:6mm}}';
  doc.head.appendChild(style);

  const img = doc.createElement('img');
  img.src = dataUrl;
  img.alt = product.sku;
  img.addEventListener('load', () => {
    win.print();
    win.onafterprint = () => win.close();
  });
  doc.body.appendChild(img);
}

// ---------------------------------------------------------------------------
// Excel (.xlsx) & CSV Export / Import
// ---------------------------------------------------------------------------
function productsToExportRows(products: Product[]) {
  return products.map((p) => ({
    SKU: p.sku,
    Barcode: p.barcode,
    'Product Name': p.name,
    Category: p.category,
    'Product Type': p.product_type ?? p.category,
    Material: p.material ?? '',
    Finish: p.finish ?? '',
    'Length (mm)': p.length_mm ?? '',
    'Height (mm)': p.height_mm,
    'Width (mm)': p.width_mm,
    'Thickness (mm)': Number(p.thickness_mm),
    'Price per kg (INR)': p.price_per_kg ?? '',
    'Opening Stock': p.opening_stock,
    'Current Stock': p.current_stock,
    'Minimum Stock': p.minimum_stock,
    'Stock Unit': p.stock_unit,
    Availability: p.availability,
    Status: p.is_active ? 'Active' : 'Inactive',
    'Specifications Notes': p.specifications_notes ?? '',
  }));
}

export function exportProductsExcel(products: Product[], filename = 'ssd-engineers-products.xlsx') {
  const ws = XLSX.utils.json_to_sheet(productsToExportRows(products));
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, 'Products');
  XLSX.writeFile(wb, filename);
}

export function exportProductsCsv(products: Product[], filename = 'ssd-engineers-products.csv') {
  const ws = XLSX.utils.json_to_sheet(productsToExportRows(products));
  const csv = XLSX.utils.sheet_to_csv(ws);
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

export function downloadImportTemplate() {
  const sample = [
    {
      SKU: '',
      'Product Name': 'Perforated Cable Tray 150 × 75 mm',
      Category: 'Perforated Cable Tray',
      'Product Type': 'Perforated Cable Tray',
      Material: 'GI',
      Finish: 'Pre-Galvanized',
      'Length (mm)': 2500,
      'Height (mm)': 75,
      'Width (mm)': 150,
      'Thickness (mm)': 2,
      'Price per kg (INR)': '',
      'Opening Stock': 20,
      'Current Stock': 20,
      'Minimum Stock': 5,
      'Stock Unit': 'pcs',
      Availability: 'in_stock',
      Status: 'Active',
      'Specifications Notes': '',
    },
  ];
  const ws = XLSX.utils.json_to_sheet(sample);
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, 'ImportTemplate');
  XLSX.writeFile(wb, 'ssd-engineers-product-import-template.xlsx');
}

export interface ParsedImportResult {
  validItems: BatchProductInput[];
  validationErrors: { row: number; sku: string | null; message: string }[];
}

function getCol(row: Record<string, unknown>, ...keys: string[]): string {
  for (const k of keys) {
    for (const rk of Object.keys(row)) {
      if (rk.trim().toLowerCase() === k.toLowerCase()) {
        const val = row[rk];
        return val === null || val === undefined ? '' : String(val).trim();
      }
    }
  }
  return '';
}

const VALID_AVAIL: Availability[] = ['in_stock', 'limited_stock', 'made_to_order', 'out_of_stock'];

export function parseImportRows(
  rawRows: Record<string, unknown>[],
  existingProducts: Product[],
): ParsedImportResult {
  const existingSkus = new Set(existingProducts.map((p) => p.sku.toUpperCase()));
  const existingConfigs = new Set(
    existingProducts.map(
      (p) =>
        `${p.category.toLowerCase()}|${p.width_mm}|${p.height_mm}|${Number(p.thickness_mm)}|${p.length_mm ?? 0}|${(p.material ?? '').toLowerCase()}|${(p.finish ?? '').toLowerCase()}`,
    ),
  );
  const seenSkus = new Set<string>();
  const seenConfigs = new Set<string>();

  const validItems: BatchProductInput[] = [];
  const validationErrors: { row: number; sku: string | null; message: string }[] = [];

  rawRows.forEach((raw, idx) => {
    const rowNum = idx + 2; // 1-indexed + header row
    const name = getCol(raw, 'Product Name', 'Name', 'product_name');
    const sku = getCol(raw, 'SKU', 'sku').toUpperCase().replace(/\s+/g, '-') || null;
    const category = getCol(raw, 'Category', 'category') || 'Perforated Cable Tray';
    if (category.toLowerCase() !== 'perforated cable tray') {
      validationErrors.push({
        row: rowNum,
        sku,
        message: `Unsupported category "${category}". Only Perforated Cable Tray is allowed.`,
      });
      return;
    }
    const productType = getCol(raw, 'Product Type', 'Type', 'product_type') || 'Perforated Cable Tray';
    const material = getCol(raw, 'Material', 'material') || null;
    const finish = getCol(raw, 'Finish', 'finish') || null;
    const lengthStr = getCol(raw, 'Length (mm)', 'Length', 'length_mm');
    const heightStr = getCol(raw, 'Height (mm)', 'Height', 'height_mm');
    const widthStr = getCol(raw, 'Width (mm)', 'Width', 'width_mm');
    const thicknessStr = getCol(raw, 'Thickness (mm)', 'Thickness', 'thickness_mm');
    const priceStr = getCol(raw, 'Price per kg (INR)', 'Price', 'price_per_kg', 'Selling Price');
    const openingStr = getCol(raw, 'Opening Stock', 'opening_stock');
    const currentStr = getCol(raw, 'Current Stock', 'Stock', 'Stock Quantity', 'current_stock');
    const minStr = getCol(raw, 'Minimum Stock', 'minimum_stock');
    const stockUnit = getCol(raw, 'Stock Unit', 'Unit', 'stock_unit') || 'pcs';
    const availRaw = getCol(raw, 'Availability', 'availability').toLowerCase().replace(/\s+/g, '_');
    const statusRaw = getCol(raw, 'Status', 'status', 'is_active').toLowerCase();
    const specsNotes = getCol(raw, 'Specifications Notes', 'Notes', 'specifications_notes') || null;

    if (!name) {
      validationErrors.push({ row: rowNum, sku, message: 'Missing Product Name.' });
      return;
    }

    const height = Math.round(Number(heightStr));
    const width = Math.round(Number(widthStr));
    const thickness = Number(thicknessStr);
    if (!Number.isFinite(height) || height < 10 || height > 1000) {
      validationErrors.push({ row: rowNum, sku, message: 'Invalid Height (must be 10–1000 mm).' });
      return;
    }
    if (!Number.isFinite(width) || width < 10 || width > 3000) {
      validationErrors.push({ row: rowNum, sku, message: 'Invalid Width (must be 10–3000 mm).' });
      return;
    }
    if (!Number.isFinite(thickness) || thickness <= 0 || thickness > 10) {
      validationErrors.push({ row: rowNum, sku, message: 'Invalid Thickness (must be 0.1–10 mm).' });
      return;
    }

    let lengthMm: number | null = null;
    if (lengthStr !== '') {
      const l = Math.round(Number(lengthStr));
      if (!Number.isFinite(l) || l < 100 || l > 12000) {
        validationErrors.push({ row: rowNum, sku, message: 'Invalid Length (must be 100–12000 mm).' });
        return;
      }
      lengthMm = l;
    }

    let price: number | null = null;
    if (priceStr !== '') {
      const p = Number(priceStr);
      if (!Number.isFinite(p) || p <= 0 || p >= 100000) {
        validationErrors.push({ row: rowNum, sku, message: 'Invalid Price (must be > 0 and < 100000).' });
        return;
      }
      price = Math.round(p * 100) / 100;
    }

    const openingStock = openingStr !== '' ? Number(openingStr) : currentStr !== '' ? Number(currentStr) : 0;
    const currentStock = currentStr !== '' ? Number(currentStr) : openingStock;
    const minStock = minStr !== '' ? Number(minStr) : 0;
    if (
      !Number.isFinite(openingStock) ||
      openingStock < 0 ||
      !Number.isFinite(currentStock) ||
      currentStock < 0 ||
      !Number.isFinite(minStock) ||
      minStock < 0
    ) {
      validationErrors.push({ row: rowNum, sku, message: 'Invalid Stock Quantity (must be 0 or greater).' });
      return;
    }

    if (sku) {
      if (existingSkus.has(sku) || seenSkus.has(sku)) {
        validationErrors.push({ row: rowNum, sku, message: `Duplicate SKU "${sku}".` });
        return;
      }
      seenSkus.add(sku);
    }

    const configKey = `perforated cable tray|${width}|${height}|${thickness}|${lengthMm ?? 0}|${(material ?? '').toLowerCase()}|${(finish ?? '').toLowerCase()}`;
    if (existingConfigs.has(configKey) || seenConfigs.has(configKey)) {
      validationErrors.push({
        row: rowNum,
        sku,
        message: `Duplicate Perforated Cable Tray configuration (${width} × ${height} × ${thickness} mm).`,
      });
      return;
    }
    seenConfigs.add(configKey);

    const availability: Availability = VALID_AVAIL.includes(availRaw as Availability)
      ? (availRaw as Availability)
      : 'made_to_order';
    const isActive = statusRaw === 'inactive' || statusRaw === 'false' || statusRaw === '0' ? false : true;

    validItems.push({
      category: 'Perforated Cable Tray',
      product_type: productType,
      material,
      finish,
      length_mm: lengthMm,
      name,
      sku: sku ?? undefined,
      height_mm: height,
      width_mm: width,
      thickness_mm: thickness,
      price_per_kg: price,
      opening_stock: openingStock,
      current_stock: currentStock,
      minimum_stock: minStock,
      stock_unit: stockUnit,
      availability,
      is_active: isActive,
      specifications_notes: specsNotes,
    });
  });

  return { validItems, validationErrors };
}

const MAX_IMPORT_BYTES = 5 * 1024 * 1024; // 5 MB safety limit
const FORBIDDEN_KEYS = new Set(['__proto__', 'constructor', 'prototype']);

export async function readSpreadsheetFile(file: File): Promise<Record<string, unknown>[]> {
  if (file.size > MAX_IMPORT_BYTES) {
    throw new Error('Spreadsheet file must be 5 MB or smaller.');
  }
  const buf = await file.arrayBuffer();
  const wb = XLSX.read(buf, { type: 'array', cellFormula: false, cellHTML: false });
  const firstSheet = wb.SheetNames[0];
  if (!firstSheet) return [];
  const rawRows = XLSX.utils.sheet_to_json<Record<string, unknown>>(wb.Sheets[firstSheet], { defval: '' });
  // Defensively strip prototype-pollution keys
  return rawRows.map((row) => {
    const clean: Record<string, unknown> = Object.create(null);
    for (const [k, v] of Object.entries(row)) {
      if (!FORBIDDEN_KEYS.has(k)) clean[k] = v;
    }
    return clean;
  });
}
