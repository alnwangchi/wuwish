'use client';
import useAuthenticate from '@/hooks/useAuthenticate';
import { useRouter } from 'next/navigation';
import { useEffect } from 'react';
import { Spin } from 'antd';

export default function DashboardLayout({ children }: { children: React.ReactNode }) {
  const allowed = useAuthenticate();
  const router = useRouter();
  useEffect(() => {
    if (allowed === false) router.replace('/login');
  }, [allowed, router]);
  if (!allowed) return <Spin size="large" />;
  return <div className="mid-fill flex items-center justify-center">{children}</div>;
}
