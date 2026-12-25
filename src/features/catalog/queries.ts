import { BusinessType, type QueryParams } from '@/types/product';

export const PAGE_SIZE = 25;

export type Collection = 'category' | 'keyword';

export function pageQuery(collection: Collection, value: string, currentPage: number): QueryParams {
  const page = { page_size: PAGE_SIZE, page_number: currentPage };
  if (collection === 'keyword') {
    const keyword = value;
    return { ...page, name: keyword, title: keyword, number: keyword, is_search_bar: true };
  }
  const category = value;
  return {
    ...page,
    business_type: BusinessType.Rent,
    category,
    ...(category === 'popular-recommendations' && { newest: true })
  };
}
