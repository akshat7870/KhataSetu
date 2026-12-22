import { useCallback, useEffect, useMemo, useRef, useState, type KeyboardEvent } from 'react';
import {
  CloudOff,
  Plus,
  Printer,
  RefreshCw,
  Search,
  Trash2,
  Wifi,
} from 'lucide-react';
import { createInvoiceOnline } from '../api/billingApi';
import { DashboardLayout } from '../components/DashboardLayout';
import { PrintableInvoiceModal, type PrintableBillData } from '../components/PrintableInvoice';
import { SearchLookupModal, type LookupMode } from '../components/SearchLookupModal';
import { useAuth } from '../hooks/useAuth';
import { useOfflineSync } from '../hooks/useOfflineSync';
import type { Customer, OfflinePendingBill, Product } from '../types';
import { calculatePosInvoice, type CartLineInput } from '../utils/gstCalculator';

export function BillingPage() {
  const { user } = useAuth();
  const {
    isOnline,
    isSyncing,
    pendingSyncCount,
    cachedProducts,
    cachedCustomers,
    pendingBills,
    lastSyncMessage,
    queueBillOffline,
    syncPendingBillsNow,
  } = useOfflineSync();

  const [selectedCustomer, setSelectedCustomer] = useState<Customer | null>(null);
  const [selectedProduct, setSelectedProduct] = useState<Product | null>(null);
  const [quantityInput, setQuantityInput] = useState<string>('1');
  const [unitPriceInput, setUnitPriceInput] = useState<string>('0');
  const [discountInput, setDiscountInput] = useState<string>('0');
  const [paidAmountInput, setPaidAmountInput] = useState<string>('0');
  const [cartLines, setCartLines] = useState<CartLineInput[]>([]);

  const [lookupModalOpen, setLookupModalOpen] = useState(false);
  const [lookupMode, setLookupMode] = useState<LookupMode>('product');
  const [printableBill, setPrintableBill] = useState<PrintableBillData | null>(null);
  const [isSavingBill, setIsSavingBill] = useState(false);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);

  // Refs for mouse-free keyboard navigation via Enter, F1, F2, Ctrl+S, and Esc.
  const customerButtonRef = useRef<HTMLButtonElement>(null);
  const productSearchButtonRef = useRef<HTMLButtonElement>(null);
  const quantityFieldRef = useRef<HTMLInputElement>(null);
  const unitPriceFieldRef = useRef<HTMLInputElement>(null);
  const discountFieldRef = useRef<HTMLInputElement>(null);
  const paidAmountFieldRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!selectedCustomer && cachedCustomers.length > 0) {
      setSelectedCustomer(cachedCustomers[0]);
    }
  }, [cachedCustomers, selectedCustomer]);

  const invoiceCalculation = useMemo(
    () =>
      calculatePosInvoice(
        cartLines,
        user?.company?.state_code,
        selectedCustomer?.state_code
      ),
    [cartLines, user?.company?.state_code, selectedCustomer?.state_code]
  );

  const handleResetNewBill = useCallback(() => {
    setCartLines([]);
    setSelectedProduct(null);
    setQuantityInput('1');
    setUnitPriceInput('0');
    setDiscountInput('0');
    setPaidAmountInput('0');
    setStatusMessage('Started a new bill.');
    productSearchButtonRef.current?.focus();
  }, []);

  const handleSelectProduct = (product: Product) => {
    setSelectedProduct(product);
    setUnitPriceInput(product.selling_price);
    setQuantityInput('1');
    setDiscountInput('0');
    window.setTimeout(() => {
      quantityFieldRef.current?.focus();
      quantityFieldRef.current?.select();
    }, 30);
  };

  const handleAddLineItem = () => {
    if (!selectedProduct) {
      setLookupMode('product');
      setLookupModalOpen(true);
      return;
    }

    const quantity = Math.max(0.01, Number(quantityInput) || 1);
    const unitPrice = Math.max(0, Number(unitPriceInput) || 0);
    const discountAmount = Math.max(0, Number(discountInput) || 0);

    setCartLines((previousLines) => [
      ...previousLines,
      {
        productId: selectedProduct.id,
        productName: selectedProduct.name,
        hsnSacCode: selectedProduct.hsn_sac_code,
        quantity,
        unitPrice,
        discountAmount,
        gstPercent: Number(selectedProduct.gst_percent),
      },
    ]);

    setSelectedProduct(null);
    setQuantityInput('1');
    setUnitPriceInput('0');
    setDiscountInput('0');
    productSearchButtonRef.current?.focus();
  };

  const handleSaveAndPrintBill = useCallback(async () => {
    if (!user || !selectedCustomer || invoiceCalculation.lines.length === 0 || isSavingBill) {
      setStatusMessage('Select a customer and add at least one item before saving.');
      return;
    }

    setIsSavingBill(true);
    setStatusMessage(null);

    const clientUuid = crypto.randomUUID();
    const invoiceDate = new Date().toISOString().slice(0, 10);
    const paidAmount = Math.max(0, Number(paidAmountInput) || 0);

    const apiPayload = {
      client_uuid: clientUuid,
      customer_id: selectedCustomer.id,
      invoice_date: invoiceDate,
      place_of_supply_state_code: selectedCustomer.state_code ?? undefined,
      paid_amount: paidAmount,
      items: invoiceCalculation.lines.map((line) => ({
        product_id: line.productId,
        quantity: line.quantity,
        unit_price: line.unitPrice,
        discount_amount: line.discountAmount,
      })),
    };

    const queueOfflineFallback = async () => {
      const offlineBill: OfflinePendingBill = {
        client_uuid: clientUuid,
        company_id: user.company_id,
        customer_id: selectedCustomer.id,
        customer_name: selectedCustomer.name,
        customer_phone: selectedCustomer.phone,
        invoice_date: invoiceDate,
        place_of_supply_state_code: selectedCustomer.state_code,
        paid_amount: paidAmount,
        is_inter_state: invoiceCalculation.isInterState,
        subtotal_amount: invoiceCalculation.subtotalAmount.toFixed(2),
        discount_amount: invoiceCalculation.discountAmount.toFixed(2),
        taxable_amount: invoiceCalculation.taxableAmount.toFixed(2),
        cgst_amount: invoiceCalculation.cgstAmount.toFixed(2),
        sgst_amount: invoiceCalculation.sgstAmount.toFixed(2),
        igst_amount: invoiceCalculation.igstAmount.toFixed(2),
        total_tax_amount: invoiceCalculation.totalTaxAmount.toFixed(2),
        total_amount: invoiceCalculation.totalAmount.toFixed(2),
        items: invoiceCalculation.lines.map((line) => ({
          product_id: line.productId,
          product_name: line.productName,
          hsn_sac_code: line.hsnSacCode,
          quantity: line.quantity,
          unit_price: line.unitPrice,
          discount_amount: line.discountAmount,
          gst_percent: line.gstPercent.toFixed(2),
          taxable_amount: line.taxableAmount.toFixed(2),
          cgst_amount: line.cgstAmount.toFixed(2),
          sgst_amount: line.sgstAmount.toFixed(2),
          igst_amount: line.igstAmount.toFixed(2),
          line_total: line.lineTotal.toFixed(2),
        })),
        created_at: new Date().toISOString(),
      };

      await queueBillOffline(offlineBill);

      setPrintableBill({
        invoiceNumber: `OFFLINE-${clientUuid.slice(0, 8).toUpperCase()}`,
        invoiceDate,
        customerName: selectedCustomer.name,
        customerPhone: selectedCustomer.phone,
        customerGstin: selectedCustomer.gstin,
        placeOfSupplyStateCode: selectedCustomer.state_code,
        isInterState: invoiceCalculation.isInterState,
        isPendingSync: true,
        subtotalAmount: offlineBill.subtotal_amount,
        discountAmount: offlineBill.discount_amount,
        taxableAmount: offlineBill.taxable_amount,
        cgstAmount: offlineBill.cgst_amount,
        sgstAmount: offlineBill.sgst_amount,
        igstAmount: offlineBill.igst_amount,
        totalTaxAmount: offlineBill.total_tax_amount,
        totalAmount: offlineBill.total_amount,
        paidAmount: paidAmount.toFixed(2),
        items: offlineBill.items.map((item) => ({
          productName: item.product_name,
          hsnSacCode: item.hsn_sac_code,
          quantity: item.quantity.toFixed(2),
          unitPrice: item.unit_price.toFixed(2),
          taxableAmount: item.taxable_amount,
          gstPercent: item.gst_percent,
          cgstAmount: item.cgst_amount,
          sgstAmount: item.sgst_amount,
          igstAmount: item.igst_amount,
          lineTotal: item.line_total,
        })),
      });

      setStatusMessage('Internet offline: bill queued locally in IndexedDB (Pending Sync).');
    };

    try {
      if (!isOnline) {
        await queueOfflineFallback();
      } else {
        const createdInvoice = await createInvoiceOnline(apiPayload);

        setPrintableBill({
          serverInvoiceId: createdInvoice.id,
          invoiceNumber: createdInvoice.invoice_number,
          invoiceDate: createdInvoice.invoice_date.slice(0, 10),
          customerName: selectedCustomer.name,
          customerPhone: selectedCustomer.phone,
          customerGstin: selectedCustomer.gstin,
          placeOfSupplyStateCode: selectedCustomer.state_code,
          isInterState: Boolean(createdInvoice.is_inter_state),
          subtotalAmount: createdInvoice.subtotal_amount ?? '0.00',
          discountAmount: createdInvoice.discount_amount ?? '0.00',
          taxableAmount: createdInvoice.taxable_amount ?? '0.00',
          cgstAmount: createdInvoice.cgst_amount ?? '0.00',
          sgstAmount: createdInvoice.sgst_amount ?? '0.00',
          igstAmount: createdInvoice.igst_amount ?? '0.00',
          totalTaxAmount: createdInvoice.total_tax_amount ?? '0.00',
          totalAmount: createdInvoice.total_amount,
          paidAmount: createdInvoice.paid_amount,
          items: (createdInvoice.items ?? []).map((item) => ({
            productName: item.product_name,
            hsnSacCode: item.hsn_sac_code,
            quantity: item.quantity,
            unitPrice: item.unit_price,
            taxableAmount: item.taxable_amount,
            gstPercent: item.gst_percent,
            cgstAmount: item.cgst_amount,
            sgstAmount: item.sgst_amount,
            igstAmount: item.igst_amount,
            lineTotal: item.line_total,
          })),
        });

        setStatusMessage(`Saved GST Invoice ${createdInvoice.invoice_number}.`);
      }

      setCartLines([]);
      setPaidAmountInput('0');
    } catch {
      // Network drop mid-request falls back seamlessly to IndexedDB offline queue.
      await queueOfflineFallback();
    } finally {
      setIsSavingBill(false);
    }
  }, [
    user,
    selectedCustomer,
    invoiceCalculation,
    isSavingBill,
    paidAmountInput,
    isOnline,
    queueBillOffline,
  ]);

  useEffect(() => {
    const handleGlobalShortcuts = (event: globalThis.KeyboardEvent) => {
      if (event.key === 'F2') {
        event.preventDefault();
        handleResetNewBill();
        return;
      }

      if (event.key === 'F1') {
        event.preventDefault();
        setLookupMode('product');
        setLookupModalOpen(true);
        return;
      }

      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 's') {
        event.preventDefault();
        void handleSaveAndPrintBill();
        return;
      }

      if (event.key === 'Escape') {
        if (lookupModalOpen) {
          setLookupModalOpen(false);
        } else if (printableBill) {
          setPrintableBill(null);
        }
      }
    };

    window.addEventListener('keydown', handleGlobalShortcuts);
    return () => window.removeEventListener('keydown', handleGlobalShortcuts);
  }, [handleResetNewBill, handleSaveAndPrintBill, lookupModalOpen, printableBill]);

  const handleFieldEnterAdvance = (
    event: KeyboardEvent<HTMLInputElement>,
    nextAction: () => void
  ) => {
    if (event.key === 'Enter') {
      event.preventDefault();
      nextAction();
    }
  };

  return (
    <DashboardLayout pageTitle="POS Billing (Keyboard-First)">
      <div className="space-y-4">
        {/* Shortcut Strip & Offline Sync Bar */}
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white px-4 py-3 shadow-xs">
          <div className="flex flex-wrap items-center gap-2 text-xs text-slate-600">
            <span className="rounded bg-slate-100 px-2 py-1 font-semibold">F1 Search</span>
            <span className="rounded bg-slate-100 px-2 py-1 font-semibold">F2 New Bill</span>
            <span className="rounded bg-slate-100 px-2 py-1 font-semibold">Enter Next Field</span>
            <span className="rounded bg-slate-100 px-2 py-1 font-semibold">Ctrl+S Save & Print</span>
            <span className="rounded bg-slate-100 px-2 py-1 font-semibold">Esc Close Popup</span>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <span
              className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-semibold ${
                isOnline ? 'bg-emerald-100 text-emerald-700' : 'bg-rose-100 text-rose-700'
              }`}
            >
              {isOnline ? <Wifi className="h-3.5 w-3.5" /> : <CloudOff className="h-3.5 w-3.5" />}
              <span>{isOnline ? 'Online' : 'Offline Mode'}</span>
            </span>

            {pendingSyncCount > 0 ? (
              <button
                type="button"
                onClick={() => void syncPendingBillsNow()}
                disabled={!isOnline || isSyncing}
                className="inline-flex items-center gap-1.5 rounded-full bg-amber-100 px-3 py-1 text-xs font-semibold text-amber-800 hover:bg-amber-200 disabled:opacity-60"
              >
                <RefreshCw className={`h-3.5 w-3.5 ${isSyncing ? 'animate-spin' : ''}`} />
                <span>Pending Sync: {pendingSyncCount}</span>
              </button>
            ) : null}
          </div>
        </div>

        {statusMessage || lastSyncMessage ? (
          <div className="rounded-lg border border-indigo-200 bg-indigo-50 px-4 py-2.5 text-sm font-medium text-indigo-800">
            {statusMessage ?? lastSyncMessage}
          </div>
        ) : null}

        <div className="grid grid-cols-1 gap-5 xl:grid-cols-3">
          {/* Left 2 Columns: Customer + Item Entry + Cart */}
          <div className="space-y-4 xl:col-span-2">
            {/* Customer & Item Quick Bar */}
            <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs">
              <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
                <div>
                  <label className="block text-xs font-semibold text-slate-600 uppercase">
                    Customer (F1)
                  </label>
                  <button
                    ref={customerButtonRef}
                    type="button"
                    onClick={() => {
                      setLookupMode('customer');
                      setLookupModalOpen(true);
                    }}
                    className="mt-1 flex w-full items-center justify-between rounded-lg border border-slate-300 bg-slate-50 px-3 py-2 text-left text-sm hover:border-indigo-400"
                  >
                    <span className="font-medium text-slate-900">
                      {selectedCustomer ? selectedCustomer.name : 'Select Customer...'}
                    </span>
                    <span className="text-xs text-slate-500">
                      State: {selectedCustomer?.state_code ?? 'N/A'}
                    </span>
                  </button>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-600 uppercase">
                    Product Search (F1)
                  </label>
                  <button
                    ref={productSearchButtonRef}
                    type="button"
                    onClick={() => {
                      setLookupMode('product');
                      setLookupModalOpen(true);
                    }}
                    className="mt-1 flex w-full items-center justify-between rounded-lg border border-slate-300 bg-slate-50 px-3 py-2 text-left text-sm hover:border-indigo-400"
                  >
                    <span className="flex items-center gap-2 font-medium text-slate-900">
                      <Search className="h-4 w-4 text-slate-400" />
                      <span>{selectedProduct ? selectedProduct.name : 'Search Product / Barcode...'}</span>
                    </span>
                    {selectedProduct ? (
                      <span className="text-xs text-indigo-700">GST {selectedProduct.gst_percent}%</span>
                    ) : null}
                  </button>
                </div>
              </div>

              {/* Line Entry Controls */}
              <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-4">
                <div>
                  <label className="block text-xs font-medium text-slate-600">Quantity</label>
                  <input
                    ref={quantityFieldRef}
                    type="number"
                    step="0.01"
                    min="0.01"
                    value={quantityInput}
                    onChange={(event) => setQuantityInput(event.target.value)}
                    onKeyDown={(event) =>
                      handleFieldEnterAdvance(event, () => unitPriceFieldRef.current?.focus())
                    }
                    className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none"
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-600">Unit Rate (INR)</label>
                  <input
                    ref={unitPriceFieldRef}
                    type="number"
                    step="0.01"
                    min="0"
                    value={unitPriceInput}
                    onChange={(event) => setUnitPriceInput(event.target.value)}
                    onKeyDown={(event) =>
                      handleFieldEnterAdvance(event, () => discountFieldRef.current?.focus())
                    }
                    className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none"
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-600">Discount (INR)</label>
                  <input
                    ref={discountFieldRef}
                    type="number"
                    step="0.01"
                    min="0"
                    value={discountInput}
                    onChange={(event) => setDiscountInput(event.target.value)}
                    onKeyDown={(event) => handleFieldEnterAdvance(event, handleAddLineItem)}
                    className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none"
                  />
                </div>

                <div className="flex items-end">
                  <button
                    type="button"
                    onClick={handleAddLineItem}
                    className="flex w-full items-center justify-center gap-1.5 rounded-lg bg-indigo-600 px-3 py-2 text-sm font-semibold text-white hover:bg-indigo-700"
                  >
                    <Plus className="h-4 w-4" />
                    <span>Add Item</span>
                  </button>
                </div>
              </div>
            </div>

            {/* Bill Items Table */}
            <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xs">
              <div className="overflow-x-auto">
                <table className="min-w-full divide-y divide-slate-200 text-left text-sm">
                  <thead className="bg-slate-50 text-xs font-semibold text-slate-600 uppercase">
                    <tr>
                      <th className="px-4 py-3">Item</th>
                      <th className="px-4 py-3 text-right">Qty</th>
                      <th className="px-4 py-3 text-right">Rate</th>
                      <th className="px-4 py-3 text-right">Taxable</th>
                      <th className="px-4 py-3 text-right">GST</th>
                      <th className="px-4 py-3 text-right">Line Total</th>
                      <th className="px-4 py-3 text-right" />
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {invoiceCalculation.lines.length === 0 ? (
                      <tr>
                        <td colSpan={7} className="px-4 py-10 text-center text-slate-500">
                          Press <span className="font-semibold">F1</span> to search and add items to this bill.
                        </td>
                      </tr>
                    ) : (
                      invoiceCalculation.lines.map((line, index) => (
                        <tr key={`${line.productId}-${index}`}>
                          <td className="px-4 py-3 font-medium text-slate-900">
                            {line.productName}
                          </td>
                          <td className="px-4 py-3 text-right">{line.quantity.toFixed(2)}</td>
                          <td className="px-4 py-3 text-right">{line.unitPrice.toFixed(2)}</td>
                          <td className="px-4 py-3 text-right">{line.taxableAmount.toFixed(2)}</td>
                          <td className="px-4 py-3 text-right text-xs text-slate-600">
                            {line.gstPercent}% (INR{' '}
                            {(line.cgstAmount + line.sgstAmount + line.igstAmount).toFixed(2)})
                          </td>
                          <td className="px-4 py-3 text-right font-semibold text-slate-900">
                            INR {line.lineTotal.toFixed(2)}
                          </td>
                          <td className="px-4 py-3 text-right">
                            <button
                              type="button"
                              onClick={() =>
                                setCartLines((previous) =>
                                  previous.filter((_, itemIndex) => itemIndex !== index)
                                )
                              }
                              className="rounded p-1 text-slate-400 hover:bg-rose-50 hover:text-rose-600"
                            >
                              <Trash2 className="h-4 w-4" />
                            </button>
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          </div>

          {/* Right Column: Live GST Summary & Offline Queue */}
          <div className="space-y-4">
            <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs">
              <div className="flex items-center justify-between border-b border-slate-200 pb-3">
                <h2 className="text-base font-semibold text-slate-900">GST Summary</h2>
                <span className="rounded-full bg-indigo-50 px-2.5 py-0.5 text-xs font-semibold text-indigo-700">
                  {invoiceCalculation.isInterState ? 'Inter-State (IGST)' : 'Same State (CGST+SGST)'}
                </span>
              </div>

              <div className="mt-4 space-y-2 text-sm">
                <div className="flex justify-between text-slate-600">
                  <span>Subtotal</span>
                  <span>INR {invoiceCalculation.subtotalAmount.toFixed(2)}</span>
                </div>
                <div className="flex justify-between text-slate-600">
                  <span>Discount</span>
                  <span>- INR {invoiceCalculation.discountAmount.toFixed(2)}</span>
                </div>
                <div className="flex justify-between font-medium text-slate-800">
                  <span>Taxable Value</span>
                  <span>INR {invoiceCalculation.taxableAmount.toFixed(2)}</span>
                </div>

                {invoiceCalculation.isInterState ? (
                  <div className="flex justify-between text-slate-600">
                    <span>IGST</span>
                    <span>INR {invoiceCalculation.igstAmount.toFixed(2)}</span>
                  </div>
                ) : (
                  <>
                    <div className="flex justify-between text-slate-600">
                      <span>CGST</span>
                      <span>INR {invoiceCalculation.cgstAmount.toFixed(2)}</span>
                    </div>
                    <div className="flex justify-between text-slate-600">
                      <span>SGST</span>
                      <span>INR {invoiceCalculation.sgstAmount.toFixed(2)}</span>
                    </div>
                  </>
                )}

                <div className="flex justify-between border-t border-slate-200 pt-3 text-lg font-bold text-slate-900">
                  <span>Grand Total</span>
                  <span>INR {invoiceCalculation.totalAmount.toFixed(2)}</span>
                </div>
              </div>

              <div className="mt-4">
                <label className="block text-xs font-semibold text-slate-600 uppercase">
                  Paid Amount (INR)
                </label>
                <input
                  ref={paidAmountFieldRef}
                  type="number"
                  step="0.01"
                  min="0"
                  value={paidAmountInput}
                  onChange={(event) => setPaidAmountInput(event.target.value)}
                  onKeyDown={(event) =>
                    handleFieldEnterAdvance(event, () => void handleSaveAndPrintBill())
                  }
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-semibold focus:border-indigo-500 focus:outline-none"
                />
              </div>

              <div className="mt-5 grid grid-cols-2 gap-2.5">
                <button
                  type="button"
                  onClick={handleResetNewBill}
                  className="rounded-lg border border-slate-300 px-3 py-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-50"
                >
                  New Bill (F2)
                </button>
                <button
                  type="button"
                  disabled={isSavingBill || invoiceCalculation.lines.length === 0}
                  onClick={() => void handleSaveAndPrintBill()}
                  className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-indigo-600 px-3 py-2.5 text-sm font-semibold text-white hover:bg-indigo-700 disabled:opacity-50"
                >
                  <Printer className="h-4 w-4" />
                  <span>{isSavingBill ? 'Saving...' : 'Save & Print'}</span>
                </button>
              </div>
            </div>

            {/* Offline Queue Preview */}
            {pendingBills.length > 0 ? (
              <div className="rounded-xl border border-amber-200 bg-amber-50/70 p-4">
                <h3 className="text-sm font-semibold text-amber-900">
                  Offline Queue ({pendingBills.length})
                </h3>
                <div className="mt-2 space-y-2">
                  {pendingBills.map((queuedBill) => (
                    <div
                      key={queuedBill.client_uuid}
                      className="flex items-center justify-between rounded-lg bg-white px-3 py-2 text-xs shadow-2xs"
                    >
                      <div>
                        <p className="font-semibold text-slate-900">{queuedBill.customer_name}</p>
                        <p className="text-slate-500">INR {queuedBill.total_amount}</p>
                      </div>
                      <span className="rounded-full bg-amber-100 px-2 py-0.5 font-semibold text-amber-800">
                        Pending Sync
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            ) : null}
          </div>
        </div>
      </div>

      <SearchLookupModal
        isOpen={lookupModalOpen}
        mode={lookupMode}
        products={cachedProducts}
        customers={cachedCustomers}
        onClose={() => setLookupModalOpen(false)}
        onSelectProduct={handleSelectProduct}
        onSelectCustomer={(customer) => {
          setSelectedCustomer(customer);
          productSearchButtonRef.current?.focus();
        }}
      />

      <PrintableInvoiceModal
        isOpen={printableBill !== null}
        company={user?.company}
        billData={printableBill}
        onClose={() => setPrintableBill(null)}
      />
    </DashboardLayout>
  );
}
