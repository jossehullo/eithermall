'use client';

import { use, useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';

import { getSaleById } from '@/services/saleService';

import SaleItemsTable from '../SaleItemsTable';
import SalePaymentTable from '../SalePaymentTable';
import SalesOutsourcedTab from '../SalesOutsourcedTab';

type Props = {
  params: Promise<{
    id: string;
  }>;
};

export default function SaleDetailsPage({ params }: Props) {
  const { id } = use(params);
  const router = useRouter();

  const [sale, setSale] = useState<any>(null);
  const [loading, setLoading] = useState(true);

  const [businessSettings, setBusinessSettings] = useState({
    businessName: 'Eithermall',
    address: '',
    phone: '',
    email: '',
    kraPin: '',
    receiptFooter: 'Thank you for shopping with us!',
    paperSize: '80mm' as '58mm' | '80mm',
  });

  useEffect(() => {
    async function loadSale() {
      try {
        const data = await getSaleById(id);

        const settingsResponse = await fetch(
          `${process.env.NEXT_PUBLIC_API_BASE_URL}/business-settings`
        );

        const settingsResult = await settingsResponse.json();

        if (settingsResponse.ok && settingsResult.success) {
          setBusinessSettings(current => ({
            ...current,
            ...settingsResult.settings,
          }));
        }
        setSale(data);
      } catch (err) {
        console.error(err);
      } finally {
        setLoading(false);
      }
    }

    loadSale();
  }, [id]);

  if (loading) {
    return <div className="p-6">Loading sale...</div>;
  }

  if (!sale) {
    return <div className="p-6">Sale not found.</div>;
  }

  return (
    <>
      <style jsx global>{`
        @media print {
          @page {
            size: ${businessSettings.paperSize} auto;
            margin: 0;
          }

          body {
            margin: 0 !important;
            padding: 0 !important;
          }

          body * {
            visibility: hidden;
          }

          #sale-receipt,
          #sale-receipt * {
            visibility: visible;
          }

          #sale-receipt {
            position: absolute;
            left: 0;
            top: 0;
            width: ${businessSettings.paperSize === '58mm' ? '54mm' : '74mm'};
            margin: 0;
            padding: 2mm;
            color: #000;
            background: #fff;
          }
        }
      `}</style>

      <div id="sale-receipt" className="space-y-6">
        {/* Header */}
        <div className="flex items-start justify-between print:hidden">
          <div>
            <button
              onClick={() => router.push('/backoffice/sales')}
              className="mb-3 rounded border px-3 py-2 text-sm hover:bg-gray-100"
            >
              ← Back to Sales
            </button>

            <h1 className="text-3xl font-bold">{sale.invoiceNumber}</h1>

            <p className="text-gray-500">Sale Details</p>
          </div>

          <button
            onClick={() => window.print()}
            className="rounded bg-blue-600 px-4 py-2 text-white hover:bg-blue-700"
          >
            🖨 Print Receipt
          </button>
        </div>
        {/* Customer & Payment */}
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
          <div className="rounded-lg border bg-white p-5">
            <h2 className="mb-4 text-lg font-semibold">Customer</h2>

            <p>
              <strong>Name:</strong> {sale.customer?.name || 'Walk-in'}
            </p>

            <p>
              <strong>Cashier:</strong> {sale.cashier?.username}
            </p>

            <p>
              <strong>Date:</strong> {new Date(sale.saleDate).toLocaleString()}
            </p>
          </div>

          <div className="rounded-lg border bg-white p-5">
            <h2 className="mb-4 text-lg font-semibold">Payment Summary</h2>

            <p>
              <strong>Total:</strong> KSh {sale.totalAmount.toLocaleString()}
            </p>

            <p>
              <strong>Received:</strong> KSh {sale.amountPaid.toLocaleString()}
            </p>

            <p>
              <strong>Balance:</strong> KSh {sale.balance.toLocaleString()}
            </p>
          </div>
        </div>
        {/* Products */}
        <SaleItemsTable items={sale.items} />
        {/* Outsourced */}
        <SalesOutsourcedTab items={sale.outsourcedItems} />
        {/* Payments */}
        <SalePaymentTable payments={sale.payments} />{' '}
      </div>
    </>
  );
}
