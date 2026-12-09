'use client';

import { useState } from 'react';

import POSHeader from '@/components/backoffice/pos/POSHeader';
import ProductSearch from '@/components/backoffice/pos/ProductSearch';
import InvoiceTable from '@/components/backoffice/pos/InvoiceTable';
import type { Product, InvoiceItem } from '@/types/product';
import type { PaymentEntry } from '@/components/backoffice/pos/PaymentSection';
import PaymentSection from '@/components/backoffice/pos/PaymentSection';
import SaleSummary from '@/components/backoffice/pos/SaleSummary';
import AddOutsourcedItemModal from '@/components/backoffice/pos/AddOutsourcedItemModal';
import { validateSale } from '@/utils/validateSale';
import { saveSale } from '@/services/saleService';
import { useAuth } from '@/context/AuthContext';
import PrintReceiptModal from '@/components/backoffice/pos/receipt/PrintReceiptModal';

export default function POSPage() {
  const { user } = useAuth();
  const [selectedProduct, setSelectedProduct] = useState<Product | null>(null);

  const [invoiceItems, setInvoiceItems] = useState<InvoiceItem[]>([]);
  const [payments, setPayments] = useState<PaymentEntry[]>([]);
  const [showOutsourcedModal, setShowOutsourcedModal] = useState(false);
  const [customer, setCustomer] = useState<any>(null);
  const [invoiceNumber, setInvoiceNumber] = useState('');
  const [resetKey, setResetKey] = useState(0);
  const [savedSale, setSavedSale] = useState<any>(null);
  const [showReceipt, setShowReceipt] = useState(false);

  const total = invoiceItems.reduce(
    (sum, item) => sum + item.quantity * item.sellingPrice - item.discount,
    0
  );

  const handleSaveSale = async () => {
    const totalPaid = payments.reduce((sum, payment) => sum + payment.amount, 0);

    const validation = validateSale(invoiceItems, total, totalPaid, customer);
    if (!validation.valid) {
      alert(validation.message);
      return;
    }

    try {
      const payload = {
        invoiceNumber,
        customer: customer?._id || null,
        cashier: user?.id || null,

        items: invoiceItems
          .filter(item => !item.outsourced)
          .map(item => {
            const option =
              item.packagingOptions.find(p => p.name === item.selectedUOM) ||
              item.packagingOptions[0];

            const piecesPerUnit = option?.piecesPerUnit || 1;

            return {
              product: item._id,

              unit: item.selectedUOM,

              piecesPerUnit,

              quantity: item.quantity,

              quantityInBaseUnits: item.quantity * piecesPerUnit,

              sellingPrice: item.sellingPrice,

              costPerBaseUnit: 0,

              lineCost: 0,

              lineTotal: item.lineTotal,

              discount: item.discount,
            };
          }),

        outsourcedItems: invoiceItems
          .filter(item => item.outsourced)
          .map(item => ({
            name: item.name,

            quantity: item.quantity,

            buyingPrice: item.buyingPrice || 0,

            sellingPrice: item.sellingPrice,

            lineTotal: item.lineTotal,
          })),

        subtotal: total,
        totalAmount: total,

        amountPaid: totalPaid,
        balance: Math.max(total - totalPaid, 0),

        payments: payments
          .filter(p => p.amount > 0)
          .map(p => ({
            methodId: p.methodId,
            methodName: p.methodName,
            methodType: p.methodType,
            amount: p.amount,
            reference: '',
          })),
      };

      console.log(payload);

      const result = await saveSale(payload);

      // Store the saved sale for printing
      setSavedSale(result.data);

      // Reset the POS immediately for the next sale
      setInvoiceItems([]);
      setPayments([]);
      setCustomer(null);
      setSelectedProduct(null);
      setInvoiceNumber('');
      setResetKey(prev => prev + 1);

      // Open the receipt modal
      setShowReceipt(true);
      // Remove the alert (we'll use toast later)
    } catch (err: any) {
      alert(err.message);
    }
  };

  return (
    <div className="w-full min-w-0 space-y-4 sm:space-y-6">
      <POSHeader
        onCustomerChange={setCustomer}
        onInvoiceChange={setInvoiceNumber}
        resetKey={resetKey}
      />
      <div className="flex justify-end">
        <button
          type="button"
          onClick={() => setShowOutsourcedModal(true)}
          className="rounded-md bg-orange-600 px-4 py-2 text-white hover:bg-orange-700"
        >
          + Outsourced Item
        </button>
      </div>

      <ProductSearch
        onSelectProduct={product => {
          setSelectedProduct({ ...product });
        }}
      />

      <InvoiceTable
        selectedProduct={selectedProduct}
        items={invoiceItems}
        setItems={setInvoiceItems}
      />
      <PaymentSection total={total} resetKey={resetKey} onPaymentsChange={setPayments} />
      <SaleSummary items={invoiceItems} />

      <AddOutsourcedItemModal
        open={showOutsourcedModal}
        onClose={() => setShowOutsourcedModal(false)}
        onAdd={item => {
          setInvoiceItems(prev => [...prev, item]);
          setShowOutsourcedModal(false);
        }}
      />

      <div className="flex justify-end">
        <button
          type="button"
          disabled={invoiceItems.length === 0}
          onClick={handleSaveSale}
          className={`px-6 py-3 rounded-md font-semibold text-white ${
            invoiceItems.length === 0
              ? 'bg-gray-400 cursor-not-allowed'
              : 'bg-green-600 hover:bg-green-700'
          }`}
        >
          Save Sale
        </button>
      </div>

      <PrintReceiptModal
        open={showReceipt}
        sale={savedSale}
        onClose={() => {
          setShowReceipt(false);

          setInvoiceItems([]);
          setPayments([]);
          setCustomer(null);
          setSelectedProduct(null);

          setSavedSale(null);

          setResetKey(prev => prev + 1);
        }}
      />
    </div>
  );
}
