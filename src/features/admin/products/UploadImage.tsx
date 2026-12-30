/* eslint-disable @next/next/no-img-element */
import { useState } from 'react';
import { useController, useFormContext } from 'react-hook-form';
import { FiUploadCloud, FiTrash2, FiRefreshCw } from 'react-icons/fi';
import { useImagePreview } from '@/hooks/useImagePreview';
import { imageFormats } from './ProductFormFields';
import type { ProductFields } from './productForm';

export default function UploadImage({
  disabled,
  originalImage
}: {
  disabled: boolean;
  originalImage?: string;
}) {
  const {
    control,
    setValue,
    resetField,
    setError,
    formState: { errors }
  } = useFormContext<ProductFields>();
  const { field } = useController({ control, name: 'image' });
  const file = field.value?.[0];
  const { preview, show, clear } = useImagePreview();
  const [dragging, setDragging] = useState(false);

  function remove() {
    resetField('image');
    clear();
  }

  function choose(files: FileList | null) {
    if (disabled || !files?.length) return;
    const next = files[0];
    let reason = '';
    if (files.length !== 1) reason = '一次請選擇一張圖片';
    else if (!/\.(jpe?g|png|gif|webp|bmp|svg)$/i.test(next.name) || !next.size)
      reason = '請選擇有效的圖片檔案';
    else if (/\.gif$/i.test(next.name) && next.size > 4194304) reason = 'GIF 圖片不得超過 4 MB';
    if (reason) {
      remove();
      setError('image', { message: reason });
      return;
    }
    setValue('image', [next], { shouldDirty: true, shouldValidate: true });
    show(next);
  }

  return (
    <div>
      <div className="mb-2 flex items-center justify-between text-sm font-semibold">
        <label htmlFor="product-image">
          商品圖片 {!originalImage && <span className="text-red-600">*</span>}
        </label>
        {(file || (originalImage && errors.image)) && (
          <button
            type="button"
            disabled={disabled}
            onClick={remove}
            className="flex items-center gap-1 text-xs text-red-700 hover:underline"
          >
            {originalImage ? <FiRefreshCw /> : <FiTrash2 />}
            {originalImage ? '還原原圖' : '移除圖片'}
          </button>
        )}
      </div>
      <label
        htmlFor="product-image"
        onDragOver={(event) => {
          event.preventDefault();
          if (!disabled) setDragging(true);
        }}
        onDragLeave={() => setDragging(false)}
        onDrop={(event) => {
          event.preventDefault();
          setDragging(false);
          choose(event.dataTransfer.files);
        }}
        className={`relative flex min-h-40 cursor-pointer items-center justify-center rounded-xl border-2 border-dashed p-3 text-center transition-colors focus-within:ring-2 focus-within:ring-blue-600 hover:border-blue-500 ${dragging ? 'border-blue-600 bg-blue-50' : errors.image ? 'border-red-300 bg-red-50' : 'border-slate-300 bg-slate-50'}`}
      >
        <input
          name={field.name}
          type="file"
          id="product-image"
          disabled={disabled}
          accept={imageFormats}
          className="sr-only"
          onChange={(event) => {
            choose(event.currentTarget.files);
            event.currentTarget.value = '';
          }}
        />
        {preview && file ? (
          <div className="pointer-events-none flex w-full min-w-0 items-center gap-4 text-left">
            <img
              key={preview}
              src={preview}
              alt="商品預覽"
              onError={() => {
                remove();
                setError('image', { message: '圖片無法讀取，請重新選擇' });
              }}
              className="h-32 w-2/5 rounded-lg bg-white object-contain"
            />
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm font-semibold">{file.name}</p>
              <p className="mt-1 text-xs text-slate-500">
                {Math.max(1, Math.round(file.size / 1024)).toLocaleString('zh-TW')} KB
              </p>
              <span className="mt-4 flex items-center gap-2 text-sm font-medium text-blue-700">
                <FiRefreshCw />
                更換圖片
              </span>
            </div>
          </div>
        ) : originalImage ? (
          <div className="pointer-events-none flex w-full min-w-0 items-center gap-4 text-left">
            <img
              src={originalImage}
              alt="目前商品圖片"
              className="h-32 w-2/5 rounded-lg bg-white object-contain"
            />
            <div className="min-w-0 flex-1">
              <span className="flex items-center gap-2 text-sm font-semibold text-blue-700">
                <FiRefreshCw aria-hidden="true" />
                點選更換圖片
              </span>
              <p className="mt-1 text-sm">或拖曳圖片到這裡</p>
              <p className="mt-2 text-xs text-slate-500">未選新圖時會保留原圖</p>
            </div>
          </div>
        ) : (
          <div className="pointer-events-none flex flex-col items-center gap-2">
            <FiUploadCloud className="text-3xl text-blue-600" aria-hidden="true" />
            <span className="text-sm font-medium">
              <span className="text-blue-700">選擇圖片</span> 或拖曳檔案到這裡
            </span>
            <span className="text-xs leading-5 text-slate-500">
              JPG、PNG、WebP、SVG、BMP、GIF
              <br />
              大圖會自動壓縮，GIF 限 4 MB 以內
            </span>
          </div>
        )}
      </label>
      {errors.image && (
        <p role="alert" className="mt-1 text-sm text-red-700">
          {errors.image.message}
        </p>
      )}
    </div>
  );
}
