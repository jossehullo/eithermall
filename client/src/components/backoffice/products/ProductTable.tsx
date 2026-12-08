'use client';

import Link from 'next/link';

import { Product } from '@/types/product';

import ProductRowActions from './ProductRowActions';

interface Props {
  products: Product[];
  loading: boolean;
  onDelete: (product: Product) => void;
}

export default function ProductTable({ products, loading, onDelete }: Props) {
  if (loading) {
    return (
      <div className="bg-white rounded-xl shadow p-8 text-center">
        Loading products...
      </div>
    );
  }

  if (products.length === 0) {
    return (
      <div className="bg-white rounded-xl shadow p-8 text-center">No products found.</div>
    );
  }

  return (
    <div className="bg-white rounded-xl shadow overflow-hidden">
      <div className="flex justify-between items-center p-6 border-b">
        <h2 className="text-xl font-bold">Products ({products.length})</h2>

        <Link
          href="/backoffice/products/new"
          className="bg-blue-600 hover:bg-blue-700 text-white px-4 py-2 rounded-lg"
        >
          + New Product
        </Link>
      </div>

      <table className="w-full">
        <thead className="bg-gray-100">
          <tr>
            <th className="text-left p-4">Product</th>
            <th className="text-left p-4">Category</th>
            <th className="text-left p-4">Stock</th>
            <th className="text-left p-4">Buying</th>
            <th className="text-left p-4">Retail</th>
            <th className="text-left p-4">Status</th>
            <th className="text-right p-4">Actions</th>
          </tr>
        </thead>

        <tbody>
          {products.map(product => (
            <tr key={product._id} className="border-t hover:bg-gray-50">
              <td className="p-4">
                <div className="font-medium">{product.name}</div>

                <div className="text-sm text-gray-500">
                  {product.barcode || 'No barcode'}
                </div>
              </td>

              <td className="p-4">{product.category}</td>

              <td className="p-4">{product.stock}</td>

              <td className="p-4">KSh {product.buyingPrice.toLocaleString()}</td>

              <td className="p-4">KSh {product.retailPrice.toLocaleString()}</td>

              <td className="p-4">
                {product.active ? (
                  <span className="bg-green-100 text-green-700 px-3 py-1 rounded-full text-sm">
                    Active
                  </span>
                ) : (
                  <span className="bg-red-100 text-red-700 px-3 py-1 rounded-full text-sm">
                    Inactive
                  </span>
                )}
              </td>

              <td className="p-4 text-right">
                <ProductRowActions product={product} onDelete={onDelete} />
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
