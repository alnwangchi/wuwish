'use client';

import { useQuery } from '@tanstack/react-query';
import { productListOptions } from '@/queries/storefront';
import { pageQuery, type Collection } from './queries';

export function useCatalogPage(collection: Collection, value: string, currentPage: number) {
  return useQuery({
    ...productListOptions(pageQuery(collection, value, currentPage)),
    enabled: collection !== 'keyword' || Boolean(value)
  });
}
