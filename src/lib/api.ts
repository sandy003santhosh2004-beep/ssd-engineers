import { db } from './supabase';
import type {
  AdminProfile,
  Availability,
  BatchCreateResult,
  BatchProductInput,
  CompanySettings,
  CustomerDetails,
  Enquiry,
  EnquiryStatus,
  Product,
  ProductCategory,
  ProductPriceHistoryEntry,
  ProductStockHistoryEntry,
  Quotation,
  QuotationItem,
  QuotationStatus,
  QuoteLine,
} from '../types';

// ---------------------------------------------------------------------------
// Mappers (PostgREST returns numeric columns as JSON numbers or strings)
// ---------------------------------------------------------------------------
const num = (v: unknown) => (v === null || v === undefined ? 0 : Number(v));
const numOrNull = (v: unknown) => (v === null || v === undefined ? null : Number(v));

export const PERFORATED_CATEGORY = 'Perforated Cable Tray';

function mapProduct(r: Record<string, unknown>): Product {
  const rawPrice = r.product_prices;
  const priceRow = Array.isArray(rawPrice)
    ? (rawPrice[0] as Record<string, unknown> | undefined)
    : (rawPrice as Record<string, unknown> | null | undefined);

  return {
    id: String(r.id),
    product_code: String(r.product_code ?? ''),
    sku: String(r.sku ?? r.product_code ?? ''),
    barcode: String(r.barcode ?? r.sku ?? r.product_code ?? ''),
    name: String(r.name ?? ''),
    category: String(r.category ?? PERFORATED_CATEGORY),
    product_type: typeof r.product_type === 'string' ? r.product_type : PERFORATED_CATEGORY,
    material: typeof r.material === 'string' ? r.material : null,
    finish: typeof r.finish === 'string' ? r.finish : null,
    length_mm: numOrNull(r.length_mm),
    width_mm: num(r.width_mm),
    height_mm: num(r.height_mm),
    thickness_mm: num(r.thickness_mm),
    availability: r.availability as Availability,
    is_active: Boolean(r.is_active),
    image_url: typeof r.image_url === 'string' ? r.image_url : null,
    opening_stock: num(r.opening_stock),
    current_stock: num(r.current_stock),
    minimum_stock: num(r.minimum_stock),
    stock_unit: typeof r.stock_unit === 'string' && r.stock_unit ? r.stock_unit : 'pcs',
    specifications_notes: typeof r.specifications_notes === 'string' ? r.specifications_notes : null,
    price_per_kg: priceRow ? numOrNull(priceRow.price_per_kg) : null,
    price_updated_at: priceRow && typeof priceRow.updated_at === 'string' ? priceRow.updated_at : null,
    created_at: typeof r.created_at === 'string' ? r.created_at : undefined,
    updated_at: typeof r.updated_at === 'string' ? r.updated_at : undefined,
  };
}

function mapItem(r: Record<string, unknown>): QuotationItem {
  return {
    ...(r as unknown as QuotationItem),
    line_no: num(r.line_no),
    material: typeof r.material === 'string' ? r.material : null,
    width_mm: num(r.width_mm),
    height_mm: num(r.height_mm),
    thickness_mm: num(r.thickness_mm),
    weight_kg: num(r.weight_kg),
    rate_per_kg: num(r.rate_per_kg),
    subtotal: num(r.subtotal),
  };
}

function mapQuotation(r: Record<string, unknown>): Quotation {
  const items = (r.items ?? r.quotation_items ?? []) as Record<string, unknown>[];
  return {
    ...(r as unknown as Quotation),
    total_weight_kg: num(r.total_weight_kg),
    rate_per_kg: numOrNull(r.rate_per_kg),
    grand_total: num(r.grand_total),
    items: items.map(mapItem).sort((a, b) => a.line_no - b.line_no),
  };
}

function mapEnquiry(r: Record<string, unknown>): Enquiry {
  return {
    ...(r as unknown as Enquiry),
    thickness_mm: numOrNull(r.thickness_mm),
    width_mm: numOrNull(r.width_mm),
    height_mm: numOrNull(r.height_mm),
    required_weight_kg: numOrNull(r.required_weight_kg),
  };
}

const PRODUCT_COLUMNS =
  'id, product_code, sku, barcode, name, category, product_type, material, finish, length_mm, width_mm, height_mm, thickness_mm, availability, is_active, image_url, opening_stock, current_stock, minimum_stock, stock_unit, specifications_notes, created_at, updated_at, product_prices(price_per_kg, updated_at)';

// ---------------------------------------------------------------------------
// Public
// ---------------------------------------------------------------------------
export async function fetchActiveProducts(): Promise<Product[]> {
  const { data, error } = await db()
    .from('products')
    .select(PRODUCT_COLUMNS)
    .eq('is_active', true)
    .eq('category', PERFORATED_CATEGORY)
    .order('height_mm')
    .order('thickness_mm')
    .order('width_mm');
  if (error) throw error;
  return (data ?? []).map((row) => mapProduct(row as unknown as Record<string, unknown>));
}

export async function fetchCompanySettings(): Promise<CompanySettings | null> {
  const { data, error } = await db()
    .from('company_settings')
    .select('company_name, phone, whatsapp_number, email, address, logo_url')
    .eq('id', 1)
    .maybeSingle();
  if (error) throw error;
  return (data as CompanySettings) ?? null;
}

/** Saves the quotation. Amounts are calculated server-side from each product's own manual price. */
export async function createQuotation(customer: CustomerDetails, lines: QuoteLine[]): Promise<Quotation> {
  const { data, error } = await db().rpc('create_quotation', {
    p_customer_name: customer.name.trim(),
    p_customer_phone: customer.phone.trim(),
    p_customer_email: customer.email.trim() || null,
    p_customer_company: customer.company.trim() || null,
    p_customer_notes: customer.notes.trim() || null,
    p_items: lines.map((l) => ({ product_id: l.product.id, weight_kg: l.weightKg })),
  });
  if (error) throw error;
  return mapQuotation(data as Record<string, unknown>);
}

export interface EnquiryInput {
  customer_name: string;
  company_name: string | null;
  mobile: string;
  email: string | null;
  product_type: string;
  thickness_mm: number | null;
  width_mm: number | null;
  height_mm: number | null;
  required_weight_kg: number | null;
  message: string | null;
  source?: 'contact_form' | 'calculator' | 'product_page';
}

export async function submitEnquiry(input: EnquiryInput): Promise<void> {
  const { error } = await db().from('enquiries').insert({ source: 'contact_form', ...input });
  if (error) throw error;
}

// ---------------------------------------------------------------------------
// Auth / admin
// ---------------------------------------------------------------------------
export async function fetchAdminProfile(userId: string): Promise<AdminProfile | null> {
  const { data, error } = await db()
    .from('admin_profiles')
    .select('user_id, full_name, email, role, is_active')
    .eq('user_id', userId)
    .maybeSingle();
  if (error) throw error;
  return (data as AdminProfile) ?? null;
}

export async function fetchAllProducts(): Promise<Product[]> {
  const { data, error } = await db()
    .from('products')
    .select(PRODUCT_COLUMNS)
    .eq('category', PERFORATED_CATEGORY)
    .order('height_mm')
    .order('thickness_mm')
    .order('width_mm');
  if (error) throw error;
  return (data ?? []).map((row) => mapProduct(row as unknown as Record<string, unknown>));
}

export interface ProductInput {
  name?: string;
  category?: string;
  product_type?: string;
  material?: string | null;
  finish?: string | null;
  length_mm?: number | null;
  sku?: string;
  barcode?: string;
  width_mm: number;
  height_mm: number;
  thickness_mm: number;
  availability: Availability;
  is_active: boolean;
  image_url?: string | null;
  opening_stock?: number;
  current_stock?: number;
  minimum_stock?: number;
  stock_unit?: string;
  specifications_notes?: string | null;
}

export async function createProduct(input: ProductInput): Promise<Product> {
  const { data, error } = await db().from('products').insert(input).select(PRODUCT_COLUMNS).single();
  if (error) throw error;
  return mapProduct(data as unknown as Record<string, unknown>);
}

export async function updateProduct(id: string, patch: Partial<ProductInput>): Promise<void> {
  const { error } = await db().from('products').update(patch).eq('id', id);
  if (error) throw error;
}

export async function deleteProduct(id: string): Promise<void> {
  const { error } = await db().from('products').delete().eq('id', id);
  if (error) throw error;
}

export async function bulkCreateProducts(rows: ProductInput[]): Promise<number> {
  const { data, error } = await db()
    .from('products')
    .upsert(rows, { onConflict: 'category,width_mm,height_mm,thickness_mm', ignoreDuplicates: true })
    .select('id');
  if (error) throw error;
  return data?.length ?? 0;
}

export async function createProductsBatch(items: BatchProductInput[]): Promise<BatchCreateResult> {
  const { data, error } = await db().rpc('admin_create_products_batch', { p_items: items });
  if (error) throw error;
  return data as BatchCreateResult;
}

export async function fetchProductCategories(): Promise<ProductCategory[]> {
  const { data, error } = await db()
    .from('product_categories')
    .select('id, name, code, created_at')
    .eq('is_active', true)
    .order('name');
  if (error) throw error;
  return (data ?? []) as ProductCategory[];
}

export async function createProductCategory(name: string, code: string): Promise<ProductCategory> {
  const { data, error } = await db()
    .from('product_categories')
    .insert({ name: name.trim(), code: code.trim().toUpperCase() })
    .select('id, name, code, created_at')
    .single();
  if (error) throw error;
  return data as ProductCategory;
}

export async function updateProductStock(
  productId: string,
  newStock: number,
  opts: { minimumStock?: number; stockUnit?: string; reason?: string } = {},
): Promise<void> {
  const { error } = await db().rpc('admin_update_product_stock', {
    p_product_id: productId,
    p_new_stock: newStock,
    p_minimum_stock: opts.minimumStock ?? null,
    p_stock_unit: opts.stockUnit ?? null,
    p_reason: opts.reason?.trim() || null,
  });
  if (error) throw error;
}

export async function fetchProductStockHistory(productId: string, limit = 100): Promise<ProductStockHistoryEntry[]> {
  const { data, error } = await db()
    .from('product_stock_history')
    .select('id, product_id, previous_stock, new_stock, change_qty, reason, changed_by, changed_by_email, changed_at')
    .eq('product_id', productId)
    .order('changed_at', { ascending: false })
    .limit(limit);
  if (error) throw error;
  return (data ?? []).map((r) => ({
    ...(r as ProductStockHistoryEntry),
    previous_stock: num(r.previous_stock),
    new_stock: num(r.new_stock),
    change_qty: num(r.change_qty),
  }));
}

export async function uploadProductImage(file: File): Promise<string> {
  const allowed = ['image/png', 'image/jpeg', 'image/webp'];
  if (!allowed.includes(file.type)) throw new Error('Product image must be PNG, JPG, or WebP.');
  if (file.size > 3 * 1024 * 1024) throw new Error('Product image must be 3 MB or smaller.');
  const ext = file.type === 'image/png' ? 'png' : file.type === 'image/webp' ? 'webp' : 'jpg';
  const path = `products/prod-${Date.now()}-${Math.random().toString(36).slice(2, 7)}.${ext}`;
  const { error } = await db().storage.from('product-images').upload(path, file, {
    cacheControl: '31536000',
    upsert: false,
    contentType: file.type,
  });
  if (error) throw error;
  return db().storage.from('product-images').getPublicUrl(path).data.publicUrl;
}

/** Atomically updates a single product's manual price per kg and appends product_price_history. */
export async function setProductPrice(productId: string, newPricePerKg: number): Promise<void> {
  const { error } = await db().rpc('admin_set_product_price', {
    p_product_id: productId,
    p_new_price: newPricePerKg,
  });
  if (error) throw error;
}

export async function fetchProductPriceHistory(productId: string, limit = 100): Promise<ProductPriceHistoryEntry[]> {
  const { data, error } = await db()
    .from('product_price_history')
    .select('id, product_id, previous_price, new_price, changed_by, changed_by_email, changed_at')
    .eq('product_id', productId)
    .order('changed_at', { ascending: false })
    .limit(limit);
  if (error) throw error;
  return (data ?? []).map((r) => ({
    ...(r as ProductPriceHistoryEntry),
    previous_price: numOrNull(r.previous_price),
    new_price: num(r.new_price),
  }));
}

export async function fetchQuotations(opts: { search?: string; status?: string; limit?: number } = {}): Promise<Quotation[]> {
  let q = db()
    .from('quotations')
    .select('*, quotation_items(*)')
    .order('created_at', { ascending: false })
    .limit(opts.limit ?? 200);
  if (opts.status && opts.status !== 'all') q = q.eq('status', opts.status);
  const s = opts.search?.trim().replace(/[%,()*]/g, '');
  if (s) {
    q = q.or(`quotation_number.ilike.%${s}%,customer_name.ilike.%${s}%,customer_phone.ilike.%${s}%,customer_company.ilike.%${s}%`);
  }
  const { data, error } = await q;
  if (error) throw error;
  return (data ?? []).map((r) => mapQuotation(r as Record<string, unknown>));
}

export async function updateQuotation(id: string, patch: { status?: QuotationStatus; admin_notes?: string | null }) {
  const { error } = await db().from('quotations').update(patch).eq('id', id);
  if (error) throw error;
}

export async function fetchEnquiries(opts: { search?: string; status?: string; limit?: number } = {}): Promise<Enquiry[]> {
  let q = db().from('enquiries').select('*').order('created_at', { ascending: false }).limit(opts.limit ?? 200);
  if (opts.status && opts.status !== 'all') q = q.eq('status', opts.status);
  const s = opts.search?.trim().replace(/[%,()*]/g, '');
  if (s) q = q.or(`customer_name.ilike.%${s}%,company_name.ilike.%${s}%,mobile.ilike.%${s}%,email.ilike.%${s}%`);
  const { data, error } = await q;
  if (error) throw error;
  return (data ?? []).map((r) => mapEnquiry(r as Record<string, unknown>));
}

export async function updateEnquiry(id: string, patch: { status?: EnquiryStatus; admin_notes?: string | null }) {
  const { error } = await db().from('enquiries').update(patch).eq('id', id);
  if (error) throw error;
}

export async function updateCompanySettings(patch: Partial<CompanySettings>): Promise<void> {
  const { error } = await db().from('company_settings').update(patch).eq('id', 1);
  if (error) throw error;
}

export async function uploadLogo(file: File): Promise<string> {
  const allowed = ['image/png', 'image/jpeg', 'image/webp'];
  if (!allowed.includes(file.type)) throw new Error('Logo must be a PNG, JPG or WebP image.');
  if (file.size > 2 * 1024 * 1024) throw new Error('Logo must be 2 MB or smaller.');
  const ext = file.type === 'image/png' ? 'png' : file.type === 'image/webp' ? 'webp' : 'jpg';
  const path = `logo/logo-${Date.now()}.${ext}`;
  const { error } = await db().storage.from('branding').upload(path, file, {
    cacheControl: '31536000',
    upsert: false,
    contentType: file.type,
  });
  if (error) throw error;
  return db().storage.from('branding').getPublicUrl(path).data.publicUrl;
}

export interface DashboardStats {
  products: number;
  activeProducts: number;
  pricedProducts: number;
  quotations: number;
  enquiries: number;
  newEnquiries: number;
}

export async function fetchDashboardStats(): Promise<DashboardStats> {
  const c = db();
  const count = async (table: string, filter?: (q: any) => any) => {
    let q = c.from(table).select('*', { count: 'exact', head: true });
    if (filter) q = filter(q);
    const { count: n, error } = await q;
    if (error) throw error;
    return n ?? 0;
  };
  const [products, activeProducts, pricedProducts, quotations, enquiries, newEnquiries] = await Promise.all([
    count('products'),
    count('products', (q) => q.eq('is_active', true)),
    count('product_prices'),
    count('quotations'),
    count('enquiries'),
    count('enquiries', (q) => q.eq('status', 'new')),
  ]);
  return { products, activeProducts, pricedProducts, quotations, enquiries, newEnquiries };
}
