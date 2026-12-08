'use client';

import { useEffect, useState } from 'react';

import { API_BASE_URL } from '@/lib/api';

type PaymentMethod = {
  _id: string;
  name: string;
  type: 'Cash' | 'Bank' | 'Mobile Money' | 'Card' | 'Other' | string;
  active: boolean;
  displayOrder: number;
};

type PaymentMethodForm = {
  name: string;
  type: string;
  displayOrder: number;
};

const PAYMENT_TYPES = ['Cash', 'Bank', 'Mobile Money', 'Card', 'Other'];

function authHeaders() {
  const token = typeof window !== 'undefined' ? localStorage.getItem('token') : null;

  return token
    ? {
        Authorization: `Bearer ${token}`,
        'Content-Type': 'application/json',
      }
    : {
        'Content-Type': 'application/json',
      };
}

export default function PaymentMethodsPage() {
  const [methods, setMethods] = useState<PaymentMethod[]>([]);

  const [loading, setLoading] = useState(true);

  const [error, setError] = useState('');

  const [saving, setSaving] = useState(false);

  const [editingId, setEditingId] = useState<string | null>(null);

  const [formOpen, setFormOpen] = useState(false);

  const [form, setForm] = useState<PaymentMethodForm>({
    name: '',
    type: 'Cash',
    displayOrder: 0,
  });

  /* =====================================
     LOAD PAYMENT METHODS
  ===================================== */

  async function loadMethods() {
    try {
      setLoading(true);
      setError('');

      const response = await fetch(`${API_BASE_URL}/payment-methods`, {
        headers: authHeaders(),
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data?.message || 'Failed to load payment methods.');
      }

      const list = Array.isArray(data) ? data : data.paymentMethods || [];

      setMethods(
        [...list].sort(
          (a: PaymentMethod, b: PaymentMethod) =>
            Number(a.displayOrder || 0) - Number(b.displayOrder || 0)
        )
      );
    } catch (err: any) {
      console.error(err);

      setError(err?.message || 'Failed to load payment methods.');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadMethods();
  }, []);

  /* =====================================
     RESET FORM
  ===================================== */

  function resetForm() {
    setForm({
      name: '',
      type: 'Cash',
      displayOrder: 0,
    });

    setEditingId(null);
    setFormOpen(false);
  }

  /* =====================================
     EDIT
  ===================================== */

  function startEdit(method: PaymentMethod) {
    setEditingId(method._id);

    setForm({
      name: method.name,
      type: method.type,
      displayOrder: Number(method.displayOrder || 0),
    });

    setFormOpen(true);

    window.scrollTo({
      top: 0,
      behavior: 'smooth',
    });
  }

  /* =====================================
     SAVE
  ===================================== */

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();

    const cleanName = form.name.trim();

    if (!cleanName) {
      setError('Payment method name is required.');
      return;
    }

    if (!form.type.trim()) {
      setError('Payment method type is required.');
      return;
    }

    try {
      setSaving(true);
      setError('');

      const url = editingId
        ? `${API_BASE_URL}/payment-methods/${editingId}`
        : `${API_BASE_URL}/payment-methods`;

      const method = editingId ? 'PUT' : 'POST';

      const response = await fetch(url, {
        method,
        headers: authHeaders(),
        body: JSON.stringify({
          name: cleanName,
          type: form.type,
          displayOrder: Number(form.displayOrder || 0),
        }),
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(
          data?.message || `Failed to ${editingId ? 'update' : 'create'} payment method.`
        );
      }

      resetForm();

      await loadMethods();
    } catch (err: any) {
      console.error(err);

      setError(err?.message || 'Failed to save payment method.');
    } finally {
      setSaving(false);
    }
  }

  /* =====================================
     TOGGLE ACTIVE
  ===================================== */

  async function toggleActive(method: PaymentMethod) {
    try {
      setError('');

      const response = await fetch(`${API_BASE_URL}/payment-methods/${method._id}`, {
        method: 'PUT',
        headers: authHeaders(),
        body: JSON.stringify({
          name: method.name,
          type: method.type,
          active: !method.active,
          displayOrder: Number(method.displayOrder || 0),
        }),
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data?.message || 'Failed to update payment method.');
      }

      await loadMethods();
    } catch (err: any) {
      console.error(err);

      setError(err?.message || 'Failed to update payment method.');
    }
  }

  return (
    <div className="w-full space-y-6">
      {/* =====================================
          HEADER
      ===================================== */}

      <div className="flex flex-col gap-4 md:flex-row md:items-start md:justify-between">
        <div>
          <h1 className="text-3xl font-bold text-gray-900">Payment Methods</h1>

          <p className="mt-1 text-sm text-gray-600">
            Configure the payment methods available throughout the system.
          </p>
        </div>

        <button
          type="button"
          onClick={() => {
            resetForm();
            setFormOpen(true);
          }}
          className="rounded-lg bg-blue-600 px-5 py-2.5 font-medium text-white hover:bg-blue-700"
        >
          + Add Payment Method
        </button>
      </div>

      {/* =====================================
          ERROR
      ===================================== */}

      {error && (
        <div className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
          {error}
        </div>
      )}

      {/* =====================================
          FORM
      ===================================== */}

      {formOpen && (
        <div className="rounded-xl border bg-white p-6 shadow-sm">
          <div className="mb-5 flex items-center justify-between">
            <div>
              <h2 className="text-xl font-semibold">
                {editingId ? 'Edit Payment Method' : 'Add Payment Method'}
              </h2>

              <p className="mt-1 text-sm text-gray-500">
                This configuration is used by transaction screens throughout Eithermall.
              </p>
            </div>

            <button
              type="button"
              onClick={resetForm}
              className="text-sm text-gray-500 hover:text-gray-900"
            >
              Cancel
            </button>
          </div>

          <form onSubmit={handleSubmit} className="grid gap-4 md:grid-cols-3">
            <div>
              <label className="mb-2 block text-sm font-medium">Name</label>

              <input
                type="text"
                value={form.name}
                onChange={event =>
                  setForm(prev => ({
                    ...prev,
                    name: event.target.value,
                  }))
                }
                placeholder="e.g. MPESA"
                className="w-full rounded-lg border px-4 py-3 outline-none focus:border-blue-500"
              />
            </div>

            <div>
              <label className="mb-2 block text-sm font-medium">Type</label>

              <select
                value={form.type}
                onChange={event =>
                  setForm(prev => ({
                    ...prev,
                    type: event.target.value,
                  }))
                }
                className="w-full rounded-lg border bg-white px-4 py-3 outline-none focus:border-blue-500"
              >
                {PAYMENT_TYPES.map(type => (
                  <option key={type} value={type}>
                    {type}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="mb-2 block text-sm font-medium">Display Order</label>

              <input
                type="number"
                min="0"
                step="1"
                value={form.displayOrder}
                onChange={event =>
                  setForm(prev => ({
                    ...prev,
                    displayOrder: Number(event.target.value || 0),
                  }))
                }
                className="w-full rounded-lg border px-4 py-3 outline-none focus:border-blue-500"
              />
            </div>

            <div className="md:col-span-3 flex justify-end gap-3 border-t pt-4">
              <button
                type="button"
                onClick={resetForm}
                disabled={saving}
                className="rounded-lg border px-5 py-2.5 font-medium hover:bg-gray-50 disabled:opacity-50"
              >
                Cancel
              </button>

              <button
                type="submit"
                disabled={saving}
                className="rounded-lg bg-blue-600 px-5 py-2.5 font-medium text-white hover:bg-blue-700 disabled:opacity-50"
              >
                {saving ? 'Saving...' : editingId ? 'Save Changes' : 'Add Payment Method'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* =====================================
          PAYMENT METHOD LIST
      ===================================== */}

      <div className="rounded-xl border bg-white shadow-sm">
        <div className="border-b px-6 py-4">
          <h2 className="text-xl font-semibold">Configured Payment Methods</h2>

          <p className="mt-1 text-sm text-gray-500">
            Active methods are available for selection in transaction forms.
          </p>
        </div>

        {loading ? (
          <div className="p-10 text-center text-gray-500">Loading payment methods...</div>
        ) : methods.length === 0 ? (
          <div className="p-10 text-center text-gray-500">
            No payment methods configured.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="min-w-full text-sm">
              <thead className="bg-gray-50">
                <tr>
                  <th className="px-5 py-3 text-left">Name</th>

                  <th className="px-5 py-3 text-left">Type</th>

                  <th className="px-5 py-3 text-center">Order</th>

                  <th className="px-5 py-3 text-center">Status</th>

                  <th className="px-5 py-3 text-right">Action</th>
                </tr>
              </thead>

              <tbody>
                {methods.map(method => (
                  <tr key={method._id} className="border-t hover:bg-gray-50">
                    <td className="px-5 py-4 font-medium">{method.name}</td>

                    <td className="px-5 py-4">{method.type}</td>

                    <td className="px-5 py-4 text-center">{method.displayOrder}</td>

                    <td className="px-5 py-4 text-center">
                      <span
                        className={`rounded-full px-3 py-1 text-xs font-medium ${
                          method.active
                            ? 'bg-green-100 text-green-700'
                            : 'bg-gray-200 text-gray-700'
                        }`}
                      >
                        {method.active ? 'ACTIVE' : 'INACTIVE'}
                      </span>
                    </td>

                    <td className="px-5 py-4">
                      <div className="flex justify-end gap-2">
                        <button
                          type="button"
                          onClick={() => startEdit(method)}
                          className="rounded-lg border px-3 py-2 text-sm font-medium hover:bg-gray-50"
                        >
                          Edit
                        </button>

                        <button
                          type="button"
                          onClick={() => toggleActive(method)}
                          className={`rounded-lg px-3 py-2 text-sm font-medium text-white ${
                            method.active
                              ? 'bg-red-600 hover:bg-red-700'
                              : 'bg-green-600 hover:bg-green-700'
                          }`}
                        >
                          {method.active ? 'Disable' : 'Enable'}
                        </button>
                      </div>
                    </td>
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
