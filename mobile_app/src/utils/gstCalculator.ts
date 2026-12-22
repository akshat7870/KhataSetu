import type { BillLineItem } from '../types';

export interface MobileCartLineInput {
  productId: number;
  productName: string;
  hsnSacCode: string | null;
  quantity: number;
  unitPrice: number;
  discountAmount: number;
  gstPercent: number;
}

export interface MobileCalculatedBill {
  isInterState: boolean;
  lines: BillLineItem[];
  subtotalAmount: number;
  discountAmount: number;
  taxableAmount: number;
  cgstAmount: number;
  sgstAmount: number;
  igstAmount: number;
  totalTaxAmount: number;
  totalAmount: number;
}

function roundToTwoDecimals(value: number): number {
  return Math.round((value + Number.EPSILON) * 100) / 100;
}

export function calculateMobileBillTotals(
  cartLines: MobileCartLineInput[],
  companyStateCode: string | null | undefined,
  customerStateCode: string | null | undefined
): MobileCalculatedBill {
  const isInterState =
    Boolean(companyStateCode) &&
    Boolean(customerStateCode) &&
    companyStateCode !== customerStateCode;

  let subtotalAmount = 0;
  let discountAmount = 0;
  let taxableAmount = 0;
  let cgstAmount = 0;
  let sgstAmount = 0;
  let igstAmount = 0;

  const calculatedLines: BillLineItem[] = cartLines.map((line) => {
    const lineSubtotal = roundToTwoDecimals(line.quantity * line.unitPrice);
    const lineDiscount = roundToTwoDecimals(line.discountAmount);
    const lineTaxable = Math.max(0, roundToTwoDecimals(lineSubtotal - lineDiscount));
    const lineTaxTotal = roundToTwoDecimals((lineTaxable * line.gstPercent) / 100);

    let lineCgst = 0;
    let lineSgst = 0;
    let lineIgst = 0;

    if (isInterState) {
      lineIgst = lineTaxTotal;
    } else {
      lineCgst = roundToTwoDecimals(lineTaxTotal / 2);
      lineSgst = roundToTwoDecimals(lineTaxTotal - lineCgst);
    }

    const lineTotal = roundToTwoDecimals(lineTaxable + lineCgst + lineSgst + lineIgst);

    subtotalAmount = roundToTwoDecimals(subtotalAmount + lineSubtotal);
    discountAmount = roundToTwoDecimals(discountAmount + lineDiscount);
    taxableAmount = roundToTwoDecimals(taxableAmount + lineTaxable);
    cgstAmount = roundToTwoDecimals(cgstAmount + lineCgst);
    sgstAmount = roundToTwoDecimals(sgstAmount + lineSgst);
    igstAmount = roundToTwoDecimals(igstAmount + lineIgst);

    return {
      product_id: line.productId,
      product_name: line.productName,
      hsn_sac_code: line.hsnSacCode,
      quantity: line.quantity,
      unit_price: line.unitPrice,
      discount_amount: lineDiscount,
      gst_percent: line.gstPercent,
      taxable_amount: lineTaxable,
      cgst_amount: lineCgst,
      sgst_amount: lineSgst,
      igst_amount: lineIgst,
      line_total: lineTotal,
    };
  });

  const totalTaxAmount = roundToTwoDecimals(cgstAmount + sgstAmount + igstAmount);
  const totalAmount = roundToTwoDecimals(taxableAmount + totalTaxAmount);

  return {
    isInterState,
    lines: calculatedLines,
    subtotalAmount,
    discountAmount,
    taxableAmount,
    cgstAmount,
    sgstAmount,
    igstAmount,
    totalTaxAmount,
    totalAmount,
  };
}
