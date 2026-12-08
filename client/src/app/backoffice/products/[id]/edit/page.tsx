'use client';

import { useEffect, useState } from 'react';
import { useParams, useRouter } from 'next/navigation';

import ProductForm from '@/components/backoffice/products/ProductForm';

import { getProduct, updateProduct } from '@/services/productService';

import type { Product, ProductFormData } from '@/types/product';

export default function EditProductPage() {
  const params = useParams();
  const router = useRouter();

  const id = params.id as string;

  const [product, setProduct] = useState<Product | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    async function loadProduct() {
      try {
        const data = await getProduct(id);
        setProduct(data);
      } catch (err) {
        console.error(err);
        alert('Failed to load product.');
      } finally {
        setLoading(false);
      }
    }

    if (id) {
      loadProduct();
    }
  }, [id]);

  async function handleSubmit(data: ProductFormData) {
    try {
      await updateProduct(id, data);

      alert('Product updated successfully.');

      router.push('/backoffice/products');
    } catch (err) {
      console.error(err);
      alert('Failed to update product.');
    }
  }

  if (loading) {
    return <p className="p-6">Loading product...</p>;
  }

  if (!product) {
    return <p className="p-6">Product not found.</p>;
  }

  return <ProductForm initialValues={product} loading={false} onSubmit={handleSubmit} />;
}
