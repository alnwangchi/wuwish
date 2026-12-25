import { category_item } from '@/lib/siteImages';
import React, { FC } from 'react';
import Image from 'next/image';
import Link from 'next/link';
import { eventTracker } from '@/ga/utils/eventTracker';

interface CategoryItemProps {
  href: string;
  text: string;
  alt?: string;
}

const CategoryItem: FC<CategoryItemProps> = ({ href, text, alt = '神龍變裝類別按鈕' }) => {
  return (
    <Link
      href={href}
      prefetch={false}
      className="group relative w-full max-w-[230px] hover:hue-rotate-[220deg]"
      onClick={() => {
        eventTracker('click', {
          event_category: 'rent_category_button',
          event_label: text?.trim() || 'unTrack',
          value: 1
        });
      }}
    >
      <Image src={category_item} width={230} height={140} alt={alt} className="h-auto w-full" />
      <span className="absolute left-2/4 top-2/4 flex w-full -translate-x-1/2 -translate-y-1/2 justify-center pl-[16%] font-cubic text-xl text-white group-hover:text-primary-dk sm:text-2xl">
        {text}
      </span>
    </Link>
  );
};

export default CategoryItem;
