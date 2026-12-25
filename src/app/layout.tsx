import { Suspense } from 'react';
import StorefrontProvider from '@/components/StorefrontProvider';
import Footer from '@/components/Footer';
import Header from '@/components/Header';
import { AntdRegistry } from '@ant-design/nextjs-registry';
import Analytics from '@/ga/Analytics';
import type { Metadata } from 'next';
import './form.css';
import './globals.css';
import { Twak } from '@/twak/script';

export const metadata: Metadata = {
  icons: {
    icon: 'https://fxxayzfxciqugemtwepo.supabase.co/storage/v1/object/public/wuwish-site/favicon.ico'
  },
  title: '神龍變裝 - 台北西門租衣服推薦｜角色扮演・主題派對服裝出租｜神龍變裝',
  description:
    '神龍變裝位於台北西門町，專業提供各類 cosplay 租衣服服務，包含動漫電影、角色扮演、異國主題與派對造型，超過千款以上服裝任你挑選，高品質大配租借流程快速，歡迎來店詢問！',
  alternates: {
    canonical: 'https://www.wuwish.com.tw',
    languages: {
      'zh-TW': 'https://www.wuwish.com.tw'
    }
  },
  openGraph: {
    title: '神龍變裝 服裝出租｜台北西門町服裝租借服務',
    description: '多樣風格、主題服裝出租，滿足派對、拍攝、變裝需求！',
    url: 'https://www.wuwish.com.tw',
    siteName: '神龍變裝 服裝出租',
    images: [
      {
        url: 'https://fxxayzfxciqugemtwepo.supabase.co/storage/v1/object/public/wuwish-site/og.jpg',
        width: 1200,
        height: 630,
        alt: '神龍變裝 服裝出租 - OG 封面圖'
      }
    ],
    locale: 'zh_TW',
    type: 'website'
  },
  twitter: {
    card: 'summary_large_image',
    site: '', // 換成你的 Twitter 帳號
    title: '神龍變裝 服裝出租｜台北西門町服裝租借服務',
    description: '在台北西門町找到最適合你的服裝租借服務，多樣風格、線上預約超方便！',
    images: ['https://fxxayzfxciqugemtwepo.supabase.co/storage/v1/object/public/wuwish-site/og.jpg']
  }
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <head>
        <link rel="preconnect" href="https://fxxayzfxciqugemtwepo.supabase.co" />
        {process.env.WUWISH_LIVE === 'true' && (
          <>
            <Analytics />
            <Twak />
          </>
        )}
      </head>
      <body>
        <AntdRegistry>
          <Header />
          {/* minus Header and Footer */}
          <div className="min-h-[calc(100vh-340px)]">
            <StorefrontProvider>
              <Suspense fallback={null}>{children}</Suspense>
            </StorefrontProvider>
          </div>
          <Footer />
        </AntdRegistry>
      </body>
    </html>
  );
}
