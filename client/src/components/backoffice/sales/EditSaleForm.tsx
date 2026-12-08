'use client';

import { useEffect, useState } from 'react';

type Props = {
  sale: any;
  onSave: (data: any) => Promise<void>;
};

export default function EditSaleForm({ sale, onSave }: Props) {
  const [customer, setCustomer] = useState('');
  const [notes, setNotes] = useState('');
  const [status, setStatus] = useState('');

  useEffect(() => {
    if (!sale) return;

    setCustomer(sale.customer?._id || '');
    setNotes(sale.notes || '');
    setStatus(sale.status || '');
  }, [sale]);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();

    await onSave({
      customer,
      notes,
      status,
    });
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-6">
      <div className="rounded-lg border bg-white p-6">
        <h1 className="mb-6 text-2xl font-bold">Edit Sale</h1>

        <div className="grid gap-6 md:grid-cols-2">
          <div>
            <label className="mb-1 block text-sm font-medium">Invoice</label>

            <input
              value={sale.invoiceNumber}
              disabled
              className="w-full rounded border bg-gray-100 px-3 py-2"
            />
          </div>

          <div>
            <label className="mb-1 block text-sm font-medium">Customer ID</label>

            <input
              value={customer}
              onChange={e => setCustomer(e.target.value)}
              className="w-full rounded border px-3 py-2"
            />
          </div>

          <div className="md:col-span-2">
            <label className="mb-1 block text-sm font-medium">Notes</label>

            <textarea
              rows={4}
              value={notes}
              onChange={e => setNotes(e.target.value)}
              className="w-full rounded border px-3 py-2"
            />
          </div>

          <div>
            <label className="mb-1 block text-sm font-medium">Status</label>

            <select
              value={status}
              onChange={e => setStatus(e.target.value)}
              className="w-full rounded border px-3 py-2"
            >
              <option value="COMPLETED">Completed</option>
              <option value="PENDING">Pending</option>
              <option value="CANCELLED">Cancelled</option>
            </select>
          </div>
        </div>

        <div className="mt-8">
          <button
            type="submit"
            className="rounded bg-blue-600 px-6 py-2 text-white hover:bg-blue-700"
          >
            Save Changes
          </button>
        </div>
      </div>
    </form>
  );
}
