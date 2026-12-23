// The Waste's paintings are loaded only on visits to this map.
import dunes from './dunes.webp';
import hall from './hall.webp';
import relics from './relics.webp';
import monuments from './monuments.webp';
import haze from './haze.webp';

export type Pen = CanvasRenderingContext2D;
export const SIDE = 192;

function canvas(w: number, h: number): Pen {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const pen = c.getContext('2d')!;
  pen.imageSmoothingEnabled = false;
  return pen;
}

async function load(url: string): Promise<HTMLImageElement> {
  const image = new Image();
  image.src = url;
  await image.decode();
  return image;
}

function sample(sheet: HTMLImageElement, col: number, row: number): Uint8ClampedArray {
  // Skip the seam between paintings.
  const c = canvas(SIDE, SIDE);
  c.drawImage(sheet, col * SIDE + 2, row * SIDE + 2, SIDE - 4, SIDE - 4, 0, 0, SIDE, SIDE);
  return c.getImageData(0, 0, SIDE, SIDE).data;
}

function cut(sheet: HTMLImageElement, x: number, y: number, w: number, h: number): HTMLCanvasElement {
  const c = canvas(w, h);
  c.drawImage(sheet, x, y, w, h, 0, 0, w, h);
  const pixels = c.getImageData(0, 0, w, h);
  for (let i = 3; i < pixels.data.length; i += 4) pixels.data[i] = pixels.data[i] > 128 ? 255 : 0;
  c.putImageData(pixels, 0, 0);
  return c.canvas;
}

export async function loadAtlas() {
  const [desert, stone, r, m, far] = await Promise.all([dunes, hall, relics, monuments, haze].map(load));
  const sky = canvas(far.width, far.height);
  sky.drawImage(far, 0, 0);
  const arcade = cut(stone, 192, 193, 192, 190);
  const floor = sample(stone, 0, 0);
  // Feather out the brightest reflected shaft before it folds back on
  // itself at a corner of the material.
  for (let y = 0; y < 72; y++) for (let x = 0; x < 72; x++) {
    const t = Math.max(0, 1 - Math.hypot(x, y) / 72);
    const p = (y * SIDE + x) * 4;
    for (let k = p; k < p + 3; k++) floor[k] += (floor[k + 96 * SIDE * 4] - floor[k]) * t;
  }
  const sun = cut(m, 5, 32, 205, 101);
  const column = cut(m, 258, 2, 75, 158);
  // Build the facade as a single silhouette. The narrow base rests on the
  // three stones immediately over the red door, leaving the approach clear.
  const gate = canvas(176, 180);
  gate.drawImage(arcade, 0, 0, 128, 190, 35, 67, 106, 112);
  for (const x of [18, 114]) gate.drawImage(column, x, 53, 44, 126);
  gate.drawImage(sun, 0, 0, 176, 85);
  return {
    distance: sky.getImageData(0, 0, far.width, far.height),
    sand: sample(desert, 0, 0), dune: sample(desert, 1, 0),
    glass: sample(desert, 0, 1), road: sample(desert, 1, 1),
    floor, rock: sample(stone, 1, 0),
    mosaic: cut(stone, 1, 193, 190, 190), arcade,
    props: {
      shard: cut(r, 31, 10, 73, 99), ledge: cut(r, 138, 39, 106, 69), needle: cut(r, 280, 9, 71, 103),
      arch: cut(r, 2, 137, 125, 100), banner: cut(r, 136, 118, 118, 126), bones: cut(r, 255, 137, 125, 98),
      aloe: cut(r, 4, 264, 114, 100), wheel: cut(r, 123, 263, 129, 100), rubble: cut(r, 264, 276, 115, 82),
      sun, column, gate: gate.canvas,
      sentinel: cut(m, 45, 169, 120, 208), veil: cut(m, 245, 170, 87, 208),
    },
  };
}

export type Atlas = Awaited<ReturnType<typeof loadAtlas>>;
export type Prop = keyof Atlas['props'];

export function oval(c: Pen, x: number, y: number, rx: number, ry: number, color: string): void {
  c.fillStyle = color;
  for (let v = -ry; v <= ry; v++) {
    const w = Math.round(rx * Math.sqrt(1 - (v / (ry + 0.25)) ** 2));
    c.fillRect(x - w, y + v, w * 2 + 1, 1);
  }
}
