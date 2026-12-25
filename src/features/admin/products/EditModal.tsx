/* eslint-disable @next/next/no-img-element */
import { useQueryClient } from '@tanstack/react-query';
import { refreshAfterWrite } from '@/queries/storefront';
import { yupResolver } from '@hookform/resolvers/yup';
import { message, Modal } from 'antd';
import Image from 'next/image';
import { useState } from 'react';
import { FormProvider, useForm } from 'react-hook-form';
import { useImagePreview } from '@/hooks/useImagePreview';
import { updateProduct } from '@/services/products';
import { BusinessType, type ProductInfo } from '@/types/product';
import { editDefaults, editSchema, productFormData, type ProductFields } from './productForm';
import ProductFormFields, { imageFormats } from './ProductFormFields';

interface EditModalProps {
  product: ProductInfo;
  onClose: () => void;
  onSaved: () => void;
}

export default function EditModal({ product, onClose, onSaved }: EditModalProps) {
  const client = useQueryClient();
  const form = useForm({ resolver: yupResolver(editSchema), defaultValues: editDefaults(product) });
  const {
    register,
    handleSubmit,
    formState: { isDirty, isSubmitting }
  } = form;
  const [file, setFile] = useState<File>();
  const { preview, show } = useImagePreview();
  const changed = isDirty || Boolean(file);

  async function submit(values: ProductFields) {
    try {
      await updateProduct(product.image_id, productFormData(values, file));
      await refreshAfterWrite(client, 'products');
      message.success('產品更新成功');
      onSaved();
    } catch {
      message.error('更新產品失敗，請重試');
    }
  }

  return (
    <Modal
      open
      onOk={handleSubmit(submit)}
      onCancel={onClose}
      confirmLoading={isSubmitting}
      okButtonProps={{ className: changed ? 'bg-blue-900' : '', disabled: !changed }}
      okText={changed ? '更新' : '沒有變更'}
    >
      <div className="flex gap-3">
        <FormProvider {...form}>
          <form className="flex w-3/6 flex-col">
            <div className="mb-4 flex flex-col">
              <p className="labelText-required labelText">商業類型（business type）</p>
              <div className="flex gap-4 py-2">
                <label>
                  <input
                    disabled
                    type="radio"
                    value={BusinessType.Rent}
                    {...register('business_type')}
                  />
                  <span className="pl-2">租借</span>
                </label>
              </div>
            </div>
            <ProductFormFields depotLabel="庫位" />
            <div className="mb-4">
              <label className="labelText-required labelText">上傳圖片</label>
              <input
                type="file"
                accept={imageFormats}
                className="text-white"
                onChange={(event) => {
                  const next = event.target.files?.[0];
                  if (!next) return message.error('預覽圖片失敗!');
                  setFile(next);
                  show(next);
                }}
              />
            </div>
          </form>
        </FormProvider>
        <div className="f-center grow">
          {preview ? (
            <img src={preview} alt="image" />
          ) : (
            <Image width={500} height={500} unoptimized src={product.image_path} alt="imageUrl" />
          )}
        </div>
      </div>
      <div className="mt-2 text-sm text-gray-500">
        表單狀態：{changed ? '已變更' : '未變更'}
        {isDirty && <span> | 表單欄位已變更</span>}
        {file && <span> | 圖片已變更</span>}
      </div>
    </Modal>
  );
}
