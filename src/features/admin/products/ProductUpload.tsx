'use client';

import { useQueryClient } from '@tanstack/react-query';
import { refreshAfterWrite } from '@/queries/storefront';
import { yupResolver } from '@hookform/resolvers/yup';
import { useState } from 'react';
import { FormProvider, useForm } from 'react-hook-form';
import { FiPlusCircle, FiUpload } from 'react-icons/fi';
import { createProduct } from '@/services/products';
import { BusinessType } from '@/types/product';
import { createSchema, productFormData, type CreateValues } from './productForm';
import ProductFormFields from './ProductFormFields';
import ProductStats from './ProductStats';
import UploadImage from './UploadImage';

export default function ProductUpload() {
  const client = useQueryClient();
  const form = useForm({
    resolver: yupResolver(createSchema),
    defaultValues: {
      business_type: BusinessType.Rent,
      category: [],
      image: [],
      name: '',
      title: '',
      number: '',
      depot: ''
    }
  });
  const [keep, setKeep] = useState(true);
  const [notice, setNotice] = useState<{ success: boolean; text: string }>();
  const {
    reset,
    resetField,
    handleSubmit,
    formState: { isSubmitting }
  } = form;

  async function submit(values: CreateValues) {
    try {
      await createProduct(productFormData(values, values.image[0]));
    } catch (error) {
      setNotice({
        success: false,
        text:
          error instanceof Error && error.name === 'TimeoutError'
            ? '連線逾時，請先檢查商品列表再重試，避免重複上架。'
            : '上傳失敗，請確認登入狀態、圖片和商品資料後再試。'
      });
      return;
    }
    if (keep) resetField('image');
    else reset();
    setNotice({ success: true, text: `「${values.name}」已上架。` });
    void refreshAfterWrite(client, 'products');
  }

  return (
    <div className="container grid min-w-0 grid-cols-1 items-stretch gap-5 pb-10 lg:grid-cols-[1.2fr_1fr]">
      <section className="min-w-0 rounded-2xl bg-white p-5 text-slate-900 shadow-sm md:p-6">
        <div className="mb-5 flex items-center justify-between">
          <h1 className="flex items-center gap-2 text-xl font-bold">
            <FiPlusCircle aria-hidden="true" className="text-blue-700" />
            上傳商品
          </h1>
          <span className="text-xs text-slate-500">
            <span className="text-red-600">*</span> 必填欄位
          </span>
        </div>
        <FormProvider {...form}>
          <form noValidate onSubmit={handleSubmit(submit, () => setNotice(undefined))}>
            <fieldset disabled={isSubmitting} className="min-w-0 space-y-4">
              <UploadImage disabled={isSubmitting} />
              <ProductFormFields depotLabel="庫位" upload />
              <label className="flex items-center gap-2 text-sm text-slate-600">
                <input
                  type="checkbox"
                  checked={keep}
                  onChange={(e) => setKeep(e.target.checked)}
                  className="size-4 accent-blue-700"
                />
                上傳後保留文字和分類，方便連續上架
              </label>
              {notice && (
                <p
                  role={notice.success ? 'status' : 'alert'}
                  className={`rounded-lg p-3 text-sm break-all ${notice.success ? 'bg-emerald-50 text-emerald-800' : 'bg-red-50 text-red-800'}`}
                >
                  {notice.text}
                </p>
              )}
              <div className="flex items-center gap-3 border-t border-slate-100 pt-4">
                <button
                  type="button"
                  onClick={() => {
                    reset();
                    setNotice(undefined);
                  }}
                  className="rounded-lg border border-slate-300 px-4 py-2.5 text-sm font-semibold hover:bg-slate-50"
                >
                  清空表單
                </button>
                <button
                  type="submit"
                  disabled={isSubmitting}
                  className="flex flex-1 items-center justify-center gap-2 rounded-lg bg-blue-700 px-4 py-2.5 text-sm font-semibold text-white hover:bg-blue-800 disabled:opacity-60"
                >
                  <FiUpload aria-hidden="true" />
                  {isSubmitting ? '上傳中…' : '上傳並上架'}
                </button>
              </div>
            </fieldset>
          </form>
        </FormProvider>
      </section>
      <ProductStats />
    </div>
  );
}
