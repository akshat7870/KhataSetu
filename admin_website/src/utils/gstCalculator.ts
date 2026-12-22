export interface CartLineInput {
  productId: number;
  productName: string;
  hsnSacCode: string | null;
  quantity: number;
  unitPrice: number;
  discountAmount: number;
  gstPercent: number;
}

export interface CalculatedCartLine extends CartLineInput {
  taxableAmount: number;
  cgstAmount: number;
  sgstAmount: number;
  igstAmount: number;
  lineTotal: number;
}

export interface CalculatedInvoiceSummary {
  isInterState: boolean;
  lines: CalculatedCartLine[];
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

export function calculatePosInvoice(
  cartLines: CartLineInput[],
  companyStateCode: string | null | undefined,
  customerStateCode: string | null | undefined
): CalculatedInvoiceSummary {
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

  const calculatedLines: CalculatedCartLine[] = cartLines.map((line) => {
    const lineSubtotal = roundToTwoDecimals(line.quantity * line.unitPrice);
    const lineDiscount = roundToTwoDecimals(line.discountAmount);
    const lineTaxable = Math.max(0, roundToTwoDecimals(lineSubtotal - lineDiscount));
    const lineTotalTax = roundToTwoDecimals((lineTaxable * line.gstPercent) / 100);

    let lineCgst = 0;
    let lineSgst = 0;
    let lineIgst = 0;

    if (isInterState) {
      lineIgst = lineTotalTax;
    } else {
      lineCgst = roundToTwoDecimals(lineTotalTax / 2);
      lineSgst = roundToTwoDecimals(lineTotalTax - lineCgst);
    }

    const lineTotal = roundToTwoDecimals(lineTaxable + lineCgst + lineSgst + lineIgst);

    subtotalAmount = roundToTwoDecimals(subtotalAmount + lineSubtotal);
    discountAmount = roundToTwoDecimals(discountAmount + lineDiscount);
    taxableAmount = roundToTwoDecimals(taxableAmount + lineTaxable);
    cgstAmount = roundToTwoDecimals(cgstAmount + lineCgst);
    sgstAmount = roundToTwoDecimals(sgstAmount + lineSgst);
    igstAmount = roundToTwoDecimals(igstAmount + lineIgst);

    return {
      ...line,
      taxableAmount: lineTaxable,
      cgstAmount: lineCgst,
      sgstAmount: lineSgst,
      igstAmount: lineIgst,
      lineTotal,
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
