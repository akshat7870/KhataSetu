export type UserRole = 'admin' | 'staff' | 'ca';

export interface Company {
  id: number;
  name: string;
  gstin: string | null;
  phone: string | null;
  address: string | null;
  state_code: string | null;
  currency: string;
  bank_balance: string;
  cash_balance: string;
}

export interface User {
  id: number;
  company_id: number;
  name: string;
  email: string;
  phone: string | null;
  role: UserRole;
  permissions: string[];
  is_active: boolean;
  is_online?: boolean;
  last_seen_at?: string | null;
  company?: Company;
}

export interface UpdateProfilePayload {
  name?: string;
  email?: string;
  phone?: string;
  current_password?: string;
  new_password?: string;
}

export interface LoginResponse {
  message: string;
  token: string;
  token_type: string;
  user: User;
}

export interface ProductImageRecord {
  id: number;
  company_id: number;
  product_id: number;
  image_path: string;
  image_url: string;
  is_primary: boolean;
  sort_order: number;
}

export interface LocalProduct {
  id: number;
  company_id: number;
  product_name: string;
  sku: string | null;
  barcode: string | null;
  hsn_sac_code: string | null;
  batch_number: string | null;
  manufacturing_date: string | null;
  expiry_date: string | null;
  unit: string;
  purchase_price?: string | null;
  selling_price: string;
  mrp: string | null;
  stock_quantity: string;
  low_stock_threshold: string;
  gst_percent: string;
  thumbnail_url: string | null;
  is_active: number;
  updated_at: string;
}

export interface ProductFormPayload {
  name: string;
  sku?: string;
  barcode?: string;
  hsn_sac_code?: string;
  batch_number?: string;
  manufacturing_date?: string;
  expiry_date?: string;
  unit: string;
  purchase_price: number;
  selling_price: number;
  mrp?: number | null;
  stock_quantity: number;
  low_stock_threshold: number;
  gst_percent: number;
  is_active: boolean;
}

export interface LocalCustomer {
  id: number;
  company_id: number;
  name: string;
  phone: string | null;
  gstin: string | null;
  state_code: string | null;
  current_balance: string;
  is_active: number;
  updated_at: string;
}

export interface CustomerFormPayload {
  name: string;
  phone?: string;
  email?: string;
  gstin?: string;
  state_code?: string;
  opening_balance?: number;
  is_active: boolean;
}

export interface BillLineItem {
  product_id: number;
  product_name: string;
  hsn_sac_code: string | null;
  quantity: number;
  unit_price: number;
  discount_amount: number;
  gst_percent: number;
  taxable_amount: number;
  cgst_amount: number;
  sgst_amount: number;
  igst_amount: number;
  line_total: number;
}

export interface PendingBillRecord {
  client_uuid: string;
  company_id: number;
  customer_id: number;
  customer_name: string;
  customer_phone: string | null;
  invoice_date: string;
  place_of_supply_state_code: string | null;
  paid_amount: number;
  is_inter_state: number;
  subtotal_amount: string;
  discount_amount: string;
  taxable_amount: string;
  cgst_amount: string;
  sgst_amount: string;
  igst_amount: string;
  total_tax_amount: string;
  total_amount: string;
  items_json: string;
  created_at: string;
}

export interface SyncedBillRecord {
  client_uuid: string;
  company_id: number;
  server_invoice_number: string;
  total_amount: string;
  synced_at: string;
}

export interface FinancialSummary {
  total_sales: string;
  total_purchases: string;
  total_profit: string;
  bank_balance: string;
  cash_balance: string;
}

export interface InvoiceItemApiRecord {
  id: number;
  product_id: number;
  product_name: string;
  hsn_sac_code: string | null;
  quantity: string;
  unit_price: string;
  discount_amount: string;
  gst_percent: string;
  taxable_amount: string;
  cgst_amount: string;
  sgst_amount: string;
  igst_amount: string;
  line_total: string;
}

export interface InvoiceRecord {
  id: number;
  company_id: number;
  customer_id: number;
  invoice_number: string;
  invoice_date: string;
  is_inter_state?: boolean;
  taxable_amount?: string;
  cgst_amount?: string;
  sgst_amount?: string;
  igst_amount?: string;
  total_amount: string;
  paid_amount: string;
  status: string;
  customer?: {
    id: number;
    name: string;
    phone: string | null;
  };
  items?: InvoiceItemApiRecord[];
}
