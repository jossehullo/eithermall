'use client';

import Link from 'next/link';
import { Category } from '@/types/category';
import CategoryRowActions from './CategoryRowActions';

interface Props {
  categories: Category[];
  loading: boolean;
  onDeleted: (category: Category) => void;
}

export default function CategoryTable({ categories, loading, onDeleted }: Props) {
  if (loading) {
    return (
      <div className="bg-white rounded-xl shadow p-8 text-center">
        Loading categories...
      </div>
    );
  }

  if (categories.length === 0) {
    return (
      <div className="bg-white rounded-xl shadow p-8 text-center">
        No categories found.
      </div>
    );
  }

  return (
    <div className="bg-white rounded-xl shadow overflow-hidden">
      <div className="flex justify-between items-center p-6 border-b">
        <h2 className="text-xl font-bold">Categories ({categories.length})</h2>

        <Link
          href="/backoffice/categories/new"
          className="bg-blue-600 hover:bg-blue-700 text-white px-4 py-2 rounded-lg"
        >
          + New Category
        </Link>
      </div>

      <table className="w-full">
        <thead className="bg-gray-100">
          <tr>
            <th className="text-left p-4">Name</th>
            <th className="text-left p-4">Status</th>
            <th className="text-left p-4">Order</th>
            <th className="text-right p-4">Actions</th>
          </tr>
        </thead>

        <tbody>
          {categories.map(category => (
            <tr key={category._id} className="border-t hover:bg-gray-50">
              <td className="p-4 font-medium">{category.name}</td>

              <td className="p-4">
                {category.active ? (
                  <span className="bg-green-100 text-green-700 px-3 py-1 rounded-full text-sm">
                    Active
                  </span>
                ) : (
                  <span className="bg-red-100 text-red-700 px-3 py-1 rounded-full text-sm">
                    Inactive
                  </span>
                )}
              </td>

              <td className="p-4">{category.sortOrder}</td>

              <td className="p-4 text-right">
                <CategoryRowActions category={category} onDelete={onDeleted} />
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
