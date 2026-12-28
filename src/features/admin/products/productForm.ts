import * as yup from 'yup';
import { BusinessType, type ProductInfo } from '@/types/product';

export const editSchema = yup.object({
  business_type: yup.string().required(),
  name: yup.string().required('名稱是必填欄位'),
  title: yup.string().required('劇名是必填欄位'),
  number: yup.string(),
  depot: yup.string(),
  category: yup
    .array()
    .of(yup.string().required())
    .min(1, '類別是必填欄位')
    .max(4, '最多選擇四個類別')
    .required('類別是必填欄位')
});

export const createSchema = editSchema.shape({
  name: yup.string().trim().required('名稱是必填欄位').max(500, '名稱最多 500 字'),
  title: yup.string().trim().required('劇名是必填欄位').max(500, '劇名最多 500 字'),
  image: yup
    .mixed<File[]>()
    .required('請上傳圖片')
    .test('image', '請上傳圖片', (files) => files.length > 0)
});

export type ProductFields = yup.InferType<typeof editSchema>;
export type CreateValues = yup.InferType<typeof createSchema>;

export function editDefaults({ info }: ProductInfo) {
  const { category, name, title, number, depot, business_type } = info;
  return {
    business_type,
    category: category.split(','),
    name,
    title,
    number,
    depot
  } satisfies ProductFields;
}

// Send only fields displayed in this form. Omission keeps the original image and metadata.
export function productFormData(values: ProductFields, image?: File) {
  const data = new FormData();
  data.set('business_type', BusinessType.Rent);
  data.set('category', values.category.join(','));
  for (const field of ['name', 'title', 'number', 'depot'] as const) {
    const value = values[field];
    if (value !== undefined) data.set(field, value);
  }
  if (image) data.set('image', image);
  return data;
}
