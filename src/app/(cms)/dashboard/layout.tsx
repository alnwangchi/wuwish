'use client';
import useAuthenticate from '@/hooks/useAuthenticate';
import { useRouter } from 'next/navigation';
import { useEffect } from 'react';
import { message, Spin } from 'antd';
import { signOut } from '@/services/session';

export default function DashboardLayout({ children }: { children: React.ReactNode }) {
  const allowed = useAuthenticate();
  const router = useRouter();
  useEffect(() => {
    if (allowed === false) router.replace('/login');
  }, [allowed, router]);
  if (!allowed) return <Spin size="large" />;
  return (
    <>
      <div className="container flex justify-end py-2">
        <button
          type="button"
          className="rounded border px-4 py-1 hover:bg-gray-100"
          onClick={async () => {
            try {
              await signOut();
              window.location.replace('/login');
            } catch {
              message.error('登出失敗，請重試');
            }
          }}
        >
          登出
        </button>
      </div>
      <div className="mid-fill flex items-center justify-center">{children}</div>
    </>
  );
}
