// Render SVG/BMP as inert pixels. Keep ordinary uploads byte-for-byte, including animated GIFs.
export async function prepareImage(file: File) {
  const limit = 4 * 1024 * 1024;
  if (file.size <= limit && !/\.(svg|bmp)$/i.test(file.name)) return file;
  if (file.type === 'image/gif') throw new Error('GIF 圖片須小於 4 MiB');
  const source = URL.createObjectURL(file);
  try {
    const img = new Image();
    img.src = source;
    await img.decode();
    const canvas = document.createElement('canvas');
    const context = canvas.getContext('2d');
    if (!context) throw new Error('無法轉換圖片');
    const scale = Math.min(1, 4096 / Math.max(img.naturalWidth, img.naturalHeight));
    for (let ratio = scale; ratio >= scale / 8; ratio *= 0.75) {
      canvas.width = Math.max(1, Math.round(img.naturalWidth * ratio));
      canvas.height = Math.max(1, Math.round(img.naturalHeight * ratio));
      context.drawImage(img, 0, 0, canvas.width, canvas.height);
      const blob = await new Promise<Blob | null>((resolve) =>
        canvas.toBlob(resolve, 'image/webp', 0.94)
      );
      if (blob && blob.size <= limit)
        return new File([blob], blob.type === 'image/png' ? 'upload.png' : 'upload.webp', {
          type: blob.type
        });
    }
    throw new Error('圖片檔案太大');
  } finally {
    URL.revokeObjectURL(source);
  }
}
