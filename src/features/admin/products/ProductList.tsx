'use client';

import { useQueryClient } from '@tanstack/react-query';
import { refreshAfterWrite } from '@/queries/storefront';
import { ExclamationCircleFilled } from '@ant-design/icons';
import { Button, Card, Image, message, Modal, Table, type TableColumnsType } from 'antd';
import { useSearchParams } from 'next/navigation';
import { useState } from 'react';
import { categoryTransformer } from '@/constants/categories';
import { deleteProduct, deleteProducts } from '@/services/products';
import type { ProductInfo } from '@/types/product';
import EditModal from './EditModal';
import ProductFilters from './ProductFilters';
import { useProductList } from './useProductList';

export default function ProductList() {
  const client = useQueryClient();
  const params = useSearchParams();
  const page = Number(params.get('page'));
  const list = useProductList(Number.isInteger(page) && page > 0 ? page : 1);
  const [selected, setSelected] = useState<string[]>([]);
  const [editing, setEditing] = useState<ProductInfo>();

  function confirmDelete(id?: string) {
    const ids = id ? [id] : selected;
    Modal.confirm({
      title: `請確認是否要刪除這 ${ids.length} 筆`,
      icon: <ExclamationCircleFilled />,
      okText: '確認',
      okButtonProps: { danger: true },
      cancelText: '取消',
      async onOk() {
        try {
          if (id) await deleteProduct(id);
          else await deleteProducts(ids);
          message.success('刪除成功！');
          setSelected((previous) => previous.filter((key) => !ids.includes(key)));
          await refreshAfterWrite(client, 'products');
        } catch {
          message.error('刪除失敗！');
        }
      }
    });
  }

  const columns: TableColumnsType<ProductInfo> = [
    {
      title: '圖片',
      dataIndex: 'image_path',
      render: (_, product) => <Image width={80} src={product.image_path} alt="imageUrl" />
    },
    {
      title: '類別',
      dataIndex: ['info', 'category'],
      render: (_, product) => <span>{categoryTransformer(product.info.category)}</span>
    },
    { title: '劇名', dataIndex: ['info', 'title'] },
    { title: '名稱', dataIndex: ['info', 'name'] },
    { title: '編碼', dataIndex: ['info', 'number'], width: '120px' },
    { title: '庫位', dataIndex: ['info', 'depot'], width: '120px' },
    {
      title: '操作',
      key: 'action',
      width: '160px',
      align: 'center',
      render: (_, product) => (
        <div className="f-center gap-3">
          <Button type="primary" danger onClick={() => confirmDelete(product.image_id)}>
            刪除
          </Button>
          <Button
            type="primary"
            className="bg-blue-900 text-white"
            onClick={() => setEditing(product)}
          >
            編輯
          </Button>
        </div>
      )
    }
  ];

  return (
    <div className="container py-10">
      <Card variant="borderless" className="w-full">
        <ProductFilters
          onSearch={(field, value) => {
            setSelected([]);
            list.search(field, value);
          }}
        />
        <div className="mb-4 ml-auto w-fit">
          {selected.length > 0 && (
            <Button type="primary" danger onClick={() => confirmDelete()}>
              全部刪除
            </Button>
          )}
        </div>
        {list.isError && (
          <div role="alert" className="mb-4 flex items-center gap-3">
            讀取資料失敗
            <Button onClick={() => list.retry()}>重新載入</Button>
          </div>
        )}
        <Table<ProductInfo>
          rowKey="image_id"
          size="small"
          loading={list.loading}
          columns={columns}
          dataSource={list.products}
          rowSelection={{
            selectedRowKeys: selected,
            onChange: (keys) => setSelected(keys.map(String))
          }}
          pagination={{
            current: list.page,
            pageSize: list.pageSize,
            total: list.total,
            showQuickJumper: true,
            showSizeChanger: false,
            onChange: (next) => {
              setSelected([]);
              list.goToPage(next);
            }
          }}
        />
      </Card>
      {editing && (
        <EditModal
          product={editing}
          onClose={() => setEditing(undefined)}
          onSaved={() => setEditing(undefined)}
        />
      )}
    </div>
  );
}
