'use client';

import { usePathname } from 'next/navigation';
import Analytics from '@/ga/Analytics';
import { Twak } from '@/twak/script';

export default function StorefrontScripts() {
  const path = usePathname();
  if (path === '/login' || path.startsWith('/dashboard')) return null;
  return (
    <>
      <Analytics />
      <Twak />
    </>
  );
}
