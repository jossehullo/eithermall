'use client';

import { useEffect, useMemo, useState } from 'react';
import { useAuth } from '@/context/AuthContext';

interface Customer {
  _id: string;
  customerCode: string;
  name: string;
  phone?: string;
  creditAllowed?: boolean;
  creditLimit?: number;
  openingBalance?: number;
  currentBalance?: number;
  active?: boolean;
}

interface OpenInvoice {
  _id: string;
  invoiceNumber: string;
  saleDate: string;
  totalAmount: number;
  amountPaid: number;
  balance: number;
}

interface PaymentMethod {
  _id: string;
  name: string;
  type: string;
  active: boolean;
  displayOrder?: number;
}

interface Allocation {
  sale: string;
  amount: number;
}

interface Props {
  onClose: () => void;
  onSaved: () => void;
}

export default function CustomerReceiptForm({ onClose, onSaved }: Props) {
  const { user } = useAuth();

  const [customers, setCustomers] = useState<Customer[]>([]);
  const [methods, setMethods] = useState<PaymentMethod[]>([]);

  const [receiptNumber, setReceiptNumber] = useState('');
  const [customerId, setCustomerId] = useState('');
  const [receiptDate, setReceiptDate] = useState(new Date().toISOString().split('T')[0]);

  const [amount, setAmount] = useState('');
  const [paymentMethodId, setPaymentMethodId] = useState('');
  const [reference, setReference] = useState('');
  const [notes, setNotes] = useState('');

  const [openInvoices, setOpenInvoices] = useState<OpenInvoice[]>([]);
  const [allocations, setAllocations] = useState<Allocation[]>([]);

  const [loading, setLoading] = useState(true);
  const [loadingInvoices, setLoadingInvoices] = useState(false);
  const [saving, setSaving] = useState(false);

  const selectedCustomer = useMemo(
    () => customers.find(customer => customer._id === customerId) ?? null,
    [customers, customerId]
  );

  const receiptAmount = Number(amount || 0);

  const totalAllocated = allocations.reduce(
    (sum, allocation) => sum + Number(allocation.amount || 0),
    0
  );

  const remainingToAllocate = receiptAmount - totalAllocated;

  const outstandingBalance = Number(selectedCustomer?.currentBalance || 0);

  const creditLimit = Number(selectedCustomer?.creditLimit || 0);

  const availableCredit =
    creditLimit > 0 ? Math.max(creditLimit - outstandingBalance, 0) : 0;

  useEffect(() => {
    loadInitialData();
  }, []);

  useEffect(() => {
    if (!customerId) {
      setOpenInvoices([]);
      setAllocations([]);
      return;
    }

    loadOpenInvoices(customerId);
  }, [customerId]);

  const loadInitialData = async () => {
    try {
      setLoading(true);

      const [customersRes, methodsRes, receiptNumberRes] = await Promise.all([
        fetch('http://localhost:5000/api/customers?limit=1000'),
        fetch('http://localhost:5000/api/payment-methods'),
        fetch('http://localhost:5000/api/customer-receipts/next-number'),
      ]);

      if (!customersRes.ok) {
        throw new Error('Failed to load customers.');
      }

      if (!methodsRes.ok) {
        throw new Error('Failed to load payment methods.');
      }

      if (!receiptNumberRes.ok) {
        throw new Error('Failed to generate receipt number.');
      }

      const customersData = await customersRes.json();
      const methodsData: PaymentMethod[] = await methodsRes.json();
      const receiptNumberData = await receiptNumberRes.json();

      setCustomers(customersData.customers ?? []);

      setMethods(
        methodsData
          .filter(method => method.active && method.name.toLowerCase() !== 'mpesa')
          .sort((a, b) => Number(a.displayOrder || 0) - Number(b.displayOrder || 0))
      );
      setReceiptNumber(receiptNumberData.receiptNumber ?? '');
    } catch (err: any) {
      console.error(err);
      alert(err.message || 'Failed to load customer receipt data.');
    } finally {
      setLoading(false);
    }
  };

  const loadOpenInvoices = async (id: string) => {
    try {
      setLoadingInvoices(true);

      const res = await fetch(
        `http://localhost:5000/api/customer-receipts/customer/${id}/open-invoices`
      );

      if (!res.ok) {
        throw new Error('Failed to load customer open invoices.');
      }

      const data = await res.json();

      setOpenInvoices(data.invoices ?? []);
      setAllocations([]);
    } catch (err: any) {
      console.error(err);

      setOpenInvoices([]);
      setAllocations([]);

      alert(err.message || 'Failed to load customer open invoices.');
    } finally {
      setLoadingInvoices(false);
    }
  };

  const autoAllocateFIFO = () => {
    if (receiptAmount <= 0) {
      setAllocations([]);
      return;
    }

    let remaining = receiptAmount;
    const newAllocations: Allocation[] = [];

    for (const invoice of openInvoices) {
      if (remaining <= 0) break;

      const amountToApply = Math.min(remaining, Number(invoice.balance || 0));

      if (amountToApply > 0) {
        newAllocations.push({
          sale: invoice._id,
          amount: amountToApply,
        });

        remaining -= amountToApply;
      }
    }

    setAllocations(newAllocations);
  };

  const updateAllocation = (saleId: string, value: string) => {
    const amountValue = value.trim() === '' ? 0 : Number(value);

    setAllocations(previous => {
      const exists = previous.some(allocation => allocation.sale === saleId);

      if (!exists) {
        return [
          ...previous,
          {
            sale: saleId,
            amount: amountValue,
          },
        ];
      }

      return previous.map(allocation =>
        allocation.sale === saleId
          ? {
              ...allocation,
              amount: amountValue,
            }
          : allocation
      );
    });
  };

  const getAllocationAmount = (saleId: string) => {
    return allocations.find(allocation => allocation.sale === saleId)?.amount ?? 0;
  };

  const clearAllocation = (saleId: string) => {
    setAllocations(previous => previous.filter(allocation => allocation.sale !== saleId));
  };

  const handleSave = async () => {
    if (!user?.id) {
      alert('Receiving user could not be identified.');
      return;
    }

    if (!customerId) {
      alert('Please select a customer.');
      return;
    }

    if (receiptAmount <= 0) {
      alert('Receipt amount must be greater than zero.');
      return;
    }

    if (!paymentMethodId) {
      alert('Please select a payment method.');
      return;
    }

    if (Math.abs(remainingToAllocate) > 0.01) {
      alert(
        `KSh ${receiptAmount.toLocaleString()} received but KSh ${totalAllocated.toLocaleString()} has been allocated.`
      );
      return;
    }

    if (allocations.length === 0) {
      alert('Please allocate the receipt to at least one invoice.');
      return;
    }

    const invalidAllocation = allocations.find(
      allocation =>
        allocation.amount <= 0 ||
        allocation.amount >
          Number(
            openInvoices.find(invoice => invoice._id === allocation.sale)?.balance || 0
          )
    );

    if (invalidAllocation) {
      alert('One or more invoice allocations are invalid.');
      return;
    }

    const selectedMethod = methods.find(method => method._id === paymentMethodId);

    if (!selectedMethod) {
      alert('Selected payment method is invalid.');
      return;
    }

    try {
      setSaving(true);

      const payload = {
        receiptNumber,
        customer: customerId,
        receiptDate,
        amount: receiptAmount,

        paymentMethodId: selectedMethod._id,
        paymentMethodName: selectedMethod.name,
        paymentMethodType: selectedMethod.type,

        reference,
        notes,

        receivedBy: user.id,

        allocations: allocations
          .filter(allocation => allocation.amount > 0)
          .map(allocation => ({
            sale: allocation.sale,
            amount: Number(allocation.amount),
          })),
      };

      const res = await fetch('http://localhost:5000/api/customer-receipts', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(payload),
      });

      const data = await res.json();

      if (!res.ok) {
        throw new Error(data.message || 'Failed to post customer receipt.');
      }

      alert('Customer receipt posted successfully.');

      onSaved();
    } catch (err: any) {
      console.error(err);

      alert(err.message || 'Failed to post customer receipt.');
    } finally {
      setSaving(false);
    }
  };

  if (loading) {
    return (
      <div className="rounded-lg bg-white p-6 shadow">
        <div className="text-center text-gray-500">Loading receipt form...</div>
      </div>
    );
  }

  return (
    <div className="space-y-6 rounded-lg bg-white p-6 shadow">
      <div className="flex items-center justify-between border-b pb-4">
        <div>
          <h2 className="text-xl font-semibold">New Customer Receipt</h2>

          <p className="text-sm text-gray-500">
            Record a payment against outstanding customer invoices.
          </p>
        </div>

        <button
          type="button"
          onClick={onClose}
          className="rounded-md border px-4 py-2 hover:bg-gray-100"
        >
          Cancel
        </button>
      </div>

      {/* Receipt details */}
      <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
        <div>
          <label className="mb-1 block text-sm font-medium">Receipt No.</label>

          <input
            type="text"
            value={receiptNumber}
            readOnly
            className="w-full rounded-md border bg-gray-100 px-3 py-2"
          />
        </div>

        <div>
          <label className="mb-1 block text-sm font-medium">Receipt Date</label>

          <input
            type="date"
            value={receiptDate}
            onChange={e => setReceiptDate(e.target.value)}
            className="w-full rounded-md border px-3 py-2"
          />
        </div>

        <div>
          <label className="mb-1 block text-sm font-medium">Customer</label>

          <select
            value={customerId}
            onChange={e => setCustomerId(e.target.value)}
            className="w-full rounded-md border px-3 py-2"
          >
            <option value="">Select customer...</option>

            {customers
              .filter(customer => customer.active !== false)
              .map(customer => (
                <option key={customer._id} value={customer._id}>
                  {customer.customerCode} - {customer.name}
                </option>
              ))}
          </select>
        </div>
      </div>

      {/* Customer account summary */}
      {selectedCustomer && (
        <div className="rounded-lg border border-blue-200 bg-blue-50 p-4">
          <h3 className="mb-3 font-semibold text-blue-700">Customer Account</h3>

          <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
            <div>
              <div className="text-sm text-gray-500">Outstanding Balance</div>

              <div className="text-xl font-bold text-red-600">
                KSh {outstandingBalance.toLocaleString()}
              </div>
            </div>

            <div>
              <div className="text-sm text-gray-500">Credit Limit</div>

              <div className="text-xl font-bold">
                {creditLimit > 0 ? `KSh ${creditLimit.toLocaleString()}` : 'No Limit'}
              </div>
            </div>

            <div>
              <div className="text-sm text-gray-500">Available Credit</div>

              <div className="text-xl font-bold text-green-600">
                {creditLimit > 0 ? `KSh ${availableCredit.toLocaleString()}` : 'N/A'}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Payment details */}
      <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
        <div>
          <label className="mb-1 block text-sm font-medium">Amount Received</label>

          <input
            type="number"
            min="0"
            step="0.01"
            value={amount}
            onChange={e => {
              setAmount(e.target.value);
              setAllocations([]);
            }}
            placeholder="0.00"
            className="w-full rounded-md border px-3 py-2"
          />
        </div>

        <div>
          <label className="mb-1 block text-sm font-medium">Payment Method</label>

          <select
            value={paymentMethodId}
            onChange={e => setPaymentMethodId(e.target.value)}
            className="w-full rounded-md border px-3 py-2"
          >
            <option value="">Select payment method...</option>

            {methods.map(method => (
              <option key={method._id} value={method._id}>
                {method.name}
              </option>
            ))}
          </select>

          {paymentMethodId && (
            <p className="mt-1 text-xs text-gray-500">
              This receipt will be recorded as one payment using the selected method.
            </p>
          )}
        </div>
        <div>
          <label className="mb-1 block text-sm font-medium">Reference</label>

          <input
            type="text"
            value={reference}
            onChange={e => setReference(e.target.value)}
            placeholder="Receipt / transaction reference"
            className="w-full rounded-md border px-3 py-2"
          />
        </div>
      </div>

      {/* Open invoices */}
      {customerId && (
        <div className="rounded-lg border p-4">
          <div className="mb-4 flex items-center justify-between">
            <div>
              <h3 className="font-semibold">Outstanding Invoices</h3>

              <p className="text-sm text-gray-500">
                Only invoices with an outstanding balance are shown.
              </p>
            </div>

            <button
              type="button"
              onClick={autoAllocateFIFO}
              disabled={receiptAmount <= 0 || openInvoices.length === 0}
              className="rounded-md bg-gray-800 px-4 py-2 text-sm text-white hover:bg-gray-900 disabled:cursor-not-allowed disabled:bg-gray-400"
            >
              Auto Allocate FIFO
            </button>
          </div>

          {loadingInvoices ? (
            <div className="py-8 text-center text-gray-500">
              Loading outstanding invoices...
            </div>
          ) : openInvoices.length === 0 ? (
            <div className="py-8 text-center text-gray-500">
              This customer has no outstanding invoices.
            </div>
          ) : (
            <>
              <div className="overflow-x-auto">
                <table className="min-w-full border">
                  <thead className="bg-gray-100">
                    <tr>
                      <th className="border p-3 text-left">Invoice</th>

                      <th className="border p-3 text-left">Date</th>

                      <th className="border p-3 text-right">Total</th>

                      <th className="border p-3 text-right">Paid</th>

                      <th className="border p-3 text-right">Balance</th>

                      <th className="border p-3 text-right">Allocate</th>
                    </tr>
                  </thead>

                  <tbody>
                    {openInvoices.map(invoice => (
                      <tr key={invoice._id}>
                        <td className="border p-3">{invoice.invoiceNumber}</td>

                        <td className="border p-3">
                          {new Date(invoice.saleDate).toLocaleDateString()}
                        </td>

                        <td className="border p-3 text-right">
                          KSh {Number(invoice.totalAmount).toLocaleString()}
                        </td>

                        <td className="border p-3 text-right">
                          KSh {Number(invoice.amountPaid).toLocaleString()}
                        </td>

                        <td className="border p-3 text-right font-semibold text-red-600">
                          KSh {Number(invoice.balance).toLocaleString()}
                        </td>

                        <td className="border p-3">
                          <div className="flex items-center justify-end gap-2">
                            <input
                              type="number"
                              min="0"
                              step="0.01"
                              max={invoice.balance}
                              value={
                                getAllocationAmount(invoice._id) === 0
                                  ? ''
                                  : getAllocationAmount(invoice._id)
                              }
                              onChange={e =>
                                updateAllocation(invoice._id, e.target.value)
                              }
                              className="w-32 rounded-md border px-2 py-1 text-right"
                            />

                            {getAllocationAmount(invoice._id) > 0 && (
                              <button
                                type="button"
                                onClick={() => clearAllocation(invoice._id)}
                                className="text-red-600 hover:text-red-800"
                              >
                                ✕
                              </button>
                            )}
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              <div className="mt-4 grid grid-cols-1 gap-3 border-t pt-4 md:grid-cols-3">
                <div>
                  <span className="text-sm text-gray-500">Receipt Amount</span>

                  <div className="font-semibold">
                    KSh {receiptAmount.toLocaleString()}
                  </div>
                </div>

                <div>
                  <span className="text-sm text-gray-500">Allocated</span>

                  <div className="font-semibold">
                    KSh {totalAllocated.toLocaleString()}
                  </div>
                </div>

                <div>
                  <span className="text-sm text-gray-500">Remaining</span>

                  <div
                    className={`font-semibold ${
                      Math.abs(remainingToAllocate) < 0.01
                        ? 'text-green-600'
                        : 'text-red-600'
                    }`}
                  >
                    KSh {remainingToAllocate.toLocaleString()}
                  </div>
                </div>
              </div>
            </>
          )}
        </div>
      )}

      {/* Notes */}
      <div>
        <label className="mb-1 block text-sm font-medium">Notes</label>

        <textarea
          value={notes}
          onChange={e => setNotes(e.target.value)}
          rows={3}
          placeholder="Optional notes..."
          className="w-full rounded-md border px-3 py-2"
        />
      </div>

      {/* Actions */}
      <div className="flex justify-end gap-3 border-t pt-4">
        <button
          type="button"
          onClick={onClose}
          disabled={saving}
          className="rounded-md border px-5 py-2 hover:bg-gray-100 disabled:opacity-50"
        >
          Cancel
        </button>

        <button
          type="button"
          onClick={handleSave}
          disabled={
            saving ||
            !customerId ||
            receiptAmount <= 0 ||
            !paymentMethodId ||
            Math.abs(remainingToAllocate) > 0.01
          }
          className={`rounded-md px-6 py-2 text-white ${
            saving ||
            !customerId ||
            receiptAmount <= 0 ||
            !paymentMethodId ||
            Math.abs(remainingToAllocate) > 0.01
              ? 'cursor-not-allowed bg-gray-400'
              : 'bg-blue-600 hover:bg-blue-700'
          }`}
        >
          {saving ? 'Posting Receipt...' : 'Post Receipt'}
        </button>
      </div>
    </div>
  );
}
