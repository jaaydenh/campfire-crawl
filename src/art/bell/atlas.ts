import type { Raster } from './ground';
import dunesUrl from './dunes.webp';
import dialUrl from './dial.webp';
import hallUrl from './hall.webp';
import bedUrl from './bed.webp';
import strandUrl from './strand.webp';
import streetUrl from './street.webp';
import harbourUrl from './harbour.webp';
import towerUrl from './tower.webp';

async function decode(url: string): Promise<HTMLImageElement> {
  const img = new Image();
  img.src = url;
  await img.decode();
  return img;
}

function raster(img: HTMLImageElement): Raster {
  const { width, height } = img;
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d')!;
  ctx.drawImage(img, 0, 0);
  return { width, height, pixels: new Uint32Array(ctx.getImageData(0, 0, width, height).data.buffer) };
}

// Decode only when a party embarks. Nothing from this atlas is part of a save,
// the network sprite list, or the shared menu sheets.
export async function coastAtlas() {
  const [dunes, dial, hall, bed, strand, street, harbour, tower] =
    await Promise.all([dunesUrl, dialUrl, hallUrl, bedUrl, strandUrl, streetUrl, harbourUrl, towerUrl].map(decode));
  return {
    ground: { dunes: raster(dunes), dial: raster(dial), hall: raster(hall), bed: raster(bed) },
    strand, street, harbour, tower,
  };
}
export type Atlas = Awaited<ReturnType<typeof coastAtlas>>;

// Sheet, source bounds and horizontal anchor of the foot, in source pixels.
export const CUT = {
  pine: ['strand', 1, 4, 96, 84, 39],
  palm: ['strand', 99, 1, 91, 88, 27],
  hut: ['strand', 190, 6, 96, 81, 48],
  wreck: ['strand', 2, 96, 91, 90, 46],
  rocks: ['strand', 96, 105, 99, 82, 49],
  post: ['strand', 219, 96, 64, 92, 22],
  clay: ['street', 4, 6, 148, 98, 74],
  chapel: ['street', 164, 0, 151, 104, 75],
  cedar: ['street', 2, 114, 153, 94, 76],
  slate: ['street', 160, 108, 158, 101, 79],
  mast: ['harbour', 4, 0, 86, 96, 33],
  bow: ['harbour', 95, 19, 99, 76, 48],
  beacon: ['harbour', 202, 0, 81, 96, 41],
  driftwood: ['harbour', 0, 113, 94, 72, 47],
  grass: ['harbour', 95, 115, 94, 70, 47],
  flags: ['harbour', 192, 107, 94, 76, 47],
  arcade: ['tower', 1, 6, 77, 70, 38],
  window: ['tower', 89, 0, 62, 80, 31],
  pillar: ['tower', 180, 0, 40, 80, 20],
  mariner: ['tower', 6, 81, 62, 78, 31],
  serpent: ['tower', 84, 81, 69, 78, 35],
  chain: ['tower', 160, 94, 79, 60, 39],
} as const;
export type Motif = keyof typeof CUT;
