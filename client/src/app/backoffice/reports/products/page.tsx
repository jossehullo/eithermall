'use client';

import { useEffect, useMemo, useState } from 'react';

import { useAuth } from '@/context/AuthContext';

import { getProductReport, ProductReportParams } from '@/services/productReportService';

import { getProducts } from '@/services/productService';

interface ProductOption {
  _id: string;
  name: string;
  sku?: string;
  barcode?: string;
}

function getLocalDateString() {
  const date = new Date();

  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');

  return `${year}-${month}-${day}`;
}

function formatMoney(value: number) {
  return `KSh ${Number(value || 0).toLocaleString('en-KE', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

function formatNumber(value: number) {
  return Number(value || 0).toLocaleString('en-KE', {
    maximumFractionDigits: 2,
  });
}

function formatDate(value?: string) {
  if (!value) return '—';

  const date = new Date(value);

  if (Number.isNaN(date.getTime())) {
    return '—';
  }

  return date.toLocaleDateString('en-GB', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
}

export default function ProductReportPage() {
  const { user, loading: authLoading, hasPermission } = useAuth();

  const isAdmin = user?.role === 'admin' || user?.isAdmin === true;

  const canView =
    isAdmin || (hasPermission('reports.view') && hasPermission('reports.product.view'));

  const today = getLocalDateString();

  const [from, setFrom] = useState(today);

  const [to, setTo] = useState(today);

  const [search, setSearch] = useState('');

  const [productId, setProductId] = useState('');

  const [productSuggestions, setProductSuggestions] = useState<ProductOption[]>([]);

  const [showSuggestions, setShowSuggestions] = useState(false);

  const [loading, setLoading] = useState(false);

  const [error, setError] = useState('');

  const [report, setReport] = useState<any>(null);

  /* =====================================
     PRODUCT SEARCH
  ===================================== */

  useEffect(() => {
    const timer = setTimeout(async () => {
      const value = search.trim();

      if (!value) {
        setProductSuggestions([]);
        setShowSuggestions(false);
        return;
      }

      try {
        const data = await getProducts(1, value);

        setProductSuggestions(data.products || []);

        setShowSuggestions(true);
      } catch (err) {
        console.error('Product search error:', err);

        setProductSuggestions([]);
      }
    }, 300);

    return () => clearTimeout(timer);
  }, [search]);

  /* =====================================
     DATE PRESETS
  ===================================== */

  function setToday() {
    const date = getLocalDateString();

    setFrom(date);
    setTo(date);
  }

  function setLast7Days() {
    const end = new Date();

    const start = new Date();

    start.setDate(start.getDate() - 6);

    setFrom(start.toISOString().slice(0, 10));

    setTo(end.toISOString().slice(0, 10));
  }

  function setLast30Days() {
    const end = new Date();

    const start = new Date();

    start.setDate(start.getDate() - 29);

    setFrom(start.toISOString().slice(0, 10));

    setTo(end.toISOString().slice(0, 10));
  }

  function setThisMonth() {
    const now = new Date();

    const start = new Date(now.getFullYear(), now.getMonth(), 1);

    setFrom(start.toISOString().slice(0, 10));

    setTo(now.toISOString().slice(0, 10));
  }

  /* =====================================
     GENERATE REPORT
  ===================================== */

  async function generateReport() {
    try {
      setError('');
      setLoading(true);

      const params: ProductReportParams = {
        from,
        to,
      };

      if (productId) {
        params.productId = productId;
      } else if (search.trim()) {
        params.search = search.trim();
      }

      const data = await getProductReport(params);

      setReport(data);
    } catch (err) {
      console.error('Product report error:', err);

      setError('Failed to generate product report.');
    } finally {
      setLoading(false);
    }
  }

  /* =====================================
     SELECT PRODUCT
  ===================================== */

  function selectProduct(product: ProductOption) {
    setProductId(product._id);
    setSearch(product.name);
    setShowSuggestions(false);
  }

  function clearProduct() {
    setProductId('');
    setSearch('');
    setProductSuggestions([]);
    setShowSuggestions(false);
  }

  /* =====================================
     DERIVED DATA
  ===================================== */

  const salesSummary = report?.sales?.summary || {};

  const purchaseSummary = report?.purchases?.summary || {};

  const stockSummary = report?.stock?.summary || {};

  const soldProducts = report?.sales?.soldProducts || [];

  const purchasedProducts = report?.purchases?.purchasedProducts || [];

  const stockProducts = report?.stock?.stock || [];

  const priceHistory = report?.priceHistory?.history || [];

  const returnedProducts = report?.sales?.returnedProducts || [];

  const selectedProduct = productId ? stockProducts[0] : null;

  const rankedSoldProducts = useMemo(
    () =>
      [...soldProducts].sort((a, b) => Number(b.quantity || 0) - Number(a.quantity || 0)),
    [soldProducts]
  );

  const rankedPurchasedProducts = useMemo(
    () =>
      [...purchasedProducts].sort(
        (a, b) => Number(b.baseQuantity || 0) - Number(a.baseQuantity || 0)
      ),
    [purchasedProducts]
  );

  const calculatedProfit = rankedSoldProducts.reduce(
    (sum, product) => sum + Number(product.profit || 0),
    0
  );

  /* =====================================
      PRINT
  ===================================== */

  function printReport() {
    window.print();
  }

  /* =====================================
      PERMISSION CHECK
  ===================================== */

  if (authLoading) {
    return <div className="rounded-xl border bg-white p-8 text-center">Loading...</div>;
  }

  if (!canView) {
    return (
      <div className="rounded-xl border border-red-200 bg-red-50 p-8 text-center text-red-700">
        <h2 className="text-lg font-semibold">Access denied</h2>

        <p className="mt-2 text-sm">
          You do not have permission to view the product report.
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* =====================================
          HEADER
      ===================================== */}

      <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
        <div>
          <h1 className="text-3xl font-bold">Product Report</h1>

          <p className="mt-1 text-gray-600">
            Product sales, purchases, stock, profitability and price history.
          </p>
        </div>

        <button
          type="button"
          onClick={printReport}
          className="rounded-lg bg-black px-5 py-3 text-white hover:bg-gray-800 print:hidden"
        >
          Print / Save PDF
        </button>
      </div>

      {/* =====================================
          FILTERS
      ===================================== */}

      <div className="rounded-xl bg-white p-6 shadow print:hidden">
        <div className="mb-5 flex flex-wrap gap-2">
          <button
            type="button"
            onClick={setToday}
            className="rounded-lg border px-4 py-2 hover:bg-gray-50"
          >
            Today
          </button>

          <button
            type="button"
            onClick={setLast7Days}
            className="rounded-lg border px-4 py-2 hover:bg-gray-50"
          >
            Last 7 Days
          </button>

          <button
            type="button"
            onClick={setLast30Days}
            className="rounded-lg border px-4 py-2 hover:bg-gray-50"
          >
            Last 30 Days
          </button>

          <button
            type="button"
            onClick={setThisMonth}
            className="rounded-lg border px-4 py-2 hover:bg-gray-50"
          >
            This Month
          </button>
        </div>

        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
          <div>
            <label className="mb-2 block text-sm font-medium">From</label>

            <input
              type="date"
              value={from}
              onChange={e => setFrom(e.target.value)}
              className="w-full rounded-lg border px-4 py-3"
            />
          </div>

          <div>
            <label className="mb-2 block text-sm font-medium">To</label>

            <input
              type="date"
              value={to}
              onChange={e => setTo(e.target.value)}
              className="w-full rounded-lg border px-4 py-3"
            />
          </div>

          <div className="relative">
            <label className="mb-2 block text-sm font-medium">Product</label>

            <input
              value={search}
              onChange={e => {
                setSearch(e.target.value);

                setProductId('');
              }}
              onFocus={() => {
                if (productSuggestions.length > 0) {
                  setShowSuggestions(true);
                }
              }}
              placeholder="Search product, SKU or barcode..."
              className="w-full rounded-lg border px-4 py-3"
            />

            {showSuggestions && productSuggestions.length > 0 && (
              <div className="absolute z-20 mt-1 max-h-64 w-full overflow-y-auto rounded-lg border bg-white shadow-lg">
                {productSuggestions.map(product => (
                  <button
                    key={product._id}
                    type="button"
                    onClick={() => selectProduct(product)}
                    className="block w-full border-b px-4 py-3 text-left hover:bg-gray-50"
                  >
                    <div className="font-medium">{product.name}</div>

                    <div className="text-xs text-gray-500">
                      {product.sku || 'No SKU'}
                      {product.barcode ? ` · ${product.barcode}` : ''}
                    </div>
                  </button>
                ))}
              </div>
            )}
          </div>

          <div className="flex items-end gap-2">
            {productId && (
              <button
                type="button"
                onClick={clearProduct}
                className="rounded-lg border px-4 py-3 hover:bg-gray-50"
              >
                Clear Product
              </button>
            )}

            <button
              type="button"
              onClick={generateReport}
              disabled={loading}
              className="flex-1 rounded-lg bg-blue-600 px-5 py-3 font-medium text-white hover:bg-blue-700 disabled:opacity-50"
            >
              {loading ? 'Generating...' : 'Generate Report'}
            </button>
          </div>
        </div>

        {productId && (
          <div className="mt-3 text-sm text-blue-700">
            Report filtered to: <strong>{search}</strong>
          </div>
        )}
      </div>

      {error && (
        <div className="rounded-lg border border-red-200 bg-red-50 p-4 text-red-700">
          {error}
        </div>
      )}

      {/* =====================================
          REPORT
      ===================================== */}

      {report && (
        <div id="product-report" className="rounded-xl bg-white p-6 shadow">
          <div className="border-b pb-5 text-center">
            <h2 className="text-2xl font-bold">EITHERMALL</h2>

            <h3 className="mt-1 text-xl font-semibold">Product Report</h3>

            <p className="mt-2 text-sm text-gray-600">
              Period: {formatDate(`${from}T00:00:00`)} — {formatDate(`${to}T00:00:00`)}
            </p>

            {productId && <p className="mt-1 text-sm font-medium">Product: {search}</p>}
          </div>

          {/* =====================================
              SUMMARY
          ===================================== */}

          <section className="mt-6">
            <h3 className="mb-4 text-lg font-semibold">Product Summary</h3>

            <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-5">
              <div className="rounded-lg border p-4">
                <p className="text-sm text-gray-500">Units Sold</p>

                <p className="mt-2 text-2xl font-bold">
                  {formatNumber(
                    productId
                      ? salesSummary.totalInvoices > 0
                        ? soldProducts.reduce(
                            (sum, item) => sum + Number(item.quantity || 0),
                            0
                          )
                        : 0
                      : soldProducts.reduce(
                          (sum, item) => sum + Number(item.quantity || 0),
                          0
                        )
                  )}
                </p>
              </div>

              <div className="rounded-lg border p-4">
                <p className="text-sm text-gray-500">Sales Value</p>

                <p className="mt-2 text-2xl font-bold">
                  {formatMoney(salesSummary.totalSales || 0)}
                </p>
              </div>

              <div className="rounded-lg border p-4">
                <p className="text-sm text-gray-500">Units Purchased</p>

                <p className="mt-2 text-2xl font-bold">
                  {formatNumber(
                    purchasedProducts.reduce(
                      (sum, item) =>
                        sum + Number(item.baseQuantity || item.quantity || 0),
                      0
                    )
                  )}
                </p>
              </div>

              <div className="rounded-lg border p-4">
                <p className="text-sm text-gray-500">Purchase Value</p>

                <p className="mt-2 text-2xl font-bold">
                  {formatMoney(purchaseSummary.totalPurchases || 0)}
                </p>
              </div>

              <div className="rounded-lg border p-4">
                <p className="text-sm text-gray-500">Gross Profit</p>

                <p className="mt-2 text-2xl font-bold">{formatMoney(calculatedProfit)}</p>
              </div>
            </div>
          </section>

          {/* =====================================
              CURRENT STOCK
          ===================================== */}

          <section className="mt-8">
            <h3 className="mb-4 text-lg font-semibold">Current Stock</h3>

            <div className="overflow-x-auto rounded-lg border">
              <table className="min-w-full">
                <thead className="bg-gray-100">
                  <tr>
                    <th className="px-4 py-3 text-left">Product</th>
                    <th className="px-4 py-3 text-left">SKU</th>
                    <th className="px-4 py-3 text-right">Stock</th>
                    <th className="px-4 py-3 text-right">Buying Price</th>
                    <th className="px-4 py-3 text-right">Stock Value</th>
                    <th className="px-4 py-3 text-center">Status</th>
                  </tr>
                </thead>

                <tbody>
                  {stockProducts.length === 0 && (
                    <tr>
                      <td colSpan={6} className="px-4 py-6 text-center text-gray-500">
                        No stock records found.
                      </td>
                    </tr>
                  )}

                  {stockProducts.map(product => (
                    <tr key={product.productId} className="border-t">
                      <td className="px-4 py-3 font-medium">{product.productName}</td>

                      <td className="px-4 py-3">{product.sku || '—'}</td>

                      <td className="px-4 py-3 text-right">
                        {formatNumber(product.quantityOnHand)}
                      </td>

                      <td className="px-4 py-3 text-right">
                        {formatMoney(product.buyingPrice)}
                      </td>

                      <td className="px-4 py-3 text-right">
                        {formatMoney(product.stockValue)}
                      </td>

                      <td className="px-4 py-3 text-center">
                        <span
                          className={`rounded-full px-3 py-1 text-xs ${
                            product.lowStock
                              ? 'bg-red-100 text-red-700'
                              : 'bg-green-100 text-green-700'
                          }`}
                        >
                          {product.lowStock ? 'Low Stock' : 'OK'}
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>

          {/* =====================================
              SOLD PRODUCTS
          ===================================== */}

          <section className="mt-8">
            <h3 className="mb-4 text-lg font-semibold">Products Sold</h3>

            <div className="overflow-x-auto rounded-lg border">
              <table className="min-w-full">
                <thead className="bg-gray-100">
                  <tr>
                    <th className="px-4 py-3 text-left">Product</th>
                    <th className="px-4 py-3 text-left">SKU</th>
                    <th className="px-4 py-3 text-right">Quantity</th>
                    <th className="px-4 py-3 text-right">Sales Value</th>
                    <th className="px-4 py-3 text-right">Cost</th>
                    <th className="px-4 py-3 text-right">Profit</th>
                  </tr>
                </thead>

                <tbody>
                  {rankedSoldProducts.length === 0 && (
                    <tr>
                      <td colSpan={6} className="px-4 py-6 text-center text-gray-500">
                        No sales found for this period.
                      </td>
                    </tr>
                  )}

                  {rankedSoldProducts.map(product => (
                    <tr key={String(product.productId)} className="border-t">
                      <td className="px-4 py-3 font-medium">{product.productName}</td>

                      <td className="px-4 py-3">{product.sku || '—'}</td>

                      <td className="px-4 py-3 text-right">
                        {formatNumber(product.quantity)}
                      </td>

                      <td className="px-4 py-3 text-right">
                        {formatMoney(product.salesValue)}
                      </td>

                      <td className="px-4 py-3 text-right">
                        {formatMoney(product.cost)}
                      </td>

                      <td className="px-4 py-3 text-right font-medium">
                        {formatMoney(product.profit)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>

          {/* =====================================
              PURCHASED PRODUCTS
          ===================================== */}

          <section className="mt-8">
            <h3 className="mb-4 text-lg font-semibold">Products Purchased</h3>

            <div className="overflow-x-auto rounded-lg border">
              <table className="min-w-full">
                <thead className="bg-gray-100">
                  <tr>
                    <th className="px-4 py-3 text-left">Product</th>
                    <th className="px-4 py-3 text-left">SKU</th>
                    <th className="px-4 py-3 text-right">Qty</th>
                    <th className="px-4 py-3 text-right">Base Qty</th>
                    <th className="px-4 py-3 text-right">Purchase Value</th>
                  </tr>
                </thead>

                <tbody>
                  {rankedPurchasedProducts.length === 0 && (
                    <tr>
                      <td colSpan={5} className="px-4 py-6 text-center text-gray-500">
                        No purchases found for this period.
                      </td>
                    </tr>
                  )}

                  {rankedPurchasedProducts.map(product => (
                    <tr key={String(product.productId)} className="border-t">
                      <td className="px-4 py-3 font-medium">{product.productName}</td>

                      <td className="px-4 py-3">{product.sku || '—'}</td>

                      <td className="px-4 py-3 text-right">
                        {formatNumber(product.quantity)}
                      </td>

                      <td className="px-4 py-3 text-right">
                        {formatNumber(product.baseQuantity)}
                      </td>

                      <td className="px-4 py-3 text-right">
                        {formatMoney(product.purchaseValue)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>

          {/* =====================================
              RETURNS
          ===================================== */}

          <section className="mt-8">
            <h3 className="mb-4 text-lg font-semibold">Product Returns</h3>

            <div className="overflow-x-auto rounded-lg border">
              <table className="min-w-full">
                <thead className="bg-gray-100">
                  <tr>
                    <th className="px-4 py-3 text-left">Date</th>
                    <th className="px-4 py-3 text-left">Invoice</th>
                    <th className="px-4 py-3 text-left">Product</th>
                    <th className="px-4 py-3 text-right">Quantity</th>
                    <th className="px-4 py-3 text-right">Return Value</th>
                  </tr>
                </thead>

                <tbody>
                  {returnedProducts.length === 0 && (
                    <tr>
                      <td colSpan={5} className="px-4 py-6 text-center text-gray-500">
                        No product returns found.
                      </td>
                    </tr>
                  )}

                  {returnedProducts.map((item: any, index: number) => (
                    <tr key={`${item.saleId}-${index}`} className="border-t">
                      <td className="px-4 py-3">{formatDate(item.saleDate)}</td>

                      <td className="px-4 py-3">{item.invoiceNumber}</td>

                      <td className="px-4 py-3 font-medium">{item.productName}</td>

                      <td className="px-4 py-3 text-right">
                        {formatNumber(item.quantity)}
                      </td>

                      <td className="px-4 py-3 text-right">
                        {formatMoney(item.returnValue)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>

          {/* =====================================
              PRICE HISTORY
          ===================================== */}

          <section className="mt-8">
            <h3 className="mb-4 text-lg font-semibold">Price Change History</h3>

            <div className="overflow-x-auto rounded-lg border">
              <table className="min-w-full">
                <thead className="bg-gray-100">
                  <tr>
                    <th className="px-4 py-3 text-left">Date</th>
                    <th className="px-4 py-3 text-left">Product</th>
                    <th className="px-4 py-3 text-left">UOM</th>
                    <th className="px-4 py-3 text-left">Field</th>
                    <th className="px-4 py-3 text-right">Old Price</th>
                    <th className="px-4 py-3 text-right">New Price</th>
                    <th className="px-4 py-3 text-left">Changed By</th>
                    <th className="px-4 py-3 text-left">Source</th>
                    <th className="px-4 py-3 text-left">Reference</th>
                  </tr>
                </thead>

                <tbody>
                  {priceHistory.length === 0 && (
                    <tr>
                      <td colSpan={9} className="px-4 py-6 text-center text-gray-500">
                        No price changes found for this period.
                      </td>
                    </tr>
                  )}

                  {priceHistory.map((item: any) => (
                    <tr key={String(item._id)} className="border-t">
                      <td className="px-4 py-3">{formatDate(item.changedAt)}</td>

                      <td className="px-4 py-3 font-medium">
                        {item.product?.name || item.productName || '—'}
                      </td>

                      <td className="px-4 py-3">{item.uom || '—'}</td>

                      <td className="px-4 py-3">{item.fieldChanged || '—'}</td>

                      <td className="px-4 py-3 text-right">
                        {formatMoney(item.oldValue)}
                      </td>

                      <td className="px-4 py-3 text-right font-medium">
                        {formatMoney(item.newValue)}
                      </td>

                      <td className="px-4 py-3">{item.changedBy?.username || '—'}</td>

                      <td className="px-4 py-3">{item.source || '—'}</td>

                      <td className="px-4 py-3">{item.referenceId || '—'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>

          {/* =====================================
              REPORT FOOTER
          ===================================== */}

          <div className="mt-8 border-t pt-5 text-sm text-gray-500">
            Eithermall Product Report
          </div>
        </div>
      )}

      {!report && !loading && (
        <div className="rounded-xl bg-white p-12 text-center shadow">
          <h3 className="text-xl font-semibold">Product Report</h3>

          <p className="mt-2 text-gray-500">
            Select a date range or product, then generate the report.
          </p>
        </div>
      )}
    </div>
  );
}
