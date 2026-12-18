// The campfire on the title screen: pixel art that is simulated rather than drawn frame by frame.
// Heat rises through a small grid and is painted in the game's fire colours at the game's pixel
// size; sparks, a bed of coals, a dithered halo and a soft wash of firelight sit around it.
import { type Img, blank, outline, over, set } from '../art/draw';
import { audio } from '../audio/audio';
import { TICK_MS, claimFire, colour, fire, fireGlow, paintFlame, stepFire, warmFire } from './flame';

/** Screen pixels per game pixel, the same as the rest of the art. */
const SCALE = 3;
/** Canvas size in game pixels. It is far larger than the fire so the halo and the sparks have room. */
const W = 128;
const H = 112;
/** Where the fire stands on the canvas: its centre column, and the row the stones rest on. */
const FX = 64;
const GY = 84;

/** The logs and stones, in game pixels. */
const BW = 32;
const BH = 14;

const COALS = [colour('r'), colour('R'), colour('o'), colour('O')];

// ---------------------------------------------------------------- logs and stones

function buildBase(): Img {
  const stamp = (rows: string[], x0: number, y0: number): Img => {
    const img = blank(BW, BH);
    rows.forEach((row, y) => [...row].forEach((c, x) => c !== '.' && set(img, x0 + x, y0 + y, c)));
    return outline(img);
  };
  // Two logs crossed in a low X, charred where the fire sits on them.
  const log = (rising: boolean): Img => {
    const img = blank(BW, BH);
    for (let i = 0; i < 20; i++) {
      const x = rising ? 6 + i : 25 - i;
      const y = 8 - Math.floor(i / 3);
      const burnt = Math.abs(i - 9.5) < 3;
      const sawn = i === 19;
      set(img, x, y, sawn ? 'D' : burnt ? 'B' : 'd');
      set(img, x, y + 1, sawn ? 'd' : burnt ? 'b' : 'B');
      set(img, x, y + 2, burnt ? '1' : 'b');
    }
    return outline(img);
  };
  // A ring of stones seen from the front: the near ones along the ground, one further back at each side.
  // Their tops and inner faces catch the firelight.
  const stones: Img[] = [
    stamp(['.D4.', 'D432', '.32.'], 1, 7),
    stamp(['.4D.', '34D3', '.23.'], 27, 7),
    stamp(['.4D4.', '44D32', '.332.'], 4, 10),
    stamp(['.4DD4.', '44D432', '.3322.'], 10, 10),
    stamp(['.4D4.', '34D43', '.233.'], 17, 10),
    stamp(['.D4.', '2344', '.23.'], 23, 10),
  ];
  let img = over(log(false), log(true));
  for (const s of stones) img = over(img, s);
  return img;
}

// ---------------------------------------------------------------- the fire itself

/** What stands under the flame: drawn once, and the coals that glow in the gap under the logs. */
const hearth = {
  base: null as Img | null,
  coals: [] as { i: number; phase: number; rate: number }[],
};

function paint(ctx: CanvasRenderingContext2D, image: ImageData, px: Uint32Array): void {
  const f = fire;
  const base = hearth.base!;
  const bx = FX - BW / 2;
  const by = GY - (BH - 1);
  px.fill(0);

  // coals glowing under the crossed logs, each on its own slow pulse
  for (const c of hearth.coals) {
    const v = 0.5 + 0.5 * Math.sin(f.time * c.rate + c.phase) + f.flare * 0.5;
    px[c.i] = COALS[Math.min(COALS.length - 1, Math.floor(v * COALS.length))];
  }
  for (let y = 0; y < BH; y++) {
    for (let x = 0; x < BW; x++) {
      const key = base.px[y * BW + x];
      if (key !== '.') px[(by + y) * W + bx + x] = colour(key);
    }
  }
  paintFlame(px, W, H, FX, GY);
  ctx.putImageData(image, 0, 0);
}

// ---------------------------------------------------------------- the light around it

const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];

/** The halo in the air and the lit ground under the fire. Painted once: only its brightness flickers. */
function paintGlow(ctx: CanvasRenderingContext2D): void {
  const image = ctx.createImageData(W, H);
  const px = new Uint32Array(image.data.buffer);
  const ground = [colour('b'), colour('B'), colour('e')];
  const air = ['r', 'R', 'R', 'o', 'o', 'o', 'o'];
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      const th = (BAYER[(y & 3) * 4 + (x & 3)] + 0.5) / 16;
      // ordered dither: a level between two bands becomes a pattern of both
      const band = (v: number): number => Math.floor(v) + (v - Math.floor(v) > th ? 1 : 0);

      const gx = (x - FX + 0.5) / 34;
      const gy = (y - (GY - 2)) / 7.5;
      const lit = band((1 - Math.sqrt(gx * gx + gy * gy)) * 3.3);
      if (lit > 0) {
        px[y * W + x] = ground[Math.min(ground.length, lit) - 1];
        continue;
      }
      const hx = (x - FX + 0.5) / 60;
      const hy = (y - (GY - 22)) / 54;
      const d = Math.sqrt(hx * hx + hy * hy);
      if (d >= 1) continue;
      const level = Math.min(air.length, band((1 - d) ** 1.8 * air.length));
      if (level > 0) px[y * W + x] = colour(air[level - 1], Math.round((level / air.length) * 150));
    }
  }
  ctx.putImageData(image, 0, 0);
}

function makeCanvas(cls: string): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const cv = document.createElement('canvas');
  cv.width = W;
  cv.height = H;
  cv.className = cls;
  cv.setAttribute('aria-hidden', 'true');
  // the fire stands at the middle of the bottom edge of its holder
  cv.style.cssText = `width:${W * SCALE}px;height:${H * SCALE}px;left:50%;margin-left:${-FX * SCALE}px;bottom:${-(H - GY) * SCALE}px`;
  return [cv, cv.getContext('2d')!];
}

/** Lights the fire inside `host`. It burns until the host leaves the page or a new fire is lit. */
export function mountCampfire(host: HTMLElement, onFrame?: (tick: number, warmth: number) => void): void {
  if (!hearth.base) {
    hearth.base = buildBase();
    // the coal bed fills the gap under the crossed logs
    for (let y = 8; y <= 9; y++) {
      for (let x = 16 - (y - 6) * 2; x < 16 + (y - 6) * 2; x++) {
        if (hearth.base.px[y * BW + x] === '.') hearth.coals.push({ i: (GY - (BH - 1) + y) * W + FX - BW / 2 + x, phase: Math.random() * 6.3, rate: 0.12 + Math.random() * 0.3 });
      }
    }
  }
  warmFire();

  const [glowCv, glowCtx] = makeCanvas('fireglow');
  const [fireCv, ctx] = makeCanvas('firepix');
  const light = document.createElement('div');
  light.className = 'firelight';
  host.append(glowCv, fireCv, light);
  paintGlow(glowCtx);
  const image = ctx.createImageData(W, H);
  const px = new Uint32Array(image.data.buffer);
  paint(ctx, image, px);

  onFrame?.(fire.time, fireGlow());
  const mine = claimFire();
  // For anyone who has asked for less motion the fire is a still picture: one frame, a steady glow, no loop.
  if (typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches) return;

  let last = performance.now();
  let owed = 0;
  const frame = (now: number): void => {
    if (!mine() || !host.isConnected) return;
    owed = Math.min(owed + now - last, TICK_MS * 3);
    last = now;
    if (owed >= TICK_MS) {
      while (owed >= TICK_MS) {
        if (stepFire()) audio.sfx('pop');
        owed -= TICK_MS;
      }
      paint(ctx, image, px);
      const g = fireGlow();
      onFrame?.(fire.time, g);
      glowCv.style.opacity = (0.72 + 0.28 * g).toFixed(3);
      light.style.opacity = (0.78 + 0.22 * g).toFixed(3);
      // whatever holds the fire now: a screen that redraws itself moves the fire into its new drawing
      host.parentElement?.style.setProperty('--fire', g.toFixed(3));
    }
    requestAnimationFrame(frame);
  };
  requestAnimationFrame(frame);
}
