// What monsters say to each other, drawn as bubbles over their heads: DOM over the canvas, like the rest of the HUD.
// The scene holds what is being said (see `speak` there, and chatter.ts); this draws it where this screen's hero can
// see the speaker, writes the words out a letter at a time, and gives each line its murmur.
import { audio } from '../audio/audio';
import { screenPoint } from '../game/view';
import { BUBBLE, scene, type Bubble } from '../game/scene';
import { TILE, UI_SCALE } from '../types';

/** A murmur is heard at its full from this near, and not at all from this far, in tiles. */
const EARSHOT = [4, 10];
/** How loud a murmur is at its full: quiet, since it is not said to the hero. */
const MURMUR = 0.6;

interface Drawn {
  node: HTMLElement;
  pic: HTMLElement;
  on: HTMLElement;
  off: HTMLElement;
  /** What it last showed, so the page is only touched when that changes. */
  born: number;
  key: string;
}

const drawn = new Map<number, Drawn>();
const stillness = (): boolean => typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;

function make(box: HTMLElement): Drawn {
  const node = document.createElement('div');
  node.className = 'bubble';
  node.innerHTML = '<div class="bubblebox"><i class="ico sm" hidden></i><span class="on"></span><span class="off"></span></div>';
  box.appendChild(node);
  const inner = node.firstChild as HTMLElement;
  return { node, pic: inner.children[0] as HTMLElement, on: inner.children[1] as HTMLElement, off: inner.children[2] as HTMLElement, born: -1, key: '' };
}

/** The words a bubble shows now: how many of its letters are written, and what they are if it was cut short. */
function wordsNow(b: Bubble, still: boolean): { text: string; shown: number } {
  const written = (at: number): number => (still ? b.text.length : Math.min(b.text.length, Math.floor((at - b.born) / BUBBLE.letter)));
  if (b.cut < 0) return { text: b.text, shown: written(scene.clock) };
  // cut off in the middle of a word: what had been said, and a dash
  const n = written(b.cut);
  const text = n < b.text.length ? `${b.text.slice(0, n).trimEnd()}—` : b.text;
  return { text, shown: text.length };
}

/** Called once per rendered frame. */
export function bubbleFrame(box: HTMLElement): void {
  const eye = scene.eye;
  const live = scene.paused || !eye ? [] : scene.liveBubbles();
  const still = stillness();
  const cam = scene.cameras.main;
  const w = scene.world;
  const up = new Set<number>();
  for (const b of live) {
    // only where this screen's hero can see who is speaking
    const tx = Math.floor(b.x / TILE);
    const ty = Math.floor(b.y / TILE);
    if (!w.inside(tx, ty) || !eye!.visible[w.idx(tx, ty)]) continue;
    up.add(b.id);
    if (!b.heard) {
      b.heard = true;
      const far = Math.hypot(eye!.x - b.x, eye!.y - b.y) / TILE;
      audio.sfx('talk', { pitch: b.pitch, vol: MURMUR * Math.max(0, Math.min(1, (EARSHOT[1] - far) / (EARSHOT[1] - EARSHOT[0]))) });
    }
    let d = drawn.get(b.id);
    if (!d) drawn.set(b.id, (d = make(box)));
    if (d.born !== b.born) {
      // a new line from the same huddle: it comes up afresh
      d.born = b.born;
      d.node.remove();
      box.appendChild(d.node);
    }
    const { text, shown } = wordsNow(b, still);
    const key = `${b.cut >= 0}|${b.pic}|${shown}|${text}`;
    if (d.key !== key) {
      d.key = key;
      d.node.className = b.cut >= 0 ? 'bubble cut' : 'bubble';
      d.pic.hidden = b.pic < 0;
      if (b.pic >= 0) d.pic.style.setProperty('--i', String(b.pic));
      d.on.textContent = text.slice(0, shown);
      d.off.textContent = text.slice(shown);
    }
    const pos = screenPoint(cam, b.x, b.y - b.up);
    d.node.style.transform = `translate(${Math.round(pos.x * UI_SCALE)}px, ${Math.round(pos.y * UI_SCALE)}px) translate(-50%, -100%)`;
  }
  for (const [id, d] of drawn) {
    if (up.has(id)) continue;
    d.node.remove();
    drawn.delete(id);
  }
}
