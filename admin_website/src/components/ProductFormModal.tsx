import { useEffect, useMemo, useState, type ChangeEvent, type FormEvent } from 'react';
import { AxiosError } from 'axios';
import { ImagePlus, ScanLine, Sparkles, Star, Trash2, X } from 'lucide-react';
import {
  deleteProductImage,
  setPrimaryProductImage,
  uploadProductImages,
} from '../api/productApi';
import { useAuth } from '../hooks/useAuth';
import { useDialog } from '../hooks/useDialog';
import { CUSTOM_UNIT_OPTION, PRESET_PRODUCT_UNITS } from '../utils/productUnits';
import { BarcodeScanModal } from './BarcodeScanModal';
import { DateInputWithCalendar } from './DateInputWithCalendar';
import type { Product, ProductFormPayload, ProductImage } from '../types';

interface ProductFormModalProps {
  isOpen: boolean;
  editingProduct: Product | null;
  onClose: () => void;
  onSubmit: (payload: ProductFormPayload, productId?: number) => Promise<Product>;
  onProductChanged: (updatedProduct: Product) => void;
}

const MAX_IMAGES = 5;

const DEFAULT_FORM_VALUES: ProductFormPayload = {
  name: '',
  sku: '',
  barcode: '',
  hsn_sac_code: '',
  batch_number: '',
  manufacturing_date: '',
  expiry_date: '',
  unit: 'pcs',
  purchase_price: 0,
  selling_price: 0,
  mrp: null,
  stock_quantity: 0,
  low_stock_threshold: 5,
  gst_percent: 18,
  is_active: true,
};

function generateNumericBarcode(): string {
  const randomDigits = Array.from({ length: 9 }, () => Math.floor(Math.random() * 10)).join('');
  return `890${randomDigits}0`;
}

function generateSkuCode(): string {
  const randomPart = Math.random().toString(36).substring(2, 8).toUpperCase();
  return `KS-${randomPart}`;
}

export function ProductFormModal({
  isOpen,
  editingProduct,
  onClose,
  onSubmit,
  onProductChanged,
}: ProductFormModalProps) {
  const { hasPermission } = useAuth();
  const { showToast, showConfirm } = useDialog();
  const canViewCost = hasPermission('products.cost_view') || hasPermission('products.manage');

  const [formValues, setFormValues] = useState<ProductFormPayload>(DEFAULT_FORM_VALUES);
  const [isCustomUnit, setIsCustomUnit] = useState(false);
  const [existingImages, setExistingImages] = useState<ProductImage[]>([]);
  const [queuedFiles, setQueuedFiles] = useState<File[]>([]);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [scanTarget, setScanTarget] = useState<'barcode' | 'sku' | null>(null);

  useEffect(() => {
    if (!isOpen) {
      return;
    }

    setErrorMessage(null);
    setFieldErrors({});
    setQueuedFiles([]);
    setScanTarget(null);

    if (editingProduct) {
      const initialUnit = editingProduct.unit || 'pcs';
      const matchesPresetUnit = (PRESET_PRODUCT_UNITS as readonly string[]).includes(initialUnit);
      setIsCustomUnit(!matchesPresetUnit);
      setExistingImages(editingProduct.images ?? []);
      setFormValues({
        name: editingProduct.name,
        sku: editingProduct.sku ?? '',
        barcode: editingProduct.barcode ?? '',
        hsn_sac_code: editingProduct.hsn_sac_code ?? '',
        batch_number: editingProduct.batch_number ?? '',
        manufacturing_date: editingProduct.manufacturing_date
          ? editingProduct.manufacturing_date.slice(0, 10)
          : '',
        expiry_date: editingProduct.expiry_date ? editingProduct.expiry_date.slice(0, 10) : '',
        unit: initialUnit,
        purchase_price:
          editingProduct.purchase_price !== undefined ? Number(editingProduct.purchase_price) : 0,
        selling_price: Number(editingProduct.selling_price),
        mrp: editingProduct.mrp !== null ? Number(editingProduct.mrp) : null,
        stock_quantity: Number(editingProduct.stock_quantity),
        low_stock_threshold: Number(editingProduct.low_stock_threshold),
        gst_percent: Number(editingProduct.gst_percent),
        is_active: editingProduct.is_active,
      });
    } else {
      setIsCustomUnit(false);
      setExistingImages([]);
      setFormValues(DEFAULT_FORM_VALUES);
    }
  }, [isOpen, editingProduct]);

  const queuedPreviewUrls = useMemo(
    () => queuedFiles.map((file) => URL.createObjectURL(file)),
    [queuedFiles]
  );

  useEffect(() => {
    return () => {
      queuedPreviewUrls.forEach((url) => URL.revokeObjectURL(url));
    };
  }, [queuedPreviewUrls]);

  if (!isOpen) {
    return null;
  }

  const totalImageCount = existingImages.length + queuedFiles.length;
  const remainingImageSlots = Math.max(0, MAX_IMAGES - totalImageCount);

  const profitAmount = formValues.selling_price - formValues.purchase_price;
  const profitMarginPercent =
    formValues.purchase_price > 0
      ? ((profitAmount / formValues.purchase_price) * 100).toFixed(1)
      : '0.0';

  const handleSelectImages = (event: ChangeEvent<HTMLInputElement>) => {
    const selectedFiles = Array.from(event.target.files ?? []);
    event.target.value = '';

    if (selectedFiles.length === 0) {
      return;
    }

    if (selectedFiles.length > remainingImageSlots) {
      showToast(`Maximum ${MAX_IMAGES} images allowed per product.`, 'warning');
    }

    const allowedBatch = selectedFiles.slice(0, remainingImageSlots);
    setQueuedFiles((previous) => [...previous, ...allowedBatch]);
  };

  const handleSetPrimary = async (imageId: number) => {
    if (!editingProduct) {
      return;
    }

    try {
      const updated = await setPrimaryProductImage(editingProduct.id, imageId);
      setExistingImages(updated.images ?? []);
      onProductChanged(updated);
      showToast('Primary product image updated.', 'success');
    } catch {
      showToast('Unable to update primary image.', 'error');
    }
  };

  const handleDeleteExistingImage = async (imageId: number) => {
    if (!editingProduct) {
      return;
    }

    const confirmed = await showConfirm({
      title: 'Delete Product Image',
      message: 'Are you sure you want to permanently remove this image?',
      confirmText: 'Delete Image',
      danger: true,
    });

    if (!confirmed) {
      return;
    }

    try {
      const updated = await deleteProductImage(editingProduct.id, imageId);
      setExistingImages(updated.images ?? []);
      onProductChanged(updated);
      showToast('Product image removed.', 'success');
    } catch {
      showToast('Unable to delete image.', 'error');
    }
  };

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    setErrorMessage(null);
    setFieldErrors({});
    setIsSubmitting(true);

    try {
      const cleanedPayload: ProductFormPayload = {
        ...formValues,
        sku: formValues.sku?.trim() || undefined,
        barcode: formValues.barcode?.trim() || undefined,
        hsn_sac_code: formValues.hsn_sac_code?.trim() || undefined,
        batch_number: formValues.batch_number?.trim() || undefined,
        manufacturing_date: formValues.manufacturing_date?.trim() || undefined,
        expiry_date: formValues.expiry_date?.trim() || undefined,
        unit: formValues.unit.trim() || 'pcs',
      };

      let savedProduct = await onSubmit(cleanedPayload, editingProduct?.id);

      if (queuedFiles.length > 0) {
        savedProduct = await uploadProductImages(savedProduct.id, queuedFiles);
        onProductChanged(savedProduct);
      }

      showToast(
        editingProduct ? 'Product updated successfully.' : 'Product created successfully.',
        'success'
      );
      onClose();
    } catch (error: unknown) {
      if (error instanceof AxiosError) {
        const responseData = error.response?.data as
          | { message?: string; errors?: Record<string, string[]> }
          | undefined;

        const mappedErrors: Record<string, string> = {};
        if (responseData?.errors) {
          Object.entries(responseData.errors).forEach(([key, messages]) => {
            if (messages[0]) {
              mappedErrors[key] = messages[0];
            }
          });
        }

        setFieldErrors(mappedErrors);
        setErrorMessage(responseData?.message ?? 'Unable to save product.');
      } else {
        setErrorMessage('Unable to save product. Please check the fields.');
      }
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
      <div className="max-h-[92vh] w-full max-w-3xl overflow-y-auto rounded-2xl bg-white shadow-2xl">
        <div className="flex items-center justify-between border-b border-slate-200 px-6 py-4">
          <h2 className="text-lg font-semibold text-slate-900">
            {editingProduct ? 'Edit Product' : 'Add New Product'}
          </h2>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-5 p-6">
          {errorMessage ? (
            <div className="rounded-lg border border-rose-200 bg-rose-50 px-4 py-2.5 text-sm text-rose-700">
              {errorMessage}
            </div>
          ) : null}

          {/* Multiple Product Images Section */}
          <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-4">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-sm font-semibold text-slate-900">
                  Product Images ({totalImageCount}/{MAX_IMAGES})
                </p>
                <p className="text-xs text-slate-500">
                  Optional. Recommended 1:1 Square (800×800px). JPG, PNG, or WebP up to 2 MB each.
                </p>
              </div>
              {remainingImageSlots > 0 ? (
                <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg bg-indigo-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-indigo-700">
                  <ImagePlus className="h-4 w-4" />
                  <span>Add Images</span>
                  <input
                    type="file"
                    multiple
                    accept="image/jpeg,image/png,image/webp"
                    onChange={handleSelectImages}
                    className="hidden"
                  />
                </label>
              ) : null}
            </div>

            {existingImages.length > 0 || queuedPreviewUrls.length > 0 ? (
              <div className="mt-3 grid grid-cols-3 gap-3 sm:grid-cols-5">
                {existingImages.map((image) => (
                  <div
                    key={image.id}
                    className={`group relative overflow-hidden rounded-lg border bg-white ${
                      image.is_primary ? 'border-indigo-500 ring-2 ring-indigo-500/20' : 'border-slate-200'
                    }`}
                  >
                    <img
                      src={image.image_url}
                      alt="Product"
                      className="aspect-square w-full object-cover"
                    />
                    {image.is_primary ? (
                      <span className="absolute top-1 left-1 rounded bg-indigo-600 px-1.5 py-0.5 text-[10px] font-bold text-white">
                        Primary
                      </span>
                    ) : null}
                    <div className="flex justify-center gap-1 border-t border-slate-100 p-1">
                      {!image.is_primary ? (
                        <button
                          type="button"
                          onClick={() => void handleSetPrimary(image.id)}
                          className="rounded p-1 text-slate-500 hover:bg-indigo-50 hover:text-indigo-600"
                          title="Set as primary"
                        >
                          <Star className="h-3.5 w-3.5" />
                        </button>
                      ) : null}
                      <button
                        type="button"
                        onClick={() => void handleDeleteExistingImage(image.id)}
                        className="rounded p-1 text-slate-500 hover:bg-rose-50 hover:text-rose-600"
                        title="Delete image"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                ))}

                {queuedPreviewUrls.map((previewUrl, index) => (
                  <div
                    key={previewUrl}
                    className="relative overflow-hidden rounded-lg border border-dashed border-indigo-400 bg-white"
                  >
                    <img src={previewUrl} alt="Preview" className="aspect-square w-full object-cover" />
                    <span className="absolute top-1 left-1 rounded bg-amber-500 px-1.5 py-0.5 text-[10px] font-bold text-white">
                      New
                    </span>
                    <button
                      type="button"
                      onClick={() =>
                        setQueuedFiles((previous) =>
                          previous.filter((_, fileIndex) => fileIndex !== index)
                        )
                      }
                      className="flex w-full items-center justify-center border-t border-slate-100 p-1 text-xs text-rose-600 hover:bg-rose-50"
                    >
                      Remove
                    </button>
                  </div>
                ))}
              </div>
            ) : null}
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div className="sm:col-span-2">
              <label className="block text-sm font-medium text-slate-700">Product Name *</label>
              <input
                type="text"
                required
                value={formValues.name}
                onChange={(event) => setFormValues({ ...formValues, name: event.target.value })}
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none"
                placeholder="e.g. Paracetamol 500mg Strip"
              />
            </div>

            {/* Barcode: Manual + Scan + Auto-Generate */}
            <div>
              <label className="block text-sm font-medium text-slate-700">
                Barcode (Manual or Scan)
              </label>
              <div className="mt-1 flex gap-1.5">
                <input
                  type="text"
                  value={formValues.barcode ?? ''}
                  onChange={(event) => setFormValues({ ...formValues, barcode: event.target.value })}
                  className={`flex-1 rounded-lg border px-3 py-2 text-sm focus:outline-none ${
                    fieldErrors.barcode
                      ? 'border-rose-400 focus:border-rose-500'
                      : 'border-slate-300 focus:border-indigo-500'
                  }`}
                  placeholder="8901234567890"
                />
                <button
                  type="button"
                  onClick={() => setScanTarget('barcode')}
                  className="rounded-lg border border-slate-300 px-2.5 text-slate-700 hover:bg-slate-100"
                  title="Scan Barcode"
                >
                  <ScanLine className="h-4 w-4" />
                </button>
                <button
                  type="button"
                  onClick={() =>
                    setFormValues({ ...formValues, barcode: generateNumericBarcode() })
                  }
                  className="rounded-lg border border-slate-300 px-2.5 text-indigo-600 hover:bg-indigo-50"
                  title="Auto-Generate Barcode"
                >
                  <Sparkles className="h-4 w-4" />
                </button>
              </div>
              {fieldErrors.barcode ? (
                <p className="mt-1 text-xs font-medium text-rose-600">{fieldErrors.barcode}</p>
              ) : null}
            </div>

            {/* SKU: Manual + Scan + Auto-Generate */}
            <div>
              <label className="block text-sm font-medium text-slate-700">
                SKU (Manual or Scan)
              </label>
              <div className="mt-1 flex gap-1.5">
                <input
                  type="text"
                  value={formValues.sku ?? ''}
                  onChange={(event) => setFormValues({ ...formValues, sku: event.target.value })}
                  className={`flex-1 rounded-lg border px-3 py-2 text-sm focus:outline-none ${
                    fieldErrors.sku
                      ? 'border-rose-400 focus:border-rose-500'
                      : 'border-slate-300 focus:border-indigo-500'
                  }`}
                  placeholder="SKU-1001"
                />
                <button
                  type="button"
                  onClick={() => setScanTarget('sku')}
                  className="rounded-lg border border-slate-300 px-2.5 text-slate-700 hover:bg-slate-100"
                  title="Scan SKU"
                >
                  <ScanLine className="h-4 w-4" />
                </button>
                <button
                  type="button"
                  onClick={() => setFormValues({ ...formValues, sku: generateSkuCode() })}
                  className="rounded-lg border border-slate-300 px-2.5 text-indigo-600 hover:bg-indigo-50"
                  title="Auto-Generate SKU"
                >
                  <Sparkles className="h-4 w-4" />
                </button>
              </div>
              {fieldErrors.sku ? (
                <p className="mt-1 text-xs font-medium text-rose-600">{fieldErrors.sku}</p>
              ) : null}
            </div>

            <div>
              <label className="block text-sm font-medium text-slate-700">Batch Number</label>
              <input
                type="text"
                value={formValues.batch_number ?? ''}
                onChange={(event) =>
                  setFormValues({ ...formValues, batch_number: event.target.value })
                }
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none"
                placeholder="BATCH-2026-A"
              />
            </div>

            {/* Manufacturing Date: Manual typing + Calendar Picker */}
            <div>
              <label className="block text-sm font-medium text-slate-700">
                Manufacturing Date (Optional)
              </label>
              <DateInputWithCalendar
                value={formValues.manufacturing_date ?? ''}
                onChange={(nextDate) =>
                  setFormValues({ ...formValues, manufacturing_date: nextDate })
                }
              />
              {fieldErrors.manufacturing_date ? (
                <p className="mt-1 text-xs font-medium text-rose-600">
                  {fieldErrors.manufacturing_date}
                </p>
              ) : null}
            </div>

            {/* Expiry Date: Manual typing + Calendar Picker */}
            <div>
              <label className="block text-sm font-medium text-slate-700">
                Expiry Date (Type or Calendar)
              </label>
              <DateInputWithCalendar
                value={formValues.expiry_date ?? ''}
                onChange={(nextDate) => setFormValues({ ...formValues, expiry_date: nextDate })}
              />
              {fieldErrors.expiry_date ? (
                <p className="mt-1 text-xs font-medium text-rose-600">{fieldErrors.expiry_date}</p>
              ) : null}
            </div>

            <div>
              <label className="block text-sm font-medium text-slate-700">HSN / SAC Code</label>
              <input
                type="text"
                value={formValues.hsn_sac_code ?? ''}
                onChange={(event) =>
                  setFormValues({ ...formValues, hsn_sac_code: event.target.value })
                }
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none"
                placeholder="30049099"
              />
            </div>

            <div>
              <label className="block text-sm font-medium text-slate-700">Unit *</label>
              <select
                value={isCustomUnit ? CUSTOM_UNIT_OPTION : formValues.unit}
                onChange={(event) => {
                  const selectedValue = event.target.value;
                  if (selectedValue === CUSTOM_UNIT_OPTION) {
                    setIsCustomUnit(true);
                    setFormValues({ ...formValues, unit: '' });
                  } else {
                    setIsCustomUnit(false);
                    setFormValues({ ...formValues, unit: selectedValue });
                  }
                }}
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none"
              >
                {PRESET_PRODUCT_UNITS.map((unitOption) => (
                  <option key={unitOption} value={unitOption}>
                    {unitOption}
                  </option>
                ))}
                <option value={CUSTOM_UNIT_OPTION}>Custom Unit...</option>
              </select>
              {isCustomUnit ? (
                <input
                  type="text"
                  required
                  maxLength={20}
                  value={formValues.unit}
                  onChange={(event) => setFormValues({ ...formValues, unit: event.target.value })}
                  className="mt-2 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none"
                  placeholder="Enter custom unit (e.g. jar, bundle)"
                />
              ) : null}
            </div>

            {canViewCost ? (
              <div>
                <label className="block text-sm font-medium text-slate-700">
                  Purchase Price (INR) *
                </label>
                <input
                  type="number"
                  step="0.01"
                  min="0"
                  required
                  value={formValues.purchase_price}
                  onChange={(event) =>
                    setFormValues({ ...formValues, purchase_price: Number(event.target.value) })
                  }
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none"
                />
              </div>
            ) : null}

            <div>
              <label className="block text-sm font-medium text-slate-700">
                Selling Price (INR) *
              </label>
              <input
                type="number"
                step="0.01"
                min="0"
                required
                value={formValues.selling_price}
                onChange={(event) =>
                  setFormValues({ ...formValues, selling_price: Number(event.target.value) })
                }
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none"
              />
            </div>

            <div>
              <label className="block text-sm font-medium text-slate-700">MRP (INR)</label>
              <input
                type="number"
                step="0.01"
                min="0"
                value={formValues.mrp ?? ''}
                onChange={(event) =>
                  setFormValues({
                    ...formValues,
                    mrp: event.target.value === '' ? null : Number(event.target.value),
                  })
                }
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none"
                placeholder="Optional"
              />
            </div>

            {canViewCost ? (
              <div className="flex items-end">
                <div
                  className={`w-full rounded-lg border px-3 py-2 text-xs font-semibold ${
                    profitAmount >= 0
                      ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
                      : 'border-rose-200 bg-rose-50 text-rose-800'
                  }`}
                >
                  Estimated Margin: INR {profitAmount.toFixed(2)} ({profitMarginPercent}%)
                </div>
              </div>
            ) : null}

            <div>
              <label className="block text-sm font-medium text-slate-700">Stock Quantity *</label>
              <input
                type="number"
                step="0.01"
                min="0"
                required
                value={formValues.stock_quantity}
                onChange={(event) =>
                  setFormValues({ ...formValues, stock_quantity: Number(event.target.value) })
                }
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none"
              />
            </div>

            <div>
              <label className="block text-sm font-medium text-slate-700">
                Low Stock Alert Threshold
              </label>
              <input
                type="number"
                step="0.01"
                min="0"
                required
                value={formValues.low_stock_threshold}
                onChange={(event) =>
                  setFormValues({ ...formValues, low_stock_threshold: Number(event.target.value) })
                }
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none"
              />
            </div>

            <div>
              <label className="block text-sm font-medium text-slate-700">GST % *</label>
              <select
                value={formValues.gst_percent}
                onChange={(event) =>
                  setFormValues({ ...formValues, gst_percent: Number(event.target.value) })
                }
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none"
              >
                <option value={0}>0% (Exempt)</option>
                <option value={5}>5%</option>
                <option value={12}>12%</option>
                <option value={18}>18%</option>
                <option value={28}>28%</option>
              </select>
            </div>

            <div className="flex items-center gap-2 pt-6">
              <input
                id="product-active"
                type="checkbox"
                checked={formValues.is_active}
                onChange={(event) =>
                  setFormValues({ ...formValues, is_active: event.target.checked })
                }
                className="h-4 w-4 rounded border-slate-300 text-indigo-600 focus:ring-indigo-500"
              />
              <label htmlFor="product-active" className="text-sm font-medium text-slate-700">
                Active for billing
              </label>
            </div>
          </div>

          <div className="flex justify-end gap-3 border-t border-slate-200 pt-4">
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg border border-slate-300 px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={isSubmitting}
              className="rounded-lg bg-indigo-600 px-4 py-2 text-sm font-semibold text-white hover:bg-indigo-700 disabled:opacity-50"
            >
              {isSubmitting
                ? 'Saving...'
                : editingProduct
                  ? 'Update Product'
                  : 'Create Product'}
            </button>
          </div>
        </form>
      </div>

      <BarcodeScanModal
        isOpen={scanTarget !== null}
        fieldLabel={scanTarget === 'sku' ? 'SKU' : 'Barcode'}
        onClose={() => setScanTarget(null)}
        onDetected={(scannedValue) => {
          if (scanTarget === 'sku') {
            setFormValues((previous) => ({ ...previous, sku: scannedValue }));
          } else {
            setFormValues((previous) => ({ ...previous, barcode: scannedValue }));
          }
        }}
      />
    </div>
  );
}
