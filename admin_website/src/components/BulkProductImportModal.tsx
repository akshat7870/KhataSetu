import { useState, type ChangeEvent } from 'react';
import { Download, FileSpreadsheet, Upload, X } from 'lucide-react';
import { createProduct } from '../api/productApi';
import type { ProductFormPayload } from '../types';

interface BulkProductImportModalProps {
  isOpen: boolean;
  onClose: () => void;
  onImportComplete: () => Promise<void>;
}

interface ParsedImportRow {
  rowNumber: number;
  payload: ProductFormPayload;
  validationError: string | null;
}

const SAMPLE_CSV_CONTENT = [
  'name,sku,barcode,hsn_sac_code,batch_number,expiry_date,unit,purchase_price,selling_price,mrp,stock_quantity,low_stock_threshold,gst_percent',
  'Amul Butter 500g,SKU-101,8901262010016,04051000,B-2026-01,2027-03-15,pcs,240.00,275.00,285.00,40,10,12',
  'Tata Salt 1kg,SKU-102,8901725121105,25010010,B-2026-02,2028-01-01,pcs,22.00,28.00,30.00,100,15,0',
].join('\n');

function splitCsvLine(line: string): string[] {
  const cells: string[] = [];
  let currentValue = '';
  let insideQuotes = false;

  for (let index = 0; index < line.length; index += 1) {
    const character = line[index];

    if (character === '"') {
      insideQuotes = !insideQuotes;
      continue;
    }

    if (character === ',' && !insideQuotes) {
      cells.push(currentValue.trim());
      currentValue = '';
      continue;
    }

    currentValue += character;
  }

  cells.push(currentValue.trim());
  return cells;
}

function parseProductCsvText(csvText: string): ParsedImportRow[] {
  const lines = csvText
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter((line) => line.length > 0);

  if (lines.length < 2) {
    return [];
  }

  const headers = splitCsvLine(lines[0]).map((header) => header.toLowerCase());
  const parsedRows: ParsedImportRow[] = [];

  for (let lineIndex = 1; lineIndex < lines.length; lineIndex += 1) {
    const cells = splitCsvLine(lines[lineIndex]);
    const rowRecord: Record<string, string> = {};

    headers.forEach((headerName, columnIndex) => {
      rowRecord[headerName] = cells[columnIndex] ?? '';
    });

    const productName = rowRecord.name ?? '';
    const purchasePrice = Number(rowRecord.purchase_price ?? 0);
    const sellingPrice = Number(rowRecord.selling_price ?? 0);
    const stockQuantity = Number(rowRecord.stock_quantity ?? 0);
    const gstPercent = Number(rowRecord.gst_percent ?? 0);

    let validationError: string | null = null;
    if (!productName) {
      validationError = 'Missing product name';
    } else if (Number.isNaN(purchasePrice) || Number.isNaN(sellingPrice) || Number.isNaN(stockQuantity)) {
      validationError = 'Invalid numeric price or stock';
    }

    parsedRows.push({
      rowNumber: lineIndex + 1,
      validationError,
      payload: {
        name: productName,
        sku: rowRecord.sku || undefined,
        barcode: rowRecord.barcode || undefined,
        hsn_sac_code: rowRecord.hsn_sac_code || undefined,
        batch_number: rowRecord.batch_number || undefined,
        expiry_date: rowRecord.expiry_date || undefined,
        unit: rowRecord.unit || 'pcs',
        purchase_price: purchasePrice,
        selling_price: sellingPrice,
        mrp: rowRecord.mrp ? Number(rowRecord.mrp) : null,
        stock_quantity: stockQuantity,
        low_stock_threshold: Number(rowRecord.low_stock_threshold ?? 5),
        gst_percent: Number.isNaN(gstPercent) ? 0 : gstPercent,
        is_active: true,
      },
    });
  }

  return parsedRows;
}

export function BulkProductImportModal({
  isOpen,
  onClose,
  onImportComplete,
}: BulkProductImportModalProps) {
  const [parsedRows, setParsedRows] = useState<ParsedImportRow[]>([]);
  const [isImporting, setIsImporting] = useState(false);
  const [importSummary, setImportSummary] = useState<string | null>(null);

  if (!isOpen) {
    return null;
  }

  const handleDownloadTemplate = () => {
    const blob = new Blob([SAMPLE_CSV_CONTENT], { type: 'text/csv;charset=utf-8;' });
    const downloadUrl = URL.createObjectURL(blob);
    const anchor = document.createElement('a');
    anchor.href = downloadUrl;
    anchor.download = 'khatasetu-products-template.csv';
    anchor.click();
    URL.revokeObjectURL(downloadUrl);
  };

  const handleFileSelected = async (event: ChangeEvent<HTMLInputElement>) => {
    const selectedFile = event.target.files?.[0];
    setImportSummary(null);

    if (!selectedFile) {
      return;
    }

    const fileContent = await selectedFile.text();
    setParsedRows(parseProductCsvText(fileContent));
  };

  const handleStartImport = async () => {
    const validRows = parsedRows.filter((row) => row.validationError === null);

    if (validRows.length === 0) {
      return;
    }

    setIsImporting(true);
    let successCount = 0;
    let failureCount = 0;

    for (const row of validRows) {
      try {
        await createProduct(row.payload);
        successCount += 1;
      } catch {
        failureCount += 1;
      }
    }

    setIsImporting(false);
    setImportSummary(`Imported ${successCount} product(s). Failed: ${failureCount}.`);
    await onImportComplete();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
      <div className="max-h-[90vh] w-full max-w-3xl overflow-y-auto rounded-2xl bg-white shadow-2xl">
        <div className="flex items-center justify-between border-b border-slate-200 px-6 py-4">
          <div className="flex items-center gap-2.5">
            <FileSpreadsheet className="h-5 w-5 text-indigo-600" />
            <h2 className="text-lg font-semibold text-slate-900">Bulk Excel / CSV Product Import</h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="space-y-5 p-6">
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-dashed border-slate-300 bg-slate-50 p-4">
            <div>
              <p className="text-sm font-medium text-slate-900">Upload CSV exported from Excel</p>
              <p className="text-xs text-slate-500">
                Include columns: name, barcode, batch_number, expiry_date (YYYY-MM-DD), purchase_price, selling_price, stock_quantity, gst_percent.
              </p>
            </div>
            <button
              type="button"
              onClick={handleDownloadTemplate}
              className="inline-flex items-center gap-2 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-100"
            >
              <Download className="h-4 w-4" />
              <span>Sample Template</span>
            </button>
          </div>

          <label className="flex cursor-pointer flex-col items-center justify-center gap-2 rounded-xl border-2 border-dashed border-indigo-200 bg-indigo-50/40 px-4 py-6 text-center transition-colors hover:bg-indigo-50">
            <Upload className="h-6 w-6 text-indigo-600" />
            <span className="text-sm font-medium text-indigo-700">Choose a .csv file to preview</span>
            <input
              type="file"
              accept=".csv,text/csv"
              onChange={handleFileSelected}
              className="hidden"
            />
          </label>

          {importSummary ? (
            <div className="rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm font-medium text-emerald-800">
              {importSummary}
            </div>
          ) : null}

          {parsedRows.length > 0 ? (
            <div className="overflow-x-auto rounded-xl border border-slate-200">
              <table className="min-w-full divide-y divide-slate-200 text-left text-xs">
                <thead className="bg-slate-50 font-semibold text-slate-600 uppercase">
                  <tr>
                    <th className="px-3 py-2">Row</th>
                    <th className="px-3 py-2">Name</th>
                    <th className="px-3 py-2">Batch / Expiry</th>
                    <th className="px-3 py-2">Price</th>
                    <th className="px-3 py-2">Stock</th>
                    <th className="px-3 py-2">GST</th>
                    <th className="px-3 py-2">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200 bg-white">
                  {parsedRows.map((row) => (
                    <tr key={row.rowNumber}>
                      <td className="px-3 py-2 text-slate-500">{row.rowNumber}</td>
                      <td className="px-3 py-2 font-medium text-slate-900">{row.payload.name || '-'}</td>
                      <td className="px-3 py-2 text-slate-600">
                        {row.payload.batch_number ?? '-'} / {row.payload.expiry_date ?? '-'}
                      </td>
                      <td className="px-3 py-2 text-slate-700">INR {row.payload.selling_price.toFixed(2)}</td>
                      <td className="px-3 py-2 text-slate-700">{row.payload.stock_quantity}</td>
                      <td className="px-3 py-2 text-slate-700">{row.payload.gst_percent}%</td>
                      <td className="px-3 py-2">
                        {row.validationError ? (
                          <span className="rounded-full bg-rose-100 px-2 py-0.5 font-medium text-rose-700">
                            {row.validationError}
                          </span>
                        ) : (
                          <span className="rounded-full bg-emerald-100 px-2 py-0.5 font-medium text-emerald-700">
                            Ready
                          </span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : null}

          <div className="flex justify-end gap-3 border-t border-slate-200 pt-4">
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg border border-slate-300 px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
            >
              Close
            </button>
            <button
              type="button"
              disabled={isImporting || parsedRows.filter((row) => !row.validationError).length === 0}
              onClick={handleStartImport}
              className="rounded-lg bg-indigo-600 px-4 py-2 text-sm font-semibold text-white hover:bg-indigo-700 disabled:opacity-50"
            >
              {isImporting ? 'Importing...' : 'Import Valid Rows'}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
