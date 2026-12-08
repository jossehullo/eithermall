'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';

import StockAdjustmentForm from '@/components/backoffice/stock-adjustments/StockAdjustmentForm';

import { getProducts } from '@/services/productService';
import { createStockAdjustment } from '@/services/stockAdjustmentService';

import { Product } from '@/types/product';
import { StockAdjustmentFormData } from '@/types/stockAdjustment';

export default function NewStockAdjustmentPage() {
  const router = useRouter();

  const [products, setProducts] = useState<Product[]>([]);
  const [loadingProducts, setLoadingProducts] = useState(true);
  const [saving, setSaving] = useState(false);

  async function loadProducts(search = '') {
    try {
      setLoadingProducts(true);

      const data = await getProducts(1, search, '');

      setProducts(data.products);
    } catch (err) {
      console.error(err);
      alert('Failed to load products.');
    } finally {
      setLoadingProducts(false);
    }
  }

  useEffect(() => {
    loadProducts();
  }, []);

  async function handleProductSearch(search: string) {
    await loadProducts(search);
  }

  async function handleSubmit(data: StockAdjustmentFormData) {
    try {
      setSaving(true);

      await createStockAdjustment(data);

      alert('Stock adjustment saved successfully.');

      router.push('/backoffice/stock-adjustments');
    } catch (err: any) {
      alert(err.response?.data?.message || 'Failed to save stock adjustment.');
    } finally {
      setSaving(false);
    }
  }

  return (
    <>
      <div className="mb-6">
        <h1 className="text-3xl font-bold">New Stock Adjustment</h1>

        <p className="mt-1 text-gray-500">
          Increase or decrease inventory with a recorded reason.
        </p>
      </div>

      <StockAdjustmentForm
        products={products}
        loading={saving}
        loadingProducts={loadingProducts}
        onSearch={handleProductSearch}
        onSubmit={handleSubmit}
      />
    </>
  );
}
