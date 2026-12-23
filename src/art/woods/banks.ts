// Coordinates in the paintings are relative to tile (0, 40). Paint small details once, on load.
import { Rng } from '../../rng';

type Pen = CanvasRenderingContext2D;
export const clamp = (x: number) => Math.max(0, Math.min(1, x));

export function oval(c: Pen, x: number, y: number, w: number, h: number, color: string): void {
  c.fillStyle = color;
  for (let i = -h; i <= h; i++) {
    const dx = Math.round(w * Math.sqrt(1 - (i / (h + 0.2)) ** 2));
    c.fillRect(x - dx, y + i, 2 * dx + 1, 1);
  }
}

export function banks(c: Pen, north: CanvasImageSource, south: CanvasImageSource, oak: CanvasImageSource, veteran: boolean): void {
  const rng = new Rng(1234);
  c.drawImage(north, 0, 0);
  c.drawImage(north, 496, 112, 16, 176, 512, 112, 16, 176);
  // Match the board widths at the join without stretching the entire grove.
  c.drawImage(south, 0, 0, 112, 112, 336, 288, 75, 112);
  c.drawImage(south, 112, 0, 32, 112, 411, 288, 38, 112);
  c.drawImage(south, 144, 0, 112, 112, 449, 288, 79, 112);
  // Carry the stream into the shadow of the far shore between the bend and the grove.
  c.drawImage(north, 0, 273, 336, 15, 0, 288, 336, 16);
  for (let i = 0; i < 5; i++) {
    c.globalAlpha = (5 - i) / 6;
    c.drawImage(north, 0, 287 - i, 416, 1, 0, 288 + i, 416, 1);
    c.drawImage(north, 445, 287 - i, 67, 1, 445, 288 + i, 67, 1);
  }
  c.globalAlpha = 1;
  c.fillStyle = '#123f43';
  c.fillRect(0, 299, 348, 5);
  for (let x = -9; x < 369; x += rng.int(28, 56)) {
    c.drawImage(oak, x - 48, rng.int(279, 290), 92, 87);
  }
  // Tangled crowns along both sides meet the ground at the solid verge.
  const fringe = (x: number, y: number, angle: number, length: number) => {
    c.save();
    c.translate(x, y);
    c.rotate(angle);
    c.fillStyle = '#123e3a';
    c.fillRect(0, 25, length, 36);
    for (let i = 0; i < length; i += rng.int(36, 55)) {
      c.drawImage(oak, i - 30, rng.int(-8, 1), rng.int(80, 107), rng.int(67, 84));
    }
    c.restore();
  };
  fringe(49, 92, Math.PI / 2, 116);
  fringe(510, 281, -Math.PI / 2, 147);

  // Thin the painted verge into the tile art at the northeast exit and the Veteran slab.
  const image = c.getImageData(0, 0, c.canvas.width, c.canvas.height);
  for (let y = 0; y < image.height; y++) for (let x = 0; x < image.width; x++) {
    let edge = 1;
    if (y < 288) {
      const bend = Math.sin(x * 0.23) * 3 + Math.sin(y * 0.31) * 2;
      edge = Math.min((528 - x) / 12, (y + bend - (x - 420) * 0.95) / 20, y / 15);
      if (y < 112) edge = Math.min(edge, (512 - x) / 19);
    } else if (veteran && x > 479) {
      edge = (Math.abs(y - 328) + (528 - x) * 0.32 - 8) / 12;
    }
    if (edge < 1) image.data[(y * image.width + x) * 4 + 3] *= clamp(edge + rng.range(-0.09, 0.09));
    if (x < 336 && y >= 304) image.data[(y * image.width + x) * 4 + 3] = 0;
  }
  c.putImageData(image, 0, 0);

  // Occasional scuffs and broken patches, with space between the clusters.
  for (const [x, y] of [[172, 155], [191, 150], [229, 160], [263, 163], [304, 137],
    [352, 158], [401, 174], [423, 188], [438, 215], [425, 326]]) {
    for (let i = 0; i < 17; i++) {
      c.fillStyle = rng.pick(['#e7b76582', '#ab704753', '#72483339', '#dca25685']);
      c.fillRect(x + rng.int(-9, 9), y + rng.int(-4, 4), rng.int(1, 4), rng.int(1, 2));
    }
  }
  // Paired prints head down to the wolf's grove.
  for (let i = 0; i < 6; i++) {
    const x = 422 + i * 2 + (i % 2) * 3;
    const y = 184 + 6 * i;
    c.fillStyle = '#73492e78';
    c.fillRect(x, y, 3, 2);
    c.fillRect(x, y + 3, 1, 1);
    c.fillRect(x + 2, y + 3, 1, 1);
  }
  // Submerged pebbles below the far bank.
  for (const x of [398, 404, 409, 455, 461, 465]) {
    const y = rng.int(294, 300);
    oval(c, x, y, 3, 1, '#0b424daa');
    oval(c, x, y - 1, 2, 1, '#56a47a83');
    c.fillStyle = '#bde39d99';
    c.fillRect(x - 1, y - 2, 2, 1);
  }
}

// The cast shadow follows the crown's silhouette. The much tighter contact shadow pins the roots.
export function treeShade(c: Pen, silhouette: HTMLCanvasElement, x: number, y: number, pivot: number): void {
  const rng = new Rng(x);
  const w = silhouette.width, h = silhouette.height;
  c.save();
  c.translate(x - pivot - Math.round(w * 0.16), y - Math.round(h * 0.22));
  c.transform(1, 0, 0.24, 0.39, 0, 0);
  c.globalAlpha = 0.29;
  c.drawImage(silhouette, 0, 0);
  c.restore();
  oval(c, x - 2, y - 1, Math.round(w / 7), 3, '#052a3294');
  for (let i = 0; i < 14; i++) {
    const u = x + rng.int(-12, 27), v = y + rng.int(-7, 2);
    c.fillStyle = rng.pick(['#97732b', '#deaa4f', '#b6be4a', '#769230']);
    c.fillRect(u, v, 2, 1);
    c.fillRect(u + 1, v - 1, 2, 1);
  }
}
