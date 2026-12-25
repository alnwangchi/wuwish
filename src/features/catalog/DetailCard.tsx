import React, { FC } from 'react';
import Image from 'next/image';
import { categoryTransformer } from '@/constants/categories';
import { generateImgAlt } from './productCard';
import type { ProductDetail } from '@/types/product';

interface DetailCardProps {
  src: string;
  data: ProductDetail;
}

const DetailCard: FC<DetailCardProps> = (props) => {
  const { src, data } = props;
  const { category, content, name, number, price, status, title, depot } = data;

  const displayCategory = categoryTransformer(category);

  return (
    <>
      <div className="f-center w-full sm:w-2/4 sm:justify-start">
        <Image
          unoptimized
          loading="eager"
          fetchPriority="high"
          src={src}
          alt={generateImgAlt('服裝租借 ', displayCategory, title, name)}
          width={460}
          height={500}
        />
      </div>
      <div className="space-y-3 pt-5 text-center font-cubic text-2xl text-white sm:text-left sm:text-3xl">
        <p>
          <span>編號 : </span>
          <span>{number}</span>
        </p>
        <p>
          <span>類別 : </span>
          <span>{displayCategory}</span>
        </p>
        <p>
          <span>劇名 : </span>
          <span>{title}</span>
        </p>
        <p>
          <span>名稱 : </span>
          <span>{name}</span>
        </p>
        {content && (
          <p className="mb-10!">
            <span>內容 : </span>
            <span>{content}</span>
          </p>
        )}
        {price && (
          <p>
            <span>價格 : </span>
            <span>{price}</span>
          </p>
        )}
        {status && (
          <p>
            <span>狀態 : </span>
            <span>{status}</span>
          </p>
        )}
        {depot && (
          <p>
            <span>庫位 : </span>
            <span>{depot}</span>
          </p>
        )}
      </div>
    </>
  );
};

export default DetailCard;
