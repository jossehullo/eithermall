'use client';
import { useEffect, useState } from 'react';
import { useAuth } from '@/context/AuthContext';
import { API_BASE_URL } from '@/lib/api';

interface Customer {
  _id: string;
  customerCode: string;
  name: string;
  phone?: string;
  creditAllowed: boolean;
  creditLimit: number;
  currentBalance: number;
}

interface POSHeaderProps {
  onCustomerChange?: (customer: Customer | null) => void;
  onInvoiceChange?: (invoice: string) => void;
  resetKey?: number;

  initialInvoiceNumber?: string;
  initialCustomerId?: string;
  initialSaleDate?: string;
  readOnly?: boolean;
}

export default function POSHeader({
  onCustomerChange,
  onInvoiceChange,
  resetKey = 0,

  initialInvoiceNumber,
  initialCustomerId,
  initialSaleDate,
  readOnly = false,
}: POSHeaderProps) {
  const { user } = useAuth();

  const saleDate = initialSaleDate ?? new Date().toLocaleDateString();
  const [invoiceNumber, setInvoiceNumber] = useState('');

  const [customers, setCustomers] = useState<Customer[]>([]);
  const [selectedCustomer, setSelectedCustomer] = useState(
    initialCustomerId || 'walk-in'
  );
  // Load customers
  useEffect(() => {
    const loadCustomers = async () => {
      try {
        const token = localStorage.getItem('token');

        const res = await fetch(`${API_BASE_URL}/customers`, {
          headers: token
            ? {
                Authorization: `Bearer ${token}`,
              }
            : {},
        });

        if (!res.ok) {
          const errorText = await res.text();

          console.error('Customer loading failed:', res.status, errorText);
          setCustomers([]);
          return;
        }

        const data = await res.json();

        console.log('Customers API response:', data);

        const customerList = Array.isArray(data)
          ? data
          : Array.isArray(data.customers)
            ? data.customers
            : Array.isArray(data.data)
              ? data.data
              : Array.isArray(data.data?.customers)
                ? data.data.customers
                : [];

        setCustomers(customerList);

        console.log('Customers loaded:', customerList.length);
      } catch (err) {
        console.error('Customer loading error:', err);
        setCustomers([]);
      }
    };

    loadCustomers();
  }, []);

  // Load next invoice number
  useEffect(() => {
    if (initialInvoiceNumber) {
      setInvoiceNumber(initialInvoiceNumber);
      return;
    }

    const loadInvoiceNumber = async () => {
      try {
        const token =
          typeof window !== 'undefined' ? localStorage.getItem('token') : null;

        const res = await fetch(`${API_BASE_URL}/sales/next-invoice`, {
          headers: token
            ? {
                Authorization: `Bearer ${token}`,
              }
            : {},
        });

        if (!res.ok) {
          const errorText = await res.text();

          console.error('Failed to load next invoice number:', res.status, errorText);

          return;
        }

        const data = await res.json();

        console.log('Next invoice number:', data.invoiceNumber);

        if (data.invoiceNumber) {
          setInvoiceNumber(data.invoiceNumber);
        }
      } catch (err) {
        console.error('Invoice number request failed:', err);
      }
    };

    loadInvoiceNumber();
  }, [resetKey, initialInvoiceNumber]);
  // Reset customer to Walk-in whenever a sale is completed
  useEffect(() => {
    if (initialCustomerId) {
      setSelectedCustomer(initialCustomerId);
    } else {
      setSelectedCustomer('walk-in');
    }
  }, [resetKey, initialCustomerId]);

  // Notify parent whenever invoice changes
  useEffect(() => {
    onInvoiceChange?.(invoiceNumber);
  }, [invoiceNumber, onInvoiceChange]);

  const customer = customers.find(c => c._id === selectedCustomer);

  useEffect(() => {
    if (selectedCustomer === 'walk-in') {
      onCustomerChange?.(null);
      return;
    }

    onCustomerChange?.(customers.find(c => c._id === selectedCustomer) ?? null);
  }, [selectedCustomer, customers, onCustomerChange]);

  return (
    <div className="bg-white rounded-lg shadow p-3 sm:p-6 mb-4 sm:mb-6 min-w-0">
      <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
        {/* Customer */}
        <div>
          <label className="block text-sm font-medium text-gray-600 mb-1">Customer</label>

          <select
            value={selectedCustomer}
            onChange={e => setSelectedCustomer(e.target.value)}
            disabled={readOnly}
            className="w-full min-w-0 border rounded-md px-3 py-2 bg-white"
          >
            <option value="walk-in">Walk-in Customer</option>

            {customers.map(customer => (
              <option key={customer._id} value={customer._id}>
                {customer.customerCode} - {customer.name}
              </option>
            ))}
          </select>

          {customer && (
            <div className="mt-2 text-xs text-gray-500 space-y-1">
              <p>
                <span className="font-medium">Phone:</span>{' '}
                {customer.phone || 'Not provided'}
              </p>

              <p>
                <span className="font-medium">Credit:</span>{' '}
                {customer.creditAllowed ? 'Allowed' : 'Not allowed'}
              </p>
            </div>
          )}
        </div>

        {/* Invoice */}
        <div>
          <label className="block text-sm font-medium text-gray-600 mb-1">
            Invoice No.
          </label>

          <input
            type="text"
            value={invoiceNumber}
            readOnly
            className="w-full border rounded-md px-3 py-2 bg-gray-100"
          />
        </div>

        {/* Sale Date */}
        <div>
          <label className="block text-sm font-medium text-gray-600 mb-1">
            Sale Date
          </label>

          <input
            type="text"
            value={saleDate}
            readOnly
            className="w-full border rounded-md px-3 py-2 bg-gray-100"
          />
        </div>

        {/* Cashier */}
        <div>
          <label className="block text-sm font-medium text-gray-600 mb-1">Cashier</label>

          <input
            type="text"
            value={user?.username || ''}
            readOnly
            className="w-full border rounded-md px-3 py-2 bg-gray-100"
          />
        </div>
      </div>

      {customer?.creditAllowed && (
        <div className="mt-4 sm:mt-6 rounded-lg border border-blue-200 bg-blue-50 p-3 sm:p-4 min-w-0">
          <h3 className="font-semibold text-blue-700 mb-3">Customer Credit</h3>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4 text-sm">
            <div>
              <div className="text-gray-500">Credit Limit</div>
              <div className="font-semibold">
                KSh {customer.creditLimit.toLocaleString()}
              </div>
            </div>

            <div>
              <div className="text-gray-500">Outstanding Balance</div>
              <div className="font-semibold text-red-600">
                KSh {customer.currentBalance.toLocaleString()}
              </div>
            </div>

            <div>
              <div className="text-gray-500">Available Credit</div>
              <div className="font-semibold text-green-600">
                KSh{' '}
                {Math.max(
                  customer.creditLimit - customer.currentBalance,
                  0
                ).toLocaleString()}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
