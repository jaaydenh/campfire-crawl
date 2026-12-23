import { T } from '../manifest';
import depths from './depths.webp';
import marsh from './marsh.webp';
import ossuary from './ossuary.webp';
import paving from './paving.webp';
import sanctum from './sanctum.webp';
import temple from './temple.webp';
import veil from './veil.webp';
import village from './village.webp';
import willows from './willows.webp';

export type Pen = CanvasRenderingContext2D;

// Only entering this region requests the sheets. Until they decode the original
// terrain and objects can still draw, including when joining a run mid-fight.
function sheet(url: string): HTMLImageElement {
  const img = new Image();
  img.src = url;
  return img;
}

export function loadMarsh() {
  return {
    marsh: sheet(marsh), willows: sheet(willows), village: sheet(village),
    ossuary: sheet(ossuary), paving: sheet(paving),
    temple: sheet(temple), sanctum: sheet(sanctum), veil: sheet(veil), depths: sheet(depths),
  };
}
export type Art = ReturnType<typeof loadMarsh>;

export const wet = (t: T) => t === T.Murk || t === T.Flood || t === T.Bog || t === T.Bog2;
export const thicket = (t: T) => t === T.MireTree || t === T.MireTree2 || t === T.Reeds;
export const inSanctum = (x: number, y: number) => x >= 4 && x <= 23 && y >= 93 && y <= 114;
export const seed = (x: number, y: number) => (Math.imul(x, 73856093) ^ Math.imul(y, 19349663)) >>> 0;
export const clamp = (k: number) => Math.max(0, Math.min(1, k));

export function oval(c: Pen, x: number, y: number, rx: number, ry: number, color: string): void {
  c.fillStyle = color;
  for (let dy = -ry; dy <= ry; dy++) {
    const w = Math.round(rx * Math.sqrt(1 - (dy / (ry + 0.3)) ** 2));
    c.fillRect(x - w, y + dy, w * 2 + 1, 1);
  }
}

export function prop(c: Pen, art: Art, frame: number, x: number, y: number, size: number, flip = false): void {
  c.save();
  c.translate(x, y);
  if (flip) c.scale(-1, 1);
  c.drawImage(art.village, frame % 3 * 64, Math.floor(frame / 3) * 64, 64, 64, -(size >> 1), -size, size, size);
  c.restore();
}
