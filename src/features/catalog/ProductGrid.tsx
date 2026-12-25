import type { ReactNode } from 'react';
import clsx from 'clsx';
import Link from 'next/link';
import Image from 'next/image';
import type { ProductInfo } from '@/types/product';
import { productCard } from './productCard';

interface ProductGridProps {
  products: ProductInfo[];
  category?: string;
  className?: string;
  children?: ReactNode;
}

export default function ProductGrid({ products, category, className, children }: ProductGridProps) {
  return (
    <section
      className={clsx(
        'mid-fill container grid grid-cols-2 place-items-center gap-2 pb-12 sm:grid-cols-3 sm:gap-3 lg:grid-cols-5 lg:gap-5',
        className
      )}
    >
      {products.map((item, index) => {
        const { href, alt } = productCard(item, category);
        return (
          <Link href={href} key={item.image_id} prefetch={false}>
            <Image
              unoptimized
              fetchPriority={index === 0 ? 'high' : 'auto'}
              width={237}
              height={315}
              src={item.image_path}
              alt={alt}
            />
          </Link>
        );
      })}
      {children && <div className="col-span-full">{children}</div>}
    </section>
  );
}
