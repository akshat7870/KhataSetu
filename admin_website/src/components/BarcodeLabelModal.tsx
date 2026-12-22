import { useRef } from 'react';
import { Printer, X } from 'lucide-react';
import { useReactToPrint } from 'react-to-print';
import type { Product } from '../types';

interface BarcodeLabelModalProps {
  product: Product | null;
  companyName: string;
  onClose: () => void;
}

export function BarcodeLabelModal({ product, companyName, onClose }: BarcodeLabelModalProps) {
  const labelRef = useRef<HTMLDivElement>(null);

  const handlePrint = useReactToPrint({
    contentRef: labelRef,
    documentTitle: product ? `Label-${product.barcode ?? product.sku ?? product.id}` : 'Label',
  });

  if (!product) {
    return null;
  }

  const labelCode = product.barcode ?? product.sku ?? `KS-${product.id}`;

  return (
    <div className="fixed inset-0 z-[80] flex items-center justify-center bg-slate-900/60 p-4">
      <div className="w-full max-w-sm rounded-2xl bg-white p-5 shadow-2xl">
        <div className="flex items-center justify-between border-b border-slate-200 pb-3">
          <h3 className="text-base font-semibold text-slate-900">Print Barcode Label</h3>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1 text-slate-500 hover:bg-slate-100"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="my-5 flex justify-center">
          <div
            ref={labelRef}
            className="w-[58mm] rounded border border-dashed border-slate-400 bg-white p-3 text-center text-slate-900"
          >
            <p className="text-[10px] font-bold uppercase">{companyName}</p>
            <p className="mt-0.5 truncate text-xs font-semibold">{product.name}</p>
            <div className="mx-auto my-2 flex h-10 w-40 items-stretch justify-center gap-[2px]">
              {labelCode.split('').map((char, index) => (
                <div
                  key={`${char}-${index}`}
                  className={index % 2 === 0 ? 'w-[3px] bg-slate-900' : 'w-[1.5px] bg-slate-900'}
                />
              ))}
            </div>
            <p className="font-mono text-xs font-bold tracking-widest">{labelCode}</p>
            <p className="mt-1 text-xs font-bold">
              MRP: INR {product.mrp ?? product.selling_price}
            </p>
            {product.expiry_date ? (
              <p className="text-[10px] text-slate-600">
                Exp: {product.expiry_date.slice(0, 10)}
              </p>
            ) : null}
          </div>
        </div>

        <div className="flex justify-end gap-2">
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg border border-slate-300 px-3.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50"
          >
            Close
          </button>
          <button
            type="button"
            onClick={() => handlePrint()}
            className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-indigo-700"
          >
            <Printer className="h-4 w-4" />
            <span>Print Label</span>
          </button>
        </div>
      </div>
    </div>
  );
}
