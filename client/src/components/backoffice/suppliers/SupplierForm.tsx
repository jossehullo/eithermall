'use client';

import { useState } from 'react';

import { Supplier, SupplierFormData } from '@/types/supplier';

type Props = {
  initialValues?: Supplier;
  loading: boolean;
  onSubmit: (data: SupplierFormData) => void;
};

export default function SupplierForm({ initialValues, loading, onSubmit }: Props) {
  const [name, setName] = useState(initialValues?.name || '');

  const [contactPerson, setContactPerson] = useState(initialValues?.contactPerson || '');

  const [phone, setPhone] = useState(initialValues?.phone || '');

  const [email, setEmail] = useState(initialValues?.email || '');

  const [address, setAddress] = useState(initialValues?.address || '');

  const [notes, setNotes] = useState(initialValues?.notes || '');

  const [active, setActive] = useState(initialValues?.active ?? true);
  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();

    if (!name.trim()) {
      alert('Supplier name is required.');
      return;
    }

    onSubmit({
      name,
      contactPerson,
      phone,
      email,
      address,
      notes,
      active,
    });
  }
  return (
    <form onSubmit={handleSubmit} className="space-y-6">
      <div className="grid gap-6 md:grid-cols-2">
        <div>
          <label className="mb-2 block font-medium">Supplier Name *</label>

          <input
            type="text"
            value={name}
            onChange={e => setName(e.target.value)}
            placeholder="Supplier name"
            className="w-full rounded-lg border px-4 py-3"
            required
          />
        </div>
        <div>
          <label className="mb-2 block font-medium">Contact Person</label>

          <input
            type="text"
            value={contactPerson}
            onChange={e => setContactPerson(e.target.value)}
            placeholder="Contact person"
            className="w-full rounded-lg border px-4 py-3"
          />
        </div>
        <div>
          <label className="mb-2 block font-medium">Phone</label>

          <input
            type="text"
            value={phone}
            onChange={e => setPhone(e.target.value)}
            placeholder="Phone"
            className="w-full rounded-lg border px-4 py-3"
          />
        </div>
        <div>
          <label className="mb-2 block font-medium">Email</label>

          <input
            type="email"
            value={email}
            onChange={e => setEmail(e.target.value)}
            placeholder="Email"
            className="w-full rounded-lg border px-4 py-3"
          />
        </div>
        <div className="md:col-span-2">
          <label className="mb-2 block font-medium">Address</label>

          <input
            type="text"
            value={address}
            onChange={e => setAddress(e.target.value)}
            placeholder="Supplier address"
            className="w-full rounded-lg border px-4 py-3"
          />
        </div>
        <div className="md:col-span-2">
          <label className="mb-2 block font-medium">Notes</label>

          <textarea
            value={notes}
            onChange={e => setNotes(e.target.value)}
            placeholder="Supplier notes"
            className="w-full rounded-lg border px-4 py-3"
            rows={4}
          />
        </div>
        <div className="md:col-span-2 flex items-center space-x-4">
          <label className="font-medium">Active</label>
          <input
            type="checkbox"
            checked={active}
            onChange={e => setActive(e.target.checked)}
            className="h-5 w-5 rounded"
          />
        </div>
        <div className="md:col-span-2 flex gap-3">
          <button
            type="submit"
            disabled={loading}
            className="min-w-[160px] rounded-lg bg-blue-600 px-6 py-3 text-white hover:bg-blue-700 disabled:opacity-50"
          >
            {loading ? 'Saving...' : initialValues ? 'Update Supplier' : 'Save Supplier'}
          </button>

          <button
            type="button"
            onClick={() => history.back()}
            className="min-w-[160px] rounded-lg bg-gray-600 px-6 py-3 text-white hover:bg-gray-700"
          >
            Cancel
          </button>
        </div>
      </div>
    </form>
  );
}
