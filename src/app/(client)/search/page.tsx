'use client';
import QueryError from '@/features/catalog/QueryError';
import LoadingSpinner from '@/components/LoadingSpinner';
import Link from 'next/link';
import Breadcrumb from '@/components/Breadcrumb';
import Pagination from '@/features/catalog/Pagination';
import ProductGrid from '@/features/catalog/ProductGrid';
import { useCatalogPage } from '@/features/catalog/useCatalogPage';
import type { PaginationProps } from 'antd';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { BreadcrumbJsonLd } from '@/seo/json-ld';

const SearchPage = () => {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const keyword = searchParams.get('keyword') || '';
  const currentPage = Number(searchParams.get('page') || 1);
  const { data: result, isError, refetch, isLoading } = useCatalogPage('keyword', keyword, currentPage);

  const onChange: PaginationProps['onChange'] = (page) => {
    router.push(`${pathname}?keyword=${encodeURIComponent(keyword)}&page=${page}`);
  };

  const breadcrumbItems = [
    {
      title: (
        <Link className="breadcrumb" href="/">
          首頁
        </Link>
      )
    },
    {
      title: <span className="text-white">搜尋結果</span>
    }
  ];

  // 為 SEO 準備麵包屑資料
  const breadcrumbSeoItems = [
    { name: '首頁', url: 'https://www.wuwish.com.tw/' },
    { name: '搜尋結果', url: `https://www.wuwish.com.tw/search?keyword=${keyword}` }
  ];

  if (isError && !result) return <QueryError retry={refetch} />;
  if (isLoading) return <LoadingSpinner />;

  if (!result?.results.length) {
    return (
      <>
        <BreadcrumbJsonLd items={breadcrumbSeoItems} />
        <div className="container">
          <Breadcrumb items={breadcrumbItems} />
        </div>
        <div className="mid-fill f-center text-white">部分服裝尚未更新請至IG/FB詢問</div>
      </>
    );
  }

  return (
    <>
      <BreadcrumbJsonLd items={breadcrumbSeoItems} />
      <div className="container">
        <Breadcrumb items={breadcrumbItems} />
      </div>
      <ProductGrid products={result.results} className="pt-4">
        <Pagination current={currentPage} onChange={onChange} total={result.total_count} />
      </ProductGrid>
    </>
  );
};

export default SearchPage;
