import { categoryOptions } from '@/constants/categories';
import CategoryItem from './CategoryItem';

export default function CategoryGrid() {
  return (
    <section className="container grid grid-cols-2 grid-rows-4 place-items-center pb-12 sm:grid-cols-3 sm:gap-3 lg:grid-cols-5 lg:gap-5">
      {categoryOptions.map(({ label, value }) => (
        <CategoryItem
          key={value}
          text={label}
          href={`/product-rent/${value}`}
          alt={label + '按鈕'}
        />
      ))}
    </section>
  );
}
