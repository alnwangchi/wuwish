/* eslint-disable @next/next/no-img-element */
'use client';

import { useQueryClient } from '@tanstack/react-query';
import { refreshAfterWrite } from '@/queries/storefront';
import { CheckOutlined, UploadOutlined } from '@ant-design/icons';
import { DndContext, type DragEndEvent } from '@dnd-kit/core';
import { restrictToVerticalAxis } from '@dnd-kit/modifiers';
import { arrayMove, SortableContext, verticalListSortingStrategy } from '@dnd-kit/sortable';
import { Button, Card, message, Skeleton, Table, Upload, type TableColumnsType } from 'antd';
import { useEffect, useRef, useState } from 'react';
import { getBanners, uploadMultipleImages } from '@/services/banners';
import type { Banner } from '@/types/banner';
import { SortableRow, DragHandle } from './SortableRow';

export default function BannerManager() {
  const client = useQueryClient();
  const [dataSource, setDataSource] = useState<Banner[]>([]);
  const [uploadedFiles, setUploadedFiles] = useState<Map<string, File>>(new Map());
  const previews = useRef(new Map<string, string>());
  const [isUpdating, setIsUpdating] = useState(false);

  useEffect(() => {
    const controller = new AbortController();
    const fetchBanners = async () => {
      try {
        setDataSource(await getBanners(controller.signal));
      } catch {
        if (!controller.signal.aborted) message.error('輪播圖片讀取失敗');
      }
    };

    fetchBanners();
    const urls = previews.current;
    return () => {
      controller.abort();
      urls.forEach((url) => URL.revokeObjectURL(url));
      urls.clear();
    };
  }, []);

  const onDragEnd = ({ active, over }: DragEndEvent) => {
    if (!isUpdating && over && active.id !== over.id) {
      setDataSource((prevState) => {
        const activeIndex = prevState.findIndex((record) => record.key === active?.id);
        const overIndex = prevState.findIndex((record) => record.key === over?.id);
        const newData = arrayMove(prevState, activeIndex, overIndex);

        // 更新 order 順序
        return newData.map((item, index) => ({
          ...item,
          order: index + 1
        }));
      });
    }
  };

  const handleConfirmUpdate = async () => {
    setIsUpdating(true);

    try {
      await uploadMultipleImages(dataSource, uploadedFiles);
      await refreshAfterWrite(client, 'banners');
      try {
        setDataSource(await getBanners());
      } catch {
        message.warning('輪播已更新，請重新整理以讀取最新結果');
        setUploadedFiles(new Map());
        return;
      }
      setUploadedFiles(new Map());
      previews.current.forEach((url) => URL.revokeObjectURL(url));
      previews.current.clear();
      message.success('更新成功');
    } catch {
      message.error('輪播圖片更新失敗');
    } finally {
      setIsUpdating(false);
    }
  };

  const columns: TableColumnsType<Banner> = [
    {
      title: 'Order',
      key: 'order',
      align: 'center',
      width: 120,
      render: (_, record) => (
        <div className="flex items-center justify-center gap-2">
          <DragHandle />
          {record.order}
        </div>
      )
    },
    {
      title: 'OriginOrder',
      key: 'originOrder',
      align: 'center',
      width: 120,
      render: (_, record) => <div className="flex items-center justify-center">{record.key}</div>
    },
    {
      title: 'Image',
      key: 'image',
      align: 'center',
      width: 460,
      render: (_, record) => (
        <div className="flex flex-col items-center justify-center gap-3">
          {!!record.image ? (
            <img
              src={record.image}
              alt={''}
              className="h-[150px] w-[340px] rounded-md border border-[#d9d9d9] object-cover"
            />
          ) : (
            <Skeleton.Image className="h-[150px] w-[340px]" active={false} />
          )}
        </div>
      )
    },
    {
      title: 'Action',
      key: 'action',
      align: 'center',
      width: 120,
      render: (_, record) => (
        <Upload
          disabled={isUpdating}
          accept="image/*"
          showUploadList={false}
          beforeUpload={(file) => {
            const imageUrl = URL.createObjectURL(file);

            const previous = previews.current.get(record.key);
            if (previous) URL.revokeObjectURL(previous);
            previews.current.set(record.key, imageUrl);
            setUploadedFiles((prev) => new Map(prev).set(record.key, file));

            setDataSource((prevData) =>
              prevData.map((item) =>
                item.key === record.key ? { ...item, image: imageUrl } : item
              )
            );

            return false;
          }}
        >
          <Button type="primary" size="small" icon={<UploadOutlined />}>
            Upload
          </Button>
        </Upload>
      )
    }
  ];

  return (
    <div className="p-6">
      <Card variant="borderless" className="w-full">
        <div className="mb-4">
          <div className="flex justify-between">
            <h2 className="text-xl font-semibold">Banner 管理</h2>
            <Button
              type="primary"
              icon={<CheckOutlined />}
              onClick={handleConfirmUpdate}
              size="medium"
              loading={isUpdating}
              disabled={isUpdating || dataSource.length !== 7}
            >
              確認更新
            </Button>
          </div>
        </div>

        <DndContext modifiers={[restrictToVerticalAxis]} onDragEnd={onDragEnd}>
          <SortableContext
            items={dataSource.map((i) => i.key)}
            strategy={verticalListSortingStrategy}
          >
            <Table<Banner>
              rowKey="key"
              components={{
                body: { row: SortableRow }
              }}
              columns={columns}
              dataSource={dataSource.slice(0, 7)}
              pagination={false}
              size="medium"
              className="rounded-lg bg-white shadow-md"
            />
          </SortableContext>
        </DndContext>
      </Card>
    </div>
  );
}
