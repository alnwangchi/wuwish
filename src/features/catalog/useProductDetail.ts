'use client';

import { useQuery } from '@tanstack/react-query';
import { productListOptions, productOptions } from '@/queries/storefront';
import { BusinessType } from '@/types/product';

export function useProductDetail(id: string) {
  return useQuery(productOptions(id));
}

export function useRelatedProducts(category: string, title?: string) {
  // Wait for the product instead of issuing a second, unfiltered recommendation query.
  return useQuery({
    ...productListOptions({
      business_type: BusinessType.Rent,
      page_number: 1,
      page_size: 10,
      category,
      title,
      is_random: true
    }),
    enabled: title !== undefined,
    select: (data) => data.results
  });
}
