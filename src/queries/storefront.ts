import { queryOptions, type QueryClient } from '@tanstack/react-query';
import { getBanners } from '@/services/banners';
import { getProduct, getProductStats, searchProducts } from '@/services/products';
import type { QueryParams } from '@/types/product';

const products = ['products'] as const;
const banners = ['banners'] as const;

export function productListOptions(params: QueryParams, audience: 'catalog' | 'admin' = 'catalog') {
  const transient = audience === 'admin' || params.is_random;
  return queryOptions({
    queryKey: [...products, audience, 'list', params],
    queryFn: ({ signal }) => searchProducts(params, signal),
    staleTime: transient ? 0 : 30_000,
    gcTime: transient ? 0 : 300_000
  });
}

export function productOptions(id: string) {
  return queryOptions({
    queryKey: [...products, 'catalog', 'detail', id],
    queryFn: ({ signal }) => getProduct(id, signal),
    staleTime: 30_000
  });
}

export const productStatsOptions = queryOptions({
  queryKey: [...products, 'admin', 'stats'],
  queryFn: ({ signal }) => getProductStats(signal),
  staleTime: 0,
  gcTime: 0,
  refetchOnWindowFocus: true
});

export const bannerOptions = queryOptions({
  queryKey: banners,
  queryFn: ({ signal }) => getBanners(signal),
  staleTime: 60_000
});

// Discard obsolete inactive pages, including signed URLs. Refresh only mounted consumers.
export async function refreshAfterWrite(client: QueryClient, resource: 'products' | 'banners') {
  const queryKey = resource === 'products' ? products : banners;
  await client.cancelQueries({ queryKey });
  client.removeQueries({ queryKey, type: 'inactive' });
  await client.invalidateQueries({ queryKey });
}
