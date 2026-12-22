import { Share } from 'react-native';
import { notifyWithCustomAlert } from '../hooks/useDialog';
import type { BillLineItem, Company } from '../types';

export type ThermalPaperWidth = '2-inch' | '3-inch';

export interface ThermalReceiptPayload {
  company?: Company;
  invoiceNumber: string;
  invoiceDate: string;
  customerName: string;
  isInterState: boolean;
  taxableAmount: string;
  cgstAmount: string;
  sgstAmount: string;
  igstAmount: string;
  totalAmount: string;
  paidAmount: string;
  items: BillLineItem[];
}

function padColumns(leftText: string, rightText: string, maxWidth: number): string {
  const safeLeft = leftText.slice(0, Math.max(1, maxWidth - rightText.length - 1));
  const spacesCount = Math.max(1, maxWidth - safeLeft.length - rightText.length);

  return `${safeLeft}${' '.repeat(spacesCount)}${rightText}`;
}

export function formatThermalReceiptText(
  receipt: ThermalReceiptPayload,
  paperWidth: ThermalPaperWidth = '2-inch'
): string {
  const lineWidth = paperWidth === '2-inch' ? 32 : 48;
  const separator = '-'.repeat(lineWidth);
  const companyName = receipt.company?.name ?? 'Khata Setu';

  const lines: string[] = [
    companyName.toUpperCase().slice(0, lineWidth),
    receipt.company?.gstin ? `GSTIN: ${receipt.company.gstin}` : '',
    separator,
    `Inv: ${receipt.invoiceNumber}`,
    `Date: ${receipt.invoiceDate}`,
    `Party: ${receipt.customerName}`,
    separator,
    padColumns('Item x Qty', 'Total', lineWidth),
    separator,
  ].filter(Boolean);

  for (const item of receipt.items) {
    const label = `${item.product_name} x${item.quantity}`;
    lines.push(padColumns(label, item.line_total.toFixed(2), lineWidth));
  }

  lines.push(separator);
  lines.push(padColumns('Taxable', `INR ${receipt.taxableAmount}`, lineWidth));

  if (receipt.isInterState) {
    lines.push(padColumns('IGST', `INR ${receipt.igstAmount}`, lineWidth));
  } else {
    lines.push(padColumns('CGST', `INR ${receipt.cgstAmount}`, lineWidth));
    lines.push(padColumns('SGST', `INR ${receipt.sgstAmount}`, lineWidth));
  }

  lines.push(separator);
  lines.push(padColumns('GRAND TOTAL', `INR ${receipt.totalAmount}`, lineWidth));
  lines.push(padColumns('PAID', `INR ${receipt.paidAmount}`, lineWidth));
  lines.push(separator);
  lines.push('Thank you for your business!');

  return lines.join('\n');
}

export function buildEscPosReceiptPayload(
  receipt: ThermalReceiptPayload,
  paperWidth: ThermalPaperWidth
): string {
  // ESC @ (init) + formatted receipt + GS V 1 (partial cut) for Bluetooth ESC/POS thermal printers.
  const escInit = '\x1B\x40';
  const paperFeedAndCut = '\n\n\n\x1D\x56\x01';

  return `${escInit}${formatThermalReceiptText(receipt, paperWidth)}${paperFeedAndCut}`;
}

export async function printOrShareThermalReceipt(
  receipt: ThermalReceiptPayload,
  paperWidth: ThermalPaperWidth
): Promise<void> {
  const formattedReceipt = formatThermalReceiptText(receipt, paperWidth);

  try {
    await Share.share({
      title: `Receipt ${receipt.invoiceNumber}`,
      message: formattedReceipt,
    });
  } catch {
    notifyWithCustomAlert({
      title: 'Printer Helper',
      message: 'Unable to open print/share sheet on this device.',
      variant: 'error',
    });
  }
}
