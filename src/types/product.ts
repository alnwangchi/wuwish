export enum BusinessType {
  Rent = 'rent'
}

// Product codes may have leading zeroes. The API also preserves the original price text.
export interface ProductDetail {
  business_type: BusinessType;
  category: string;
  title: string;
  name: string;
  number?: string;
  depot?: string;
  content?: string;
  price?: string;
  status?: string;
}

export interface ProductInfo {
  image_id: string;
  image_path: string;
  info: ProductDetail;
}

export interface ProductSearchResponse {
  results: ProductInfo[];
  total_count: number;
}

export type SearchField = 'title' | 'name' | 'number' | 'depot' | 'category';

export type QueryParams = Partial<Pick<ProductDetail, SearchField | 'business_type'>> & {
  page_size: number;
  page_number: number;
  is_random?: boolean;
  newest?: boolean;
  is_search_bar?: boolean;
};

export interface ProductStats {
  total: number;
  multiple: number;
  categories: Record<string, number>;
}
