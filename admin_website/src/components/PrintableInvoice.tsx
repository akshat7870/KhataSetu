import { useRef, useState } from 'react';
import { MessageCircle, Printer, X } from 'lucide-react';
import { QRCodeSVG } from 'qrcode.react';
import { useReactToPrint } from 'react-to-print';
import { getInvoicePdfUrl } from '../api/billingApi';
import type { Company } from '../types';

export type PrintPaperFormat = 'a4' | 'a5' | 'thermal-2' | 'thermal-3';

export interface PrintableBillLine {
  productName: string;
  hsnSacCode: string | null;
  quantity: string;
  unitPrice: string;
  taxableAmount: string;
  gstPercent: string;
  cgstAmount: string;
  sgstAmount: string;
  igstAmount: string;
  lineTotal: string;
}

export interface PrintableBillData {
  serverInvoiceId?: number;
  invoiceNumber: string;
  invoiceDate: string;
  customerName: string;
  customerPhone: string | null;
  customerGstin: string | null;
  placeOfSupplyStateCode: string | null;
  isInterState: boolean;
  isPendingSync?: boolean;
  subtotalAmount: string;
  discountAmount: string;
  taxableAmount: string;
  cgstAmount: string;
  sgstAmount: string;
  igstAmount: string;
  totalTaxAmount: string;
  totalAmount: string;
  paidAmount: string;
  items: PrintableBillLine[];
}

interface PrintableInvoiceModalProps {
  isOpen: boolean;
  company: Company | undefined;
  billData: PrintableBillData | null;
  onClose: () => void;
}

const PAPER_CONTAINER_CLASSES: Record<PrintPaperFormat, string> = {
  a4: 'w-[210mm] min-h-[297mm] p-8 text-xs',
  a5: 'w-[148mm] min-h-[210mm] p-5 text-[11px]',
  'thermal-2': 'w-[58mm] p-2 text-[10px] font-mono',
  'thermal-3': 'w-[80mm] p-3 text-[11px] font-mono',
};

export function PrintableInvoiceModal({
  isOpen,
  company,
  billData,
  onClose,
}: PrintableInvoiceModalProps) {
  const [paperFormat, setPaperFormat] = useState<PrintPaperFormat>('a4');
  const [upiVpa, setUpiVpa] = useState<string>('khatasetu@upi');
  const printableAreaRef = useRef<HTMLDivElement>(null);

  const handlePrint = useReactToPrint({
    contentRef: printableAreaRef,
    documentTitle: billData ? `Invoice-${billData.invoiceNumber}` : 'Invoice',
  });

  if (!isOpen || !billData) {
    return null;
  }

  const isThermalFormat = paperFormat === 'thermal-2' || paperFormat === 'thermal-3';
  const companyName = company?.name ?? 'Khata Setu Traders';
  const upiUri = `upi://pay?pa=${encodeURIComponent(upiVpa)}&pn=${encodeURIComponent(
    companyName
  )}&am=${encodeURIComponent(billData.totalAmount)}&cu=INR&tn=${encodeURIComponent(
    `Invoice ${billData.invoiceNumber}`
  )}`;

  const handleWhatsAppShare = () => {
    const cleanedPhone = (billData.customerPhone ?? '').replace(/\D/g, '');
    const formattedPhone = cleanedPhone.length === 10 ? `91${cleanedPhone}` : cleanedPhone;
    const pdfUrl = billData.serverInvoiceId ? getInvoicePdfUrl(billData.serverInvoiceId) : null;

    const messageLines = [
      `Hello ${billData.customerName},`,
      `Thank you for your business with *${companyName}*.`,
      `Invoice No: *${billData.invoiceNumber}*`,
      `Date: ${billData.invoiceDate}`,
      `Total Amount: *INR ${billData.totalAmount}*`,
      pdfUrl ? `Download GST Invoice PDF: ${pdfUrl}` : 'Invoice saved and queued for sync.',
    ];

    const whatsappUrl = formattedPhone
      ? `https://wa.me/${formattedPhone}?text=${encodeURIComponent(messageLines.join('\n'))}`
      : `https://wa.me/?text=${encodeURIComponent(messageLines.join('\n'))}`;

    window.open(whatsappUrl, '_blank', 'noopener,noreferrer');
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4">
      <div className="flex max-h-[92vh] w-full max-w-5xl flex-col overflow-hidden rounded-2xl bg-slate-100 shadow-2xl">
        {/* Controls Header */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 bg-white px-5 py-3.5">
          <div className="flex flex-wrap items-center gap-3">
            <h2 className="text-base font-semibold text-slate-900">
              Invoice Preview ({billData.invoiceNumber})
            </h2>
            {billData.isPendingSync ? (
              <span className="rounded-full bg-amber-100 px-2.5 py-0.5 text-xs font-semibold text-amber-800">
                Pending Sync
              </span>
            ) : null}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <select
              value={paperFormat}
              onChange={(event) => setPaperFormat(event.target.value as PrintPaperFormat)}
              className="rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs font-medium text-slate-700"
              aria-label="Select print format"
            >
              <option value="a4">A4 Standard</option>
              <option value="a5">A5 Compact</option>
              <option value="thermal-2">2-inch Thermal (58mm)</option>
              <option value="thermal-3">3-inch Thermal (80mm)</option>
            </select>

            <input
              type="text"
              value={upiVpa}
              onChange={(event) => setUpiVpa(event.target.value)}
              placeholder="Merchant UPI ID"
              className="w-36 rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs text-slate-700"
              title="Merchant UPI VPA for QR code"
            />

            <button
              type="button"
              onClick={handleWhatsAppShare}
              className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-emerald-700"
            >
              <MessageCircle className="h-4 w-4" />
              <span>WhatsApp PDF</span>
            </button>

            <button
              type="button"
              onClick={() => handlePrint()}
              className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-indigo-700"
            >
              <Printer className="h-4 w-4" />
              <span>Print</span>
            </button>

            <button
              type="button"
              onClick={onClose}
              className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100"
            >
              <X className="h-5 w-5" />
            </button>
          </div>
        </div>

        {/* Printable Sheet Preview */}
        <div className="flex-1 overflow-auto p-6">
          <div
            ref={printableAreaRef}
            className={`mx-auto bg-white text-slate-900 shadow-sm ${PAPER_CONTAINER_CLASSES[paperFormat]}`}
          >
            <div className="border-b border-slate-900 pb-3 text-center">
              <p className="text-base font-bold uppercase">{companyName}</p>
              {company?.gstin ? <p>GSTIN: {company.gstin}</p> : null}
              {company?.address && !isThermalFormat ? <p>{company.address}</p> : null}
              <p className="mt-1 font-semibold">TAX INVOICE</p>
            </div>

            <div className={`mt-3 ${isThermalFormat ? 'space-y-1' : 'flex justify-between gap-4'}`}>
              <div>
                <p className="font-semibold">Bill To: {billData.customerName}</p>
                {billData.customerGstin ? <p>GSTIN: {billData.customerGstin}</p> : null}
                {billData.customerPhone ? <p>Phone: {billData.customerPhone}</p> : null}
              </div>
              <div className={isThermalFormat ? '' : 'text-right'}>
                <p>No: {billData.invoiceNumber}</p>
                <p>Date: {billData.invoiceDate}</p>
                <p>{billData.isInterState ? 'IGST Supply' : 'CGST + SGST Supply'}</p>
              </div>
            </div>

            <table className="mt-3 w-full border-collapse border-t border-b border-slate-400">
              <thead>
                <tr className="border-b border-slate-300 text-left">
                  <th className="py-1">Item</th>
                  <th className="py-1 text-right">Qty</th>
                  <th className="py-1 text-right">Rate</th>
                  {!isThermalFormat ? <th className="py-1 text-right">GST</th> : null}
                  <th className="py-1 text-right">Total</th>
                </tr>
              </thead>
              <tbody>
                {billData.items.map((item, index) => (
                  <tr key={`${item.productName}-${index}`} className="border-b border-slate-100">
                    <td className="py-1 pr-2">{item.productName}</td>
                    <td className="py-1 text-right">{item.quantity}</td>
                    <td className="py-1 text-right">{item.unitPrice}</td>
                    {!isThermalFormat ? (
                      <td className="py-1 text-right">{item.gstPercent}%</td>
                    ) : null}
                    <td className="py-1 text-right font-medium">{item.lineTotal}</td>
                  </tr>
                ))}
              </tbody>
            </table>

            <div className="mt-3 flex flex-wrap items-end justify-between gap-4">
              <div className="flex flex-col items-center rounded-lg border border-slate-200 p-2">
                <QRCodeSVG value={upiUri} size={isThermalFormat ? 72 : 92} />
                <p className="mt-1 text-[10px] font-semibold">Scan & Pay INR {billData.totalAmount}</p>
              </div>

              <div className={isThermalFormat ? 'w-full space-y-1' : 'w-60 space-y-1'}>
                <div className="flex justify-between">
                  <span>Taxable:</span>
                  <span>INR {billData.taxableAmount}</span>
                </div>
                {billData.isInterState ? (
                  <div className="flex justify-between">
                    <span>IGST:</span>
                    <span>INR {billData.igstAmount}</span>
                  </div>
                ) : (
                  <>
                    <div className="flex justify-between">
                      <span>CGST:</span>
                      <span>INR {billData.cgstAmount}</span>
                    </div>
                    <div className="flex justify-between">
                      <span>SGST:</span>
                      <span>INR {billData.sgstAmount}</span>
                    </div>
                  </>
                )}
                <div className="flex justify-between border-t border-slate-900 pt-1 text-sm font-bold">
                  <span>Grand Total:</span>
                  <span>INR {billData.totalAmount}</span>
                </div>
                <div className="flex justify-between">
                  <span>Paid:</span>
                  <span>INR {billData.paidAmount}</span>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
