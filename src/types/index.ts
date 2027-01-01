export type Availability = 'in_stock' | 'limited_stock' | 'made_to_order' | 'out_of_stock';

export interface Product {
  id: string;
  product_code: string;
  sku: string;
  barcode: string;
  name: string;
  category: string;
  product_type?: string;
  material: string | null;
  finish?: string | null;
  length_mm?: number | null;
  width_mm: number;
  height_mm: number;
  thickness_mm: number;
  availability: Availability;
  is_active: boolean;
  image_url?: string | null;
  opening_stock: number;
  current_stock: number;
  minimum_stock: number;
  stock_unit: string;
  specifications_notes?: string | null;
  /** Independently managed manual price per kg for this exact product (null if not set). */
  price_per_kg: number | null;
  price_updated_at?: string | null;
  created_at?: string;
  updated_at?: string;
}

export interface ProductCategory {
  id: string;
  name: string;
  code: string;
  created_at?: string;
}

export interface ProductStockHistoryEntry {
  id: string;
  product_id: string;
  previous_stock: number;
  new_stock: number;
  change_qty: number;
  reason: string | null;
  changed_by: string | null;
  changed_by_email: string | null;
  changed_at: string;
}

export interface BatchProductInput {
  category: string;
  product_type?: string;
  material?: string | null;
  finish?: string | null;
  length_mm?: number | null;
  name?: string;
  sku?: string;
  height_mm: number;
  width_mm: number;
  thickness_mm: number;
  price_per_kg?: number | null;
  opening_stock?: number;
  current_stock?: number;
  minimum_stock?: number;
  stock_unit?: string;
  availability?: Availability;
  is_active?: boolean;
  image_url?: string | null;
  specifications_notes?: string | null;
}

export interface BatchCreateResult {
  created_count: number;
  failed_count: number;
  created: { row: number; id: string; sku: string }[];
  errors: { row: number; sku: string | null; message: string }[];
}

export interface ProductPriceHistoryEntry {
  id: string;
  product_id: string;
  previous_price: number | null;
  new_price: number;
  changed_by: string | null;
  changed_by_email: string | null;
  changed_at: string;
}

export interface CompanySettings {
  company_name: string;
  phone: string;
  whatsapp_number: string;
  email: string | null;
  address: string | null;
  logo_url: string | null;
}

/** A line in the customer's in-progress quotation (client side, estimate only). */
export interface QuoteLine {
  product: Product;
  weightKg: number;
}

export type QuotationStatus = 'new' | 'contacted' | 'negotiating' | 'confirmed' | 'closed' | 'cancelled';
export type EnquiryStatus = 'new' | 'in_progress' | 'responded' | 'closed';

export interface QuotationItem {
  line_no: number;
  product_id: string | null;
  product_name: string;
  product_code: string | null;
  material?: string | null;
  width_mm: number;
  height_mm: number;
  thickness_mm: number;
  availability: string | null;
  weight_kg: number;
  rate_per_kg: number;
  subtotal: number;
}

export interface Quotation {
  id: string;
  quotation_number: string;
  customer_name: string;
  customer_phone: string;
  customer_email: string | null;
  customer_company: string | null;
  customer_notes?: string | null;
  total_weight_kg: number;
  rate_per_kg: number | null;
  rate_effective_at: string | null;
  currency: string;
  grand_total: number;
  item_count?: number;
  status?: QuotationStatus;
  admin_notes?: string | null;
  created_at: string;
  items: QuotationItem[];
}

export interface Enquiry {
  id: string;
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
  source: string;
  status: EnquiryStatus;
  admin_notes: string | null;
  created_at: string;
  updated_at: string;
}

export interface AdminProfile {
  user_id: string;
  full_name: string;
  email: string | null;
  role: 'admin' | 'super_admin';
  is_active: boolean;
}

export interface CustomerDetails {
  name: string;
  phone: string;
  email: string;
  company: string;
  notes: string;
}
