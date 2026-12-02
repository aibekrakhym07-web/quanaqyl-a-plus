// Browser-only: crop a photo to a centred square and shrink it to 256x256 JPEG (~20-40 KB),
// small enough to keep in D1 without R2.
export const PHOTO_SIDE = 256;
export const PHOTO_INPUT_MAX = 15 * 1024 * 1024; // a phone photo is 2-8 MB

export async function shrinkPhoto(file: File): Promise<Blob> {
  const url = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const i = new Image();
      i.onload = () => resolve(i);
      i.onerror = () => reject(new Error('photo_type'));
      i.src = url;
    });
    const side = Math.min(img.naturalWidth, img.naturalHeight);
    if (!side) throw new Error('photo_type');
    const size = Math.min(PHOTO_SIDE, side);
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = size;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('photo_type');
    ctx.fillStyle = '#ffffff'; // transparent PNG areas become white, not black
    ctx.fillRect(0, 0, size, size);
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(img, (img.naturalWidth - side) / 2, (img.naturalHeight - side) / 2, side, side, 0, 0, size, size);
    const blob = await new Promise<Blob | null>(resolve => canvas.toBlob(resolve, 'image/jpeg', 0.85));
    if (!blob) throw new Error('photo_type');
    return blob;
  } finally {
    URL.revokeObjectURL(url);
  }
}
