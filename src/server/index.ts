'use client';
import { prepareImage } from '@/lib/utils/uploadImage';
import { QueryParams, ProductSearchResponse } from '@/interface';
import axios, { AxiosResponse } from 'axios';
import { message } from 'antd';

const AxiosInstance = axios.create({
  baseURL: '/api',
  timeout: 30000
});

export const queryApi = async (params: QueryParams) => {
  try {
    const res: AxiosResponse<ProductSearchResponse> = await AxiosInstance.get('/images/search', {
      params
    });
    const { data } = res;
    return data;
  } catch {
    message.error('讀取資料失敗！');
    return null;
  }
};

export const queryNewestFirst = (params: QueryParams) => queryApi({ ...params, newest: true });

export const keywordSearch = async ({
  keyword,
  currentPage
}: {
  keyword: string;
  currentPage: number;
}) => {
  const params = {
    page_size: 25,
    page_number: currentPage,
    name: keyword,
    title: keyword,
    number: keyword,
    is_search_bar: true
  };
  try {
    const res: AxiosResponse<ProductSearchResponse> = await AxiosInstance.get('/images/search', {
      params
    });
    const { data } = res;
    return data;
  } catch {
    message.error('讀取資料失敗！');
    return null;
  }
};

export const getClothDetail = async (id: string) => {
  try {
    const res: AxiosResponse<any> = await AxiosInstance.get(`/images/${id}?details=true`);
    const { data } = res;
    return data;
  } catch {
    message.error('讀取資料失敗！');
    return null;
  }
};

export const deleteProductApi = async (image_id: string) => {
  try {
    await AxiosInstance.delete(`/images/${image_id}`);
    message.success('刪除成功！');
    return 'success';
  } catch {
    message.error('刪除失敗！');
    return 'fail';
  }
};

export const deleteMultipleProductApi = async (image_ids: string[]) => {
  try {
    await AxiosInstance.delete(`/images`, {
      data: {
        image_ids
      }
    });
    message.success('刪除成功！');
    return 'success';
  } catch {
    message.error('刪除失敗！');
    return 'fail';
  }
};

export const postProductApi = async (formData: FormData) => {
  try {
    const file = formData.get('image');
    if (file instanceof File) formData.set('image', await prepareImage(file));
    await AxiosInstance.post('images/upload', formData);
    message.success('上傳成功');
    return 'success';
  } catch {
    message.error('上傳失敗');
    return 'fail';
  }
};
export const putProductApi = async (image_id: string | undefined, formData: FormData) => {
  try {
    const file = formData.get('image');
    if (file instanceof File) formData.set('image', await prepareImage(file));
    await AxiosInstance.put(`images/${image_id}`, formData);
    message.success('更新成功');
    return 'success';
  } catch {
    message.error('更新失敗');
    return 'fail';
  }
};

export default AxiosInstance;
