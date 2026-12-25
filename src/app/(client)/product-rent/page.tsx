'use client';
import Link from 'next/link';
import CategoryItem from '@/components/CategoryItem';
import { categoryList } from '@/constance';
import React from 'react';
import slugify from 'slugify';
import CategoryContainer from '@/components/template/CategoryContainer';
import Breadcrumb from '@/components/Breadcrumb';
import { BreadcrumbJsonLd } from '@/seo/json-ld';
// import { Metadata } from 'next';

const breadcrumbItems = [
  {
    title: (
      <Link className="breadcrumb" href="/">
        首頁
      </Link>
    )
  },
  {
    title: <span className="text-white">服裝租借</span>
  }
];

// 為 SEO 準備麵包屑資料
const breadcrumbSeoItems = [
  { name: '首頁', url: 'https://www.wuwish.com.tw/' },
  { name: '服裝租借', url: 'https://www.wuwish.com.tw/product-rent' }
];

const page = () => {
  return (
    <>
      <BreadcrumbJsonLd items={breadcrumbSeoItems} />
      <div className="container">
        <Breadcrumb items={breadcrumbItems} />
      </div>
      <CategoryContainer>
        {categoryList.map((c) => (
          <CategoryItem
            text={c.name}
            key={c.name}
            href={`/product-rent/${slugify(c.en, { lower: true })}`}
            alt={c.name + '按鈕'}
          />
        ))}
      </CategoryContainer>
    </>
  );
};

export default page;
