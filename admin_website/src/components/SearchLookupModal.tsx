import { useEffect, useMemo, useRef, useState, type KeyboardEvent } from 'react';
import { Package, Search, User, X } from 'lucide-react';
import type { Customer, Product } from '../types';

export type LookupMode = 'product' | 'customer';

interface SearchLookupModalProps {
  isOpen: boolean;
  mode: LookupMode;
  products: Product[];
  customers: Customer[];
  onClose: () => void;
  onSelectProduct: (product: Product) => void;
  onSelectCustomer: (customer: Customer) => void;
}

export function SearchLookupModal({
  isOpen,
  mode,
  products,
  customers,
  onClose,
  onSelectProduct,
  onSelectCustomer,
}: SearchLookupModalProps) {
  const [activeTab, setActiveTab] = useState<LookupMode>(mode);
  const [queryText, setQueryText] = useState('');
  const [highlightedIndex, setHighlightedIndex] = useState(0);
  const searchInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!isOpen) {
      return;
    }

    setActiveTab(mode);
    setQueryText('');
    setHighlightedIndex(0);

    const timerId = window.setTimeout(() => {
      searchInputRef.current?.focus();
    }, 20);

    return () => window.clearTimeout(timerId);
  }, [isOpen, mode]);

  const matchingProducts = useMemo(() => {
    const normalized = queryText.trim().toLowerCase();
    return products
      .filter(
        (product) =>
          normalized.length === 0 ||
          product.name.toLowerCase().includes(normalized) ||
          (product.barcode ?? '').toLowerCase().includes(normalized) ||
          (product.sku ?? '').toLowerCase().includes(normalized)
      )
      .slice(0, 20);
  }, [products, queryText]);

  const matchingCustomers = useMemo(() => {
    const normalized = queryText.trim().toLowerCase();
    return customers
      .filter(
        (customer) =>
          normalized.length === 0 ||
          customer.name.toLowerCase().includes(normalized) ||
          (customer.phone ?? '').toLowerCase().includes(normalized) ||
          (customer.gstin ?? '').toLowerCase().includes(normalized)
      )
      .slice(0, 20);
  }, [customers, queryText]);

  const resultCount = activeTab === 'product' ? matchingProducts.length : matchingCustomers.length;

  if (!isOpen) {
    return null;
  }

  const handleKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    if (event.key === 'Escape') {
      event.preventDefault();
      onClose();
      return;
    }

    if (event.key === 'ArrowDown') {
      event.preventDefault();
      setHighlightedIndex((previous) => (resultCount > 0 ? (previous + 1) % resultCount : 0));
      return;
    }

    if (event.key === 'ArrowUp') {
      event.preventDefault();
      setHighlightedIndex((previous) =>
        resultCount > 0 ? (previous - 1 + resultCount) % resultCount : 0
      );
      return;
    }

    if (event.key === 'Enter' && resultCount > 0) {
      event.preventDefault();
      if (activeTab === 'product') {
        const chosenProduct = matchingProducts[highlightedIndex];
        if (chosenProduct) {
          onSelectProduct(chosenProduct);
          onClose();
        }
      } else {
        const chosenCustomer = matchingCustomers[highlightedIndex];
        if (chosenCustomer) {
          onSelectCustomer(chosenCustomer);
          onClose();
        }
      }
    }
  };

  return (
    <div
      onKeyDown={handleKeyDown}
      className="fixed inset-0 z-50 flex items-start justify-center bg-slate-900/50 px-4 pt-20"
    >
      <div className="w-full max-w-2xl overflow-hidden rounded-2xl bg-white shadow-2xl">
        <div className="flex items-center justify-between border-b border-slate-200 px-5 py-3">
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => {
                setActiveTab('product');
                setHighlightedIndex(0);
              }}
              className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold ${
                activeTab === 'product'
                  ? 'bg-indigo-600 text-white'
                  : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
              }`}
            >
              <Package className="h-3.5 w-3.5" />
              <span>Items</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setActiveTab('customer');
                setHighlightedIndex(0);
              }}
              className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold ${
                activeTab === 'customer'
                  ? 'bg-indigo-600 text-white'
                  : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
              }`}
            >
              <User className="h-3.5 w-3.5" />
              <span>Customers</span>
            </button>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1 text-slate-500 hover:bg-slate-100"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="border-b border-slate-200 p-4">
          <div className="relative">
            <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              ref={searchInputRef}
              type="text"
              value={queryText}
              onChange={(event) => {
                setQueryText(event.target.value);
                setHighlightedIndex(0);
              }}
              placeholder={
                activeTab === 'product'
                  ? 'Search item by name, barcode, or SKU (Use Up/Down + Enter)...'
                  : 'Search customer by name, phone, or GSTIN...'
              }
              className="w-full rounded-lg border border-slate-300 py-2 pr-3 pl-9 text-sm focus:border-indigo-500 focus:outline-none"
            />
          </div>
        </div>

        <div className="max-h-80 divide-y divide-slate-100 overflow-y-auto">
          {activeTab === 'product' ? (
            matchingProducts.length === 0 ? (
              <p className="px-5 py-8 text-center text-sm text-slate-500">
                No matching products in offline cache.
              </p>
            ) : (
              matchingProducts.map((product, index) => (
                <button
                  key={product.id}
                  type="button"
                  onClick={() => {
                    onSelectProduct(product);
                    onClose();
                  }}
                  className={`flex w-full items-center justify-between px-5 py-3 text-left transition-colors ${
                    index === highlightedIndex ? 'bg-indigo-50' : 'hover:bg-slate-50'
                  }`}
                >
                  <div>
                    <p className="text-sm font-medium text-slate-900">{product.name}</p>
                    <p className="text-xs text-slate-500">
                      Barcode: {product.barcode ?? '-'} | Stock: {product.stock_quantity} {product.unit} | GST {product.gst_percent}%
                    </p>
                  </div>
                  <span className="text-sm font-semibold text-indigo-700">
                    INR {product.selling_price}
                  </span>
                </button>
              ))
            )
          ) : matchingCustomers.length === 0 ? (
            <p className="px-5 py-8 text-center text-sm text-slate-500">
              No matching customers in offline cache.
            </p>
          ) : (
            matchingCustomers.map((customer, index) => (
              <button
                key={customer.id}
                type="button"
                onClick={() => {
                  onSelectCustomer(customer);
                  onClose();
                }}
                className={`flex w-full items-center justify-between px-5 py-3 text-left transition-colors ${
                  index === highlightedIndex ? 'bg-indigo-50' : 'hover:bg-slate-50'
                }`}
              >
                <div>
                  <p className="text-sm font-medium text-slate-900">{customer.name}</p>
                  <p className="text-xs text-slate-500">
                    Phone: {customer.phone ?? '-'} | State: {customer.state_code ?? '-'}
                  </p>
                </div>
                <span className="text-xs font-medium text-slate-600">
                  Bal: INR {customer.current_balance}
                </span>
              </button>
            ))
          )}
        </div>
      </div>
    </div>
  );
}
