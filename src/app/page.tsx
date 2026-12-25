'use client';
import { carousel_bg } from '@/lib/siteImages';
import Carousel from '@/components/Carousel';
import CategoryGrid from '@/features/catalog/CategoryGrid';
import Image from 'next/image';
import { LocalBusinessJsonLd } from '@/seo/json-ld';

export default function Home() {
  return (
    <>
      {/*  https://developers.google.com/search/docs/appearance/structured-data/local-business?hl=zh-tw for SEO */}
      <LocalBusinessJsonLd />
      <main className="min-h-screen">
        <div className="relative mb-10">
          {/* 手機版不顯示外框背景，讓輪播直接貼齊 Header */}
          <Image
            src={carousel_bg}
            sizes="100vw"
            alt="神龍變裝輪播圖背景"
            className="hidden sm:block"
          />
          <div className="sm:ab-center">
            <div className="w-screen sm:mt-[-2%] sm:w-[80vw]">
              <Carousel />
            </div>
          </div>
        </div>
        <CategoryGrid />
      </main>
    </>
  );
}
