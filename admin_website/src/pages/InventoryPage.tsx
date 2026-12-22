import { useEffect, useMemo, useState } from 'react';
import { FileSpreadsheet, Image as ImageIcon, Pencil, Plus, Printer, Search, Trash2 } from 'lucide-react';
import { createProduct, deleteProduct, fetchProducts, updateProduct } from '../api/productApi';
import { BarcodeLabelModal } from '../components/BarcodeLabelModal';
import { BulkProductImportModal } from '../components/BulkProductImportModal';
import { DashboardLayout } from '../components/DashboardLayout';
import { ProductFormModal } from '../components/ProductFormModal';
import { useAuth } from '../hooks/useAuth';
import { useDialog } from '../hooks/useDialog';
import type { Product, ProductFormPayload } from '../types';

type InventoryFilter = 'all' | 'low_stock' | 'expiring';

function isBatchNearExpiry(expiryDateString: string | null): boolean {
  if (!expiryDateString) {
    return false;
  }

  const cutoffDate = new Date();
  cutoffDate.setDate(cutoffDate.getDate() + 30);

  return new Date(expiryDateString) <= cutoffDate;
}

export function InventoryPage() {
  const { user, hasPermission } = useAuth();
  const { showConfirm, showToast } = useDialog();
  const canManageProducts = hasPermission('products.manage');
  const canViewCost = hasPermission('products.cost_view') || hasPermission('products.manage');

  const [products, setProducts] = useState<Product[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState('');
  const [activeFilter, setActiveFilter] = useState<InventoryFilter>('all');

  const [isFormModalOpen, setIsFormModalOpen] = useState(false);
  const [editingProduct, setEditingProduct] = useState<Product | null>(null);
  const [labelProduct, setLabelProduct] = useState<Product | null>(null);
  const [isBulkImportOpen, setIsBulkImportOpen] = useState(false);

  const loadProducts = async () => {
    setIsLoading(true);
    try {
      const productList = await fetchProducts();
      setProducts(productList);
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    void loadProducts();
  }, []);

  const filteredProducts = useMemo(() => {
    const normalizedQuery = searchQuery.trim().toLowerCase();

    return products.filter((product) => {
      const matchesSearch =
        normalizedQuery.length === 0 ||
        product.name.toLowerCase().includes(normalizedQuery) ||
        (product.barcode ?? '').toLowerCase().includes(normalizedQuery) ||
        (product.sku ?? '').toLowerCase().includes(normalizedQuery) ||
        (product.batch_number ?? '').toLowerCase().includes(normalizedQuery);

      if (!matchesSearch) {
        return false;
      }

      if (activeFilter === 'low_stock') {
        return Number(product.stock_quantity) <= Number(product.low_stock_threshold);
      }

      if (activeFilter === 'expiring') {
        return isBatchNearExpiry(product.expiry_date);
      }

      return true;
    });
  }, [products, searchQuery, activeFilter]);

  const upsertLocalProduct = (savedProduct: Product) => {
    setProducts((previous) => {
      const exists = previous.some((item) => item.id === savedProduct.id);
      if (exists) {
        return previous.map((item) => (item.id === savedProduct.id ? savedProduct : item));
      }
      return [savedProduct, ...previous];
    });
  };

  const handleSaveProduct = async (
    payload: ProductFormPayload,
    productId?: number
  ): Promise<Product> => {
    const saved = productId
      ? await updateProduct(productId, payload)
      : await createProduct(payload);

    upsertLocalProduct(saved);
    return saved;
  };

  const handleDeleteProduct = async (product: Product) => {
    const confirmed = await showConfirm({
      title: 'Delete Product',
      message: `Remove "${product.name}" from inventory?`,
      confirmText: 'Delete',
      danger: true,
    });

    if (!confirmed) {
      return;
    }

    try {
      await deleteProduct(product.id);
      setProducts((previous) => previous.filter((item) => item.id !== product.id));
      showToast(`Deleted "${product.name}".`, 'success');
    } catch {
      showToast('Failed to delete product.', 'error');
    }
  };

  return (
    <DashboardLayout pageTitle="Products & Inventory">
      <div className="space-y-5">
        {/* Toolbar */}
        <div className="flex flex-col gap-3 rounded-xl border border-slate-200 bg-white p-4 shadow-xs sm:flex-row sm:items-center sm:justify-between">
          <div className="relative flex-1 sm:max-w-sm">
            <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={searchQuery}
              onChange={(event) => setSearchQuery(event.target.value)}
              placeholder="Search by name, barcode, SKU, or batch..."
              className="w-full rounded-lg border border-slate-300 py-2 pr-3 pl-9 text-sm focus:border-indigo-500 focus:outline-none"
            />
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="inline-flex rounded-lg border border-slate-200 bg-slate-50 p-0.5 text-xs font-medium">
              {(
                [
                  { id: 'all', label: 'All' },
                  { id: 'low_stock', label: 'Low Stock' },
                  { id: 'expiring', label: 'Expiring Soon' },
                ] as const
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setActiveFilter(tab.id)}
                  className={`rounded-md px-3 py-1.5 transition-colors ${
                    activeFilter === tab.id
                      ? 'bg-white text-indigo-700 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>

            {canManageProducts ? (
              <>
                <button
                  type="button"
                  onClick={() => setIsBulkImportOpen(true)}
                  className="inline-flex items-center gap-2 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
                >
                  <FileSpreadsheet className="h-4 w-4 text-emerald-600" />
                  <span>Bulk CSV Import</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setEditingProduct(null);
                    setIsFormModalOpen(true);
                  }}
                  className="inline-flex items-center gap-2 rounded-lg bg-indigo-600 px-3.5 py-2 text-sm font-semibold text-white hover:bg-indigo-700"
                >
                  <Plus className="h-4 w-4" />
                  <span>Add Product</span>
                </button>
              </>
            ) : null}
          </div>
        </div>

        {/* Inventory Table */}
        <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xs">
          <div className="overflow-x-auto">
            <table className="min-w-full divide-y divide-slate-200 text-left text-sm">
              <thead className="bg-slate-50 text-xs font-semibold text-slate-600 uppercase">
                <tr>
                  <th className="px-5 py-3">Product / Barcode / SKU</th>
                  <th className="px-5 py-3">Batch & Dates</th>
                  <th className="px-5 py-3">{canViewCost ? 'Purchase / Selling' : 'Selling / MRP'}</th>
                  <th className="px-5 py-3">GST %</th>
                  <th className="px-5 py-3">Stock</th>
                  <th className="px-5 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {isLoading ? (
                  <tr>
                    <td colSpan={6} className="px-5 py-10 text-center text-slate-500">
                      Loading inventory...
                    </td>
                  </tr>
                ) : filteredProducts.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="px-5 py-10 text-center text-slate-500">
                      No matching products found.
                    </td>
                  </tr>
                ) : (
                  filteredProducts.map((product) => {
                    const isLowStock =
                      Number(product.stock_quantity) <= Number(product.low_stock_threshold);
                    const isNearExpiry = isBatchNearExpiry(product.expiry_date);

                    return (
                      <tr key={product.id} className="hover:bg-slate-50/70">
                        <td className="px-5 py-3.5">
                          <div className="flex items-center gap-3">
                            {product.thumbnail_url ? (
                              <img
                                src={product.thumbnail_url}
                                alt={product.name}
                                className="h-10 w-10 shrink-0 rounded-lg border border-slate-200 object-cover"
                              />
                            ) : (
                              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border border-slate-200 bg-slate-100 text-slate-400">
                                <ImageIcon className="h-4 w-4" />
                              </div>
                            )}
                            <div>
                              <p className="font-medium text-slate-900">{product.name}</p>
                              <p className="text-xs text-slate-500">
                                Barcode: {product.barcode ?? '-'} | SKU: {product.sku ?? '-'}
                              </p>
                            </div>
                          </div>
                        </td>
                        <td className="px-5 py-3.5">
                          <p className="text-xs font-medium text-slate-800">
                            Batch: {product.batch_number ?? 'N/A'}
                          </p>
                          {product.manufacturing_date ? (
                            <p className="text-xs text-slate-500">
                              Mfg: {product.manufacturing_date.slice(0, 10)}
                            </p>
                          ) : null}
                          <p
                            className={`text-xs ${
                              isNearExpiry ? 'font-semibold text-rose-600' : 'text-slate-500'
                            }`}
                          >
                            Exp: {product.expiry_date ? product.expiry_date.slice(0, 10) : 'No expiry'}
                          </p>
                        </td>
                        <td className="px-5 py-3.5">
                          <p className="font-medium text-slate-900">INR {product.selling_price}</p>
                          <p className="text-xs text-slate-500">
                            {canViewCost && product.purchase_price !== undefined
                              ? `Cost: INR ${product.purchase_price}`
                              : ''}
                            {canViewCost && product.purchase_price !== undefined && product.mrp
                              ? ' • '
                              : ''}
                            {product.mrp ? `MRP: INR ${product.mrp}` : ''}
                            {!(canViewCost && product.purchase_price !== undefined) && !product.mrp
                              ? '-'
                              : ''}
                          </p>
                        </td>
                        <td className="px-5 py-3.5 text-slate-700">{product.gst_percent}%</td>
                        <td className="px-5 py-3.5">
                          <span
                            className={`inline-flex rounded-full px-2.5 py-0.5 text-xs font-semibold ${
                              isLowStock
                                ? 'bg-amber-100 text-amber-800'
                                : 'bg-emerald-100 text-emerald-700'
                            }`}
                          >
                            {product.stock_quantity} {product.unit}
                          </span>
                        </td>
                        <td className="px-5 py-3.5 text-right">
                          <div className="inline-flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => setLabelProduct(product)}
                              className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 hover:text-slate-800"
                              title="Print Barcode Label"
                            >
                              <Printer className="h-4 w-4" />
                            </button>
                            {canManageProducts ? (
                              <>
                                <button
                                  type="button"
                                  onClick={() => {
                                    setEditingProduct(product);
                                    setIsFormModalOpen(true);
                                  }}
                                  className="rounded-lg p-1.5 text-slate-500 hover:bg-indigo-50 hover:text-indigo-600"
                                  title="Edit product"
                                >
                                  <Pencil className="h-4 w-4" />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => void handleDeleteProduct(product)}
                                  className="rounded-lg p-1.5 text-slate-500 hover:bg-rose-50 hover:text-rose-600"
                                  title="Delete product"
                                >
                                  <Trash2 className="h-4 w-4" />
                                </button>
                              </>
                            ) : null}
                          </div>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </div>
      </div>

      <ProductFormModal
        isOpen={isFormModalOpen}
        editingProduct={editingProduct}
        onClose={() => setIsFormModalOpen(false)}
        onSubmit={handleSaveProduct}
        onProductChanged={upsertLocalProduct}
      />

      <BarcodeLabelModal
        product={labelProduct}
        companyName={user?.company?.name ?? 'Khata Setu'}
        onClose={() => setLabelProduct(null)}
      />

      <BulkProductImportModal
        isOpen={isBulkImportOpen}
        onClose={() => setIsBulkImportOpen(false)}
        onImportComplete={loadProducts}
      />
    </DashboardLayout>
  );
}
