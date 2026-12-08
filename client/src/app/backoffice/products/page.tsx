'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';

import ProductTable from '@/components/backoffice/products/ProductTable';
import DeleteProductDialog from '@/components/backoffice/products/DeleteProductDialog';

import { getProducts, deleteProduct } from '@/services/productService';

import { getCategories } from '@/services/categoryService';

import { Product } from '@/types/product';
import { Category } from '@/types/category';

export default function ProductsPage() {
  const [products, setProducts] = useState<Product[]>([]);
  const [loading, setLoading] = useState(true);

  const [search, setSearch] = useState('');
  const [category, setCategory] = useState('');

  const [categories, setCategories] = useState<Category[]>([]);

  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [totalProducts, setTotalProducts] = useState(0);

  const [migratedProducts, setMigratedProducts] = useState(0);

  const [remainingProducts, setRemainingProducts] = useState(0);

  const [migrationPercent, setMigrationPercent] = useState(0);

  const [selectedProduct, setSelectedProduct] = useState<Product | null>(null);

  const [deleteOpen, setDeleteOpen] = useState(false);
  const [deleting, setDeleting] = useState(false);

  async function loadProducts() {
    try {
      setLoading(true);

      const data = await getProducts(page, search, category);

      setProducts(data.products);
      setTotalPages(data.totalPages);
      setTotalProducts(data.totalProducts);
      setMigratedProducts(data.migratedProducts || 0);
      setRemainingProducts(data.remainingProducts || 0);
      setMigrationPercent(data.migrationPercent || 0);
    } finally {
      setLoading(false);
    }
  }

  async function loadCategories() {
    try {
      const data = await getCategories();

      setCategories(data.filter(cat => cat.active));
    } catch (err) {
      console.error(err);
    }
  }

  useEffect(() => {
    loadProducts();
  }, [page, search, category]);

  useEffect(() => {
    loadCategories();
  }, []);

  function handleDelete(product: Product) {
    setSelectedProduct(product);
    setDeleteOpen(true);
  }

  async function confirmDelete() {
    if (!selectedProduct) return;

    try {
      setDeleting(true);

      await deleteProduct(selectedProduct._id);

      setDeleteOpen(false);
      setSelectedProduct(null);

      loadProducts();
    } catch (err: any) {
      alert(err.response?.data?.message || 'Failed to delete product.');
    } finally {
      setDeleting(false);
    }
  }

  return (
    <>
      <div className="mb-6 flex items-start justify-between">
        <div>
          <h1 className="text-3xl font-bold">Products</h1>
          <p className="mt-1 text-gray-500">Manage products.</p>
        </div>

        <div className="w-72 rounded-lg border bg-white p-4 shadow-sm">
          <div className="mb-2 flex justify-between text-sm">
            <span className="font-medium">Retail Migration</span>
            <span className="font-bold">{migrationPercent}%</span>
          </div>

          <div className="h-2 overflow-hidden rounded-full bg-gray-200">
            <div
              className="h-full bg-blue-600"
              style={{ width: `${migrationPercent}%` }}
            />
          </div>

          <p className="mt-2 text-xs text-gray-500">
            {migratedProducts} / {totalProducts} migrated
          </p>
        </div>
      </div>

      {/* Filters */}

      <div className="mb-6 grid gap-4 md:grid-cols-2">
        <input
          type="text"
          placeholder="Search by name, barcode or SKU..."
          value={search}
          onChange={e => {
            setSearch(e.target.value);
            setPage(1);
          }}
          className="rounded-lg border px-4 py-3"
        />

        <select
          value={category}
          onChange={e => {
            setCategory(e.target.value);
            setPage(1);
          }}
          className="rounded-lg border px-4 py-3"
        >
          <option value="">All Categories</option>

          {categories.map(cat => (
            <option key={cat._id} value={cat.name}>
              {cat.name}
            </option>
          ))}
        </select>
      </div>

      <ProductTable products={products} loading={loading} onDelete={handleDelete} />

      <div className="mb-6">
        <p className="text-sm text-gray-500">
          Showing {products.length} of {totalProducts} products
        </p>

        <div className="flex gap-2">
          <button
            disabled={page === 1}
            onClick={() => setPage(page - 1)}
            className="rounded border px-4 py-2 disabled:opacity-50"
          >
            Prev
          </button>

          <span className="rounded border bg-black px-4 py-2 text-white">{page}</span>

          <button
            disabled={page >= totalPages}
            onClick={() => setPage(page + 1)}
            className="rounded border px-4 py-2 disabled:opacity-50"
          >
            Next
          </button>
        </div>
      </div>

      <DeleteProductDialog
        open={deleteOpen}
        product={selectedProduct}
        deleting={deleting}
        onClose={() => {
          setDeleteOpen(false);
          setSelectedProduct(null);
        }}
        onConfirm={confirmDelete}
      />
    </>
  );
}
