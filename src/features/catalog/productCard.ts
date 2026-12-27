import slugify from 'slugify';
import { categoryTransformer } from '@/constants/categories';
import type { ProductInfo } from '@/types/product';

export const generateImgAlt = (
  prefix: string,
  category: string,
  title: string,
  name: string
): string => {
  return `${prefix}${categoryTransformer(category)}類別裡${title}所穿的${name}服裝!`;
};

// Category and related results retain the current route. Search uses the first listed category.
export function productCard({ info, image_id }: ProductInfo, currentCategory?: string) {
  const isSearch = currentCategory === undefined;
  const category = isSearch ? info.category.split(',')[0] : info.category;
  const slug = currentCategory ?? slugify(category, { lower: true });
  return {
    href: `/product-rent/${slug}/${image_id}`,
    alt: generateImgAlt(isSearch ? '服裝' : '服裝租借 ', category, info.title, info.name)
  };
}
