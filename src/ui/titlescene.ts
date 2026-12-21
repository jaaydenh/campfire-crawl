// The opening clearing. World pixels are three stage pixels, with extra forest beyond the stage for wide screens.
import { campHero, trophyArt, type Trophy } from '../art/camp';
import { blank, get, line, over, rng, type Img } from '../art/draw';
import { PALETTE_HEX } from '../art/palette';
import { mountCampfire } from './campfire';

type Pen = CanvasRenderingContext2D;
const W = 576, H = 324;
const X = 96, Y = 54; // top left of the 384 × 216 playfield
const dark = '#090d1b';
/** Where each boss's keepsake stands in the clearing, in the order the bosses are beaten. */
const KEEPSAKE_X = [98, 286, 78, 306, 58];

export interface TitleProgress {
  trophies: Trophy[];
  secrets: number;
  checkpoints: number;
  tier: number;
}

function layer() {
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const g = canvas.getContext('2d')!;
  g.translate(X, Y);
  return g;
}

function dot(g: Pen, x: number, y: number, ink: string, w = 1, h = 1) {
  g.fillStyle = ink;
  g.fillRect(Math.round(x), Math.round(y), w, h);
}

function oval(g: Pen, x: number, y: number, w: number, h: number, ink: string) {
  for (let dy = -h; dy <= h; dy++) {
    const span = Math.round(w * Math.sqrt(1 - (dy / h) ** 2));
    dot(g, x - span, y + dy, ink, 2 * span + 1);
  }
}

function glow(g: Pen, x: number, y: number, r: number, ink: string) {
  const gradient = g.createRadialGradient(x, y, 0, x, y, r);
  gradient.addColorStop(0, ink);
  gradient.addColorStop(1, 'transparent');
  g.fillStyle = gradient;
  g.fillRect(x - r, y - r, r * 2, r * 2);
}

function pine(g: Pen, x: number, base: number, height: number, ink: string, rand: () => number) {
  const top = base - height;
  dot(g, x, top, ink, Math.max(1, Math.floor(height / 28)), height);
  for (let y = 2; y < height * 0.9; y++) {
    const tier = Math.max(3, Math.floor(3 + y / 7));
    const w = Math.ceil((y / 6 + 0.5) * (0.6 + (y % tier) / tier * 0.65));
    for (const d of [-1, 1]) {
      const span = Math.ceil(w * (0.6 + rand() * 0.65));
      dot(g, x + (d < 0 ? 1 - span : 0), top + y, ink, span);
      if (span > 2) dot(g, x + d * span, top + y + 1, ink, 1, 1 + Math.floor(rand() * 3));
    }
  }
}

// A high keep, a pair of turrets and two outlying watchtowers on the cliff.
const towers = [[290, 20, 5], [281, 32, 3], [300, 29, 3], [274, 41, 2], [308, 40, 2]];
function skyline(g: Pen) {
  const rand = rng(916);
  const sky = g.createLinearGradient(0, -10, 0, 81);
  for (const [stop, ink] of [[0, '#0a1129'], [0.36, '#223862'], [0.63, '#596997'], [0.85, '#d38b88'], [1, '#ffc384']] as const) sky.addColorStop(stop, ink);
  g.fillStyle = sky;
  g.fillRect(-X, -Y, W, 158);
  for (let i = 0; i < 160; i++) {
    const x = Math.round(38 + rand() * 308), y = Math.round(rand() * 96 - 48);
    if (i % 16 === 0) {
      dot(g, x - 1, y, '#94a8d3', 3);
      dot(g, x, y - 1, '#94a8d3', 1, 3);
    }
    dot(g, x, y, i % 3 ? '#8798bf' : '#fff7db');
  }
  glow(g, 95, 34, 42, '#ffeac350');
  oval(g, 95, 34, 12, 12, '#ffeebf');
  oval(g, 93, 32, 10, 10, '#fff8d7');
  for (let i = 0; i < 51; i++) {
    const x = 53 + rand() * 260, y = 33 + rand() * 27;
    dot(g, x, y, '#d5d4f334', 4 + Math.floor(rand() * 24));
  }
  // Successively darker ridges and a pass leading back to the castle.
  for (let row = 0; row < 3; row++) {
    let noise = 0;
    for (let x = 0; x < 384; x++) {
      noise = 0.9 * noise + (rand() - 0.5) * 2;
      const y = Math.round(55 + row * 8 + 7 * Math.sin(x / 22 + row * 3) + 4 * Math.sin(x / 8 + row) + noise);
      const ink = ['#57577e', '#3c4266', '#252e50'][row];
      dot(g, x, y, ink, 1, 104 - y);
      if (row && rand() < 0.4) pine(g, x, y + 2, Math.floor(4 + row * rand() * 6), ink, rand);
    }
  }
  for (let x = 254; x < 333; x++) {
    const y = 54 + Math.max(0, Math.abs(x - 291) - 15) * 0.78 + rand() * 3;
    dot(g, x, y, '#252848', 1, 20);
  }
  dot(g, 274, 47, '#242744', 35, 10);
  for (let x = 274; x <= 309; x += 3) dot(g, x, 45, '#242744', 2, 3);
  for (const [x, y, r] of towers) {
    const roof = r * 2 + 3;
    dot(g, x - r, y + roof, '#212541', r * 2 + 1, 56 - y - roof);
    dot(g, x - r, y + roof, '#454364', 2, 55 - y - roof);
    for (let j = 0; j <= roof; j++) {
      const w = Math.floor(j * (r + 1) / roof);
      dot(g, x - w, y + j, '#181e38', w * 2 + 1);
      dot(g, x - w, y + j, '#59517b');
    }
    dot(g, x, y - 3, '#1b203c', 1, 4);
    dot(g, x - 1, y + roof + 2, '#ffc57c', 1, 2);
  }
}

function woods(g: Pen) {
  const rand = rng(617);
  // The blue forest floor drops to black underneath the save picker.
  const floor = g.createLinearGradient(0, 79, 0, 165);
  floor.addColorStop(0, '#22233b');
  floor.addColorStop(0.42, '#101323');
  floor.addColorStop(1, '#090c16');
  g.fillStyle = floor;
  g.fillRect(-X, 79, W, H);
  for (let i = 0; i < 100; i++) {
    const x = Math.floor(rand() * W) - X;
    const h = Math.floor(8 + rand() * 18 + Math.min(48, Math.max(0, Math.abs(x - 192) - 80) * 0.32));
    pine(g, x, 83, x > 261 && x < 314 ? Math.min(h, 23) : h, i < 50 ? '#232d4b' : '#141e37', rand);
  }
  for (const d of [-1, 1]) {
    const at = (distance: number) => 192 + d * distance;
    for (const x of [64, 81, 118, 135, 151, 177, 216]) {
      pine(g, at(x), 90, Math.floor(28 + rand() * 17 + Math.max(0, x - 92) * 0.5), '#10182d', rand);
    }
    // Outer trees overhang the clearing. Thin bark ridges pick up the last light of the sky.
    for (const [distance, width, foot] of [[137, 6, 91], [151, 13, 99], [180, 24, 122], [204, 12, 120], [239, 32, 120], [274, 27, 122]]) {
      const trunk = distance > 160 ? '#070c18' : '#0d1325';
      const bend = (y: number) => at(distance - Math.round((foot - y) * 0.11 + 2 * Math.sin(y / 19 + distance)));
      for (let y = -Y; y < foot; y++) {
        const x = bend(y);
        const root = Math.max(0, 14 - foot + y);
        const w = width + Math.floor(root * root / 16);
        dot(g, x - w, y, trunk, w * 2 + 1);
        if (rand() < 0.8) dot(g, x - d * w, y, y > 73 ? '#492735' : '#313050', 1, 2);
        if (rand() < 0.65) dot(g, x - d * (w - 3), y, '#1c1d32', 1, 3);
      }
      for (let b = 0; b < 5; b++) {
        const start = 44 - b * 18 + Math.floor(rand() * 9);
        const len = Math.min(Math.floor(18 + rand() * 32), distance - (start > 19 ? 126 : 101));
        for (let i = 0; i < len; i++) {
          const x = bend(start) - d * i;
          const y = start - Math.floor(Math.sqrt(i) * 3 + i / 5);
          dot(g, x, y, trunk, 2, Math.ceil(2 + width * 0.4 * (1 - i / len)));
          if (i < len / 2 || rand() > 0.35 || (Math.abs(x - 192) < 123 && y > 6)) continue;
          oval(g, x, y - 3, 6 + Math.floor(rand() * 6), 3 + Math.floor(rand() * 5), trunk);
          if (rand() < 0.4) dot(g, x, y, trunk, 1, 5 + Math.floor(rand() * 9));
        }
      }
    }
    for (let j = 0; j < 580; j++) {
      const distance = 103 + rand() * 185;
      const y = 95 + Math.floor(rand() * 30);
      const x = at(distance);
      oval(g, x, y, 2 + Math.floor(rand() * 7), 1 + Math.floor(rand() * 5), '#090e1c');
      dot(g, x, y - 2, '#192036', 2, 1);
    }
  }
  // A shallow, dappled pool of light and long shadows stretching away from the hearth.
  const ramp = ['#18192b', '#242037', '#382538', '#573039', '#874134', '#b45a35', '#ec873b', '#ffa552'];
  for (let y = 83; y < 123; y++) for (let x = 79; x <= 305; x++) {
    const r = Math.hypot((x - 192) / 105, (y - 101) / 19);
    const shade = Math.floor((1 - r) * ramp.length + rand() * 0.9);
    if (shade > 0) dot(g, x, y, ramp[shade - 1]);
  }
  for (let i = 0; i < 340; i++) {
    const x = 62 + rand() * 258, y = 88 + rand() * 33;
    dot(g, x, y, i % 4 ? '#100c1d60' : '#f49b5e46', 1 + Math.floor(rand() * 4));
  }
  for (let j = 0; j < 68; j++) {
    const x = -20 + rand() * 424, y = 111 + rand() * 12;
    if (Math.abs(x - 192) < 45) continue;
    oval(g, x, y, 3 + Math.floor(rand() * 6), 2, dark);
    dot(g, x, y - 2, '#3b273a', 4);
  }
}


// Add a distinct outline to each seated hero, then pick out just the edges facing the flame.
function party(g: Pen) {
  const seats = [[126, 105], [157, 98], [227, 98], [258, 105]];
  seats.forEach(([x, y], i) => {
    const dir = x < 192 ? 1 : -1;
    const hero = campHero(i, 'quarter');
    const mask = over(blank(36, hero.h + 10), hero, 7, 10);
    const stroke = (x0: number, y0: number, x1: number, y1: number) => line(mask, x0, y0, x1, y1, '0');
    if (i === 0) { // quiver
      for (let n = 0; n < 3; n++) {
        stroke(2 + n * 3, 14 - n, 12 + n * 2, 31);
        stroke(1 + n * 3, 14 - n, 3 + n * 3, 17 - n);
      }
      for (let n = 0; n < 7; n++) stroke(5 + n, 22, 10 + n, 35);
    } else if (i === 1) { // high plume and visor
      for (let n = 0; n < 4; n++) {
        stroke(6, 8 + n, 11, 4 + n);
        stroke(11, 4 + n, 18, 6 + n);
        stroke(18, 6 + n, 19, 12 + n);
      }
      stroke(20, 17, 29, 17);
      stroke(20, 18, 28, 18);
    } else if (i === 2) { // pointed hat
      for (let n = 0; n <= 14; n++) stroke(13 - Math.floor(n / 3), n + 1, 13 + n, n + 1);
      for (let n = 0; n < 3; n++) stroke(3, 15 + n, 32, 15 + n);
    } else { // tied hair
      for (let n = 0; n < 6; n++) {
        stroke(13, 13 + n, 7, 9 + n);
        stroke(7, 9 + n, 4, 17 + n);
        stroke(4, 17 + n, 1, 20);
      }
    }
    oval(g, x - dir * 13, y, 24, 3, '#150f1f99');
    oval(g, x, y, 13, 2, '#0a0b17');
    for (let v = 0; v < mask.h; v++) for (let u = 0; u < mask.w; u++) {
      if (get(mask, u, v) === '.') continue;
      const edge = get(mask, u + 1, v) === '.' || (u > 17 && get(mask, u, v + 1) === '.');
      const ink = edge ? '#ffb457' : get(mask, u + 2, v) === '.' ? '#94403a' : get(mask, u, v - 1) === '.' ? '#4e405c' : dark;
      dot(g, x + dir * (u - 18), y - mask.h + 1 + v, ink);
    }
  });
}

const pennants: Record<Trophy, string> = { helm: '#ff6052', bell: '#60f4dc', lamp: '#dca1ff', shield: '#8fd0ff', mirror: '#e8f0f4' };

function castle(g: Pen, progress: TitleProgress, t: number) {
  progress.trophies.forEach((kind, i) => {
    const [x, y] = towers[i];
    dot(g, x + 1, y - 3, pennants[kind], 5, 3);
    dot(g, x + 6, y - 2 + Math.round(Math.sin(t * 0.15 + i)), pennants[kind], 3, 2);
  });
  for (let i = 0; i < Math.min(9, progress.checkpoints); i++) {
    dot(g, 276 + 4 * i, 50, '#ffdc91', 1, 2);
  }
  if (progress.tier >= 2) {
    glow(g, 290, 40, 15, progress.tier === 3 ? '#ffd555b0' : '#b4deff9c');
    dot(g, 291, 37, '#fff1ae', 2, 5);
  }
  for (let i = 0; i < 16; i++) {
    const x = 78 + i * 16 + 13 * Math.sin(t * 0.008 + i);
    oval(g, x, 53 + (i * 7) % 13, 30 + i % 9, 1 + (i % 3), '#ccd6ff24');
  }
}

function keepsake(g: Pen, art: Img, x: number, y: number) {
  glow(g, x, y, 15, '#ffb24a65');
  oval(g, x, y + 8, 9, 2, '#070912');
  for (let j = 0; j < art.h; j++) for (let i = 0; i < art.w; i++) {
    const k = get(art, i, j);
    if (k !== '.') dot(g, x - 8 + i, y - 8 + j, PALETTE_HEX[k]);
  }
}

export function mountTitle(stage: HTMLElement, saves: TitleProgress[], initial: number) {
  const sky = layer(), near = layer(), g = layer();
  skyline(sky);
  woods(near);
  party(near);
  g.canvas.className = 'titleart';
  g.canvas.setAttribute('aria-hidden', 'true');
  stage.prepend(g.canvas);

  const rand = rng(463);
  const flies = Array.from({ length: 64 }, () => {
    const side = rand() < 0.5 ? -1 : 1;
    return { x: 192 + side * (81 + rand() * 104), y: 43 + rand() * 69, phase: rand() * 12 };
  });
  const prizes = saves.map(s => s.trophies.map(trophyArt));
  const cards = stage.querySelectorAll<HTMLElement>('.slotcard');
  let selected = initial, tick = 0, light = 0.5;
  function paint(t: number, warmth: number) {
    tick = t;
    light = warmth;
    const progress = saves[selected];
    g.drawImage(sky.canvas, -X, -Y);
    castle(g, progress, t);
    g.drawImage(near.canvas, -X, -Y);
    glow(g, 192, 90, 62 + 8 * warmth, '#ff771d45');
    // in pairs either side of the fire; a trophy with no spot yet is left off rather than drawn nowhere
    prizes[selected].forEach((art, i) => i < KEEPSAKE_X.length && keepsake(g, art, KEEPSAKE_X[i], 96));
    const count = Math.min(flies.length, 28 + progress.secrets * 2);
    for (let i = 0; i < count; i++) {
      const { x, y, phase } = flies[i];
      const pulse = Math.sin(t * 0.055 + phase * 5);
      if (pulse < -0.2) continue;
      const fx = x + 7 * Math.sin(t * 0.019 + phase), fy = y + 4 * Math.cos(t * 0.035 + phase);
      glow(g, fx, fy, 4 + pulse * 3, '#eaff664d');
      dot(g, fx, fy, pulse > 0.5 ? '#faff91' : '#a4bb56');
    }
    // One pair watches for a moment, blinks, then disappears back into the forest.
    const age = t % 122;
    if (age >= 22 && age < 51 && age !== 39) {
      const [x, y] = [[35, 80], [328, 72], [65, 65], [362, 92]][Math.floor(t / 122) % 4];
      for (const dx of [-4, 2]) {
        glow(g, x + dx + 1, y, 5, '#ff4c1a55');
        dot(g, x + dx, y, '#ffb454', 3);
        if (age > 24 && age < 49) dot(g, x + dx + 1, y + 1, '#ff6934', 2);
      }
    }
  }
  cards.forEach((card, i) => {
    card.classList.toggle('preview', i === initial);
    const select = () => {
      if (selected === i) return;
      cards[selected].classList.remove('preview');
      selected = i;
      card.classList.add('preview');
      paint(tick, light);
    };
    card.addEventListener('pointerenter', select);
    card.addEventListener('pointerdown', select);
    card.addEventListener('focusin', select);
  });
  mountCampfire(stage.querySelector<HTMLElement>('.campfire')!, paint);
}
