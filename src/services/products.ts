import axios from 'axios';
import { prepareImage } from '@/lib/prepareImage';
import type { ProductInfo, ProductSearchResponse, QueryParams } from '@/types/product';

const api = axios.create({ baseURL: '/api', timeout: 30000 });

export async function searchProducts(
  params: QueryParams,
  signal?: AbortSignal
): Promise<ProductSearchResponse> {
  return (await api.get<ProductSearchResponse>('/images/search', { params, signal })).data;
}

export async function getProduct(id: string, signal?: AbortSignal): Promise<ProductInfo> {
  return (await api.get<ProductInfo>(`/images/${id}?details=true`, { signal })).data;
}

export async function deleteProduct(id: string) {
  await api.delete(`/images/${id}`);
}

export async function deleteProducts(ids: string[]) {
  await api.delete('/images', { data: { image_ids: ids } });
}

async function prepareUpload(data: FormData) {
  const file = data.get('image');
  if (file instanceof File) data.set('image', await prepareImage(file));
  return data;
}

export async function createProduct(data: FormData) {
  await api.post('/images/upload', await prepareUpload(data));
}

export async function updateProduct(id: string, data: FormData) {
  await api.put(`/images/${id}`, await prepareUpload(data));
}
