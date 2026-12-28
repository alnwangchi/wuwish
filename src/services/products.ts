import { prepareImage } from '@/lib/prepareImage';
import type {
  ProductInfo,
  ProductSearchResponse,
  ProductStats,
  QueryParams
} from '@/types/product';

async function images(path: string, options: RequestInit = {}) {
  const timeout = AbortSignal.timeout(30_000);
  const signal = options.signal;
  const requestSignal =
    signal && typeof AbortSignal.any === 'function'
      ? AbortSignal.any([signal, timeout])
      : (signal ?? timeout);
  const response = await fetch('/api/images' + path, {
    ...options,
    signal: requestSignal
  });
  if (!response.ok) throw new Error('商品請求失敗');
  return response;
}

export async function searchProducts(
  params: QueryParams,
  signal?: AbortSignal
): Promise<ProductSearchResponse> {
  const query = new URLSearchParams();
  for (const [name, value] of Object.entries(params)) {
    if (value !== undefined) query.set(name, String(value));
  }
  return (await images('/search?' + query, { signal })).json();
}

export async function getProduct(id: string, signal?: AbortSignal): Promise<ProductInfo> {
  return (await images('/' + encodeURIComponent(id) + '?details=true', { signal })).json();
}

export async function deleteProduct(id: string) {
  await images('/' + encodeURIComponent(id), { method: 'DELETE' });
}

export async function deleteProducts(ids: string[]) {
  await images('', {
    method: 'DELETE',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ image_ids: ids })
  });
}

async function prepareUpload(data: FormData) {
  const file = data.get('image');
  if (file instanceof File) data.set('image', await prepareImage(file));
  return data;
}

export async function createProduct(data: FormData) {
  await images('/upload', { method: 'POST', body: await prepareUpload(data) });
}

export async function updateProduct(id: string, data: FormData) {
  await images('/' + encodeURIComponent(id), { method: 'PUT', body: await prepareUpload(data) });
}

export async function getProductStats(signal: AbortSignal): Promise<ProductStats> {
  const response = await fetch('/api/admin/product-stats', { signal, cache: 'no-store' });
  if (!response.ok) throw new Error('商品統計讀取失敗');
  return response.json();
}
