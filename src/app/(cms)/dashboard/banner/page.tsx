/* eslint-disable @next/next/no-img-element */
'use client';

import { CheckOutlined, HolderOutlined, UploadOutlined } from '@ant-design/icons';
import type { DragEndEvent } from '@dnd-kit/core';
import { DndContext } from '@dnd-kit/core';
import type { SyntheticListenerMap } from '@dnd-kit/core/dist/hooks/utilities';
import { restrictToVerticalAxis } from '@dnd-kit/modifiers';
import {
  arrayMove,
  SortableContext,
  useSortable,
  verticalListSortingStrategy
} from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import type { TableColumnsType } from 'antd';
import { Button, Card, Input, message, Skeleton, Table, Upload } from 'antd';
import {
  createContext,
  CSSProperties,
  FC,
  HTMLAttributes,
  useContext,
  useEffect,
  useMemo,
  useState
} from 'react';

import { getBanners, uploadMultipleImages } from '@/lib/utils/uploadImage';

interface DataType {
  key: string;
  order: number;
  image: string;
  imageAlt?: string;
}

interface RowContextProps {
  setActivatorNodeRef?: (element: HTMLElement | null) => void;
  listeners?: SyntheticListenerMap;
}

const RowContext = createContext<RowContextProps>({});

const DragHandle: FC = () => {
  const { setActivatorNodeRef, listeners } = useContext(RowContext);
  return (
    <Button
      type="text"
      size="small"
      icon={<HolderOutlined />}
      className="cursor-move"
      ref={setActivatorNodeRef}
      {...listeners}
    />
  );
};

interface RowProps extends HTMLAttributes<HTMLTableRowElement> {
  'data-row-key': string;
}

const Row: FC<RowProps> = (props) => {
  const {
    attributes,
    listeners,
    setNodeRef,
    setActivatorNodeRef,
    transform,
    transition,
    isDragging
  } = useSortable({ id: props['data-row-key'] });

  const style: CSSProperties = {
    ...props.style,
    transform: CSS.Translate.toString(transform),
    transition,
    ...(isDragging ? { position: 'relative', zIndex: 9999 } : {})
  };

  const contextValue = useMemo<RowContextProps>(
    () => ({ setActivatorNodeRef, listeners }),
    [setActivatorNodeRef, listeners]
  );

  return (
    <RowContext.Provider value={contextValue}>
      <tr {...props} ref={setNodeRef} style={style} {...attributes} />
    </RowContext.Provider>
  );
};

const UploadBannerPage: FC = () => {
  const [dataSource, setDataSource] = useState<DataType[]>([]);
  const [uploadedFiles, setUploadedFiles] = useState<Map<string, File>>(new Map());
  const [isUpdating, setIsUpdating] = useState(false);

  useEffect(() => {
    const fetchBanners = async () => {
      try {
        setDataSource(await getBanners());
      } catch (error) {
        console.error('Error fetching banners:', error);
      }
    };

    fetchBanners();
  }, []);

  const onDragEnd = ({ active, over }: DragEndEvent) => {
    if (over && active.id !== over.id) {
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
      setUploadedFiles(new Map());
      setDataSource(await getBanners());
      message.success('更新成功');
    } catch {
      message.error('輪播圖片更新失敗');
    } finally {
      setIsUpdating(false);
    }
  };

  const columns: TableColumnsType<DataType> = [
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
              style={{
                width: 340,
                height: 150,
                objectFit: 'cover',
                borderRadius: '6px',
                border: '1px solid #d9d9d9'
              }}
            />
          ) : (
            <Skeleton.Image style={{ width: 340, height: 150 }} active={false} />
          )}
          {/* <Input
            placeholder="請輸入圖片 Alt 文字"
            value={record.imageAlt || ''}
            style={{ width: 340 }}
            onChange={(e) => updateRecordAlt(record.key, e.target.value, setDataSource)}
          /> */}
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
          accept="image/*"
          showUploadList={false}
          beforeUpload={(file) => {
            const imageUrl = URL.createObjectURL(file);

            setUploadedFiles((prev) => new Map(prev.set(record.key, file)));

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
            <Table<DataType>
              rowKey="key"
              components={{
                body: { row: Row }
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
};

export default UploadBannerPage;
