'use client';

import { useRouter } from 'next/navigation';

import ProductForm from '@/components/backoffice/products/ProductForm';
import { createProduct } from '@/services/productService';
import { ProductFormData } from '@/types/product';

export default function NewProductPage() {
  const router = useRouter();

  async function handleSubmit(data: ProductFormData) {
    await createProduct(data);

    alert('Product created successfully.');

    router.push('/backoffice/products');
  }

  return <ProductForm loading={false} onSubmit={handleSubmit} />;
}
