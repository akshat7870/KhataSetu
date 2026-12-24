export type UserRole = 'admin' | 'staff' | 'ca';

export interface Company {
  id: number;
  name: string;
  legal_name: string | null;
  gstin: string | null;
  pan: string | null;
  email: string | null;
  phone: string | null;
  address: string | null;
  state_code: string | null;
  currency: string;
  invoice_prefix: string;
  bank_balance: string;
  cash_balance: string;
  is_active: boolean;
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

export interface LoginCredentials {
  email: string;
  password: string;
  device_name?: string;
}

export interface LoginResponse {
  message: string;
  token: string;
  token_type: string;
  user: User;
}

export interface CreateStaffPayload {
  name: string;
  phone: string;
  email: string;
  password: string;
  role: UserRole;
  permissions: string[];
}

export interface ProductImage {
  id: number;
  company_id: number;
  product_id: number;
  image_path: string;
  image_url: string;
  is_primary: boolean;
  sort_order: number;
}

export interface Product {
  id: number;
  company_id: number;
  name: string;
  sku: string | null;
  barcode: string | null;
  hsn_sac_code: string | null;
  batch_number: string | null;
  manufacturing_date: string | null;
  expiry_date: string | null;
  unit: string;
  purchase_price?: string;
  selling_price: string;
  mrp: string | null;
  stock_quantity: string;
  low_stock_threshold: string;
  gst_percent: string;
  is_active: boolean;
  thumbnail_url?: string | null;
  images?: ProductImage[];
  deleted_at?: string | null;
  updated_at?: string;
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

export interface Customer {
  id: number;
  company_id: number;
  name: string;
  email: string | null;
  phone: string | null;
  gstin: string | null;
  billing_address?: string | null;
  state_code: string | null;
  current_balance: string;
  is_active: boolean;
  deleted_at?: string | null;
  updated_at?: string;
}

export interface InvoiceItemRecord {
  id?: number;
  product_id: number;
  product_name: string;
  hsn_sac_code: string | null;
  batch_number: string | null;
  quantity: string;
  unit_price: string;
  discount_amount: string;
  taxable_amount: string;
  gst_percent: string;
  cgst_amount: string;
  sgst_amount: string;
  igst_amount: string;
  line_total: string;
}

export interface Invoice {
  id: number;
  company_id: number;
  customer_id: number;
  client_uuid?: string | null;
  invoice_number: string;
  invoice_date: string;
  place_of_supply_state_code?: string | null;
  is_inter_state?: boolean;
  subtotal_amount?: string;
  discount_amount?: string;
  taxable_amount?: string;
  cgst_amount?: string;
  sgst_amount?: string;
  igst_amount?: string;
  total_tax_amount?: string;
  total_amount: string;
  paid_amount: string;
  status: 'draft' | 'issued' | 'partially_paid' | 'paid' | 'cancelled';
  customer?: Customer;
  company?: Company;
  items?: InvoiceItemRecord[];
}

export interface CreateInvoiceLinePayload {
  product_id: number;
  quantity: number;
  unit_price: number;
  discount_amount: number;
}

export interface CreateInvoicePayload {
  client_uuid?: string;
  customer_id: number;
  invoice_date: string;
  place_of_supply_state_code?: string;
  paid_amount: number;
  notes?: string;
  items: CreateInvoiceLinePayload[];
}

export interface SyncBillResultItem {
  status: 'success' | 'failed';
  client_uuid: string;
  server_invoice_number?: string;
  duplicate?: boolean;
  message?: string;
}

export interface OfflinePendingBill {
  client_uuid: string;
  company_id: number;
  customer_id: number;
  customer_name: string;
  customer_phone: string | null;
  invoice_date: string;
  place_of_supply_state_code: string | null;
  paid_amount: number;
  notes?: string;
  is_inter_state: boolean;
  subtotal_amount: string;
  discount_amount: string;
  taxable_amount: string;
  cgst_amount: string;
  sgst_amount: string;
  igst_amount: string;
  total_tax_amount: string;
  total_amount: string;
  items: Array<CreateInvoiceLinePayload & {
    product_name: string;
    hsn_sac_code: string | null;
    gst_percent: string;
    cgst_amount: string;
    sgst_amount: string;
    igst_amount: string;
    taxable_amount: string;
    line_total: string;
  }>;
  created_at: string;
}

export interface SyncedBillArchive {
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

export interface NavigationMenuItem {
  key: string;
  label: string;
  path: string;
  roles: UserRole[];
  requiredPermission?: string;
}

export interface Gstr1InvoiceRow {
  invoice_number: string;
  invoice_date: string | null;
  customer_name: string | null;
  customer_gstin: string | null;
  taxable_amount: string;
  cgst_amount: string;
  sgst_amount: string;
  igst_amount: string;
  total_amount: string;
  status: string;
}

export interface Gstr2bInvoiceRow {
  bill_number: string;
  bill_date: string | null;
  supplier_name: string;
  supplier_gstin: string | null;
  taxable_amount: string;
  cgst_itc: string;
  sgst_itc: string;
  igst_itc: string;
}

export interface Gstr1Report {
  return_type: string;
  b2b: Gstr1InvoiceRow[];
  b2c: Gstr1InvoiceRow[];
  summary: Record<string, string | number>;
}

export interface Gstr2bReport {
  return_type: string;
  eligible_itc_invoices: Gstr2bInvoiceRow[];
  summary: Record<string, string | number>;
}

export interface Gstr3bReport {
  return_type: string;
  outward_tax_liability: Record<string, string>;
  eligible_input_tax_credit: Record<string, string>;
  net_tax_payable: Record<string, string>;
}

export interface BalanceSheetReport {
  assets: Record<string, string>;
  liabilities: Record<string, string>;
  equity: Record<string, string>;
}

export interface ProfitAndLossReport {
  period: { from_date: string | null; to_date: string | null };
  income: Record<string, string>;
  expenses: Record<string, string>;
  net_profit: string;
}

export interface AuditLogEntry {
  id: number;
  company_id: number;
  user_id: number | null;
  action: string;
  auditable_type: string | null;
  auditable_id: number | null;
  old_values: Record<string, unknown> | null;
  new_values: Record<string, unknown> | null;
  ip_address: string | null;
  created_at: string;
  user?: {
    id: number;
    name: string;
    email: string;
    role: UserRole;
  };
}
