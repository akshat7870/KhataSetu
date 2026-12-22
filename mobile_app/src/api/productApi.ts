import { apiClient } from './client';
import type { ProductFormPayload } from '../types';
import type { ServerProductPayload } from './billingApi';

export interface LocalPickedImageAsset {
  uri: string;
  fileName?: string | null;
  mimeType?: string | null;
}

export async function createProduct(payload: ProductFormPayload): Promise<ServerProductPayload> {
  const response = await apiClient.post<{ product: ServerProductPayload }>('/products', payload);

  return response.data.product;
}

export async function updateProduct(
  productId: number,
  payload: Partial<ProductFormPayload>
): Promise<ServerProductPayload> {
  const response = await apiClient.put<{ product: ServerProductPayload }>(
    `/products/${productId}`,
    payload
  );

  return response.data.product;
}

export async function deleteProduct(productId: number): Promise<void> {
  await apiClient.delete(`/products/${productId}`);
}

export async function uploadProductImages(
  productId: number,
  assets: LocalPickedImageAsset[]
): Promise<ServerProductPayload> {
  const formData = new FormData();

  assets.forEach((asset, index) => {
    const fileType = asset.mimeType ?? 'image/jpeg';
    const extension = fileType.includes('png') ? 'png' : fileType.includes('webp') ? 'webp' : 'jpg';
    const fileName = asset.fileName ?? `product_${productId}_${Date.now()}_${index}.${extension}`;

    formData.append('images[]', {
      uri: asset.uri,
      name: fileName,
      type: fileType,
    } as unknown as Blob);
  });

  const response = await apiClient.post<{ product: ServerProductPayload }>(
    `/products/${productId}/images`,
    formData,
    {
      headers: {
        'Content-Type': 'multipart/form-data',
      },
    }
  );

  return response.data.product;
}

export async function setPrimaryProductImage(
  productId: number,
  imageId: number
): Promise<ServerProductPayload> {
  const response = await apiClient.patch<{ product: ServerProductPayload }>(
    `/products/${productId}/images/${imageId}/primary`
  );

  return response.data.product;
}

export async function deleteProductImage(
  productId: number,
  imageId: number
): Promise<ServerProductPayload> {
  const response = await apiClient.delete<{ product: ServerProductPayload }>(
    `/products/${productId}/images/${imageId}`
  );

  return response.data.product;
}
