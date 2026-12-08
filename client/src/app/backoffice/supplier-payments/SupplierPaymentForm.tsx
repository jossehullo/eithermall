'use client';

import { useEffect, useMemo, useState } from 'react';

import { API_BASE_URL } from '@/lib/api';

type Supplier = {
  _id: string;
  supplierCode: string;
  name: string;
  phone?: string;
  email?: string;
  currentBalance?: number;
};

type PaymentMethod = {
  _id: string;
  name: string;
  type: string;
  active: boolean;
};

type OpenPurchase = {
  _id: string;
  purchaseNumber: string;
  supplierInvoiceNumber?: string;
  purchaseDate: string;
  totalAmount: number;
  amountPaid: number;
  balance: number;
};

type Allocation = {
  purchaseId: string;
  amount: number;
};

type Props = {
  onSaved: () => void;
  onCancel: () => void;
};

function formatMoney(value: number) {
  return Number(value || 0).toLocaleString('en-KE', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
}

function getToday() {
  return new Date().toISOString().split('T')[0];
}

export default function SupplierPaymentForm({ onSaved, onCancel }: Props) {
  const [suppliers, setSuppliers] = useState<Supplier[]>([]);
  const [paymentMethods, setPaymentMethods] = useState<PaymentMethod[]>([]);
  const [openPurchases, setOpenPurchases] = useState<OpenPurchase[]>([]);

  const [supplierId, setSupplierId] = useState('');
  const [paymentNumber, setPaymentNumber] = useState('');
  const [paymentDate, setPaymentDate] = useState(getToday());

  const [amount, setAmount] = useState('');
  const [paymentMethodId, setPaymentMethodId] = useState('');
  const [reference, setReference] = useState('');
  const [notes, setNotes] = useState('');

  const [allocations, setAllocations] = useState<Allocation[]>([]);

  const [loading, setLoading] = useState(true);
  const [loadingPurchases, setLoadingPurchases] = useState(false);
  const [saving, setSaving] = useState(false);

  const [error, setError] = useState('');

  /* =====================================
     AUTH HEADERS
  ===================================== */

  function getHeaders() {
    if (typeof window === 'undefined') {
      return {};
    }

    const token = localStorage.getItem('token');

    return token
      ? {
          Authorization: `Bearer ${token}`,
        }
      : {};
  }

  /* =====================================
     INITIAL DATA
  ===================================== */

  useEffect(() => {
    loadInitialData();
  }, []);

  async function loadInitialData() {
    try {
      setLoading(true);
      setError('');

      const [suppliersRes, methodsRes, numberRes] = await Promise.all([
        fetch(`${API_BASE_URL}/suppliers?limit=1000`, {
          headers: getHeaders(),
        }),

        fetch(`${API_BASE_URL}/payment-methods`, {
          headers: getHeaders(),
        }),

        fetch(`${API_BASE_URL}/supplier-payments/next-number`, {
          headers: getHeaders(),
        }),
      ]);

      const suppliersData = await suppliersRes.json();
      const methodsData = await methodsRes.json();
      const numberData = await numberRes.json();

      if (!suppliersRes.ok) {
        throw new Error(suppliersData.message || 'Failed to load suppliers.');
      }

      if (!methodsRes.ok) {
        throw new Error(methodsData.message || 'Failed to load payment methods.');
      }

      if (!numberRes.ok) {
        throw new Error(numberData.message || 'Failed to generate payment number.');
      }

      const supplierList = Array.isArray(suppliersData)
        ? suppliersData
        : suppliersData.suppliers || [];

      const methodList = Array.isArray(methodsData)
        ? methodsData
        : methodsData.paymentMethods || [];

      setSuppliers(supplierList.filter((supplier: Supplier) => supplier));

      setPaymentMethods(methodList.filter((method: PaymentMethod) => method.active));

      setPaymentNumber(numberData.paymentNumber || '');
    } catch (err: any) {
      console.error(err);

      setError(err?.message || 'Failed to load supplier payment data.');
    } finally {
      setLoading(false);
    }
  }

  /* =====================================
     SELECTED SUPPLIER
  ===================================== */

  const selectedSupplier = useMemo(
    () => suppliers.find(supplier => supplier._id === supplierId),
    [suppliers, supplierId]
  );

  const supplierOutstandingBalance = Number(selectedSupplier?.currentBalance || 0);

  /* =====================================
     LOAD OUTSTANDING PURCHASES
  ===================================== */

  useEffect(() => {
    if (!supplierId) {
      setOpenPurchases([]);
      setAllocations([]);
      return;
    }

    loadOpenPurchases(supplierId);
  }, [supplierId]);

  async function loadOpenPurchases(id: string) {
    try {
      setLoadingPurchases(true);
      setError('');
      setAllocations([]);

      const res = await fetch(
        `${API_BASE_URL}/supplier-payments/supplier/${id}/open-purchases`,
        {
          headers: getHeaders(),
        }
      );

      const data = await res.json();

      if (!res.ok) {
        throw new Error(data.message || 'Failed to load outstanding purchases.');
      }

      setOpenPurchases(Array.isArray(data) ? data : []);
    } catch (err: any) {
      console.error(err);

      setOpenPurchases([]);
      setAllocations([]);

      setError(err?.message || 'Failed to load outstanding purchases.');
    } finally {
      setLoadingPurchases(false);
    }
  }

  /* =====================================
     PAYMENT CALCULATIONS
  ===================================== */

  const paymentAmount = Number(amount || 0);

  const totalAllocated = useMemo(
    () =>
      allocations.reduce((sum, allocation) => sum + Number(allocation.amount || 0), 0),
    [allocations]
  );

  const remainingAmount = Math.max(paymentAmount - totalAllocated, 0);

  const overAllocatedAmount = Math.max(totalAllocated - paymentAmount, 0);

  /* =====================================
     ALLOCATION HELPERS
  ===================================== */

  function getAllocatedAmount(purchaseId: string) {
    return Number(
      allocations.find(allocation => allocation.purchaseId === purchaseId)?.amount || 0
    );
  }

  function updateAllocation(purchaseId: string, value: string) {
    const purchase = openPurchases.find(item => item._id === purchaseId);

    if (!purchase) return;

    const numericValue = Number(value || 0);

    if (!Number.isFinite(numericValue)) {
      return;
    }

    const safeAmount = Math.min(Math.max(numericValue, 0), Number(purchase.balance || 0));

    setAllocations(prev => {
      const existing = prev.find(allocation => allocation.purchaseId === purchaseId);

      if (existing) {
        if (safeAmount <= 0) {
          return prev.filter(allocation => allocation.purchaseId !== purchaseId);
        }

        return prev.map(allocation =>
          allocation.purchaseId === purchaseId
            ? {
                ...allocation,
                amount: safeAmount,
              }
            : allocation
        );
      }

      if (safeAmount <= 0) {
        return prev;
      }

      return [
        ...prev,
        {
          purchaseId,
          amount: safeAmount,
        },
      ];
    });
  }

  function applyFifo() {
    let remaining = paymentAmount;

    if (remaining <= 0) {
      setAllocations([]);
      return;
    }

    const nextAllocations: Allocation[] = [];

    for (const purchase of openPurchases) {
      if (remaining <= 0) break;

      const allocated = Math.min(remaining, Number(purchase.balance || 0));

      if (allocated > 0) {
        nextAllocations.push({
          purchaseId: purchase._id,
          amount: allocated,
        });

        remaining -= allocated;
      }
    }

    setAllocations(nextAllocations);
  }

  function clearAllocations() {
    setAllocations([]);
  }

  /* =====================================
     SUBMIT
  ===================================== */

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();

    setError('');

    if (!supplierId) {
      setError('Please select a supplier.');
      return;
    }

    if (!paymentNumber) {
      setError('Payment number is missing.');
      return;
    }

    if (!paymentDate) {
      setError('Please select a payment date.');
      return;
    }

    if (!Number.isFinite(paymentAmount) || paymentAmount <= 0) {
      setError('Payment amount must be greater than zero.');
      return;
    }

    if (!paymentMethodId) {
      setError('Please select a payment method.');
      return;
    }

    if (supplierOutstandingBalance <= 0) {
      setError('This supplier currently has no outstanding balance.');
      return;
    }

    if (paymentAmount > supplierOutstandingBalance) {
      setError(
        `Payment amount cannot exceed the supplier's outstanding balance of KSh ${formatMoney(
          supplierOutstandingBalance
        )}.`
      );
      return;
    }

    if (openPurchases.length === 0) {
      setError('This supplier has no outstanding purchase invoices.');
      return;
    }

    if (allocations.length === 0) {
      setError('Allocate the payment to at least one purchase invoice.');
      return;
    }

    if (Math.abs(totalAllocated - paymentAmount) > 0.01) {
      setError(
        `Payment is not fully allocated. Remaining: KSh ${formatMoney(remainingAmount)}`
      );
      return;
    }

    if (overAllocatedAmount > 0.01) {
      setError(
        `Allocated amount exceeds the payment by KSh ${formatMoney(overAllocatedAmount)}.`
      );
      return;
    }

    try {
      setSaving(true);

      const selectedMethod = paymentMethods.find(
        method => method._id === paymentMethodId
      );

      const res = await fetch(`${API_BASE_URL}/supplier-payments`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...getHeaders(),
        },
        body: JSON.stringify({
          supplierId,
          paymentDate,
          amount: paymentAmount,
          paymentMethodId,
          paymentMethodName: selectedMethod?.name || '',
          paymentMethodType: selectedMethod?.type || '',
          reference: reference.trim(),
          notes: notes.trim(),

          allocations: allocations.map(allocation => ({
            purchaseId: allocation.purchaseId,
            amount: Number(allocation.amount),
          })),
        }),
      });

      const data = await res.json();

      if (!res.ok) {
        throw new Error(data.message || 'Failed to post supplier payment.');
      }

      onSaved();
    } catch (err: any) {
      console.error(err);

      setError(err?.message || 'Failed to post supplier payment.');
    } finally {
      setSaving(false);
    }
  }

  /* =====================================
     LOADING
  ===================================== */

  if (loading) {
    return (
      <div className="rounded-xl border bg-white p-8 text-center shadow-sm">
        <p className="text-sm text-gray-500">Loading supplier payment form...</p>
      </div>
    );
  }

  /* =====================================
     FORM
  ===================================== */

  return (
    <form
      onSubmit={handleSubmit}
      className="space-y-6 rounded-xl border bg-white p-6 shadow-sm"
    >
      {/* =====================================
          HEADER
      ===================================== */}

      <div className="flex flex-col gap-4 md:flex-row md:items-start md:justify-between">
        <div>
          <h2 className="text-2xl font-semibold text-gray-900">New Supplier Payment</h2>

          <p className="mt-1 text-sm text-gray-500">
            Record a payment against one or more outstanding supplier invoices.
          </p>
        </div>

        <button
          type="button"
          onClick={onCancel}
          disabled={saving}
          className="rounded-lg border px-4 py-2 text-sm font-medium hover:bg-gray-50 disabled:opacity-50"
        >
          Cancel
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
          PAYMENT INFORMATION
      ===================================== */}

      <div className="rounded-xl border bg-white">
        <div className="border-b px-5 py-4">
          <h3 className="font-semibold text-gray-900">Payment Information</h3>
        </div>

        <div className="p-5">
          <div className="grid gap-5 md:grid-cols-3">
            {/* Payment number */}

            <div>
              <label className="mb-2 block text-sm font-medium">Payment No.</label>

              <input
                type="text"
                value={paymentNumber}
                readOnly
                className="w-full rounded-lg border bg-gray-100 px-4 py-3 text-gray-600"
              />
            </div>

            {/* Payment date */}

            <div>
              <label className="mb-2 block text-sm font-medium">Payment Date</label>

              <input
                type="date"
                value={paymentDate}
                onChange={event => setPaymentDate(event.target.value)}
                className="w-full rounded-lg border px-4 py-3 outline-none focus:border-blue-500"
                required
              />
            </div>

            {/* Supplier */}

            <div>
              <label className="mb-2 block text-sm font-medium">Supplier</label>

              <select
                value={supplierId}
                onChange={event => {
                  setSupplierId(event.target.value);

                  setAmount('');
                  setPaymentMethodId('');
                  setReference('');
                  setAllocations([]);
                }}
                className="w-full rounded-lg border px-4 py-3 outline-none focus:border-blue-500"
                required
              >
                <option value="">Select supplier...</option>

                {suppliers.map(supplier => (
                  <option key={supplier._id} value={supplier._id}>
                    {supplier.supplierCode} — {supplier.name}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {/* Supplier outstanding */}

          {supplierId && (
            <div
              className={`mt-5 rounded-lg border px-4 py-4 ${
                supplierOutstandingBalance > 0
                  ? 'border-red-200 bg-red-50'
                  : 'border-green-200 bg-green-50'
              }`}
            >
              <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
                <div>
                  <div className="text-sm font-medium text-gray-700">
                    Current Supplier Outstanding
                  </div>

                  <div className="text-xs text-gray-500">
                    Total unpaid balance across supplier purchase invoices
                  </div>
                </div>

                <div
                  className={`text-xl font-bold ${
                    supplierOutstandingBalance > 0 ? 'text-red-600' : 'text-green-600'
                  }`}
                >
                  KSh {formatMoney(supplierOutstandingBalance)}
                </div>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* =====================================
          PAYMENT DETAILS
      ===================================== */}

      <div className="rounded-xl border bg-white">
        <div className="border-b px-5 py-4">
          <h3 className="font-semibold text-gray-900">Payment Details</h3>
        </div>

        <div className="grid gap-5 p-5 md:grid-cols-3">
          {/* Amount */}

          <div>
            <label className="mb-2 block text-sm font-medium">Amount Paid</label>

            <input
              type="number"
              min="0"
              step="0.01"
              value={amount}
              onChange={event => {
                setAmount(event.target.value);
                setAllocations([]);
              }}
              placeholder="0.00"
              className="w-full rounded-lg border px-4 py-3 outline-none focus:border-blue-500"
              required
            />

            {supplierId && (
              <p className="mt-1 text-xs text-gray-500">
                Supplier outstanding: KSh {formatMoney(supplierOutstandingBalance)}
              </p>
            )}
          </div>

          {/* Payment method */}

          <div>
            <label className="mb-2 block text-sm font-medium">Payment Method</label>

            <select
              value={paymentMethodId}
              onChange={event => setPaymentMethodId(event.target.value)}
              className="w-full rounded-lg border px-4 py-3 outline-none focus:border-blue-500"
              required
            >
              <option value="">Select payment method...</option>

              {paymentMethods.map(method => (
                <option key={method._id} value={method._id}>
                  {method.name}
                </option>
              ))}
            </select>
          </div>

          {/* Reference */}

          <div>
            <label className="mb-2 block text-sm font-medium">Reference</label>

            <input
              type="text"
              value={reference}
              onChange={event => setReference(event.target.value)}
              placeholder="Transaction reference"
              className="w-full rounded-lg border px-4 py-3 outline-none focus:border-blue-500"
            />
          </div>
        </div>

        {/* Payment summary */}

        <div className="border-t bg-gray-50 px-5 py-4">
          <div className="grid gap-4 sm:grid-cols-3">
            <div>
              <div className="text-xs text-gray-500">Payment Amount</div>

              <div className="mt-1 font-semibold text-gray-900">
                KSh {formatMoney(paymentAmount)}
              </div>
            </div>

            <div>
              <div className="text-xs text-gray-500">Allocated</div>

              <div className="mt-1 font-semibold text-blue-600">
                KSh {formatMoney(totalAllocated)}
              </div>
            </div>

            <div>
              <div className="text-xs text-gray-500">Unallocated</div>

              <div
                className={`mt-1 font-semibold ${
                  remainingAmount > 0 ? 'text-red-600' : 'text-green-600'
                }`}
              >
                KSh {formatMoney(remainingAmount)}
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* =====================================
          NOTES
      ===================================== */}

      <div className="rounded-xl border bg-white p-5">
        <h3 className="mb-3 font-semibold text-gray-900">Notes</h3>

        <textarea
          value={notes}
          onChange={event => setNotes(event.target.value)}
          placeholder="Optional notes..."
          rows={4}
          className="w-full rounded-lg border px-4 py-3 outline-none focus:border-blue-500"
        />
      </div>

      {/* =====================================
          OUTSTANDING PURCHASE INVOICES
      ===================================== */}

      <div className="rounded-xl border bg-white">
        <div className="flex flex-col gap-3 border-b bg-gray-50 px-5 py-4 md:flex-row md:items-center md:justify-between">
          <div>
            <h3 className="font-semibold text-gray-900">Outstanding Purchase Invoices</h3>

            <p className="mt-1 text-xs text-gray-500">
              Allocate the payment to one or more invoices.
            </p>
          </div>

          <div className="flex gap-2">
            <button
              type="button"
              onClick={applyFifo}
              disabled={
                paymentAmount <= 0 || openPurchases.length === 0 || loadingPurchases
              }
              className="rounded-lg bg-indigo-600 px-4 py-2 text-sm font-medium text-white hover:bg-indigo-700 disabled:cursor-not-allowed disabled:opacity-50"
            >
              Auto FIFO
            </button>

            <button
              type="button"
              onClick={clearAllocations}
              disabled={allocations.length === 0 || saving}
              className="rounded-lg border px-4 py-2 text-sm font-medium hover:bg-gray-50 disabled:cursor-not-allowed disabled:opacity-50"
            >
              Clear
            </button>
          </div>
        </div>

        {loadingPurchases ? (
          <div className="p-8 text-center text-gray-500">
            Loading outstanding purchases...
          </div>
        ) : !supplierId ? (
          <div className="p-8 text-center text-gray-500">
            Select a supplier to view outstanding purchase invoices.
          </div>
        ) : openPurchases.length === 0 ? (
          <div className="p-8 text-center text-gray-500">
            No outstanding purchase invoices for this supplier.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="min-w-full text-sm">
              <thead className="bg-white">
                <tr className="border-b">
                  <th className="px-5 py-3 text-left">Purchase</th>

                  <th className="px-5 py-3 text-left">Date</th>

                  <th className="px-5 py-3 text-right">Total</th>

                  <th className="px-5 py-3 text-right">Paid</th>

                  <th className="px-5 py-3 text-right">Balance</th>

                  <th className="px-5 py-3 text-right">Allocate</th>
                </tr>
              </thead>

              <tbody>
                {openPurchases.map(purchase => {
                  const allocated = getAllocatedAmount(purchase._id);

                  return (
                    <tr key={purchase._id} className="border-b last:border-b-0">
                      <td className="px-5 py-4">
                        <div className="font-medium text-gray-900">
                          {purchase.purchaseNumber}
                        </div>

                        {purchase.supplierInvoiceNumber && (
                          <div className="mt-1 text-xs text-gray-500">
                            Supplier invoice: {purchase.supplierInvoiceNumber}
                          </div>
                        )}
                      </td>

                      <td className="px-5 py-4">
                        {new Date(purchase.purchaseDate).toLocaleDateString('en-GB')}
                      </td>

                      <td className="px-5 py-4 text-right">
                        KSh {formatMoney(purchase.totalAmount)}
                      </td>

                      <td className="px-5 py-4 text-right text-blue-600">
                        KSh {formatMoney(purchase.amountPaid)}
                      </td>

                      <td className="px-5 py-4 text-right font-medium text-red-600">
                        KSh {formatMoney(purchase.balance)}
                      </td>

                      <td className="px-5 py-4 text-right">
                        <input
                          type="number"
                          min="0"
                          max={purchase.balance}
                          step="0.01"
                          value={allocated === 0 ? '' : allocated}
                          onChange={event =>
                            updateAllocation(purchase._id, event.target.value)
                          }
                          className="w-36 rounded-lg border px-3 py-2 text-right outline-none focus:border-blue-500"
                          placeholder="0.00"
                        />
                      </td>
                    </tr>
                  );
                })}
              </tbody>

              <tfoot>
                <tr className="border-t bg-gray-50">
                  <td colSpan={5} className="px-5 py-3 text-right font-semibold">
                    Allocated:
                  </td>

                  <td className="px-5 py-3 text-right font-semibold text-blue-600">
                    KSh {formatMoney(totalAllocated)}
                  </td>
                </tr>

                <tr className="bg-gray-50">
                  <td colSpan={5} className="px-5 py-3 text-right font-semibold">
                    Remaining:
                  </td>

                  <td
                    className={`px-5 py-3 text-right font-semibold ${
                      remainingAmount > 0 ? 'text-red-600' : 'text-green-600'
                    }`}
                  >
                    KSh {formatMoney(remainingAmount)}
                  </td>
                </tr>

                {overAllocatedAmount > 0.01 && (
                  <tr className="bg-red-50">
                    <td
                      colSpan={5}
                      className="px-5 py-3 text-right font-semibold text-red-700"
                    >
                      Over-allocated:
                    </td>

                    <td className="px-5 py-3 text-right font-semibold text-red-700">
                      KSh {formatMoney(overAllocatedAmount)}
                    </td>
                  </tr>
                )}
              </tfoot>
            </table>
          </div>
        )}
      </div>

      {/* =====================================
          ACTIONS
      ===================================== */}

      <div className="flex flex-col-reverse gap-3 border-t pt-5 sm:flex-row sm:justify-end">
        <button
          type="button"
          onClick={onCancel}
          disabled={saving}
          className="rounded-lg border px-6 py-3 font-medium hover:bg-gray-50 disabled:opacity-50"
        >
          Cancel
        </button>

        <button
          type="submit"
          disabled={
            saving ||
            loadingPurchases ||
            !supplierId ||
            !paymentMethodId ||
            paymentAmount <= 0 ||
            supplierOutstandingBalance <= 0 ||
            paymentAmount > supplierOutstandingBalance ||
            openPurchases.length === 0 ||
            allocations.length === 0 ||
            Math.abs(totalAllocated - paymentAmount) > 0.01
          }
          className={`rounded-lg px-7 py-3 font-medium text-white transition ${
            saving ||
            loadingPurchases ||
            !supplierId ||
            !paymentMethodId ||
            paymentAmount <= 0 ||
            supplierOutstandingBalance <= 0 ||
            paymentAmount > supplierOutstandingBalance ||
            openPurchases.length === 0 ||
            allocations.length === 0 ||
            Math.abs(totalAllocated - paymentAmount) > 0.01
              ? 'cursor-not-allowed bg-gray-400'
              : 'bg-blue-600 hover:bg-blue-700'
          }`}
        >
          {saving ? 'Posting...' : 'Post Supplier Payment'}
        </button>
      </div>
    </form>
  );
}
