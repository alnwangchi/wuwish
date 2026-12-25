'use client';
import QueryError from '@/features/catalog/QueryError';
import Link from 'next/link';
import { detail_bg, relative_bg } from '@/lib/siteImages';
import React from 'react';
import Image from 'next/image';
import DetailCard from '@/features/catalog/DetailCard';
import ProductGrid from '@/features/catalog/ProductGrid';
import { useParams } from 'next/navigation';
import { useProductDetail, useRelatedProducts } from '@/features/catalog/useProductDetail';
import Breadcrumb from '@/components/Breadcrumb';
import { enToNameMap } from '@/constants/categories';
import LoadingSpinner from '@/components/LoadingSpinner';
import { BreadcrumbJsonLd } from '@/seo/json-ld';

const RentalDetailPage = () => {
  const { category, clothId } = useParams() as { category: string; clothId: string };
  const { data: product, isError, refetch } = useProductDetail(clothId);
  const clothDetail = product?.info;
  const related = useRelatedProducts(category, clothDetail?.title);

  if (isError && !product) return <QueryError retry={refetch} />;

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
      title: (
        <Link className="breadcrumb" href={`/product-rent/${category}`}>
          {enToNameMap[category as string]}
        </Link>
      )
    },
    {
      title: <span className="text-white">{clothDetail?.name}</span>
    }
  ];

  // 為 SEO 準備麵包屑資料
  const breadcrumbSeoItems = [
    { name: '首頁', url: 'https://www.wuwish.com.tw/' },
    { name: '服裝租借', url: 'https://www.wuwish.com.tw/product-rent' },
    {
      name: enToNameMap[category as string] || '',
      url: `https://www.wuwish.com.tw/product-rent/${category}`
    },
    {
      name: clothDetail?.name || '',
      url: `https://www.wuwish.com.tw/product-rent/${category}/${clothId}`
    }
  ];

  return (
    <>
      <BreadcrumbJsonLd items={breadcrumbSeoItems} />
      <div>
        <div className="container">
          <Breadcrumb items={breadcrumbItems} />
        </div>
        <div className="container flex flex-col gap-4 pb-10 sm:flex-row">
          {product ? <DetailCard src={product.image_path} data={product.info} /> : <LoadingSpinner />}
        </div>
        <div className="relative">
          <Image src={detail_bg} alt="detail_bg" />
          <div className="absolute left-2/4 top-1/4 -translate-x-1/2 -translate-y-1/2">
            <Image src={relative_bg} width={400} alt="relative_bg" />
            <p className="ab-center whitespace-nowrap font-cubic text-clamp1 text-white">
              相關推薦
            </p>
          </div>
        </div>
        {related.isError ? (
          <QueryError retry={related.refetch} />
        ) : (
          <ProductGrid products={related.data ?? []} category={category} />
        )}
      </div>
    </>
  );
};

export default RentalDetailPage;
