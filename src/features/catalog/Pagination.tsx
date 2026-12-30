'use client';
import { pagination_bg } from '@/lib/siteImages';
import React, { FC, useState } from 'react';
import type { PaginationProps } from 'antd';
import { Pagination as AntdPagination } from 'antd';
import clsx from 'clsx';
import Image from 'next/image';
import { MdKeyboardDoubleArrowLeft, MdKeyboardDoubleArrowRight } from 'react-icons/md';
import { PAGE_SIZE } from './queries';
interface PaginationPropsCustomize {
  current: number;
  total?: number;
  onChange: PaginationProps['onChange'];
}

const Pagination: FC<PaginationPropsCustomize> = ({ current, total = 0, onChange }) => {
  const [jumpValue, setJumpValue] = useState('');

  const handleQuickJump = () => {
    const page = Number(jumpValue);
    if (page && page > 0 && onChange) {
      onChange(page, PAGE_SIZE);
      setJumpValue('');
    }
  };
  return (
    <div className="flex flex-col gap-10 pt-4 md:flex-row md:gap-2">
      <AntdPagination
        className="[&_.ant-pagination-item]:bg-transparent"
        current={current}
        onChange={onChange}
        total={total}
        pageSize={PAGE_SIZE}
        showSizeChanger={false}
        // showQuickJumper={{
        //   goButton: <Image src={pagination_bg} width={45} height={51} alt="pagination" />
        // }}
        itemRender={(page, type) => {
          // type: 'page' | 'prev' | 'next' | 'jump-prev'| 'jump-next'
          if (type === 'jump-prev') {
            return (
              <div className="relative">
                <Image src={pagination_bg} width={45} height={51} alt="pagination" />
                <p className="ab-center font-timer text-xl font-bold">
                  <MdKeyboardDoubleArrowLeft />
                </p>
              </div>
            );
          }
          if (type === 'jump-next') {
            return (
              <div className="relative">
                <Image src={pagination_bg} width={45} height={51} alt="pagination" />
                <p className="ab-center font-timer text-xl font-bold">
                  <MdKeyboardDoubleArrowRight />
                </p>
              </div>
            );
          }
          // 尚不處理上下一頁按鈕
          if (type !== 'page') return null;
          return (
            <div className="relative">
              <Image src={pagination_bg} width={45} height={51} alt="pagination" />
              <p
                // (page === 1 || page > 9) 是為了 timer 這個爛字型佔位個別調整
                className={clsx(
                  'ab-center font-timer text-xl font-bold',
                  (page === 1 || page > 9) && 'left-[43%]!'
                )}
              >
                {page}
              </p>
            </div>
          );
        }}
      />
      {total > PAGE_SIZE * 7 && (
        <div className="custom-quick-jumper flex items-center justify-center gap-2 text-white">
          <span>跳至</span>
          <div className="relative">
            <Image
              src={pagination_bg}
              width={45}
              height={51}
              alt="pagination"
              className="hue-rotate-[-160deg] saturate-200"
            />
            <input
              className="ab-center w-full border-none bg-transparent text-center font-timer text-xl font-bold outline-hidden"
              value={jumpValue}
              maxLength={2}
              onChange={(e) => {
                const value = e.target.value;
                if (/^\d*$/.test(value) && Number(value) <= Math.ceil(total / PAGE_SIZE)) {
                  setJumpValue(value);
                }
              }}
            />
          </div>
          <span>頁</span>
          <button
            className="relative cursor-pointer"
            onClick={() => {
              if (Number(jumpValue) > 0) {
                handleQuickJump();
              }
            }}
          >
            <Image
              src={pagination_bg}
              width={45}
              height={51}
              alt="pagination"
              className="hue-rotate-[-160deg] saturate-200"
            />
            <p className="ab-center font-timer text-xl font-bold">Go</p>
          </button>
        </div>
      )}
    </div>
  );
};

export default Pagination;
