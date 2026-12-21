// The world map on the camp's table: the painted sheet, the names and marks laid over it, and the dragging,
// scrolling and zooming. The camp screen redraws itself on every click, so the map is one element that lives
// for the whole page and is moved into each new drawing: where the player had scrolled to is not lost.
import { SHEET_H, SHEET_W, type AtlasPainting } from '../art/worldmap';

/** Something laid over the sheet at a point on it: a place's name, the party, a line of lettering. */
export interface MapMark {
  x: number;
  y: number;
  cls: string;
  html: string;
  /** Set when the mark can be clicked: the `data-act` and `data-id` it carries. */
  act?: { name: string; id: string };
  title?: string;
}

export interface MapModel {
  /** Changes whenever the sheet has to be painted again. */
  key: string;
  paint: () => AtlasPainting;
  marks: MapMark[];
  /** How much of each edge of the view is under other parts of the screen, in stage pixels. */
  pad: { top: number; right: number; bottom: number; left: number };
  /** A point on the sheet to bring to the middle at once. */
  focus?: { x: number; y: number } | null;
}

/** Sheet pixels drawn at one, two and so on game pixels' worth of screen: the steps the zoom rests on. */
const STEPS = [0.5, 0.75, 1, 1.5, 2];
/** Stage pixels to a game pixel. */
const GAME_PX = 3;

const v = {
  el: null as HTMLElement | null,
  sheet: null as unknown as HTMLElement,
  canvas: null as unknown as HTMLCanvasElement,
  marks: null as unknown as HTMLElement,
  key: '',
  pad: { top: 0, right: 0, bottom: 0, left: 0 },
  /** The point of the sheet at the middle of the open part of the view. */
  cx: SHEET_W / 2,
  cy: SHEET_H / 2,
  step: 0, // index into the zoom steps this window offers
  z: GAME_PX, // stage pixels to a sheet pixel, as drawn right now
  anim: 0,
  painting: null as AtlasPainting | null,
  weather: 0,
};

const reduced = typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)');
const still = (): boolean => reduced && reduced.matches;

/** One weather loop for the sheet, even when a camp action replaces all the menus. */
function showWeather(): void {
  if (v.weather) cancelAnimationFrame(v.weather);
  v.weather = 0;
  const painting = v.painting;
  if (!painting) return;
  const ctx = v.canvas.getContext('2d')!;
  const img = ctx.createImageData(SHEET_W, SHEET_H);
  const out = new Uint32Array(img.data.buffer);
  img.data.set(painting.data);
  ctx.putImageData(img, 0, 0);
  if (still() || !v.el?.isConnected) return;
  const start = performance.now();
  let last = 0;
  const tick = (now: number): void => {
    if (!v.el?.isConnected) {
      v.weather = 0;
      return;
    }
    const frame = Math.floor((now - start) * 12 / 1000);
    if (frame > last) {
      last = frame;
      painting.frame(out, frame / 12);
      ctx.putImageData(img, 0, 0);
    }
    v.weather = requestAnimationFrame(tick);
  };
  v.weather = requestAnimationFrame(tick);
}

/** Screen pixels to a stage pixel: the stage is scaled to fit the window. */
function stageScale(): number {
  const el = v.el!;
  return el.offsetWidth ? el.getBoundingClientRect().width / el.offsetWidth || 1 : 1;
}

/**
 * The zooms on offer: each puts a sheet pixel on a whole number of screen pixels, so the art stays crisp. In a window
 * too small for the stage nothing is on whole pixels anyway, and the steps are taken as they are.
 */
function zooms(): number[] {
  const k = stageScale();
  const out: number[] = [];
  for (const f of STEPS) {
    const z = k < 1 ? GAME_PX * f : Math.round(GAME_PX * f * k) / k;
    if (!out.length || z > out[out.length - 1] + 0.01) out.push(z);
  }
  return out;
}

/** The middle of the part of the view that nothing else covers, in stage pixels. */
const middle = (): { x: number; y: number } => ({
  x: v.pad.left + (v.el!.clientWidth - v.pad.left - v.pad.right) / 2,
  y: v.pad.top + (v.el!.clientHeight - v.pad.top - v.pad.bottom) / 2,
});

/** Puts the sheet where `cx`, `cy` and `z` say, after keeping it from being scrolled out of sight. */
function place(): void {
  const el = v.el;
  if (!el || !el.clientWidth) return;
  const k = stageScale();
  const m = middle();
  // the sheet may be pulled until its edge reaches a little way inside the open part of the view
  const slack = 36;
  const halfW = (el.clientWidth - v.pad.left - v.pad.right) / 2 / v.z - slack / v.z;
  const halfH = (el.clientHeight - v.pad.top - v.pad.bottom) / 2 / v.z - slack / v.z;
  v.cx = halfW * 2 >= SHEET_W ? SHEET_W / 2 : Math.min(SHEET_W - halfW, Math.max(halfW, v.cx));
  v.cy = halfH * 2 >= SHEET_H ? SHEET_H / 2 : Math.min(SHEET_H - halfH, Math.max(halfH, v.cy));
  const snap = (n: number): number => Math.round(n * k) / k; // on a whole screen pixel
  v.sheet.style.transform = `translate(${snap(m.x - v.cx * v.z)}px, ${snap(m.y - v.cy * v.z)}px)`;
  v.sheet.style.setProperty('--z', String(v.z));
  v.canvas.style.width = `${SHEET_W * v.z}px`;
  v.canvas.style.height = `${SHEET_H * v.z}px`;
}

/** Eases the zoom to a step, holding still the point of the sheet under `at` (stage pixels in the view). */
function zoomTo(step: number, at = middle()): void {
  const list = zooms();
  v.step = Math.min(list.length - 1, Math.max(0, step));
  const from = v.z;
  const to = list[v.step];
  const m = middle();
  const sx = v.cx + (at.x - m.x) / from; // the sheet point under the cursor
  const sy = v.cy + (at.y - m.y) / from;
  const run = ++v.anim;
  const t0 = performance.now();
  const span = still() || from === to ? 0 : 140;
  const frame = (now: number): void => {
    if (run !== v.anim) return;
    const t = span ? Math.min(1, (now - t0) / span) : 1;
    v.z = from + (to - from) * (1 - (1 - t) * (1 - t));
    v.cx = sx - (at.x - m.x) / v.z;
    v.cy = sy - (at.y - m.y) / v.z;
    place();
    if (t < 1) requestAnimationFrame(frame);
  };
  frame(t0);
}

function build(): HTMLElement {
  const el = document.createElement('div');
  el.className = 'wm';
  v.sheet = document.createElement('div');
  v.sheet.className = 'wm-sheet';
  v.canvas = document.createElement('canvas');
  v.canvas.width = SHEET_W;
  v.canvas.height = SHEET_H;
  v.marks = document.createElement('div');
  v.marks.className = 'wm-marks';
  v.sheet.append(v.canvas, v.marks);
  el.append(v.sheet);

  // dragging: the sheet follows the pointer once it has moved a little, and the click that ends a drag is not a click
  let drag: { id: number; x: number; y: number; cx: number; cy: number; moved: boolean } | null = null;
  let swallow = false;
  el.addEventListener('pointerdown', (e) => {
    if (e.button !== 0) return;
    swallow = false;
    drag = { id: e.pointerId, x: e.clientX, y: e.clientY, cx: v.cx, cy: v.cy, moved: false };
  });
  el.addEventListener('pointermove', (e) => {
    if (!drag || e.pointerId !== drag.id) return;
    // a press let go outside the map, before the sheet took the pointer, never sends its pointerup here
    if (!e.buttons) return void (drag = null);
    const k = stageScale();
    const dx = (e.clientX - drag.x) / k;
    const dy = (e.clientY - drag.y) / k;
    if (!drag.moved) {
      if (Math.hypot(dx, dy) < 5) return;
      drag.moved = true;
      v.anim++;
      el.setPointerCapture(drag.id);
      el.classList.add('drag');
    }
    v.cx = drag.cx - dx / v.z;
    v.cy = drag.cy - dy / v.z;
    place();
  });
  const drop = (e: PointerEvent): void => {
    if (!drag || e.pointerId !== drag.id) return;
    swallow = drag.moved;
    drag = null;
    el.classList.remove('drag');
  };
  el.addEventListener('pointerup', drop);
  // no click follows a drag the browser called off, so there is none to swallow
  el.addEventListener('pointercancel', (e) => {
    drop(e);
    swallow = false;
  });
  el.addEventListener(
    'click',
    (e) => {
      if (!swallow) return;
      swallow = false;
      e.stopPropagation();
      e.preventDefault();
    },
    true,
  );

  // the wheel zooms about the cursor: a notch of a mouse wheel is a step, a trackpad's stream of small moves adds up to one
  let turned = 0;
  let quiet = 0;
  el.addEventListener(
    'wheel',
    (e) => {
      e.preventDefault();
      const now = performance.now();
      if (now - quiet > 250) turned = 0;
      quiet = now;
      turned += e.deltaMode ? e.deltaY * 40 : e.deltaY;
      if (Math.abs(turned) < 40) return;
      const r = el.getBoundingClientRect();
      const k = stageScale();
      zoomTo(v.step + (turned < 0 ? 1 : -1), { x: (e.clientX - r.left) / k, y: (e.clientY - r.top) / k });
      turned = 0;
    },
    { passive: false },
  );

  if (reduced) reduced.addEventListener('change', showWeather);
  if (typeof ResizeObserver === 'function') new ResizeObserver(() => fit()).observe(el);
  return el;
}

/** After the window changes size: the zoom steps may have changed with it. */
function fit(): void {
  if (!v.el?.isConnected) return;
  const list = zooms();
  // Resizing can merge two zoom steps. Keep the closest scale, even if its index changed.
  v.step = list.reduce((best, z, i) => Math.abs(z - v.z) < Math.abs(list[best] - v.z) ? i : best, 0);
  v.anim++;
  v.z = list[v.step];
  place();
}

/** Puts the map where `host` stands in the screen that has just been drawn, showing what `model` says. */
export function mountWorldMap(host: HTMLElement, model: MapModel): void {
  v.el ??= build();
  host.replaceWith(v.el);
  if (v.key !== model.key) {
    v.key = model.key;
    v.painting = model.paint();
    showWeather();
  } else if (!v.weather && !still()) showWeather();
  v.marks.innerHTML = model.marks
    .map((m) => {
      const at = `style="left:calc(var(--z) * ${m.x}px);top:calc(var(--z) * ${m.y}px)"`;
      const title = m.title ? ` title="${m.title}"` : '';
      return m.act ? `<button class="wm-mark ${m.cls}" data-act="${m.act.name}" data-id="${m.act.id}" ${at}${title}>${m.html}</button>` : `<div class="wm-mark ${m.cls}" ${at}${title}>${m.html}</div>`;
    })
    .join('');
  v.pad = model.pad;
  if (model.focus) {
    v.cx = model.focus.x;
    v.cy = model.focus.y;
  }
  fit();
}

/** One step in (1) or out (-1), about the middle of the view. */
export function zoomWorldMap(dir: 1 | -1): void {
  if (v.el?.isConnected) zoomTo(v.step + dir);
}

/** Scrolls the map by a part of the view: 1 is a whole view to the right or down. */
export function panWorldMap(dx: number, dy: number): void {
  const el = v.el;
  if (!el?.isConnected) return;
  v.anim++;
  v.cx += (dx * (el.clientWidth - v.pad.left - v.pad.right)) / v.z;
  v.cy += (dy * (el.clientHeight - v.pad.top - v.pad.bottom)) / v.z;
  place();
}

/** Brings a point of the sheet to the middle of the view. */
export function centreWorldMap(x: number, y: number): void {
  if (!v.el?.isConnected) return;
  const from = { x: v.cx, y: v.cy };
  const run = ++v.anim;
  const t0 = performance.now();
  const span = still() ? 0 : 220;
  const frame = (now: number): void => {
    if (run !== v.anim) return;
    const t = span ? Math.min(1, (now - t0) / span) : 1;
    const e = 1 - (1 - t) * (1 - t);
    v.cx = from.x + (x - from.x) * e;
    v.cy = from.y + (y - from.y) * e;
    place();
    if (t < 1) requestAnimationFrame(frame);
  };
  frame(t0);
}
