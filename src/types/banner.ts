export interface Banner {
  key: string;
  order: number;
  image: string;
  imageAlt?: string | null;
}

export type BannerRecord = Omit<Banner, 'image'> & { image_path: string };
