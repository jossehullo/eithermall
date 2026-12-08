'use client';

import { useEffect, useMemo, useState } from 'react';

import { useParams, useRouter } from 'next/navigation';

import { useAuth } from '@/context/AuthContext';

import { getSaleById, updateSale } from '@/services/saleService';

import POSHeader from '@/components/backoffice/pos/POSHeader';

import ProductSearch from '@/components/backoffice/pos/ProductSearch';

import InvoiceTable from '@/components/backoffice/pos/InvoiceTable';

import PaymentSection from '@/components/backoffice/pos/PaymentSection';

import SaleSummary from '@/components/backoffice/pos/SaleSummary';

import AddOutsourcedItemModal from '@/components/backoffice/pos/AddOutsourcedItemModal';

import type { Product, InvoiceItem } from '@/types/product';

import type { PaymentEntry } from '@/components/backoffice/pos/PaymentSection';

export default function EditSalePage() {
  const { id } = useParams();
  const router = useRouter();

  const { user, loading: authLoading } = useAuth();

  const [sale, setSale] = useState<any>(null);
  const [loading, setLoading] = useState(true);

  const [customer, setCustomer] = useState<any>(null);

  const [invoiceItems, setInvoiceItems] = useState<InvoiceItem[]>([]);

  const [outsourcedItems, setOutsourcedItems] = useState<InvoiceItem[]>([]);

  const [payments, setPayments] = useState<PaymentEntry[]>([]);

  const [selectedProduct, setSelectedProduct] = useState<Product | null>(null);

  const [showOutsourcedModal, setShowOutsourcedModal] = useState(false);

  const [originalSale, setOriginalSale] = useState<any>(null);

  const allItems = [...invoiceItems, ...outsourcedItems];

  const total = allItems.reduce((sum, item) => sum + item.lineTotal, 0);

  const totalPaid = payments.reduce((sum, payment) => sum + payment.amount, 0);

  const canEditSales =
    user?.role === 'admin' || user?.permissions?.includes('sales.edit') === true;

  const isSameBusinessDay = useMemo(() => {
    if (!sale?.saleDate) return false;

    const saleDate = new Date(sale.saleDate);
    const today = new Date();

    return (
      saleDate.getFullYear() === today.getFullYear() &&
      saleDate.getMonth() === today.getMonth() &&
      saleDate.getDate() === today.getDate()
    );
  }, [sale?.saleDate]);

  const canEditThisSale = canEditSales && isSameBusinessDay;

  const isDirty = useMemo(() => {
    if (!originalSale) return false;

    return (
      JSON.stringify({
        customer,
        items: allItems,
        payments,
      }) !==
      JSON.stringify({
        customer: originalSale.customer,
        items: originalSale.items,
        payments: originalSale.payments,
      })
    );
  }, [customer, invoiceItems, outsourcedItems, payments, originalSale]);

  useEffect(() => {
    if (authLoading) return;

    if (!user) {
      router.replace('/login');
      return;
    }

    if (!canEditSales) {
      router.replace('/not-authorized');
      return;
    }

    async function loadSale() {
      try {
        const result = await getSaleById(id as string);

        setSale(result);
        setOriginalSale(result);
        setCustomer(result.customer ?? null);

        const loadedItems: InvoiceItem[] = result.items.map((item: any) => ({
          _id: item.product?._id ?? item._id,
          productCode: item.product?.productCode ?? '',
          name: item.product?.name ?? item.name,
          stock: item.product?.stock ?? 0,
          quantity: item.quantity,
          quantityInput: String(item.quantity),
          sellingPrice: item.sellingPrice,
          priceInput: String(item.sellingPrice),
          discount: item.discount ?? 0,
          discountInput: String(item.discount ?? 0),
          selectedUOM: item.selectedUOM ?? item.unit ?? item.defaultSaleUnit ?? 'PCS',
          defaultSaleUnit: item.product?.defaultSaleUnit ?? item.defaultSaleUnit ?? 'PCS',
          packagingOptions: item.product?.packagingOptions ?? item.packagingOptions ?? [],
          lineTotal: item.quantity * item.sellingPrice - (item.discount ?? 0),
        }));

        setInvoiceItems(loadedItems);

        const loadedOutsourced: InvoiceItem[] = (result.outsourcedItems ?? []).map(
          (item: any) => ({
            _id: crypto.randomUUID(),
            outsourced: true,
            name: item.name,
            quantity: item.quantity,
            quantityInput: String(item.quantity),
            buyingPrice: item.buyingPrice,
            sellingPrice: item.sellingPrice,
            lineTotal: item.lineTotal,
            stock: 0,
            discount: 0,
            priceInput: String(item.sellingPrice),
            discountInput: '0',
            selectedUOM: '',
            defaultSaleUnit: '',
            packagingOptions: [],
          })
        );

        setOutsourcedItems(loadedOutsourced);

        const loadedPayments: PaymentEntry[] = (result.payments ?? []).map(
          (payment: any) => ({
            methodId: payment.methodId ?? '',
            methodName: payment.methodName ?? '',
            methodType: payment.methodType ?? '',
            amount: Number(payment.amount),
          })
        );

        setPayments(loadedPayments);
      } catch (err) {
        console.error(err);
      } finally {
        setLoading(false);
      }
    }

    if (id) {
      loadSale();
    }
  }, [id, authLoading, user, canEditSales, router]);

  async function handleSave() {
    if (!canEditSales) {
      alert('Access denied: You do not have permission to edit sales.');
      return;
    }

    if (!isSameBusinessDay) {
      alert('This sale can only be edited on the day it was created.');
      return;
    }

    try {
      const payload = {
        customer: customer?._id ?? customer,

        items: invoiceItems.map(item => {
          const selected = item.packagingOptions.find(p => p.name === item.selectedUOM);

          const piecesPerUnit = Number(selected?.piecesPerUnit ?? 1);

          return {
            product: item._id,
            quantity: item.quantity,
            unit: item.selectedUOM,
            quantityInBaseUnits: item.quantity * piecesPerUnit,
            sellingPrice: item.sellingPrice,
            discount: item.discount,
            lineTotal: item.lineTotal,
          };
        }),

        outsourcedItems: outsourcedItems.map(item => ({
          name: item.name,
          quantity: item.quantity,
          buyingPrice: item.buyingPrice,
          sellingPrice: item.sellingPrice,
          lineTotal: item.lineTotal,
        })),

        payments: payments
          .filter(p => p.amount > 0)
          .map(p => ({
            methodId: p.methodId,
            methodName: p.methodName,
            methodType: p.methodType,
            amount: p.amount,
            reference: '',
          })),

        totalAmount: total,
        amountPaid: totalPaid,
        balance: Math.max(total - totalPaid, 0),
      };

      await updateSale(id as string, payload);

      alert('Sale updated successfully.');

      router.push('/backoffice/sales');
      router.refresh();
    } catch (err: any) {
      alert(err.message);
    }
  }

  if (authLoading) {
    return <div className="p-6">Checking permissions...</div>;
  }

  if (!user) {
    return null;
  }

  if (!canEditSales) {
    return null;
  }

  if (loading) {
    return <div className="p-6">Loading sale...</div>;
  }

  if (!sale) {
    return <div className="p-6">Sale not found.</div>;
  }

  return (
    <div className="space-y-6">
      <POSHeader
        initialInvoiceNumber={sale.invoiceNumber}
        initialCustomerId={sale.customer?._id}
        initialSaleDate={new Date(sale.saleDate).toLocaleDateString()}
        readOnly
        onCustomerChange={setCustomer}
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
          setSelectedProduct(product);
        }}
      />

      <InvoiceTable
        selectedProduct={selectedProduct}
        items={[...invoiceItems, ...outsourcedItems]}
        setItems={update => {
          const current = [...invoiceItems, ...outsourcedItems];

          const next = typeof update === 'function' ? update(current) : update;

          setInvoiceItems(next.filter(item => !item.outsourced));

          setOutsourcedItems(next.filter(item => item.outsourced));
        }}
      />

      <PaymentSection
        total={total}
        initialPayments={payments}
        resetKey={0}
        onPaymentsChange={setPayments}
      />

      <SaleSummary items={allItems} />

      <AddOutsourcedItemModal
        open={showOutsourcedModal}
        onClose={() => setShowOutsourcedModal(false)}
        onAdd={item => {
          setOutsourcedItems(prev => [...prev, item]);
          setShowOutsourcedModal(false);
        }}
      />

      <div className="flex justify-end gap-3 border-t pt-6">
        <button
          type="button"
          onClick={() => router.back()}
          className="rounded-md border px-5 py-2 hover:bg-gray-100"
        >
          Cancel
        </button>

        <button
          type="button"
          onClick={handleSave}
          disabled={!isDirty || !canEditThisSale}
          className={`rounded-md px-6 py-2 text-white transition ${
            isDirty && canEditThisSale
              ? 'bg-blue-600 hover:bg-blue-700'
              : 'cursor-not-allowed bg-gray-400'
          }`}
        >
          Update Sale
        </button>
      </div>
    </div>
  );
}
