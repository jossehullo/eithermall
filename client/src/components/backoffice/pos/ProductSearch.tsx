'use client';

import { useEffect, useState } from 'react';

import type { Product, PackagingOption } from '@/types/product';

interface ProductSearchProps {
  onSelectProduct: (product: Product) => void;

  initialProducts?: Product[];
}

export default function ProductSearch({
  onSelectProduct,
  initialProducts,
}: ProductSearchProps) {
  const [products, setProducts] = useState<Product[]>(initialProducts ?? []);
  const [filteredProducts, setFilteredProducts] = useState<Product[]>([]);
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (initialProducts && initialProducts.length > 0) {
      setProducts(initialProducts);
    } else {
      loadProducts();
    }
  }, []);

  const loadProducts = async () => {
    try {
      setLoading(true);

      const API_BASE_URL = process.env.NEXT_PUBLIC_API_BASE_URL?.replace(
        /\/+$/,
        ''
      ).replace(/\/api$/i, '');

      if (!API_BASE_URL) {
        throw new Error('API base URL is not configured');
      }

      const res = await fetch(`${API_BASE_URL}/api/products?limit=all`);

      if (!res.ok) {
        throw new Error('Failed to load products');
      }

      const data = await res.json();

      const list = Array.isArray(data)
        ? data
        : Array.isArray(data.products)
          ? data.products
          : [];

      const cleanedProducts: Product[] = list.map((p: any) => {
        const packagingOptions: PackagingOption[] = Array.isArray(p.packagingOptions)
          ? p.packagingOptions.map((u: any) => ({
              name: u.name,
              piecesPerUnit: Number(u.piecesPerUnit),
              price: Number(u.price),
            }))
          : [];

        const defaultSaleUnit = p.defaultSaleUnit ?? 'PCS';

        const defaultOption =
          packagingOptions.find((u: PackagingOption) => u.name === defaultSaleUnit) ||
          packagingOptions[0];

        return {
          _id: p._id,

          name: String(p.name ?? ''),

          productCode: String(p.productCode ?? p.code ?? p.sku ?? ''),

          barcode: String(p.barcode ?? ''),

          stock: Number(p.stock ?? 0),

          sellingPrice:
            defaultOption?.price ??
            Number(p.sellingPrice ?? p.retailPrice ?? p.price ?? 0),

          defaultSaleUnit,

          packagingOptions,
        };
      });

      setProducts(cleanedProducts);
    } catch (err) {
      console.error(err);
      setProducts([]);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    const keyword = search.trim().toLowerCase();

    if (!keyword) {
      setFilteredProducts([]);
      return;
    }

    const filtered = products.filter(p => {
      const name = String(p.name).toLowerCase();
      const code = String(p.productCode ?? '').toLowerCase();
      const barcode = String(p.barcode ?? '').toLowerCase();

      return (
        name.includes(keyword) || code.includes(keyword) || barcode.includes(keyword)
      );
    });

    setFilteredProducts(filtered);
  }, [search, products]);

  const chooseProduct = (product: Product) => {
    if (product.stock <= 0) {
      alert(`${product.name} is currently out of stock.`);
      return;
    }

    onSelectProduct(product);

    setSearch('');
    setFilteredProducts([]);
  };

  return (
    <div className="bg-white rounded-lg shadow p-6 mb-6 relative">
      <label className="block text-sm font-medium mb-2">Search Product</label>

      <input
        type="text"
        value={search}
        placeholder="Search by name, code or barcode..."
        onChange={e => setSearch(e.target.value)}
        className="w-full border rounded-md px-3 py-2"
      />

      {loading && <div className="mt-2 text-sm text-gray-500">Loading products...</div>}

      {filteredProducts.length > 0 && (
        <div className="absolute left-6 right-6 mt-1 max-h-72 overflow-y-auto rounded-lg border bg-white shadow-lg z-50">
          {filteredProducts.map(product => (
            <button
              key={product._id}
              type="button"
              onClick={() => chooseProduct(product)}
              className="w-full border-b px-4 py-3 text-left hover:bg-blue-50"
            >
              <div className="flex items-center justify-between">
                <span className="font-medium">{product.name}</span>

                {product.stock > 0 ? (
                  <span className="rounded bg-green-100 px-2 py-1 text-xs text-green-700">
                    {product.stock} Left
                  </span>
                ) : (
                  <span className="rounded bg-red-100 px-2 py-1 text-xs text-red-700">
                    Out of Stock
                  </span>
                )}
              </div>

              <div className="mt-1 text-sm text-gray-500">
                {product.productCode || '-'}
              </div>

              <div className="mt-1 text-sm">
                <span className="font-semibold text-green-600">
                  KSh {product.sellingPrice.toLocaleString()}
                </span>

                <span className="text-gray-500"> • {product.defaultSaleUnit}</span>
              </div>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
