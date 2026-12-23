import { clamp, oval } from './banks';

type Pen = CanvasRenderingContext2D;

// Foot of the shaft, length, half-width, phase. The brightest pairs line up with the
// breaks above the oak's door and the grassy stretch on the near side of the bridge.
const RAYS = [
  [63, 151, 132, 13, 0], [90, 148, 138, 4, 1], [127, 139, 129, 8, 4],
  [170, 184, 169, 18, 2], [191, 181, 155, 5, 3], [226, 117, 104, 9, 4],
  [320, 206, 157, 14, 2], [350, 174, 123, 6, 0], [416, 227, 107, 8, 5],
  [383, 367, 91, 10, 1], [453, 355, 84, 5, 3],
];

// Pairs of shafts through gaps overhead. Anchor them to the clearings so the
// light stays on the same patch of ground when the camera moves.
const CLEARINGS = [
  [34, 44], [38, 41], [44, 41], [49, 40], [53, 42], [57, 37], [62, 33],
  [66, 29], [70, 26], [72, 31], [76, 29], [82, 28], [87, 24], [91, 22],
  [91, 14], [96, 21], [102, 21], [109, 24], [113, 27], [118, 25],
  [115, 21], [111, 13], [117, 31], [120, 37],
].flatMap(([x, y], i) => [
  [16 * x + 5, 16 * y + 9, 103 + i * 29 % 61, 10 + i % 6, i * 1.7],
  [16 * x + 24, 16 * y + 4, 100 + i * 29 % 53, 3 + i % 4, i + 2],
]);

function beams(c: Pen, time: number, sun: number, rays: number[][], end: number): void {
  // The cloud sheet above the world dims the leaves and the ground together.
  c.save();
  c.fillStyle = '#fff194';
  for (const [x, y, len, radius, phase] of rays) {
    const sway = Math.sin(time * 0.67 + phase) + 0.4 * Math.sin(time * 1.42 + phase * 3);
    const light = sun * (0.7 + 0.29 * sway);
    for (let i = 0; i < len; i++) {
      const k = i / len;
      const w = Math.round(radius * (1.1 - k * 0.57));
      const mid = Math.round(x + i * 0.91 + sway * (6 - 4 * k));
      const a = light * Math.sin(k * Math.PI) * 0.066 * clamp((end - mid) / 26);
      c.globalAlpha = a;
      c.fillRect(mid - w, y - i, w * 2, 1);
      c.fillRect(mid - (w >> 1), y - i, w, 1);
    }
    // Small stepped pools of light roll in and out of the beam, with a little leaf flutter.
    for (let i = 0; i < 19; i++) {
      const p = i * 2.4 + phase;
      const u = Math.cos(p) * radius * 1.6;
      const glint = 1 + 0.6 * Math.sin(time * 1.21 + p * 2.4);
      const left = Math.round(x + u + sway * 6 + Math.sin(time + p) * 2);
      const top = Math.round(y - u * 0.51 + Math.sin(3.4 * p) * 5);
      c.globalAlpha = light * glint * 0.112;
      for (let j = 0; j < 3; j++) c.fillRect(left - 2 * j, top + j, Math.round(6 * glint) - j, 1);
    }
  }
  c.restore();
}

export function clearingLight(c: Pen, time: number, sun: number, left: number, top: number): void {
  if (!sun) return;
  const rays = CLEARINGS.filter(([x, y, length]) => x + length > left && x < left + c.canvas.width + 35 &&
    y + 24 > top && y - length < top + c.canvas.height);
  beams(c, time, sun, rays, Infinity);
  c.save();
  c.fillStyle = '#fffcc0';
  for (const [x, y, , , phase] of rays) {
    for (let i = 0; i < 6; i++) {
      const p = phase + i * 17.34;
      c.globalAlpha = sun * 0.83 * Math.max(0, Math.cos(p + time * 0.83)) ** 3;
      c.fillRect(Math.round(x + 35 * Math.sin(p) + 6 * Math.sin(time + p)),
        Math.round(y - 9 * i - 6 * Math.sin(time * 0.49 + p)), 1, 1);
    }
  }
  c.restore();
}

export function sunlight(c: Pen, time: number, sun: number): void {
  beams(c, time, sun, RAYS, 510);
  c.save();
  c.fillStyle = '#fffcc0';
  for (let i = 0; i < 48; i++) {
    const p = i * 17.34;
    c.globalAlpha = sun * 0.83 * Math.max(0, Math.cos(p + time * 0.83)) ** 3;
    const x = 38 + (i * 79.21) % 434 + 6 * Math.cos(time * 0.37 + p);
    const y = 69 + (i * 47) % 143 - 6 * Math.sin(time * 0.49 + p);
    c.fillRect(Math.floor(x), Math.floor(y), 1, 1);
  }
  // The little window breathes independently of the weather.
  const ember = 0.8 + 0.13 * Math.sin(time * 3) + 0.07 * Math.sin(time * 7);
  c.globalAlpha = ember;
  oval(c, 123, 100, 15, 15, '#ff812117');
  oval(c, 123, 100, 9, 9, '#ffb33231');
  oval(c, 123, 100, 4, 4, '#ffdd575e');
  c.restore();
}

const STONES = [[37, 277, 16], [149, 272, 12], [311, 276, 19], [379, 283, 7], [415, 295, 5], [448, 295, 5]];

// The darkest strip at the base of the cliff barely moves. Narrow trails travel
// downstream from the fixed stones and the posts, breaking up their reflections.
export function current(c: Pen, t: number, bank: HTMLCanvasElement): void {
  c.save();
  // Narrow, displaced strips reflect both the cliff and the bridge rails.
  for (let i = 0; i < 11; i++) {
    const shift = Math.round(1.8 * Math.sin(i * 1.1 + t * 2.7));
    c.globalAlpha = (11 - i) * 0.014;
    c.drawImage(bank, 0, 258 - 2 * i, 416, 1, shift, 264 + i, 416, 1);
    c.drawImage(bank, 445, 258 - 2 * i, 67, 1, 445 + shift, 264 + i, 67, 1);
  }
  for (let i = 0; i < 34; i++) {
    const phase = i * 11.79;
    const x = Math.floor((phase * 23 + t * 9) % 509);
    const y = Math.round(268 + i * 7 % 18 + Math.sin(phase + t * 2));
    if ((x > 406 && x < 447) || STONES.some(([u, v, r]) => Math.abs(u - x) < r && Math.abs(v - y) < 6)) continue;
    c.globalAlpha = 0.48 * Math.abs(Math.cos(phase + t * 1.44)) ** 5;
    c.fillStyle = '#a9ffe4';
    c.fillRect(x, y, 3 + i % 6, 1);
    c.fillRect(x + 5, y - 1, 2, 1);
  }
  for (const [x, y, size] of STONES) {
    const phase = (x * 0.8 + t * 0.7) % 1;
    const r = size + Math.round(phase * 7);
    const post = y > 290;
    c.globalAlpha = 0.35 * Math.sin(phase * Math.PI);
    c.fillStyle = '#8dffcd';
    for (let dy = -3; dy <= 3; dy++) {
      const u = Math.round(r * Math.sqrt(1 - (dy / 3.4) ** 2));
      if (x !== 448) c.fillRect(x - u, y + dy, 2, 1);
      if (x !== 415) c.fillRect(x + u, y + dy, 2, 1);
    }
    if (post) {
      c.fillStyle = '#5b3d34';
      for (let i = 0; i < 13; i++) c.fillRect(x - 3 + Math.round(1.6 * Math.sin(i + t * 4)), y - i, 6, 1);
    } else {
      c.fillRect(x + r, y + 2, 7, 1);
      c.fillRect(x + r + 5, y + 1, 8, 1);
    }
  }
  c.restore();
}
