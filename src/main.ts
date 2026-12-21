import '@fontsource/fredoka/400.css';
import '@fontsource/fredoka/700.css';
import './ui/style.css';
import Phaser from 'phaser';
import { wireHooks } from './app';
import * as app from './app';
import { buildArtCanvases } from './art/art';
import type { SheetKey } from './art/manifest';
import { audio, classicMusic } from './audio/audio';
import { G } from './core';
import { GameScene, scene } from './game/scene';
import { initInput, repoint } from './input';
import { BASE_VIEW_H, BASE_VIEW_W, UI_SCALE, VIEW_H, VIEW_W, setView } from './types';
import { HERO_COLORS, hudFrame, initHud } from './ui/hud';
import { applyVolumes } from './ui/sound';
import { initUi, titleScreen } from './ui/ui';

const stage = document.getElementById('stage')!;
const gameEl = document.getElementById('game')!;
const uiEl = document.getElementById('ui')!;

let game: Phaser.Game | null = null;

// Fit the stage to the window. Above all, a game pixel covers a whole number of device pixels, so the art stays square
// and crisp. That scale rarely fills the window exactly, so the view then widens by whole game pixels, at the same
// scale, and the leftover space shows more of the world instead of black bars.
function fit(): void {
  const dpr = window.devicePixelRatio || 1;
  const winW = window.innerWidth;
  const winH = window.innerHeight;
  const raw = Math.min(winW / (BASE_VIEW_W * UI_SCALE), winH / (BASE_VIEW_H * UI_SCALE));
  let w = BASE_VIEW_W;
  let h = BASE_VIEW_H;
  let k = raw; // a window smaller than the stage shrinks it smoothly: sharp pixels cannot fit
  if (raw >= 1) {
    const px = Math.floor(Math.min((winW * dpr) / BASE_VIEW_W, (winH * dpr) / BASE_VIEW_H)); // device pixels per game pixel
    k = px / (UI_SCALE * dpr);
    w = Math.floor((winW * dpr) / px);
    h = Math.floor((winH * dpr) / px);
  }
  setView(w, h);
  const stageW = VIEW_W * UI_SCALE;
  const stageH = VIEW_H * UI_SCALE;
  stage.style.width = `${stageW}px`;
  stage.style.height = `${stageH}px`;
  // centred, with its corner on a whole device pixel so no game pixel straddles two
  const at = (win: number, size: number): number => Math.round(((win - size * k) / 2) * dpr) / dpr;
  stage.style.left = `${at(winW, stageW)}px`;
  stage.style.top = `${at(winH, stageH)}px`;
  stage.style.transform = `scale(${k})`;
  // How far the window reaches past the stage on each side, in stage pixels: a screen that should
  // cover the whole window, not just the stage, grows by this much.
  const spill = (win: number, size: number): string => `${Math.max(0, Math.ceil((win / k - size) / 2))}px`;
  stage.style.setProperty('--spill-x', spill(winW, stageW));
  stage.style.setProperty('--spill-y', spill(winH, stageH));
  if (game && (game.scale.width !== VIEW_W || game.scale.height !== VIEW_H)) game.scale.resize(VIEW_W, VIEW_H);
  repoint(); // the pointer has not moved, but the game pixel under it has
}
// Zooming the page or moving to another screen changes the device pixel size, and not always with a resize.
let dprQuery: MediaQueryList | null = null;
function watchPixels(): void {
  dprQuery?.removeEventListener('change', onPixels);
  dprQuery = window.matchMedia(`(resolution: ${window.devicePixelRatio}dppx)`);
  dprQuery.addEventListener('change', onPixels);
}
function onPixels(): void {
  fit();
  watchPixels();
}
window.addEventListener('resize', fit);
watchPixels();
fit();

G.art = buildArtCanvases();
for (const key of Object.keys(G.art) as SheetKey[]) G.artUrl[key] = G.art[key].toDataURL();
const rootStyle = document.documentElement.style;
rootStyle.setProperty('--icons', `url(${G.artUrl.icons})`);
for (let i = 0; i < HERO_COLORS.length; i++) rootStyle.setProperty(`--hero${i}`, `url(${G.artUrl[`hero${i}` as SheetKey]})`);

initInput(gameEl);
initHud(uiEl);
initUi(uiEl);
wireHooks();
G.hooks.frame = hudFrame;

// `?oldmusic` in the address plays every place's old loop, for hearing it beside the new
if (new URLSearchParams(location.search).has('oldmusic')) classicMusic(true);
applyVolumes(); // before any save is open: a local host starts silent, title screen included
const unlock = () => audio.unlock();
window.addEventListener('pointerdown', unlock);
window.addEventListener('keydown', unlock);

game = new Phaser.Game({
  type: Phaser.AUTO,
  parent: gameEl,
  width: VIEW_W,
  height: VIEW_H,
  backgroundColor: '#07060b',
  pixelArt: true,
  roundPixels: true,
  scale: { mode: Phaser.Scale.NONE, zoom: UI_SCALE },
  audio: { noAudio: true },
  banner: false,
  scene: [GameScene],
});

// `?debug` in the address adds a debug menu for testing: renown, Prowess, items, maps, cheats and teleports.
// Asked for before the title screen, so the menu still comes up if anything after this throws.
if (new URLSearchParams(location.search).has('debug')) void import('./debug').then((m) => m.initDebug());

titleScreen();

if (import.meta.env.DEV) (window as unknown as Record<string, unknown>).__game = { G, app, audio, get scene() { return scene; } };
