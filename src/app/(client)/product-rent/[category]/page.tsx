'use client';
import Link from 'next/link';
import Breadcrumb from '@/components/Breadcrumb';
import ClothEmpty from '@/components/ClothEmpty';
import ClothesCard from '@/components/ClothesCard';
import LoadingSpinner from '@/components/LoadingSpinner';
import Pagination from '@/components/Pagination';
import ClothesContainer from '@/components/template/ClothesContainer';
import { enToNameMap } from '@/constance';
import { useGetClothes } from '@/hooks/useGetClothes';
import { BusinessType } from '@/interface';
import { generateImgAlt } from '@/util';
import { type PaginationProps } from 'antd';
import _ from 'lodash';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import slugify from 'slugify';
import { BreadcrumbJsonLd } from '@/seo/json-ld';

const RentalCategoryPage = () => {
  const router = useRouter();
  const pathname = usePathname();
  const category = pathname.split('/').at(-1);
  const searchParams = useSearchParams();
  const currentPage = searchParams.get('page') || 1;

  const { cloth, totalCount } = useGetClothes({
    business_type: BusinessType.Rent,
    category,
    currentPage: Number(currentPage)
  });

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

  if (!cloth) {
    return <LoadingSpinner />;
  }

  if (_.isEmpty(cloth)) {
    return <ClothEmpty />;
  }

  return (
    <>
      <BreadcrumbJsonLd items={breadcrumbSeoItems} />
      <div className="container">
        <Breadcrumb items={breadcrumbItems} />
      </div>
      <ClothesContainer>
        {cloth?.map((p: any) => (
          <ClothesCard
            href={`/product-rent/${category}/${p.image_id}`}
            src={p.image_path}
            key={p.image_id}
            alt={generateImgAlt('服裝租借 ', p.info.category, p.info.title, p.info.name)}
          />
        ))}
        <div className="col-span-full">
          <Pagination current={Number(currentPage)} onChange={onChange} total={totalCount} />
        </div>
      </ClothesContainer>
    </>
  );
};

export default RentalCategoryPage;
