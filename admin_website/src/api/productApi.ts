import { apiClient } from './client';
import type { Product, ProductFormPayload } from '../types';

export async function fetchProducts(): Promise<Product[]> {
  const response = await apiClient.get<{ products: Product[] }>('/products');

  return response.data.products;
}

export async function createProduct(payload: ProductFormPayload): Promise<Product> {
  const response = await apiClient.post<{ product: Product }>('/products', payload);

  return response.data.product;
}

export async function updateProduct(
  productId: number,
  payload: Partial<ProductFormPayload>
): Promise<Product> {
  const response = await apiClient.put<{ product: Product }>(`/products/${productId}`, payload);

  return response.data.product;
}

export async function deleteProduct(productId: number): Promise<void> {
  await apiClient.delete(`/products/${productId}`);
}

export async function uploadProductImages(productId: number, files: File[]): Promise<Product> {
  const formData = new FormData();
  files.forEach((file) => {
    formData.append('images[]', file);
  });

  const response = await apiClient.post<{ product: Product }>(
    `/products/${productId}/images`,
    formData,
    {
      headers: { 'Content-Type': 'multipart/form-data' },
    }
  );

  return response.data.product;
}

export async function setPrimaryProductImage(productId: number, imageId: number): Promise<Product> {
  const response = await apiClient.patch<{ product: Product }>(
    `/products/${productId}/images/${imageId}/primary`
  );

  return response.data.product;
}

export async function deleteProductImage(productId: number, imageId: number): Promise<Product> {
  const response = await apiClient.delete<{ product: Product }>(
    `/products/${productId}/images/${imageId}`
  );

  return response.data.product;
}
