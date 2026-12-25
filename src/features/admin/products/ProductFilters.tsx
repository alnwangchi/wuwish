import { Input, Select, Space } from 'antd';
import { useState } from 'react';
import { categoryOptions } from '@/constants/categories';
import type { SearchField } from '@/types/product';

const options: { value: SearchField; label: string }[] = [
  { value: 'title', label: '劇名' },
  { value: 'name', label: '名稱' },
  { value: 'number', label: '編號' },
  { value: 'depot', label: '庫位' },
  { value: 'category', label: '類別' }
];

interface ProductFiltersProps {
  onSearch: (field: SearchField, value?: string) => void;
}

export default function ProductFilters({ onSearch }: ProductFiltersProps) {
  const [field, setField] = useState<SearchField>('title');
  const [category, setCategory] = useState<string>();
  return (
    <Space.Compact className="w-full">
      <Select<SearchField> className="w-24" value={field} options={options} onSelect={setField} />
      {field !== 'category' ? (
        <Input.Search
          placeholder="請輸入查詢"
          allowClear
          className="pb-4"
          onSearch={(value) => onSearch(field, value)}
        />
      ) : (
        <Select<string>
          className="w-full"
          allowClear
          placeholder="Please select"
          options={categoryOptions}
          value={category}
          onChange={(value) => {
            setCategory(value);
            onSearch(field, value);
          }}
        />
      )}
    </Space.Compact>
  );
}
