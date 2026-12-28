import { Select } from 'antd';
import { Controller, useFormContext } from 'react-hook-form';
import InputField from '@/components/InputField';
import { categoryOptions } from '@/constants/categories';
import type { ProductFields } from './productForm';

export const imageFormats = '.jpg, .jpeg, .png, .gif, .webp, .svg, .bmp';

export default function ProductFormFields({
  depotLabel,
  upload = false
}: {
  depotLabel: string;
  upload?: boolean;
}) {
  const {
    control,
    register,
    formState: { errors, isSubmitting }
  } = useFormContext<ProductFields>();
  const fields = [
    { name: 'title', label: '劇名', placeholder: '七龍珠', required: true },
    { name: 'name', label: '名稱', placeholder: '孫悟空', required: true },
    { name: 'number', label: '編號', placeholder: 'B2201', required: false },
    { name: 'depot', label: depotLabel, placeholder: '主倉庫', required: false }
  ] as const;

  if (upload)
    return (
      <>
        <div>
          <div className="mb-2 flex justify-between text-sm">
            <label htmlFor="upload-category" className="font-semibold">
              商品分類 <span className="text-red-600">*</span>
            </label>
            <span className="text-xs text-slate-500">最多選 4 類</span>
          </div>
          <Controller
            name="category"
            control={control}
            render={({ field }) => (
              <Select
                {...field}
                id="upload-category"
                className="w-full"
                mode="multiple"
                size="large"
                showSearch={{ optionFilterProp: 'label' }}
                allowClear
                placeholder="搜尋或選擇分類"
                maxCount={4}
                options={categoryOptions}
                status={errors.category ? 'error' : undefined}
                disabled={isSubmitting}
              />
            )}
          />
          {errors.category && (
            <p role="alert" className="mt-1 text-sm text-red-700">
              {errors.category.message}
            </p>
          )}
        </div>
        <div className="grid gap-4 sm:grid-cols-2">
          {fields.map(({ name, label, placeholder, required }) => (
            <div key={name}>
              <label className="mb-2 block text-sm font-semibold" htmlFor={'upload-' + name}>
                {name === 'name' ? '商品名稱' : label}{' '}
                {required && <span className="text-red-600">*</span>}
              </label>
              <input
                id={'upload-' + name}
                {...register(name)}
                maxLength={500}
                aria-invalid={!!errors[name]}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-base outline-none focus:border-blue-600 focus:ring-2 focus:ring-blue-100 aria-invalid:border-red-500"
                placeholder={'例：' + placeholder}
              />
              {errors[name] && (
                <p role="alert" className="mt-1 text-sm text-red-700">
                  {errors[name].message}
                </p>
              )}
            </div>
          ))}
        </div>
      </>
    );

  return (
    <>
      <div className="mb-4">
        <label className="labelText-required labelText">類別</label>
        <Controller
          name="category"
          control={control}
          render={({ field }) => (
            <Select
              className="w-full"
              mode="multiple"
              allowClear
              placeholder="Please select"
              maxCount={4}
              options={categoryOptions}
              value={field.value}
              onChange={field.onChange}
            />
          )}
        />
        {errors.category && <p className="errorInput">{errors.category.message}</p>}
      </div>
      {fields.map(({ name, ...props }) => (
        <Controller
          key={name}
          control={control}
          name={name}
          render={({ field, fieldState }) => (
            <InputField {...props} field={field} fieldState={fieldState} />
          )}
        />
      ))}
    </>
  );
}
