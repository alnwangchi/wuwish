/* eslint-disable @next/next/no-img-element */
'use client';

import { useQueryClient } from '@tanstack/react-query';
import { refreshAfterWrite } from '@/queries/storefront';
import { yupResolver } from '@hookform/resolvers/yup';
import { Button, Card, message } from 'antd';
import type { ChangeEvent } from 'react';
import { FormProvider, useForm } from 'react-hook-form';
import { useImagePreview } from '@/hooks/useImagePreview';
import { createProduct } from '@/services/products';
import { BusinessType } from '@/types/product';
import { createSchema, productFormData, type CreateValues } from './productForm';
import ProductFormFields, { imageFormats } from './ProductFormFields';

export default function ProductUpload() {
  const client = useQueryClient();
  const form = useForm({
    resolver: yupResolver(createSchema),
    defaultValues: { business_type: BusinessType.Rent, category: [] }
  });
  const {
    register,
    resetField,
    handleSubmit,
    clearErrors,
    formState: { errors, isSubmitting }
  } = form;
  const { preview, show, clear } = useImagePreview();

  function chooseImage(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    if (!file) return message.error('預覽圖片失敗!');
    show(file);
    clearErrors('image');
  }

  async function submit(values: CreateValues) {
    try {
      await createProduct(productFormData(values, values.image[0]));
      await refreshAfterWrite(client, 'products');
      clear();
      resetField('image');
      message.success('上傳成功');
    } catch {
      message.error('上傳失敗');
    }
  }

  return (
    <div className="container grid grid-cols-2 gap-4 p-4">
      <Card variant="borderless" className="w-full">
        <FormProvider {...form}>
          <form onSubmit={handleSubmit(submit)} className="flex flex-col">
            <ProductFormFields depotLabel="倉庫" />
            <div className="mb-4">
              <label className="labelText-required labelText">上傳圖片</label>
              <input
                type="file"
                accept={imageFormats}
                {...register('image', { onChange: chooseImage })}
              />
              {errors.image && <p className="errorInput">{errors.image.message}</p>}
            </div>
            <Button
              htmlType="submit"
              className="self-end bg-blue-900"
              type="primary"
              loading={isSubmitting}
            >
              {isSubmitting ? '上傳中' : '提交'}
            </Button>
          </form>
        </FormProvider>
      </Card>
      <div className="flex flex-col gap-4">
        <label className="text-white">預覽圖片</label>
        <div className="flex-1 border border-white">
          {preview && <img src={preview} alt="image" />}
        </div>
      </div>
    </div>
  );
}
