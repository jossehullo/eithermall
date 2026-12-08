'use client';

import { useRef } from 'react';
import { useReactToPrint } from 'react-to-print';
import Receipt from './Receipt';

interface Props {
  open: boolean;
  sale: any;
  onClose: () => void;
}

export default function PrintReceiptModal({ open, sale, onClose }: Props) {
  const receiptRef = useRef<HTMLDivElement>(null);

  const handlePrint = useReactToPrint({
    contentRef: receiptRef,
    documentTitle: sale?.invoiceNumber || 'Receipt',
  });

  if (!open || !sale) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 print:hidden">
      <div className="bg-white rounded-lg shadow-xl w-full max-w-md max-h-[90vh] overflow-auto">
        <div ref={receiptRef}>
          <Receipt sale={sale} />
        </div>

        <div className="flex justify-end gap-3 border-t p-4">
          <button
            onClick={onClose}
            className="rounded bg-gray-300 px-4 py-2 hover:bg-gray-400"
          >
            Close
          </button>

          <button
            onClick={handlePrint}
            className="rounded bg-green-600 px-4 py-2 text-white hover:bg-green-700"
          >
            Print
          </button>
        </div>
      </div>
    </div>
  );
}
