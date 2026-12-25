import { prepareImage } from '@/lib/prepareImage';
import type { Banner } from '@/types/banner';

export async function getBanners(signal?: AbortSignal): Promise<Banner[]> {
  const response = await fetch('/api/banners', { cache: 'no-store', signal });
  if (!response.ok) throw new Error('無法取得輪播圖片');
  return response.json();
}

export async function uploadMultipleImages(rows: Banner[], files: Map<string, File>) {
  // Stage each file separately, then publish the entire order in one transaction.
  const payload = await Promise.all(
    rows.map(async ({ key }) => {
      const file = files.get(key);
      if (!file) return { key };
      const body = new FormData();
      body.set('image', await prepareImage(file));
      const response = await fetch('/api/banners', { method: 'POST', body });
      if (!response.ok) throw new Error('上傳失敗');
      return { key, path: (await response.json()).path };
    })
  );
  const response = await fetch('/api/banners', {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload)
  });
  if (!response.ok) throw new Error('更新失敗');
}
