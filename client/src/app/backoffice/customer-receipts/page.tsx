'use client';

import { useEffect, useState } from 'react';
import CustomerReceiptForm from './CustomerReceiptForm';

interface Customer {
  _id: string;
  customerCode: string;
  name: string;
  phone?: string;
  currentBalance: number;
  creditLimit: number;
}

interface CustomerReceipt {
  _id: string;
  receiptNumber: string;
  customer: Customer;
  receiptDate: string;
  amount: number;
  paymentMethodName: string;
  paymentMethodType: string;
  reference: string;
  status: string;
}

export default function CustomerReceiptsPage() {
  const [receipts, setReceipts] = useState<CustomerReceipt[]>([]);
  const [loading, setLoading] = useState(true);
  const [showForm, setShowForm] = useState(false);

  const [selectedDate, setSelectedDate] = useState(
    new Date().toISOString().split('T')[0]
  );

  useEffect(() => {
    loadReceipts();
  }, [selectedDate]);

  const loadReceipts = async () => {
    try {
      setLoading(true);

      const res = await fetch(
        `http://localhost:5000/api/customer-receipts?date=${selectedDate}`
      );

      if (!res.ok) {
        throw new Error('Failed to load customer receipts.');
      }

      const data = await res.json();

      setReceipts(data);
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="w-full space-y-6">
      {/* Page Header */}
      <div className="flex w-full items-center justify-between">
        <div>
          <h1 className="text-3xl font-bold">Customer Receipts</h1>

          <p className="text-gray-500">Customer payments and debt collection.</p>
        </div>

        <div className="flex items-center gap-3">
          <input
            type="date"
            value={selectedDate}
            onChange={e => setSelectedDate(e.target.value)}
            className="rounded-md border px-3 py-2"
          />

          <button
            type="button"
            onClick={() => setShowForm(true)}
            className="rounded-md bg-blue-600 px-5 py-2 text-white hover:bg-blue-700"
          >
            + New Receipt
          </button>
        </div>
      </div>

      {/* New Receipt Form */}
      {showForm && (
        <CustomerReceiptForm
          onClose={() => setShowForm(false)}
          onSaved={() => {
            setShowForm(false);
            loadReceipts();
          }}
        />
      )}

      {/* Receipt History */}
      <div className="w-full rounded-lg bg-white p-6 shadow">
        {loading ? (
          <div className="py-8 text-center text-gray-500">Loading receipts...</div>
        ) : receipts.length === 0 ? (
          <div className="py-8 text-center text-gray-500">
            No customer receipts found for this date.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="min-w-full border">
              <thead className="bg-gray-100">
                <tr>
                  <th className="border p-3 text-left">Receipt</th>

                  <th className="border p-3 text-left">Date</th>

                  <th className="border p-3 text-left">Customer</th>

                  <th className="border p-3 text-right">Amount</th>

                  <th className="border p-3 text-left">Method</th>

                  <th className="border p-3 text-left">Reference</th>

                  <th className="border p-3 text-center">Status</th>
                </tr>
              </thead>

              <tbody>
                {receipts.map(receipt => (
                  <tr key={receipt._id}>
                    <td className="border p-3">{receipt.receiptNumber}</td>

                    <td className="border p-3">
                      {new Date(receipt.receiptDate).toLocaleDateString()}
                    </td>

                    <td className="border p-3">
                      <div className="font-medium">
                        {receipt.customer?.name || 'Unknown'}
                      </div>

                      <div className="text-sm text-gray-500">
                        {receipt.customer?.customerCode || ''}
                      </div>
                    </td>

                    <td className="border p-3 text-right font-semibold">
                      KSh {Number(receipt.amount).toLocaleString()}
                    </td>

                    <td className="border p-3">{receipt.paymentMethodName}</td>

                    <td className="border p-3">{receipt.reference || '-'}</td>

                    <td className="border p-3 text-center">{receipt.status}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
