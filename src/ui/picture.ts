import type { Img } from '../art/draw';
import { PALETTE } from '../art/palette';

/** Pixel art as pictures for the page, each made once. */
const pictures = new Map<string, string>();
export function picture(key: string, make: () => Img): string {
  let url = pictures.get(key);
  if (!url) {
    const img = make();
    const cv = document.createElement('canvas');
    cv.width = img.w;
    cv.height = img.h;
    const ctx = cv.getContext('2d')!;
    const image = ctx.createImageData(img.w, img.h);
    img.px.forEach((k, i) => image.data.set(PALETTE[k], i * 4));
    ctx.putImageData(image, 0, 0);
    // Trying many combinations in the editor shouldn't retain every preview forever.
    if (pictures.size >= 256) pictures.delete(pictures.keys().next().value!);
    pictures.set(key, (url = cv.toDataURL()));
  }
  return url;
}
