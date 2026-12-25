'use client';
import QueryError from '@/features/catalog/QueryError';
import Link from 'next/link';
import Breadcrumb from '@/components/Breadcrumb';
import Pagination from '@/features/catalog/Pagination';
import ProductGrid from '@/features/catalog/ProductGrid';
import { useCatalogPage } from '@/features/catalog/useCatalogPage';
import type { PaginationProps } from 'antd';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { BreadcrumbJsonLd } from '@/seo/json-ld';
import { enToNameMap } from '@/constants/categories';
import ClothEmpty from '@/features/catalog/ClothEmpty';
import LoadingSpinner from '@/components/LoadingSpinner';

const RentalCategoryPage = () => {
  const router = useRouter();
  const pathname = usePathname();
  const category = pathname.split('/').at(-1) ?? '';
  const searchParams = useSearchParams();
  const currentPage = Number(searchParams.get('page') || 1);
  const { data: result, isError, refetch, isLoading } = useCatalogPage('category', category, currentPage);

  const breadcrumbItems = [
    {
      title: (
        <Link className="breadcrumb" href="/">
          首頁
        </Link>
      )
    },
    {
      title: (
        <Link className="breadcrumb" href="/product-rent">
          服裝租借
        </Link>
      )
    },
    {
      title: <span className="text-white">{enToNameMap[category as string]}</span>
    }
  ];

  // 為 SEO 準備麵包屑資料
  const breadcrumbSeoItems = [
    { name: '首頁', url: 'https://www.wuwish.com.tw/' },
    { name: '服裝租借', url: 'https://www.wuwish.com.tw/product-rent' },
    {
      name: enToNameMap[category as string] || '',
      url: `https://www.wuwish.com.tw/product-rent/${category}`
    }
  ];

  const onChange: PaginationProps['onChange'] = (page) => {
    router.push(`${pathname}?page=${page}`);
  };

  if (isError && !result) return <QueryError retry={refetch} />;

  if (isLoading || !result) {
    return <LoadingSpinner />;
  }

  if (!result.results.length) {
    return <ClothEmpty />;
  }

  return (
    <>
      <BreadcrumbJsonLd items={breadcrumbSeoItems} />
      <div className="container">
        <Breadcrumb items={breadcrumbItems} />
      </div>
      <ProductGrid products={result.results} category={category}>
        <Pagination current={currentPage} onChange={onChange} total={result.total_count} />
      </ProductGrid>
    </>
  );
};

export default RentalCategoryPage;
