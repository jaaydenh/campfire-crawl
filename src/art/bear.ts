import { blank, outline, set } from './draw';

// A round-eared guardian with a pale muzzle. The final pose curls into the paws.
export function bearFrames() {
  return Array.from({ length: 5 }, (_, i) => {
    const img = blank();
    const sleep = i === 4;
    const top = sleep ? 7 : 3;
    const rect = (x: number, y: number, w: number, h: number, ink: string) => {
      for (let a = x; a < x + w; a++) for (let b = y; b < y + h; b++) set(img, a, b, ink);
    };
    rect(1, top + 2, 11, 12 - top, 'b');
    rect(2, top + 1, 8, 5, 'B');
    rect(6, top - 1, 3, 3, 'b');
    rect(11, top - 1, 2, 3, 'b');
    rect(6, top + 1, 8, 6, 'B');
    rect(9, top + 4, 6, 3, 'D');
    rect(13, top + 4, 2, 2, '0');
    rect(10, top + 2, i >= 2 ? 2 : 1, 1, '0');
    if (i < 2) set(img, 10, top + 1, 'Y');
    for (const x of [2, 8]) rect(x + i % 2, 13, 3, 2, 'b');
    return outline(img);
  });
}
