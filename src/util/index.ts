import { enToNameMap } from '@/constance';

// 後端搜尋固定由舊到新，這裡算出「新到舊」某一頁對應的原始索引區間。
export const getNewestFirstRange = (total: number, pageSize: number, pageNumber: number) => {
  if (pageSize <= 0 || pageNumber < 1 || total <= 0) return null;

  const start = (pageNumber - 1) * pageSize;
  if (start >= total) return null;

  const end = Math.min(start + pageSize, total);
  const oldestIndex = total - end;
  const newestIndex = total - 1 - start;

  return {
    oldestIndex,
    newestIndex,
    fromPage: Math.floor(oldestIndex / pageSize) + 1,
    toPage: Math.floor(newestIndex / pageSize) + 1
  };
};

export const getRandomItemsFromArray = (arr: any[] = [], count: number) => {
  const shuffledArr = arr.sort(() => 0.5 - Math.random());
  return shuffledArr.slice(0, count);
};

export const scrollToTop = () => {
  window.scrollTo({
    top: 0,
    behavior: 'smooth' // 使用平滑捲動效果，如果不需要平滑捲動，可以省略這行
  });
};

export const generateImgAlt = (
  prefix: string,
  category: string,
  title: string,
  name: string
): string => {
  return `${prefix}${enToNameMap[category]}類別裡${title}所穿的${name}服裝!`;
};
