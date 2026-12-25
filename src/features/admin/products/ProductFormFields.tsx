import { Select } from 'antd';
import { Controller, useFormContext } from 'react-hook-form';
import InputField from '@/components/InputField';
import { categoryOptions } from '@/constants/categories';
import type { ProductFields } from './productForm';

export const imageFormats = '.jpg, .jpeg, .png, .gif, .webp, .svg, .bmp';

export default function ProductFormFields({ depotLabel }: { depotLabel: string }) {
  const {
    control,
    formState: { errors }
  } = useFormContext<ProductFields>();
  const fields = [
    { name: 'title', label: '劇名', placeholder: '七龍珠', required: true },
    { name: 'name', label: '名稱', placeholder: '孫悟空', required: true },
    { name: 'number', label: '編號', placeholder: 'B2201', required: false },
    { name: 'depot', label: depotLabel, placeholder: '主倉庫', required: false }
  ] as const;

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
