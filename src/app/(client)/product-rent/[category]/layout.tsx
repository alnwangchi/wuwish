import { enToNameMap } from '@/constance';
import { categoryMeta } from '@/seo/metaData';
import { Metadata } from 'next';

export async function generateMetadata({ params }: { params: Promise<{ category: string }> }) {
  const { title, desc } = categoryMeta[(await params).category as keyof typeof categoryMeta] || {};
  return {
    title,
    description: desc
  };
}

export default function Layout({ children }: { children: React.ReactNode }) {
  return <>{children}</>;
}
