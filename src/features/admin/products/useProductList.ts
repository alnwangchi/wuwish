import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { productListOptions } from '@/queries/storefront';
import { BusinessType, type SearchField } from '@/types/product';

const pageSize = 10;

export function useProductList(initialPage: number) {
  const [query, setQuery] = useState<{ field: SearchField; value?: string; page: number }>({
    field: 'title',
    page: initialPage
  });
  const { data, isFetching, isError, refetch } = useQuery(
    productListOptions(
      {
        page_size: pageSize,
        page_number: query.page,
        business_type: BusinessType.Rent,
        [query.field]: query.value
      },
      'admin'
    )
  );

  function search(field: SearchField, input?: string) {
    const value = input?.trim() || undefined;
    if (query.page === 1 && query.field === field && query.value === value) {
      void refetch();
    } else {
      setQuery({ field, value, page: 1 });
    }
  }

  return {
    products: data?.results ?? [],
    total: data?.total_count ?? 0,
    loading: isFetching,
    isError,
    retry: refetch,
    page: query.page,
    pageSize,
    search,
    goToPage: (page: number) => setQuery((previous) => ({ ...previous, page }))
  };
}
