'use client';

import {
  draganball_1,
  draganball_2,
  draganball_3,
  draganball_4,
  draganball_5,
  draganball_6,
  draganball_7,
  carousel_right,
  carousel_left,
  c1
} from '@/lib/siteImages';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Image, { type StaticImageData } from 'next/image';
import type { Settings } from 'react-slick';
import { getBanners } from '@/lib/utils/uploadImage';

// Import css files
import 'slick-carousel/slick/slick.css';
import 'slick-carousel/slick/slick-theme.css';

import Slider from './SlickSliderClient';

const paginationImg = [
  draganball_1,
  draganball_2,
  draganball_3,
  draganball_4,
  draganball_5,
  draganball_6,
  draganball_7
];
type BannerImage = {
  order: number;
  src: string | StaticImageData;
  alt: string;
};

const fallbackImages: BannerImage[] = [{ order: 1, src: c1, alt: '活動檔期公告輪播' }];

const getImageKey = (image: BannerImage) =>
  `${image.order}-${typeof image.src === 'string' ? image.src : image.src.src}`;

const createSettings = (slideCount: number): Settings => ({
  autoplay: slideCount > 1,
  infinite: slideCount > 1,
  speed: 500,
  slidesToShow: 1,
  slidesToScroll: 1,
  autoplaySpeed: 5000,
  arrows: false,
  dots: slideCount > 1,
  customPaging: function (i: number) {
    const pagination = paginationImg[i % paginationImg.length];

    return (
      <Image
        src={pagination}
        alt={`神龍變裝輪播 ${i + 1}星球`}
        aria-label={`跳轉到第${i + 1}張圖`}
      />
    );
  }
});

export default function Carousel() {
  const carouselRef = useRef<any>(null);
  const [images, setImages] = useState<BannerImage[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const settings = useMemo(() => createSettings(images.length), [images.length]);
  const sliderKey = useMemo(() => images.map(getImageKey).join('|'), [images]);
  const handleSliderInstance = useCallback((instance: any) => {
    carouselRef.current = instance;
  }, []);

  useEffect(() => {
    const fetchBanners = async () => {
      try {
        const banners = await getBanners();
        setImages(
          banners.length
            ? banners.map(({ order, image, imageAlt }) => ({
                order,
                src: image,
                alt: imageAlt || ''
              }))
            : fallbackImages
        );
      } catch (error) {
        console.error('[Carousel] fetch banners failed', error);
        setImages(fallbackImages);
      } finally {
        setIsLoading(false);
      }
    };

    fetchBanners();
  }, []);

  // 後台圖片載入完成前只保留版位，避免先閃一張預設圖
  if (isLoading || images.length === 0) {
    return <div className="aspect-[1348/605] w-full animate-pulse bg-black/30" aria-hidden />;
  }

  return (
    <div className="relative">
      <div
        className="absolute left-1 top-2/4 z-10 hidden -translate-y-1/2 sm:block"
        onClick={() => {
          carouselRef.current?.slickPrev();
        }}
      >
        <Image
          src={carousel_left}
          alt="向左滑動"
          className="cursor-pointer opacity-60 contrast-50 hover:opacity-100 hover:contrast-100"
          priority
        />
      </div>
      <Slider key={sliderKey} {...settings} onInstance={handleSliderInstance}>
        {images.map((image, index: number) => (
          <div key={getImageKey(image)} className="relative aspect-[1348/605] w-full">
            <Image
              unoptimized={typeof image.src === 'string'}
              src={image.src}
              alt={image.alt || '活動檔期公告輪播'}
              fill
              style={{ objectFit: 'cover' }}
              priority={index === 0}
            />
          </div>
        ))}
      </Slider>
      <div
        className="absolute right-1 top-2/4 z-10 hidden -translate-y-1/2 sm:block"
        onClick={() => {
          carouselRef.current?.slickNext();
        }}
      >
        <Image
          src={carousel_right}
          alt="向右滑動"
          className="cursor-pointer opacity-60 contrast-50 hover:opacity-100 hover:contrast-100"
          priority
        />
      </div>
    </div>
  );
}
