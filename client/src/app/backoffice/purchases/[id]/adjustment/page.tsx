'use client';

import { useEffect, useMemo, useState } from 'react';
import { useParams, useRouter } from 'next/navigation';
import axios from 'axios';

import { API_BASE_URL } from '@/lib/api';
import { useAuth } from '@/context/AuthContext';
import { getPurchase } from '@/services/purchaseService';
import { createPurchaseAdjustment } from '@/services/purchaseAdjustmentService';
import { Purchase } from '@/types/purchase';

type ProductOption = {
  _id: string;
  name: string;
  sku?: string;
  barcode?: string;
  baseUnitName?: string;
  buyingPrice?: number;
  packagingOptions?: {
    name: string;
    piecesPerUnit: number;
    buyingPrice?: number;
    sellingPrice?: number;
  }[];
};

type AdjustmentLine = {
  purchaseItemId: string;
  quantity: number;
  replacementProductId: string;
  replacementUnit: string;
  replacementQuantity: number | string;
  replacementPrice: number;
};

type ReplacementUnitOption = {
  name: string;
  piecesPerUnit: number;
  buyingPrice: number;
};

function formatMoney(value: number) {
  return Number(value || 0).toLocaleString('en-KE', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
}

function formatDate(value: string) {
  return new Date(value).toLocaleDateString('en-GB', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
}

function getProductName(value: Purchase['items'][number]['product']) {
  return typeof value === 'string' ? 'Product' : value.name;
}

/*
 * Return only the UOMs configured for the selected product.
 *
 * Base UOM + packaging UOMs are combined and
 * deduplicated case-insensitively.
 */
function getProductOptions(product: ProductOption | undefined): ReplacementUnitOption[] {
  if (!product) return [];

  const options: ReplacementUnitOption[] = [];

  const baseUnit = String(product.baseUnitName || '').trim();

  if (baseUnit) {
    options.push({
      name: baseUnit,
      piecesPerUnit: 1,
      buyingPrice: Number(product.buyingPrice || 0),
    });
  }

  for (const packaging of product.packagingOptions || []) {
    const name = String(packaging.name || '').trim();

    if (!name) continue;

    options.push({
      name,
      piecesPerUnit: Number(packaging.piecesPerUnit || 1),
      buyingPrice: Number(packaging.buyingPrice || 0),
    });
  }

  const seen = new Set<string>();

  return options.filter(option => {
    const key = option.name.toLowerCase();

    if (seen.has(key)) {
      return false;
    }

    seen.add(key);
    return true;
  });
}

export default function PurchaseAdjustmentPage() {
  const params = useParams();
  const router = useRouter();

  const { user } = useAuth();

  const purchaseId = String(params.id);

  const [purchase, setPurchase] = useState<Purchase | null>(null);
  const [products, setProducts] = useState<ProductOption[]>([]);

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  const [reason, setReason] = useState('');
  const [notes, setNotes] = useState('');

  const [lines, setLines] = useState<AdjustmentLine[]>([]);

  /*
   * Search text for each replacement-product field.
   */
  const [replacementSearch, setReplacementSearch] = useState<Record<string, string>>({});

  /*
   * Controls whether each replacement-product result
   * dropdown is visible.
   */
  const [replacementSearchOpen, setReplacementSearchOpen] = useState<
    Record<string, boolean>
  >({});

  /*
   * Authorization is based on the authenticated user.
   * Admins automatically pass.
   */
  const isAdmin = user?.role === 'admin' || user?.isAdmin === true;

  const canReturn = isAdmin || user?.permissions?.includes('purchases.return') === true;

  const canExchange =
    isAdmin || user?.permissions?.includes('purchases.exchange') === true;

  const canAdjust = canReturn || canExchange;

  /*
   * =====================================
   * LOAD PURCHASE
   * =====================================
   */

  useEffect(() => {
    if (!purchaseId || !user || !canAdjust) {
      setLoading(false);
      return;
    }

    async function loadPurchase() {
      try {
        setLoading(true);
        setError('');

        const data = await getPurchase(purchaseId);

        setPurchase(data);

        const initialLines: AdjustmentLine[] = data.items.map(item => ({
          purchaseItemId: item._id || '',
          quantity: 0,
          replacementProductId: '',
          replacementUnit: '',
          replacementQuantity: '',
          replacementPrice: 0,
        }));

        setLines(initialLines);

        const initialSearch: Record<string, string> = {};

        for (const item of data.items) {
          if (item._id) {
            initialSearch[item._id] = '';
          }
        }

        setReplacementSearch(initialSearch);
        setReplacementSearchOpen({});
      } catch (err: any) {
        console.error(err);

        setError(err?.response?.data?.message || 'Failed to load purchase.');
      } finally {
        setLoading(false);
      }
    }

    loadPurchase();
  }, [purchaseId, user, canAdjust]);

  /*
   * =====================================
   * LOAD PRODUCTS FOR EXCHANGE
   * =====================================
   */

  useEffect(() => {
    if (!purchase || !canExchange) {
      setProducts([]);
      return;
    }

    async function loadProducts() {
      try {
        const token = localStorage.getItem('token');

        const res = await axios.get(`${API_BASE_URL}/products`, {
          headers: {
            Authorization: `Bearer ${token}`,
          },
          params: {
            page: 1,
            limit: 1000,
          },
        });

        const list = Array.isArray(res.data) ? res.data : res.data.products || [];

        setProducts(list);
      } catch (err) {
        console.error(err);
        setProducts([]);
      }
    }

    loadProducts();
  }, [purchase, canExchange]);

  /*
   * =====================================
   * MODE
   * =====================================
   */

  const isFullyPaid = Number(purchase?.balance || 0) <= 0.01;

  const adjustmentType: 'RETURN' | 'EXCHANGE' = isFullyPaid ? 'EXCHANGE' : 'RETURN';

  /*
   * Outstanding purchases require RETURN permission.
   * Fully paid purchases require EXCHANGE permission.
   */
  const modeAuthorized = adjustmentType === 'RETURN' ? canReturn : canExchange;

  /*
   * =====================================
   * SELECTED LINES
   * =====================================
   */

  const selectedLines = useMemo(
    () => lines.filter(line => Number(line.quantity || 0) > 0),
    [lines]
  );

  /*
   * =====================================
   * RETURN AMOUNT
   * =====================================
   */

  const returnAmount = useMemo(() => {
    if (!purchase) return 0;

    return selectedLines.reduce((sum, line) => {
      const purchaseItem = purchase.items.find(item => item._id === line.purchaseItemId);

      if (!purchaseItem) return sum;

      return sum + Number(line.quantity || 0) * Number(purchaseItem.purchasePrice || 0);
    }, 0);
  }, [purchase, selectedLines]);

  /*
   * =====================================
   * REPLACEMENT AMOUNT
   * =====================================
   */

  const replacementAmount = useMemo(() => {
    if (adjustmentType !== 'EXCHANGE') {
      return 0;
    }

    return selectedLines.reduce(
      (sum, line) =>
        sum + Number(line.replacementQuantity || 0) * Number(line.replacementPrice || 0),
      0
    );
  }, [adjustmentType, selectedLines]);

  /*
   * =====================================
   * BALANCE AFTER RETURN
   * =====================================
   */

  const remainingBalanceAfterReturn = useMemo(() => {
    if (!purchase) return 0;

    return Math.max(Number(purchase.balance || 0) - returnAmount, 0);
  }, [purchase, returnAmount]);

  /*
   * =====================================
   * EXCHANGE VALIDATION
   * =====================================
   */

  const exchangeValid =
    adjustmentType === 'EXCHANGE' &&
    canExchange &&
    Math.abs(replacementAmount - returnAmount) <= 0.01 &&
    selectedLines.length > 0 &&
    selectedLines.every(line => {
      const replacementQuantity = Number(line.replacementQuantity);

      return (
        Boolean(line.replacementProductId) &&
        Boolean(line.replacementUnit) &&
        Number.isFinite(replacementQuantity) &&
        replacementQuantity > 0 &&
        Number.isFinite(Number(line.replacementPrice)) &&
        Number(line.replacementPrice) >= 0
      );
    });

  /*
   * =====================================
   * RETURN VALIDATION
   * =====================================
   */

  const returnValid =
    adjustmentType === 'RETURN' &&
    canReturn &&
    selectedLines.length > 0 &&
    returnAmount > 0 &&
    returnAmount <= Number(purchase?.balance || 0) + 0.01;

  const canSubmit =
    !saving &&
    modeAuthorized &&
    (adjustmentType === 'RETURN' ? returnValid : exchangeValid);

  /*
   * =====================================
   * UPDATE LINE
   * =====================================
   */

  function updateLine(purchaseItemId: string, changes: Partial<AdjustmentLine>) {
    setLines(prev =>
      prev.map(line =>
        line.purchaseItemId === purchaseItemId
          ? {
              ...line,
              ...changes,
            }
          : line
      )
    );
  }

  /*
   * =====================================
   * SEARCH PRODUCTS
   * =====================================
   */

  function getFilteredProducts(purchaseItemId: string) {
    const search = String(replacementSearch[purchaseItemId] || '')
      .trim()
      .toLowerCase();

    if (!search) {
      return products.slice(0, 20);
    }

    return products
      .filter(product => {
        const name = String(product.name || '').toLowerCase();

        const sku = String(product.sku || '').toLowerCase();

        const barcode = String(product.barcode || '').toLowerCase();

        return name.includes(search) || sku.includes(search) || barcode.includes(search);
      })
      .slice(0, 20);
  }

  /*
   * =====================================
   * SELECT REPLACEMENT PRODUCT
   * =====================================
   */

  function selectReplacementProduct(purchaseItemId: string, product: ProductOption) {
    updateLine(purchaseItemId, {
      replacementProductId: product._id,
      replacementUnit: '',
      replacementQuantity: '',
      replacementPrice: 0,
    });

    setReplacementSearch(prev => ({
      ...prev,
      [purchaseItemId]: product.name,
    }));

    setReplacementSearchOpen(prev => ({
      ...prev,
      [purchaseItemId]: false,
    }));
  }

  /*
   * =====================================
   * CLEAR REPLACEMENT PRODUCT
   * =====================================
   */

  function clearReplacementProduct(purchaseItemId: string) {
    updateLine(purchaseItemId, {
      replacementProductId: '',
      replacementUnit: '',
      replacementQuantity: '',
      replacementPrice: 0,
    });

    setReplacementSearch(prev => ({
      ...prev,
      [purchaseItemId]: '',
    }));

    setReplacementSearchOpen(prev => ({
      ...prev,
      [purchaseItemId]: false,
    }));
  }

  /*
   * =====================================
   * SUBMIT
   * =====================================
   */

  async function handleSubmit(event: React.FormEvent) {
    event.preventDefault();

    setError('');

    if (!purchase) return;

    if (!modeAuthorized) {
      setError(
        adjustmentType === 'RETURN'
          ? 'You are not authorized to process purchase returns.'
          : 'You are not authorized to process purchase exchanges.'
      );

      return;
    }

    if (selectedLines.length === 0) {
      setError('Select at least one item and enter a quantity.');

      return;
    }

    if (adjustmentType === 'RETURN') {
      if (returnAmount > Number(purchase.balance || 0) + 0.01) {
        setError('The return value cannot exceed the outstanding purchase balance.');

        return;
      }
    }

    if (adjustmentType === 'EXCHANGE') {
      if (Math.abs(replacementAmount - returnAmount) > 0.01) {
        setError(
          `Exchange value must remain the same. Returned: KSh ${formatMoney(
            returnAmount
          )}, replacement: KSh ${formatMoney(replacementAmount)}.`
        );

        return;
      }

      const invalidExchangeLine = selectedLines.find(line => {
        const quantity = Number(line.replacementQuantity);

        return (
          !line.replacementProductId ||
          !line.replacementUnit ||
          !Number.isFinite(quantity) ||
          quantity <= 0 ||
          !Number.isFinite(Number(line.replacementPrice)) ||
          Number(line.replacementPrice) < 0
        );
      });

      if (invalidExchangeLine) {
        setError(
          'Every exchanged item must have a replacement product, UOM, quantity, and valid price.'
        );

        return;
      }
    }

    try {
      setSaving(true);

      await createPurchaseAdjustment({
        purchaseId: purchase._id,

        type: adjustmentType,

        items: selectedLines.map(line => ({
          purchaseItemId: line.purchaseItemId,

          quantity: Number(line.quantity),

          ...(adjustmentType === 'EXCHANGE'
            ? {
                replacementProductId: line.replacementProductId,

                replacementUnit: line.replacementUnit,

                replacementQuantity: Number(line.replacementQuantity),

                replacementPrice: Number(line.replacementPrice),
              }
            : {}),
        })),

        returnAmount,

        replacementAmount: adjustmentType === 'EXCHANGE' ? replacementAmount : 0,

        reason: reason.trim(),
        notes: notes.trim(),
      });

      alert(
        adjustmentType === 'RETURN'
          ? 'Purchase return processed successfully.'
          : 'Purchase exchange processed successfully.'
      );

      router.push(`/backoffice/purchases/${purchase._id}`);
    } catch (err: any) {
      console.error(err);

      setError(
        err?.response?.data?.message ||
          err?.message ||
          'Failed to process purchase adjustment.'
      );
    } finally {
      setSaving(false);
    }
  }

  /*
   * =====================================
   * UNAUTHORIZED
   * =====================================
   */

  if (!modeAuthorized && !loading) {
    return (
      <div className="rounded-xl border bg-white p-8">
        <h1 className="text-2xl font-bold">Purchase adjustment</h1>

        <p className="mt-2 text-gray-600">
          {adjustmentType === 'RETURN'
            ? 'You are not authorized to process purchase returns.'
            : 'You are not authorized to process purchase exchanges.'}
        </p>
      </div>
    );
  }

  /*
   * =====================================
   * LOADING
   * =====================================
   */

  if (loading) {
    return (
      <div className="rounded-xl border bg-white p-8 text-center text-gray-500">
        Loading purchase...
      </div>
    );
  }

  /*
   * =====================================
   * PURCHASE NOT FOUND
   * =====================================
   */

  if (!purchase) {
    return (
      <div className="space-y-4">
        <button
          type="button"
          onClick={() => router.push('/backoffice/daily-purchase')}
          className="rounded-lg border px-4 py-2"
        >
          ← Back
        </button>

        <div className="rounded-xl border border-red-200 bg-red-50 p-6 text-red-700">
          {error || 'Purchase not found.'}
        </div>
      </div>
    );
  }

  return (
    <form onSubmit={handleSubmit} className="w-full space-y-6">
      {/* =====================================
          HEADER
      ===================================== */}

      <div className="flex flex-col gap-4 md:flex-row md:items-start md:justify-between">
        <div>
          <button
            type="button"
            onClick={() => router.push(`/backoffice/purchases/${purchase._id}`)}
            className="mb-3 text-sm text-blue-600 hover:underline"
          >
            ← Back to Purchase
          </button>

          <h1 className="text-3xl font-bold">
            {adjustmentType === 'RETURN' ? 'Return Purchase' : 'Exchange Purchase'}
          </h1>

          <p className="mt-1 text-sm text-gray-500">
            {purchase.purchaseNumber} · {purchase.supplier?.name || 'Supplier'} ·{' '}
            {formatDate(purchase.purchaseDate)}
          </p>
        </div>

        <div
          className={`rounded-lg border px-4 py-3 text-sm font-medium ${
            adjustmentType === 'RETURN'
              ? 'border-red-200 bg-red-50 text-red-700'
              : 'border-amber-200 bg-amber-50 text-amber-700'
          }`}
        >
          {adjustmentType === 'RETURN'
            ? 'Outstanding purchase — Return'
            : 'Fully paid purchase — Equal-value Exchange'}
        </div>
      </div>

      {/* =====================================
          SUMMARY
      ===================================== */}

      <div className="grid gap-4 md:grid-cols-4">
        <div className="rounded-xl border bg-white p-5 shadow-sm">
          <div className="text-sm text-gray-500">Purchase Total</div>

          <div className="mt-2 text-2xl font-bold">
            KSh {formatMoney(purchase.totalAmount)}
          </div>
        </div>

        <div className="rounded-xl border bg-white p-5 shadow-sm">
          <div className="text-sm text-gray-500">Paid</div>

          <div className="mt-2 text-2xl font-bold text-blue-600">
            KSh {formatMoney(purchase.amountPaid)}
          </div>
        </div>

        <div className="rounded-xl border bg-white p-5 shadow-sm">
          <div className="text-sm text-gray-500">Current Balance</div>

          <div
            className={`mt-2 text-2xl font-bold ${
              purchase.balance > 0 ? 'text-red-600' : 'text-green-600'
            }`}
          >
            KSh {formatMoney(purchase.balance)}
          </div>
        </div>

        <div className="rounded-xl border bg-white p-5 shadow-sm">
          <div className="text-sm text-gray-500">Adjustment</div>

          <div className="mt-2 text-2xl font-bold">KSh {formatMoney(returnAmount)}</div>
        </div>
      </div>

      {/* =====================================
          ERROR
      ===================================== */}

      {error && (
        <div className="rounded-lg border border-red-200 bg-red-50 p-4 text-sm text-red-700">
          {error}
        </div>
      )}

      {/* =====================================
          ITEMS
      ===================================== */}

      <div className="rounded-xl border bg-white shadow-sm">
        <div className="border-b px-6 py-4">
          <h2 className="text-xl font-semibold">
            {adjustmentType === 'RETURN' ? 'Items to Return' : 'Items to Exchange'}
          </h2>

          <p className="mt-1 text-sm text-gray-500">
            Enter the quantity being{' '}
            {adjustmentType === 'RETURN'
              ? 'returned.'
              : 'returned and select the replacement.'}
          </p>
        </div>

        <div className="divide-y">
          {purchase.items.map(item => {
            const purchaseItemId = item._id || '';

            const line = lines.find(
              current => current.purchaseItemId === purchaseItemId
            ) || {
              purchaseItemId,
              quantity: 0,
              replacementProductId: '',
              replacementUnit: '',
              replacementQuantity: '',
              replacementPrice: 0,
            };

            const selectedProduct = products.find(
              product => product._id === line.replacementProductId
            );

            const replacementUnits = getProductOptions(selectedProduct);

            const lineReturnAmount =
              Number(line.quantity || 0) * Number(item.purchasePrice || 0);

            const searchValue = replacementSearch[purchaseItemId] || '';

            const filteredProducts = getFilteredProducts(purchaseItemId);

            return (
              <div key={purchaseItemId} className="p-6">
                <div className="grid gap-5 md:grid-cols-6 md:items-end">
                  {/* ORIGINAL PRODUCT */}

                  <div className="md:col-span-2">
                    <div className="font-semibold">{getProductName(item.product)}</div>

                    <div className="mt-1 text-sm text-gray-500">
                      {item.quantity} {item.unit} received
                    </div>

                    <div className="text-xs text-gray-500">
                      KSh {formatMoney(item.purchasePrice)} / {item.unit}
                    </div>
                  </div>

                  {/* RETURN QTY */}

                  <div>
                    <label className="mb-2 block text-sm font-medium">Return Qty</label>

                    <input
                      type="number"
                      min="0"
                      max={item.quantity}
                      step="0.01"
                      value={line.quantity === 0 ? '' : line.quantity}
                      onChange={event =>
                        updateLine(purchaseItemId, {
                          quantity: Math.min(
                            Math.max(Number(event.target.value || 0), 0),
                            Number(item.quantity || 0)
                          ),
                        })
                      }
                      className="w-full rounded-lg border px-3 py-2"
                      placeholder="0"
                    />
                  </div>

                  {/* RETURN VALUE */}

                  <div>
                    <label className="mb-2 block text-sm font-medium">Return Value</label>

                    <div className="rounded-lg border bg-gray-50 px-3 py-2 font-semibold">
                      KSh {formatMoney(lineReturnAmount)}
                    </div>
                  </div>

                  {/* EXCHANGE */}

                  {adjustmentType === 'EXCHANGE' && (
                    <>
                      {/* SEARCHABLE REPLACEMENT PRODUCT */}

                      <div className="relative">
                        <label className="mb-2 block text-sm font-medium">
                          Replacement Product
                        </label>

                        <div className="flex gap-2">
                          <input
                            type="text"
                            value={searchValue}
                            onFocus={() =>
                              setReplacementSearchOpen(prev => ({
                                ...prev,
                                [purchaseItemId]: true,
                              }))
                            }
                            onChange={event => {
                              const value = event.target.value;

                              setReplacementSearch(prev => ({
                                ...prev,
                                [purchaseItemId]: value,
                              }));

                              /*
                               * Typing a different
                               * product clears the
                               * selected product/UOM.
                               */
                              if (
                                selectedProduct &&
                                value.trim().toLowerCase() !==
                                  selectedProduct.name.trim().toLowerCase()
                              ) {
                                updateLine(purchaseItemId, {
                                  replacementProductId: '',
                                  replacementUnit: '',
                                  replacementQuantity: '',
                                  replacementPrice: 0,
                                });
                              }

                              setReplacementSearchOpen(prev => ({
                                ...prev,
                                [purchaseItemId]: true,
                              }));
                            }}
                            onBlur={() => {
                              /*
                               * Delayed close gives the
                               * result button time to
                               * receive the click.
                               */
                              setTimeout(() => {
                                setReplacementSearchOpen(prev => ({
                                  ...prev,
                                  [purchaseItemId]: false,
                                }));
                              }, 150);
                            }}
                            placeholder="Search product..."
                            className="w-full rounded-lg border px-3 py-2"
                          />

                          {line.replacementProductId && (
                            <button
                              type="button"
                              onClick={() => clearReplacementProduct(purchaseItemId)}
                              className="rounded-lg border px-3 py-2 text-red-600 hover:bg-red-50"
                              title="Clear replacement product"
                            >
                              ×
                            </button>
                          )}
                        </div>

                        {replacementSearchOpen[purchaseItemId] && (
                          <div className="absolute z-30 mt-1 max-h-64 w-full overflow-y-auto rounded-lg border bg-white shadow-lg">
                            {filteredProducts.length > 0 ? (
                              filteredProducts.map(product => (
                                <button
                                  key={product._id}
                                  type="button"
                                  onMouseDown={event => event.preventDefault()}
                                  onClick={() =>
                                    selectReplacementProduct(purchaseItemId, product)
                                  }
                                  className="block w-full border-b px-3 py-2 text-left last:border-b-0 hover:bg-gray-50"
                                >
                                  <div className="font-medium">{product.name}</div>

                                  {(product.sku || product.barcode) && (
                                    <div className="text-xs text-gray-500">
                                      {product.sku ? `SKU: ${product.sku}` : ''}
                                      {product.sku && product.barcode ? ' · ' : ''}
                                      {product.barcode
                                        ? `Barcode: ${product.barcode}`
                                        : ''}
                                    </div>
                                  )}
                                </button>
                              ))
                            ) : (
                              <div className="px-3 py-3 text-sm text-gray-500">
                                No matching products found.
                              </div>
                            )}
                          </div>
                        )}

                        {selectedProduct && (
                          <div className="mt-2 text-xs text-green-600">
                            Selected: {selectedProduct.name}
                          </div>
                        )}
                      </div>

                      {/* REPLACEMENT UOM / QTY / PRICE */}

                      <div>
                        {selectedProduct ? (
                          <>
                            <label className="mb-2 block text-sm font-medium">
                              Replacement Details
                            </label>

                            <select
                              value={line.replacementUnit}
                              onChange={event => {
                                const unit = event.target.value;

                                const selectedUnit = replacementUnits.find(
                                  option =>
                                    option.name.toLowerCase() === unit.toLowerCase()
                                );

                                updateLine(purchaseItemId, {
                                  replacementUnit: unit,
                                  replacementPrice: Number(
                                    selectedUnit?.buyingPrice || 0
                                  ),
                                });
                              }}
                              className="mb-2 w-full rounded-lg border px-3 py-2"
                            >
                              <option value="">Select UOM...</option>

                              {replacementUnits.map(unit => (
                                <option
                                  key={unit.name.trim().toLowerCase()}
                                  value={unit.name}
                                >
                                  {unit.name} — KSh {formatMoney(unit.buyingPrice)}
                                </option>
                              ))}
                            </select>

                            <div className="flex gap-2">
                              {/* REPLACEMENT QTY */}

                              <input
                                type="number"
                                min="0"
                                step="0.01"
                                value={line.replacementQuantity}
                                onChange={event =>
                                  updateLine(purchaseItemId, {
                                    replacementQuantity: event.target.value,
                                  })
                                }
                                placeholder="Qty"
                                className="w-1/2 rounded-lg border px-3 py-2"
                              />

                              {/* REPLACEMENT PRICE */}

                              <input
                                type="number"
                                min="0"
                                step="0.01"
                                value={
                                  line.replacementPrice === 0 ? '' : line.replacementPrice
                                }
                                onChange={event =>
                                  updateLine(purchaseItemId, {
                                    replacementPrice: Number(event.target.value || 0),
                                  })
                                }
                                placeholder="Price"
                                className="w-1/2 rounded-lg border px-3 py-2"
                              />
                            </div>

                            {/* UOM INFORMATION */}

                            <div className="mt-2 text-xs text-gray-500">
                              {line.replacementUnit
                                ? (() => {
                                    const selectedUnit = replacementUnits.find(
                                      option =>
                                        option.name.toLowerCase() ===
                                        line.replacementUnit.toLowerCase()
                                    );

                                    return selectedUnit
                                      ? `${selectedUnit.name} = ${selectedUnit.piecesPerUnit} base unit${
                                          selectedUnit.piecesPerUnit === 1 ? '' : 's'
                                        }`
                                      : '';
                                  })()
                                : 'Select a replacement UOM.'}
                            </div>

                            {/* CALCULATED REPLACEMENT VALUE */}

                            {line.replacementUnit &&
                              Number(line.replacementQuantity) > 0 && (
                                <div className="mt-2 text-xs text-gray-600">
                                  Replacement value:{' '}
                                  <span className="font-semibold">
                                    KSh{' '}
                                    {formatMoney(
                                      Number(line.replacementQuantity) *
                                        Number(line.replacementPrice)
                                    )}
                                  </span>
                                </div>
                              )}
                          </>
                        ) : (
                          <div className="rounded-lg border bg-gray-50 px-3 py-2 text-sm text-gray-500">
                            Search and select a replacement product.
                          </div>
                        )}
                      </div>
                    </>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* =====================================
          EXCHANGE SUMMARY
      ===================================== */}

      {adjustmentType === 'EXCHANGE' && (
        <div className="rounded-xl border bg-amber-50 p-6">
          <h2 className="text-lg font-semibold">Exchange Value Check</h2>

          <div className="mt-4 grid gap-4 md:grid-cols-3">
            <div>
              <div className="text-sm text-gray-600">Returned value</div>

              <div className="mt-1 text-xl font-bold">
                KSh {formatMoney(returnAmount)}
              </div>
            </div>

            <div>
              <div className="text-sm text-gray-600">Replacement value</div>

              <div className="mt-1 text-xl font-bold">
                KSh {formatMoney(replacementAmount)}
              </div>
            </div>

            <div>
              <div className="text-sm text-gray-600">Difference</div>

              <div
                className={`mt-1 text-xl font-bold ${
                  Math.abs(replacementAmount - returnAmount) <= 0.01
                    ? 'text-green-600'
                    : 'text-red-600'
                }`}
              >
                KSh {formatMoney(replacementAmount - returnAmount)}
              </div>
            </div>
          </div>

          <p className="mt-4 text-sm text-gray-600">
            A paid purchase can only be exchanged when the replacement value exactly
            matches the returned value.
          </p>
        </div>
      )}

      {/* =====================================
          RETURN SUMMARY
      ===================================== */}

      {adjustmentType === 'RETURN' && (
        <div className="rounded-xl border bg-white p-6 shadow-sm">
          <div className="flex justify-between">
            <span className="font-semibold">Outstanding balance after return</span>

            <span className="text-xl font-bold text-red-600">
              KSh {formatMoney(remainingBalanceAfterReturn)}
            </span>
          </div>
        </div>
      )}

      {/* =====================================
          REASON / NOTES
      ===================================== */}

      <div className="grid gap-6 md:grid-cols-2">
        <div className="rounded-xl border bg-white p-6 shadow-sm">
          <label className="mb-2 block text-sm font-medium">Reason</label>

          <input
            type="text"
            value={reason}
            onChange={event => setReason(event.target.value)}
            placeholder="Reason for return or exchange"
            className="w-full rounded-lg border px-4 py-3"
          />
        </div>

        <div className="rounded-xl border bg-white p-6 shadow-sm">
          <label className="mb-2 block text-sm font-medium">Notes</label>

          <textarea
            value={notes}
            onChange={event => setNotes(event.target.value)}
            placeholder="Additional notes..."
            rows={3}
            className="w-full rounded-lg border px-4 py-3"
          />
        </div>
      </div>

      {/* =====================================
          ACTIONS
      ===================================== */}

      <div className="flex justify-end gap-3 border-t pt-5">
        <button
          type="button"
          onClick={() => router.push(`/backoffice/purchases/${purchase._id}`)}
          disabled={saving}
          className="rounded-lg border px-6 py-3 font-medium hover:bg-gray-50 disabled:opacity-50"
        >
          Cancel
        </button>

        <button
          type="submit"
          disabled={!canSubmit}
          className={`rounded-lg px-7 py-3 font-medium text-white ${
            canSubmit
              ? adjustmentType === 'RETURN'
                ? 'bg-red-600 hover:bg-red-700'
                : 'bg-amber-600 hover:bg-amber-700'
              : 'cursor-not-allowed bg-gray-400'
          }`}
        >
          {saving
            ? 'Processing...'
            : adjustmentType === 'RETURN'
              ? 'Process Return'
              : 'Process Exchange'}
        </button>
      </div>
    </form>
  );
}
