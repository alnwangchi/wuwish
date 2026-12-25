'use client';
import { Spin } from 'antd';
import { useRouter } from 'next/navigation';
import { useEffect } from 'react';

const Dashboard = () => {
  const router = useRouter();
  useEffect(() => {
    router.replace('/dashboard/list');
  }, [router]);

  return (
    <div className="flex flex-col items-center gap-4">
      <Spin size="large"></Spin>
      <p className="text-white">身份驗證中....</p>
    </div>
  );
};

export default Dashboard;
