import { useQueryClient } from '@tanstack/react-query';
import { refreshAfterWrite } from '@/queries/storefront';
import { yupResolver } from '@hookform/resolvers/yup';
import { message, Modal } from 'antd';
import { useState } from 'react';
import { FormProvider, useForm } from 'react-hook-form';
import { FiEdit3, FiSave } from 'react-icons/fi';
import { updateProduct } from '@/services/products';
import type { ProductInfo } from '@/types/product';
import { editDefaults, editSchema, productFormData, type ProductFields } from './productForm';
import ProductFormFields from './ProductFormFields';
import UploadImage from './UploadImage';

interface EditModalProps {
  product: ProductInfo;
  onClose: () => void;
  onSaved: () => void;
}

export default function EditModal({ product, onClose, onSaved }: EditModalProps) {
  const client = useQueryClient();
  const original = editDefaults(product);
  const titleRequired = Boolean(original.title.trim());
  const form = useForm({
    resolver: yupResolver(editSchema),
    context: { titleRequired },
    defaultValues: original
  });
  const {
    handleSubmit,
    formState: { isDirty, isSubmitting, errors }
  } = form;
  const [notice, setNotice] = useState('');

  async function submit(values: ProductFields) {
    if (!isDirty || isSubmitting || errors.image) return;
    setNotice('');
    try {
      await updateProduct(product.image_id, productFormData(values, values.image?.[0], original));
    } catch (error) {
      setNotice(
        error instanceof Error && error.name === 'TimeoutError'
          ? '連線逾時，請先檢查商品列表再重試。'
          : '儲存失敗，請確認登入狀態、圖片和商品資料後再試。'
      );
      return;
    }
    await refreshAfterWrite(client, 'products');
    message.success('商品更新成功');
    onSaved();
  }

  return (
    <Modal
      open
      width={680}
      centered
      footer={null}
      mask={{ closable: false }}
      closable={!isSubmitting}
      keyboard={!isSubmitting}
      onCancel={onClose}
      title={
        <span className="flex items-center gap-2 text-xl font-bold text-slate-900">
          <FiEdit3 className="text-blue-700" aria-hidden="true" />
          編輯商品
        </span>
      }
    >
      <FormProvider {...form}>
        <form noValidate onSubmit={handleSubmit(submit)} className="mt-5 text-slate-900">
          <fieldset disabled={isSubmitting} className="min-w-0 space-y-4">
            <UploadImage disabled={isSubmitting} originalImage={product.image_path} />
            <ProductFormFields titleRequired={titleRequired} />
            {notice && (
              <p role="alert" className="rounded-lg bg-red-50 p-3 text-sm text-red-800">
                {notice}
              </p>
            )}
            <div className="flex items-center gap-3 border-t border-slate-100 pt-4">
              <button
                type="button"
                onClick={onClose}
                className="rounded-lg border border-slate-300 px-4 py-2.5 text-sm font-semibold hover:bg-slate-50"
              >
                取消
              </button>
              <button
                type="submit"
                disabled={!isDirty || isSubmitting || Boolean(errors.image)}
                className="flex flex-1 items-center justify-center gap-2 rounded-lg bg-blue-700 px-4 py-2.5 text-sm font-semibold text-white hover:bg-blue-800 disabled:opacity-60"
              >
                <FiSave aria-hidden="true" />
                {isSubmitting ? '儲存中…' : '儲存變更'}
              </button>
            </div>
          </fieldset>
        </form>
      </FormProvider>
    </Modal>
  );
}
