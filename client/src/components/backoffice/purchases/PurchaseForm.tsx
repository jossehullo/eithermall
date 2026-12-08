'use client';

import { useEffect, useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import axios from 'axios';

import { API_BASE_URL } from '@/lib/api';
import { createSupplier } from '@/services/supplierService';

import {
  Purchase,
  PurchaseFormData,
  PurchaseItemFormData,
  PurchasePriceType,
  PermanentPriceUpdate,
} from '@/types/purchase';

type SupplierOption = {
  _id: string;
  supplierCode?: string;
  name: string;
  phone?: string;
  email?: string;
};

type PaymentMethodOption = {
  _id: string;
  name: string;
  type: string;
  active?: boolean;
};

type PaymentLine = {
  paymentMethodId: string;
  amount: number;
  reference: string;
};

type PackagingOption = {
  name: string;
  piecesPerUnit: number;
  minQty?: number;
  qtyStep?: number;
  maxQty?: number;
  buyingPrice?: number;
  sellingPrice?: number;
  price?: number;
  defaultForSale?: boolean;
  sellable?: boolean;
  customName?: string;
};

type ProductOption = {
  _id: string;
  name: string;
  sku?: string;
  barcode?: string;
  baseUnitName?: string;
  buyingPrice?: number;
  packagingOptions?: PackagingOption[];
};

type FormItem = PurchaseItemFormData & {
  key: string;
  product?: ProductOption;

  // Edit-mode reference values
  originalUnit?: string;
  originalPurchasePrice?: number;
};

type Props = {
  mode?: 'create' | 'edit';
  initialPurchase?: Purchase;
  onSubmit: (data: PurchaseFormData) => Promise<void>;
  submitting?: boolean;
};

const authHeaders = () => {
  const token = localStorage.getItem('token');

  return {
    headers: {
      Authorization: `Bearer ${token}`,
    },
  };
};

function makeKey() {
  return `${Date.now()}-${Math.random().toString(36).slice(2)}`;
}

function formatMoney(value: number) {
  return Number(value || 0).toLocaleString('en-KE', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
}

function getCurrentBuyingPrice(product: ProductOption | undefined, unit: string) {
  if (!product || !unit) return 0;

  const selectedUnit = String(unit).trim().toLowerCase();

  const baseUnit = String(product.baseUnitName || 'piece')
    .trim()
    .toLowerCase();

  const baseBuyingPrice = Number(product.buyingPrice || 0);

  // Base UOM
  if (selectedUnit === baseUnit) {
    return baseBuyingPrice;
  }

  // Packaging UOM
  const packaging = (product.packagingOptions || []).find(
    pkg =>
      String(pkg.name || '')
        .trim()
        .toLowerCase() === selectedUnit
  );

  if (!packaging) {
    return 0;
  }

  const packagingBuyingPrice = Number(packaging.buyingPrice || 0);
  const piecesPerUnit = Number(packaging.piecesPerUnit || 1);

  // Use explicit packaging buying price when available.
  if (packagingBuyingPrice > 0) {
    return packagingBuyingPrice;
  }

  // Otherwise derive from base buying price.
  return baseBuyingPrice * piecesPerUnit;
}

function getPiecesPerUnit(product: ProductOption | undefined, unit: string) {
  if (!product || !unit) return 1;

  if (unit.toLowerCase() === String(product.baseUnitName || 'piece').toLowerCase()) {
    return 1;
  }

  const packaging = (product.packagingOptions || []).find(
    pkg => pkg.name.toLowerCase() === unit.toLowerCase()
  );

  return Number(packaging?.piecesPerUnit || 1);
}

export default function PurchaseForm({
  mode = 'create',
  initialPurchase,
  onSubmit,
  submitting = false,
}: Props) {
  const router = useRouter();

  /* =====================================
     SUPPLIERS
  ===================================== */

  const [suppliers, setSuppliers] = useState<SupplierOption[]>([]);
  const [supplierSearch, setSupplierSearch] = useState('');
  const [supplierLoading, setSupplierLoading] = useState(false);
  const [supplierOpen, setSupplierOpen] = useState(false);

  /* =====================================
     PRODUCTS
  ===================================== */

  const [productSearch, setProductSearch] = useState('');
  const [productResults, setProductResults] = useState<ProductOption[]>([]);
  const [productLoading, setProductLoading] = useState(false);
  const [productOpen, setProductOpen] = useState(false);

  /* =====================================
     PURCHASE HEADER
  ===================================== */

  const [supplierId, setSupplierId] = useState('');
  const [supplierInvoiceNumber, setSupplierInvoiceNumber] = useState('');
  const [purchaseDate, setPurchaseDate] = useState('');

  /* =====================================
     PAYMENT METHODS
  ===================================== */

  const [paymentMethods, setPaymentMethods] = useState<PaymentMethodOption[]>([]);

  const [payments, setPayments] = useState<PaymentLine[]>([]);

  const [notes, setNotes] = useState('');

  /* =====================================
     ITEMS
  ===================================== */

  const [items, setItems] = useState<FormItem[]>([]);

  const [error, setError] = useState('');

  /* =====================================
     LOAD SUPPLIERS
  ===================================== */

  async function loadSuppliers(search = '') {
    try {
      setSupplierLoading(true);

      const res = await axios.get(`${API_BASE_URL}/suppliers`, {
        ...authHeaders(),
        params: {
          page: 1,
          limit: 20,
          search,
        },
      });

      setSuppliers(res.data.suppliers || []);
    } catch (err) {
      console.error(err);
      setError('Failed to load suppliers.');
    } finally {
      setSupplierLoading(false);
    }
  }

  /* =====================================
     LOAD PRODUCTS
  ===================================== */

  async function loadProducts(search = '') {
    try {
      setProductLoading(true);

      const res = await axios.get(`${API_BASE_URL}/products`, {
        ...authHeaders(),
        params: {
          page: 1,
          limit: 20,
          search,
        },
      });

      setProductResults(res.data.products || []);
    } catch (err) {
      console.error(err);
      setError('Failed to load products.');
    } finally {
      setProductLoading(false);
    }
  }

  /* =====================================
     LOAD PAYMENT METHODS
  ===================================== */

  async function loadPaymentMethods() {
    try {
      const res = await axios.get(`${API_BASE_URL}/payment-methods`, authHeaders());

      const methods = Array.isArray(res.data) ? res.data : res.data.paymentMethods || [];

      setPaymentMethods(
        methods.filter((method: PaymentMethodOption) => method.active !== false)
      );
    } catch (err) {
      console.error(err);
      setError('Failed to load payment methods.');
    }
  }

  /* =====================================
     INITIAL LOAD
  ===================================== */

  useEffect(() => {
    loadSuppliers('');
    loadProducts('');
    loadPaymentMethods();
  }, []);

  /* =====================================
     INITIAL PURCHASE
  ===================================== */

  useEffect(() => {
    if (!initialPurchase) return;

    setSupplierId(initialPurchase.supplier?._id || '');

    setSupplierInvoiceNumber(initialPurchase.supplierInvoiceNumber || '');

    setPurchaseDate(
      initialPurchase.purchaseDate
        ? new Date(initialPurchase.purchaseDate).toISOString().slice(0, 10)
        : ''
    );

    /*
     * Load split payments from the purchase.
     *
     * Also supports old purchases that may still have the
     * previous single-payment fields.
     */
    const purchaseWithLegacyFields = initialPurchase as Purchase & {
      paymentMethodId?: string | { _id: string } | null;
      paymentReference?: string;
    };

    if (Array.isArray(initialPurchase.payments) && initialPurchase.payments.length > 0) {
      const existingPayments: PaymentLine[] = initialPurchase.payments.map(payment => {
        const methodId =
          typeof payment.paymentMethodId === 'string'
            ? payment.paymentMethodId
            : payment.paymentMethodId?._id || '';

        return {
          paymentMethodId: methodId,
          amount: Number(payment.amount || 0),
          reference: payment.reference || '',
        };
      });

      setPayments(existingPayments);
    } else if (
      Number(initialPurchase.amountPaid || 0) > 0 &&
      purchaseWithLegacyFields.paymentMethodId
    ) {
      const legacyMethodId =
        typeof purchaseWithLegacyFields.paymentMethodId === 'string'
          ? purchaseWithLegacyFields.paymentMethodId
          : purchaseWithLegacyFields.paymentMethodId._id;

      setPayments([
        {
          paymentMethodId: legacyMethodId || '',
          amount: Number(initialPurchase.amountPaid || 0),
          reference: purchaseWithLegacyFields.paymentReference || '',
        },
      ]);
    } else {
      setPayments([]);
    }

    setNotes(initialPurchase.notes || '');

    const initialItems: FormItem[] = initialPurchase.items.map(item => ({
      key: makeKey(),
      productId: item.product._id,
      unit: item.unit,
      originalUnit: item.unit,
      originalPurchasePrice: Number(item.purchasePrice || 0),
      quantity: Number(item.quantity || 0),
      purchasePrice: Number(item.purchasePrice || 0),
      priceType: item.priceType || 'NORMAL',
      permanentPriceUpdates: item.permanentPriceUpdates || [],
      product: {
        _id: item.product._id,
        name: item.product.name,
        sku: item.product.sku,
        barcode: item.product.barcode,
        baseUnitName: item.product.baseUnitName,
        buyingPrice: Number(item.product.buyingPrice || 0),
        packagingOptions: item.product.packagingOptions || [],
      },
    }));

    setItems(initialItems);
  }, [initialPurchase]);

  /* =====================================
     SELECTED SUPPLIER
  ===================================== */

  const selectedSupplier = useMemo(
    () => suppliers.find(supplier => supplier._id === supplierId),
    [suppliers, supplierId]
  );

  /* =====================================
     ADD PRODUCT
  ===================================== */

  function addProduct(product: ProductOption) {
    setError('');

    const alreadyAdded = items.some(item => item.productId === product._id);

    if (alreadyAdded) {
      setError(`${product.name} is already in this purchase.`);
      setProductOpen(false);
      return;
    }

    setItems(prev => [
      {
        key: makeKey(),
        productId: product._id,
        unit: '',
        quantity: 1,
        purchasePrice: 0,
        priceType: 'NORMAL',
        permanentPriceUpdates: [],
        product,
      },
      ...prev,
    ]);

    setProductSearch('');
    setProductOpen(false);
  }

  /* =====================================
     REMOVE PRODUCT
  ===================================== */

  function removeItem(key: string) {
    setItems(prev => prev.filter(item => item.key !== key));
  }

  /* =====================================
     UPDATE ITEM
  ===================================== */

  function updateItem(key: string, changes: Partial<FormItem>) {
    setItems(prev =>
      prev.map(item =>
        item.key === key
          ? {
              ...item,
              ...changes,
            }
          : item
      )
    );
  }

  /* =====================================
   UPDATE PURCHASE PRICE
===================================== */

  function updatePurchasePrice(key: string, value: number) {
    setItems(prev =>
      prev.map(item => {
        if (item.key !== key) {
          return item;
        }

        /*
         * When a permanent-price table is active,
         * the receiving UOM should initially follow
         * the actual purchase price.
         *
         * This fixes the situation where the user
         * changes 70 -> 75 after opening the
         * permanent-price table and the permanent
         * price remains stuck at 70.
         */
        if (item.priceType === 'PERMANENT' && Array.isArray(item.permanentPriceUpdates)) {
          const updatedPermanentPrices = item.permanentPriceUpdates.map(update => {
            const sameUnit =
              String(update.unit).trim().toLowerCase() ===
              String(item.unit || '')
                .trim()
                .toLowerCase();

            return sameUnit
              ? {
                  ...update,
                  buyingPrice: value,
                }
              : update;
          });

          return {
            ...item,
            purchasePrice: value,
            permanentPriceUpdates: updatedPermanentPrices,
          };
        }

        return {
          ...item,
          purchasePrice: value,
        };
      })
    );
  }

  /* =====================================
     CHANGE UNIT
  ===================================== */

  function changeUnit(key: string, unit: string) {
    setItems(prev =>
      prev.map(item => {
        if (item.key !== key) return item;

        /*
         * EDIT MODE
         *
         * Returning to the original UOM restores the original
         * purchase price.
         */
        if (
          mode === 'edit' &&
          unit.toLowerCase() === String(item.originalUnit || '').toLowerCase()
        ) {
          return {
            ...item,
            unit,
            purchasePrice: Number(item.originalPurchasePrice || 0),
            priceType: 'NORMAL',
            permanentPriceUpdates: [],
          };
        }

        /*
         * Different UOM uses current product/package
         * buying price.
         */
        const currentPrice = getCurrentBuyingPrice(item.product, unit);

        return {
          ...item,
          unit,
          purchasePrice: currentPrice,
          priceType: 'NORMAL',
          permanentPriceUpdates: [],
        };
      })
    );
  }

  /* =====================================
     PRICE TYPE
  ===================================== */

  function setPriceType(key: string, priceType: PurchasePriceType) {
    setItems(prev =>
      prev.map(item =>
        item.key === key
          ? {
              ...item,
              priceType,
              permanentPriceUpdates:
                priceType === 'PERMANENT' ? item.permanentPriceUpdates || [] : [],
            }
          : item
      )
    );
  }

  /* =====================================
     PERMANENT UOM PRICE TABLE
  ===================================== */

  function enablePermanentPriceTable(key: string) {
    setItems(prev =>
      prev.map(item => {
        if (!item.product || item.key !== key) {
          return item;
        }

        const updates: PermanentPriceUpdate[] = [];
        const seen = new Set<string>();

        const addUnit = (unit: string, buyingPrice: number) => {
          const id = unit.trim().toLowerCase();

          if (seen.has(id)) return;

          seen.add(id);

          updates.push({
            unit,
            buyingPrice,
          });
        };

        // Packaging UOMs
        for (const pkg of item.product.packagingOptions || []) {
          addUnit(
            pkg.name,
            pkg.name.toLowerCase() === item.unit.toLowerCase()
              ? item.purchasePrice
              : getCurrentBuyingPrice(item.product, pkg.name)
          );
        }

        // Base UOM
        if (item.product.baseUnitName) {
          addUnit(
            item.product.baseUnitName,
            getCurrentBuyingPrice(item.product, item.product.baseUnitName)
          );
        }

        return {
          ...item,
          permanentPriceUpdates: updates,
        };
      })
    );
  }

  function updatePermanentPrice(itemKey: string, unit: string, buyingPrice: number) {
    setItems(prev =>
      prev.map(item => {
        if (item.key !== itemKey) return item;

        return {
          ...item,
          permanentPriceUpdates: (item.permanentPriceUpdates || []).map(update =>
            update.unit === unit
              ? {
                  ...update,
                  buyingPrice,
                }
              : update
          ),
        };
      })
    );
  }

  /* =====================================
     PAYMENTS
  ===================================== */

  function addPayment() {
    setPayments(prev => [
      ...prev,
      {
        paymentMethodId: '',
        amount: 0,
        reference: '',
      },
    ]);
  }

  function removePayment(index: number) {
    setPayments(prev => prev.filter((_, i) => i !== index));
  }

  function updatePayment(index: number, changes: Partial<PaymentLine>) {
    setPayments(prev =>
      prev.map((payment, i) =>
        i === index
          ? {
              ...payment,
              ...changes,
            }
          : payment
      )
    );
  }

  /* =====================================
     TOTALS
  ===================================== */

  const subtotal = useMemo(
    () =>
      items.reduce(
        (sum, item) => sum + Number(item.quantity || 0) * Number(item.purchasePrice || 0),
        0
      ),
    [items]
  );

  const totalPayments = useMemo(
    () => payments.reduce((sum, payment) => sum + Number(payment.amount || 0), 0),
    [payments]
  );

  const amountPaid = totalPayments;

  const balance = Math.max(0, subtotal - totalPayments);

  /* =====================================
     FORM VALIDATION
  ===================================== */

  const canSubmit =
    !submitting &&
    Boolean(supplierId) &&
    items.length > 0 &&
    items.every(
      item =>
        Boolean(item.unit) &&
        Number.isFinite(Number(item.quantity)) &&
        Number(item.quantity) > 0 &&
        Number.isFinite(Number(item.purchasePrice)) &&
        Number(item.purchasePrice) >= 0
    ) &&
    subtotal > 0 &&
    totalPayments <= subtotal &&
    payments.every(
      payment =>
        Boolean(payment.paymentMethodId) &&
        Number.isFinite(Number(payment.amount)) &&
        Number(payment.amount) > 0
    );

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

    if (items.length === 0) {
      setError('Please add at least one product.');
      return;
    }

    if (totalPayments > subtotal) {
      setError('Total payments cannot exceed the purchase total.');
      return;
    }

    for (const payment of payments) {
      if (!payment.paymentMethodId) {
        setError('Please select a payment method for every payment.');
        return;
      }

      if (!Number.isFinite(Number(payment.amount)) || Number(payment.amount) <= 0) {
        setError('Every payment must have a valid amount.');
        return;
      }
    }

    for (const item of items) {
      if (!item.unit) {
        setError(
          `Please select a receiving unit for ${item.product?.name || 'the product'}.`
        );
        return;
      }

      if (!Number.isFinite(Number(item.quantity)) || Number(item.quantity) <= 0) {
        setError(`Enter a valid quantity for ${item.product?.name || 'the product'}.`);
        return;
      }

      if (
        !Number.isFinite(Number(item.purchasePrice)) ||
        Number(item.purchasePrice) < 0
      ) {
        setError(
          `Enter a valid purchase price for ${item.product?.name || 'the product'}.`
        );
        return;
      }

      /* ===============================
     PERMANENT PRICE VALIDATION
  =============================== */

      if (item.priceType === 'PERMANENT') {
        for (const update of item.permanentPriceUpdates || []) {
          if (
            !Number.isFinite(Number(update.buyingPrice)) ||
            Number(update.buyingPrice) < 0
          ) {
            setError(
              `Enter a valid permanent buying price for ${update.unit} of ${
                item.product?.name || 'the product'
              }.`
            );
            return;
          }
        }
      }
    }
    const formItems: PurchaseItemFormData[] = items.map(item => ({
      productId: item.productId,
      unit: item.unit,
      quantity: Number(item.quantity),
      purchasePrice: Number(item.purchasePrice),
      priceType: item.priceType,
      permanentPriceUpdates:
        item.priceType === 'PERMANENT' ? item.permanentPriceUpdates || [] : [],
    }));

    try {
      await onSubmit({
        supplierId,
        supplierInvoiceNumber: supplierInvoiceNumber.trim(),
        purchaseDate: purchaseDate || undefined,
        items: formItems,

        amountPaid: totalPayments,

        payments: payments.map(payment => ({
          paymentMethodId: payment.paymentMethodId,
          amount: Number(payment.amount),
          reference: payment.reference.trim(),
        })),

        notes: notes.trim(),
      });
    } catch (err: any) {
      console.error(err);

      setError(
        err?.response?.data?.message || err?.message || 'Failed to save purchase.'
      );
    }
  }

  /* =====================================
     CREATE SUPPLIER
  ===================================== */

  async function handleCreateSupplier() {
    const name = window.prompt('Enter supplier name');

    if (!name?.trim()) return;

    try {
      const supplier = await createSupplier({
        name: name.trim(),
        contactPerson: '',
        phone: '',
        email: '',
        address: '',
        notes: '',
        active: true,
      });

      await loadSuppliers(name.trim());

      setSupplierId(supplier._id);
      setSupplierSearch('');
      setSupplierOpen(false);
    } catch (err: any) {
      console.error(err);

      setError(err?.response?.data?.message || 'Failed to create supplier.');
    }
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-6">
      {/* =====================================
          HEADER
      ===================================== */}

      <div>
        <h1 className="text-3xl font-bold">
          {mode === 'edit' ? 'Edit Purchase' : 'Receive Purchase'}
        </h1>

        <p className="mt-1 text-gray-500">
          {mode === 'edit'
            ? 'Correct the purchase while preserving inventory and cost history.'
            : 'Receive products into inventory and record their purchase costs.'}
        </p>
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
          PURCHASE INFORMATION
      ===================================== */}

      <div className="rounded-xl border bg-white p-6 shadow-sm">
        <h2 className="mb-5 text-xl font-semibold">Purchase Information</h2>

        <div className="grid gap-5 md:grid-cols-2">
          {/* Supplier */}

          <div className="relative">
            <label className="mb-2 block text-sm font-medium">
              Supplier <span className="text-red-500">*</span>
            </label>

            <input
              type="text"
              value={
                supplierOpen ? supplierSearch : selectedSupplier?.name || supplierSearch
              }
              onChange={event => {
                const value = event.target.value;

                setSupplierSearch(value);
                setSupplierOpen(true);

                loadSuppliers(value);
              }}
              onFocus={() => setSupplierOpen(true)}
              placeholder="Search supplier..."
              className="w-full rounded-lg border px-4 py-3 outline-none focus:border-blue-500"
            />

            {supplierOpen && (
              <div className="absolute z-30 mt-1 max-h-64 w-full overflow-auto rounded-lg border bg-white shadow-lg">
                {supplierLoading ? (
                  <div className="px-4 py-3 text-sm text-gray-500">
                    Loading suppliers...
                  </div>
                ) : suppliers.length === 0 ? (
                  <div className="px-4 py-3 text-sm text-gray-500">
                    No suppliers found.
                  </div>
                ) : (
                  suppliers.map(supplier => (
                    <button
                      type="button"
                      key={supplier._id}
                      onClick={() => {
                        setSupplierId(supplier._id);
                        setSupplierSearch('');
                        setSupplierOpen(false);
                      }}
                      className="block w-full px-4 py-3 text-left hover:bg-gray-50"
                    >
                      <div className="font-medium">{supplier.name}</div>

                      {supplier.supplierCode && (
                        <div className="text-xs text-gray-500">
                          {supplier.supplierCode}
                        </div>
                      )}
                    </button>
                  ))
                )}

                <button
                  type="button"
                  onClick={handleCreateSupplier}
                  className="sticky bottom-0 block w-full border-t bg-blue-50 px-4 py-3 text-left font-medium text-blue-700 hover:bg-blue-100"
                >
                  + Create Supplier
                </button>
              </div>
            )}

            {selectedSupplier && !supplierOpen && (
              <button
                type="button"
                onClick={() => {
                  setSupplierSearch('');
                  setSupplierOpen(true);
                }}
                className="mt-1 text-xs text-blue-600 hover:underline"
              >
                Change supplier
              </button>
            )}
          </div>

          {/* Purchase number */}

          <div>
            <label className="mb-2 block text-sm font-medium">Purchase Number</label>

            <input
              type="text"
              value={initialPurchase?.purchaseNumber || 'Automatically generated'}
              disabled
              className="w-full rounded-lg border bg-gray-50 px-4 py-3 text-gray-500"
            />

            <p className="mt-1 text-xs text-gray-500">
              Generated automatically by Eithermall.
            </p>
          </div>

          {/* Supplier invoice */}

          <div>
            <label className="mb-2 block text-sm font-medium">
              Supplier Invoice Number
            </label>

            <input
              type="text"
              value={supplierInvoiceNumber}
              onChange={event => setSupplierInvoiceNumber(event.target.value)}
              placeholder="Optional — supplier invoice number"
              className="w-full rounded-lg border px-4 py-3 outline-none focus:border-blue-500"
            />

            <p className="mt-1 text-xs text-gray-500">
              Leave blank if the supplier did not provide an invoice.
            </p>
          </div>

          {/* Purchase date */}

          <div>
            <label className="mb-2 block text-sm font-medium">Purchase Date</label>

            <input
              type="date"
              value={purchaseDate}
              onChange={event => setPurchaseDate(event.target.value)}
              className="w-full rounded-lg border px-4 py-3 outline-none focus:border-blue-500"
            />
          </div>
        </div>
      </div>

      {/* =====================================
          PRODUCTS
      ===================================== */}

      <div className="rounded-xl border bg-white p-6 shadow-sm">
        <div className="mb-5 flex items-center justify-between">
          <div>
            <h2 className="text-xl font-semibold">Products Received</h2>

            <p className="mt-1 text-sm text-gray-500">
              Select the products, receiving UOM and actual purchase price.
            </p>
          </div>
        </div>

        {/* Product search */}

        <div className="relative mb-6">
          <label className="mb-2 block text-sm font-medium">Add Product</label>

          <input
            type="text"
            value={productSearch}
            onChange={event => {
              const value = event.target.value;

              setProductSearch(value);
              setProductOpen(true);
              loadProducts(value);
            }}
            onFocus={() => setProductOpen(true)}
            placeholder="Search product by name, SKU or barcode..."
            className="w-full rounded-lg border px-4 py-3 outline-none focus:border-blue-500"
          />

          {productOpen && (
            <div className="absolute z-20 mt-1 max-h-72 w-full overflow-auto rounded-lg border bg-white shadow-lg">
              {productLoading ? (
                <div className="px-4 py-3 text-sm text-gray-500">
                  Searching products...
                </div>
              ) : productResults.length === 0 ? (
                <div className="px-4 py-3 text-sm text-gray-500">No products found.</div>
              ) : (
                productResults.map(product => (
                  <button
                    type="button"
                    key={product._id}
                    onClick={() => addProduct(product)}
                    className="block w-full border-b px-4 py-3 text-left last:border-b-0 hover:bg-gray-50"
                  >
                    <div className="font-medium">{product.name}</div>

                    <div className="mt-1 text-xs text-gray-500">
                      {product.sku
                        ? `SKU: ${product.sku}`
                        : product.barcode
                          ? `Barcode: ${product.barcode}`
                          : 'No SKU / barcode'}
                    </div>
                  </button>
                ))
              )}

              <button
                type="button"
                onClick={() => router.push('/backoffice/products/new')}
                className="sticky bottom-0 block w-full border-t bg-blue-50 px-4 py-3 text-left font-medium text-blue-700 hover:bg-blue-100"
              >
                + Create Product
              </button>
            </div>
          )}
        </div>

        {/* =====================================
            ITEMS
        ===================================== */}

        {items.length === 0 ? (
          <div className="rounded-lg border border-dashed px-6 py-10 text-center text-gray-500">
            No products added yet.
          </div>
        ) : (
          <div className="space-y-6">
            {items.map((item, index) => {
              const product = item.product;

              const currentPrice = getCurrentBuyingPrice(product, item.unit);

              const piecesPerUnit = getPiecesPerUnit(product, item.unit);

              const quantityInBaseUnits = Number(item.quantity || 0) * piecesPerUnit;

              const priceChanged =
                Boolean(item.unit) &&
                Math.abs(Number(item.purchasePrice || 0) - currentPrice) > 0.000001;

              const lineTotal =
                Number(item.quantity || 0) * Number(item.purchasePrice || 0);

              const units = product?.packagingOptions || [];

              const permanentTableEnabled =
                item.priceType === 'PERMANENT' &&
                Array.isArray(item.permanentPriceUpdates) &&
                item.permanentPriceUpdates.length > 0;

              return (
                <div key={item.key} className="rounded-xl border bg-gray-50 p-5">
                  {/* Item header */}

                  <div className="mb-5 flex items-start justify-between">
                    <div>
                      <div className="text-lg font-semibold">
                        {index + 1}. {product?.name || 'Product'}
                      </div>

                      <div className="mt-1 text-xs text-gray-500">
                        {product?.sku
                          ? `SKU: ${product.sku}`
                          : product?.barcode
                            ? `Barcode: ${product.barcode}`
                            : ''}
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={() => removeItem(item.key)}
                      className="rounded-lg px-3 py-2 text-sm text-red-600 hover:bg-red-50"
                    >
                      Remove
                    </button>
                  </div>

                  <div className="grid gap-5 md:grid-cols-4">
                    {/* UOM */}

                    <div>
                      <label className="mb-2 block text-sm font-medium">
                        Receiving UOM
                      </label>

                      <select
                        value={item.unit}
                        onChange={event => changeUnit(item.key, event.target.value)}
                        className="w-full rounded-lg border bg-white px-4 py-3 outline-none focus:border-blue-500"
                      >
                        <option value="" disabled>
                          Select UOM
                        </option>

                        {units.map(pkg => (
                          <option key={pkg.name} value={pkg.name}>
                            {pkg.name}
                          </option>
                        ))}
                      </select>
                    </div>

                    {/* Quantity */}

                    <div>
                      <label className="mb-2 block text-sm font-medium">Quantity</label>

                      <input
                        type="number"
                        min="0.01"
                        step="any"
                        value={Number.isNaN(item.quantity) ? '' : item.quantity}
                        onChange={event =>
                          updateItem(item.key, {
                            quantity:
                              event.target.value === ''
                                ? NaN
                                : Number(event.target.value),
                          })
                        }
                        className="w-full rounded-lg border bg-white px-4 py-3 outline-none focus:border-blue-500"
                      />
                    </div>

                    {/* Purchase price */}

                    <div>
                      <label className="mb-2 block text-sm font-medium">
                        Purchase Price / UOM
                      </label>

                      <input
                        type="number"
                        min="0"
                        step="0.01"
                        value={Number.isNaN(item.purchasePrice) ? '' : item.purchasePrice}
                        onChange={event =>
                          updatePurchasePrice(
                            item.key,
                            event.target.value === '' ? NaN : Number(event.target.value)
                          )
                        }
                        className="w-full rounded-lg border bg-white px-4 py-3 outline-none focus:border-blue-500"
                      />

                      <p className="mt-1 text-xs text-gray-500">
                        Current: KSh {formatMoney(currentPrice)}
                      </p>
                    </div>

                    {/* Line total */}

                    <div>
                      <label className="mb-2 block text-sm font-medium">Line Total</label>

                      <div className="rounded-lg border bg-gray-100 px-4 py-3 font-semibold">
                        KSh {formatMoney(lineTotal)}
                      </div>
                    </div>
                  </div>

                  {/* PACKAGING CONFIRMATION */}

                  <div className="mt-5 rounded-lg border bg-white p-4">
                    <div className="text-sm font-medium">
                      Receiving quantity confirmation
                    </div>

                    <div className="mt-2 text-sm text-gray-600">
                      {item.unit ? (
                        <>
                          {item.quantity} {item.unit} × {piecesPerUnit} pieces per{' '}
                          {item.unit} ={' '}
                          <span className="font-semibold text-gray-900">
                            {quantityInBaseUnits} pieces
                          </span>
                        </>
                      ) : (
                        <span className="text-gray-400">
                          Select a receiving UOM to calculate the inventory quantity.
                        </span>
                      )}
                    </div>

                    <p className="mt-1 text-xs text-gray-500">
                      Inventory is stored in the product's base unit.
                    </p>
                  </div>

                  {/* PRICE CHANGE */}

                  {priceChanged && (
                    <div className="mt-5 rounded-lg border border-yellow-200 bg-yellow-50 p-4">
                      <div className="font-medium text-gray-900">
                        Purchase price differs from the current price
                      </div>

                      <p className="mt-1 text-sm text-gray-600">
                        Current {item.unit} price:{' '}
                        <strong>KSh {formatMoney(currentPrice)}</strong>
                        {' · '}
                        Receiving at:{' '}
                        <strong>KSh {formatMoney(item.purchasePrice)}</strong>
                      </p>

                      <div className="mt-4 flex flex-wrap gap-5">
                        <label className="flex cursor-pointer items-center gap-2">
                          <input
                            type="radio"
                            name={`priceType-${item.key}`}
                            checked={item.priceType === 'TEMPORARY'}
                            onChange={() => setPriceType(item.key, 'TEMPORARY')}
                          />

                          <span className="text-sm">Temporary price</span>
                        </label>

                        <label className="flex cursor-pointer items-center gap-2">
                          <input
                            type="radio"
                            name={`priceType-${item.key}`}
                            checked={item.priceType === 'PERMANENT'}
                            onChange={() => {
                              setPriceType(item.key, 'PERMANENT');

                              enablePermanentPriceTable(item.key);
                            }}
                          />

                          <span className="text-sm">Make permanent price</span>
                        </label>
                      </div>

                      {item.priceType === 'TEMPORARY' && (
                        <p className="mt-3 text-xs text-gray-600">
                          This price applies only to the inventory received in this
                          purchase. The product's normal buying price will not be changed.
                        </p>
                      )}

                      {item.priceType === 'PERMANENT' && (
                        <div className="mt-4">
                          <label className="flex cursor-pointer items-center gap-2 text-sm font-medium">
                            <input
                              type="checkbox"
                              checked={permanentTableEnabled}
                              onChange={event => {
                                if (event.target.checked) {
                                  enablePermanentPriceTable(item.key);
                                } else {
                                  updateItem(item.key, {
                                    permanentPriceUpdates: [],
                                  });
                                }
                              }}
                            />
                            Update other UOM buying prices
                          </label>

                          {permanentTableEnabled && (
                            <div className="mt-4 overflow-hidden rounded-lg border">
                              <div className="bg-gray-100 px-4 py-3 text-sm font-semibold">
                                Permanent UOM Price Updates
                              </div>

                              <div className="divide-y">
                                {(item.permanentPriceUpdates || []).map(update => (
                                  <div
                                    key={update.unit}
                                    className="grid grid-cols-2 gap-4 px-4 py-3"
                                  >
                                    <div>
                                      <div className="font-medium">{update.unit}</div>

                                      <div className="text-xs text-gray-500">
                                        Existing buying price
                                      </div>
                                    </div>

                                    <input
                                      type="number"
                                      min="0"
                                      step="0.01"
                                      value={
                                        Number.isNaN(update.buyingPrice)
                                          ? ''
                                          : update.buyingPrice
                                      }
                                      onChange={event =>
                                        updatePermanentPrice(
                                          item.key,
                                          update.unit,
                                          event.target.value === ''
                                            ? NaN
                                            : Number(event.target.value)
                                        )
                                      }
                                      className="rounded-lg border px-3 py-2"
                                    />
                                  </div>
                                ))}
                              </div>
                            </div>
                          )}
                        </div>
                      )}
                    </div>
                  )}

                  {!priceChanged && (
                    <div className="mt-5 rounded-lg border border-gray-200 bg-white px-4 py-3 text-sm text-gray-600">
                      Price unchanged — normal buying price will be used.
                    </div>
                  )}

                  {/* Base cost */}

                  <div className="mt-4 text-right text-xs text-gray-500">
                    Cost per base piece:{' '}
                    <span className="font-medium text-gray-800">
                      KSh{' '}
                      {formatMoney(
                        piecesPerUnit > 0 ? Number(item.purchasePrice) / piecesPerUnit : 0
                      )}
                    </span>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* =====================================
          TOTALS / PAYMENT
      ===================================== */}

      <div className="grid gap-6 md:grid-cols-2">
        {/* Notes */}

        <div className="rounded-xl border bg-white p-6 shadow-sm">
          <h2 className="mb-4 text-xl font-semibold">Notes</h2>

          <textarea
            value={notes}
            onChange={event => setNotes(event.target.value)}
            rows={6}
            placeholder="Optional notes about this purchase..."
            className="w-full rounded-lg border px-4 py-3 outline-none focus:border-blue-500"
          />
        </div>

        {/* Payment */}

        <div className="rounded-xl border bg-white p-6 shadow-sm">
          <h2 className="mb-4 text-xl font-semibold">Purchase Summary</h2>

          <div className="space-y-4">
            {/* Subtotal */}

            <div className="flex justify-between text-sm">
              <span className="text-gray-500">Subtotal</span>

              <span className="font-medium">KSh {formatMoney(subtotal)}</span>
            </div>

            {/* Payments */}

            <div>
              <div className="mb-2 flex items-center justify-between">
                <label className="block text-sm font-medium">Payments</label>

                <button
                  type="button"
                  onClick={addPayment}
                  className="text-sm font-medium text-blue-600 hover:underline"
                >
                  + Add Payment
                </button>
              </div>

              {payments.length === 0 ? (
                <div className="rounded-lg border border-dashed bg-gray-50 px-4 py-4 text-sm text-gray-500">
                  No payment recorded. The full purchase balance will remain outstanding.
                </div>
              ) : (
                <div className="space-y-3">
                  {payments.map((payment, index) => (
                    <div key={index} className="rounded-lg border bg-gray-50 p-4">
                      <div className="grid gap-3 md:grid-cols-3">
                        {/* Payment method */}

                        <div>
                          <label className="mb-1 block text-xs font-medium text-gray-600">
                            Payment Method
                          </label>

                          <select
                            value={payment.paymentMethodId}
                            onChange={event =>
                              updatePayment(index, {
                                paymentMethodId: event.target.value,
                              })
                            }
                            className="w-full rounded-lg border bg-white px-3 py-2 outline-none focus:border-blue-500"
                          >
                            <option value="">Select method...</option>

                            {paymentMethods.map(method => (
                              <option key={method._id} value={method._id}>
                                {method.name}
                              </option>
                            ))}
                          </select>
                        </div>

                        {/* Amount */}

                        <div>
                          <label className="mb-1 block text-xs font-medium text-gray-600">
                            Amount
                          </label>

                          <input
                            type="number"
                            min="0.01"
                            step="0.01"
                            value={payment.amount === 0 ? '' : payment.amount}
                            onChange={event =>
                              updatePayment(index, {
                                amount:
                                  event.target.value === ''
                                    ? 0
                                    : Number(event.target.value),
                              })
                            }
                            placeholder="0.00"
                            className="w-full rounded-lg border bg-white px-3 py-2 outline-none focus:border-blue-500"
                          />
                        </div>

                        {/* Reference */}

                        <div>
                          <label className="mb-1 block text-xs font-medium text-gray-600">
                            Reference
                          </label>

                          <div className="flex gap-2">
                            <input
                              type="text"
                              value={payment.reference}
                              onChange={event =>
                                updatePayment(index, {
                                  reference: event.target.value,
                                })
                              }
                              placeholder="Optional"
                              className="w-full rounded-lg border bg-white px-3 py-2 outline-none focus:border-blue-500"
                            />

                            <button
                              type="button"
                              onClick={() => removePayment(index)}
                              className="rounded-lg border px-3 py-2 text-red-600 hover:bg-red-50"
                              title="Remove payment"
                            >
                              ×
                            </button>
                          </div>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Amount paid */}

            <div className="flex justify-between border-t pt-4">
              <span className="font-medium">Amount Paid</span>

              <span className="font-semibold">KSh {formatMoney(amountPaid)}</span>
            </div>

            {/* Balance */}

            <div className="flex justify-between">
              <span className="font-medium">Purchase Balance</span>

              <span className="text-lg font-bold">KSh {formatMoney(balance)}</span>
            </div>

            {/* Payment warning */}

            {totalPayments > subtotal && (
              <div className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">
                Total payments cannot exceed the purchase total.
              </div>
            )}
          </div>
        </div>
      </div>

      {/* =====================================
          ACTIONS
      ===================================== */}

      <div className="flex items-center justify-end gap-3 pb-6">
        <button
          type="button"
          onClick={() => router.push('/backoffice/purchases')}
          disabled={submitting}
          className="rounded-lg border px-6 py-3 font-medium hover:bg-gray-50 disabled:opacity-50"
        >
          Cancel
        </button>

        <button
          type="submit"
          disabled={!canSubmit}
          className={`rounded-lg px-7 py-3 font-medium text-white transition ${
            canSubmit ? 'bg-blue-600 hover:bg-blue-700' : 'cursor-not-allowed bg-gray-400'
          }`}
        >
          {submitting
            ? mode === 'edit'
              ? 'Saving Changes...'
              : 'Receiving Purchase...'
            : mode === 'edit'
              ? 'Save Purchase Changes'
              : 'Receive Purchase'}
        </button>
      </div>
    </form>
  );
}
