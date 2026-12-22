// In-run heads-up display and the minimap. Drawn as DOM over the game canvas.
import { IC, T } from '../art/manifest';
import { heroLook } from '../art/looks';
import { MINI_COLS, MINI_ROWS, WOODS_HUD, WOODS_MAP_SCALE, WOODS_PINS } from '../art/woods/hud';
import { G, activeHero, profileOf, run } from '../core';
import { ITEMS } from '../data/items';
import { screenPoint } from '../game/view';
import { scene } from '../game/scene';
import { SLOT_KEYS } from '../input';
import type { World } from '../game/world';
import { fallenOf, livesAtRisk } from '../run';
import { TILE, UI_SCALE, VIEW_H, VIEW_W, controlsOf } from '../types';
import { bubbleFrame } from './bubbles';
import { portraitUrl } from './campscene';
import { picture } from './picture';
import { musicIcon, toggleMusic } from './sound';
import './woods-hud.css';

import { HERO_COLORS, PALETTE_HEX } from '../art/palette';
export { HERO_COLORS };
export const esc = (s: string) => s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);
export const ico = (i: number, cls = '') => `<i class="ico ${cls}" style="--i:${i}"></i>`;
/** An item's icon. Rare items glint and legendary ones glow. */
export const itemIco = (id: string, cls = '') => ico(ITEMS[id].icon, `${cls} ${['', '', 'rare', 'legend'][ITEMS[id].rarity]}`);

/** The lives waiting at fallen heroes, as shown beside the pool: " +1 to rescue". Empty when there are none. */
export const riskNote = (n: number, open = ' <span class="risk">', close = '</span>'): string => (n ? `${open}+${n} to rescue${close}` : '');

let el: HTMLElement;
let mini: CanvasRenderingContext2D;
let last: Record<string, string> = {};
let lastFog = -1;
let lastHeroTile = -1;
let woods = false;
let portrait: ReturnType<typeof profileOf> | undefined;

export function invalidateHudPortrait(): void {
  portrait = undefined;
}

export function initHud(root: HTMLElement): void {
  el = document.createElement('div');
  el.id = 'hud';
  el.hidden = true;
  // what monsters say comes first, so everything else of the HUD is drawn over it
  el.innerHTML = `
    <div class="hud-bubbles" data-h="bubbles"></div>
    <div class="hud-tl">
      <div class="hud-portrait" data-h="portrait"></div>
      <div class="hud-name" data-h="name"></div>
      <div class="hpbar"><div class="hpfill" data-h="hpfill"></div><div class="hpbonus" data-h="hpbonus"></div><span data-h="hp"></span></div>
      <div class="hud-row"><span>${ico(IC.GoldUI, 'sm')}<b data-h="gold"></b></span><span data-h="keys"></span></div>
    </div>
    <div class="hud-tr">
      <canvas class="minimap" aria-label="Explored surroundings"></canvas>
      <div class="hud-row right"><span class="hud-lives">${ico(IC.LifeUI, 'sm')}<b data-h="lives"></b></span></div>
      <div class="hud-section" data-h="section"></div>
      <div class="hud-pips" data-h="pips"></div>
      <div class="bonus small" data-h="campbuff"></div>
    </div>
    <div class="hud-boss" data-h="boss" hidden><div class="boss-name" data-h="bossname"></div><div class="bossbar"><div class="bossfill" data-h="bossfill"></div></div><div class="boss-pips" data-h="bosspips"></div></div>
    <div class="hud-tags" data-h="tags"></div>
    <div class="hud-prompt" data-h="prompt"></div>
    <div class="hud-slots">
      ${[0, 1, 2].map((i) => `<div class="slot">
        <div data-h="s${i}"></div>
        <div class="meter"><div class="cdmask" data-h="cd${i}"></div><div class="charge" data-h="ch${i}"></div></div>
        <span class="key" data-h="k${i}"></span>
      </div>`).join('')}
      <div class="slot passive"><div data-h="s3"></div><span class="key">Passive</span></div>
    </div>
    <button class="btn ghost iconbtn hud-music" data-h="music" tabindex="-1" title="Music on / off" aria-label="Music on / off"></button>`;
  root.appendChild(el);
  const music = el.querySelector('.hud-music') as HTMLButtonElement;
  music.addEventListener('mousedown', (e) => e.preventDefault()); // never take keyboard focus: Space is an ability key
  music.addEventListener('click', () => {
    toggleMusic();
    set('music', musicIcon()); // show it now, even when the game is paused and frames are not running
  });
  mini = (el.querySelector('.minimap') as HTMLCanvasElement).getContext('2d')!;
  root.style.setProperty('--woods-objects', `url(${G.artUrl.woodsObjects})`);
  // A run summary stays on screen after the world and its hotbar have gone.
  root.style.setProperty('--woods-icons', `url(${G.artUrl.woodsIcons})`);
  root.style.setProperty('--woods-speakers', `url(${G.artUrl.npc})`);
  for (const [key, art] of Object.entries(WOODS_HUD)) {
    root.style.setProperty('--' + key, `url(${picture(key, art)})`);
  }
}

/** What the HUD showed last frame, for the things that move when they change: -1 before the first frame. */
let lastGold = -1;
let lastHp = Infinity;
const lastCd = [0, 0, 0];

/** Plays a one-shot CSS animation on a node again from the start. */
function replay(node: HTMLElement | null, cls: string): void {
  if (!node) return;
  node.classList.remove(cls);
  void node.offsetWidth; // the class has to be seen to go before it can come back
  node.classList.add(cls);
}

/** Each screen aims the ember at the actual counter, even under camera and stage zoom. */
function returnLife(x: number, y: number, counter: HTMLElement): void {
  const icon = counter.previousElementSibling as HTMLElement;
  if (!icon || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  const root = el.getBoundingClientRect();
  if (!root.width) return;
  const end = icon.getBoundingClientRect();
  const scale = el.offsetWidth / root.width;
  const tx = (end.left - root.left + end.width / 2) * scale;
  const ty = (end.top - root.top + end.height / 2) * scale;
  const at = screenPoint(scene.cameras.main, x, y - 14);
  const sx = Math.min(el.offsetWidth - 24, Math.max(24, at.x * UI_SCALE));
  const sy = Math.min(el.offsetHeight - 24, Math.max(24, at.y * UI_SCALE));
  const ember = icon.cloneNode(false) as HTMLElement;
  ember.style.cssText += '; position:absolute;left:0;top:0;pointer-events:none;filter:drop-shadow(0 0 6px #ffc248)';
  const pose = (x: number, y: number, size: number) => `translate(${x}px,${y}px) translate(-50%,-50%) scale(${size})`;
  el.append(ember);
  const flight = ember.animate([
    { transform: pose(sx, sy, 0.6) },
    { transform: pose(sx, sy - 16, 1.65), offset: 0.22 },
    { transform: pose((sx + tx) / 2, Math.max(22, (sy + ty) / 2 - 90), 1.25), offset: 0.62 },
    { transform: pose(tx, ty, 1) },
  ], { duration: 850, easing: 'ease-in-out' });
  flight.onfinish = () => { ember.remove(); replay(counter, 'bump'); };
}

export function showHud(on: boolean): void {
  el.hidden = !on;
  woods = on && G.save?.run?.mapId === 'map1';
  el.classList.toggle('woods', woods);
  invalidateHudPortrait();
  // Keep the rescue target and the pool together when the counter moves beside gold.
  const lives = el.querySelector('.hud-lives')!;
  if (woods) el.querySelector('[data-h="keys"]')!.before(lives);
  else el.querySelector('.hud-tr .hud-row')!.append(lives);
  const scale = woods ? WOODS_MAP_SCALE : 1;
  mini.canvas.width = MINI_COLS * scale;
  mini.canvas.height = MINI_ROWS * scale;
  // The pack, item prompts and hotbar share the same icons as weapons in hand.
  document.documentElement.style.setProperty('--icons', `url(${woods ? G.artUrl.woodsIcons : G.artUrl.icons})`);
  last = {};
  lastGold = -1;
  lastHp = Infinity;
  lastFog = -1;
  lastCd.fill(0);
}

function set(key: string, html: string): HTMLElement {
  const node = el.querySelector(`[data-h="${key}"]`) as HTMLElement;
  if (last[key] !== html) {
    last[key] = html;
    node.innerHTML = html;
  }
  return node;
}

function style(key: string, prop: string, value: string): void {
  const k = key + ':' + prop;
  if (last[k] === value) return;
  last[k] = value;
  (el.querySelector(`[data-h="${key}"]`) as HTMLElement).style.setProperty(prop, value);
}

/**
 * Co-op: a name and a health bar over every other hero. One who is out of view gets theirs at the edge of the
 * screen instead, with an arrow pointing the way to them.
 */
function tagFrame(): void {
  const box = el.querySelector('[data-h="tags"]') as HTMLElement;
  const others = scene.paused ? [] : scene.heroes.filter((h) => h !== scene.me);
  while (box.children.length > others.length) box.lastChild!.remove();
  while (box.children.length < others.length) {
    const node = document.createElement('div');
    node.innerHTML = '<svg class="ptagarrow" viewBox="-8 -8 16 16"><path d="M-6,-6 L7,0 L-6,6 Z"/></svg><span class="ptagname"></span><div class="ptaghp"><div></div></div>';
    box.appendChild(node);
  }
  const cam = scene.cameras.main;
  // where a tag may sit, in game pixels: inside the screen, and for one out of view, clear of the HUD in the corners
  const edge = 14;
  const box0 = { x0: 22, y0: 74, x1: VIEW_W - 22, y1: VIEW_H - 44 };
  others.forEach((h, i) => {
    const node = box.children[i] as HTMLElement;
    const rh = scene.rh(h);
    const p = profileOf(rh);
    const { x: sx, y: sy } = screenPoint(cam, h.x, h.y - (h.dead ? 27 : 17)); // above their head, or above the life token over one who is down
    const away = sx < edge || sx > VIEW_W - edge || sy < edge || sy > VIEW_H - edge;
    const x = away ? Math.max(box0.x0, Math.min(box0.x1, sx)) : sx;
    const y = away ? Math.max(box0.y0, Math.min(box0.y1, sy)) : sy;
    const cls = `ptag${away ? ' away' : ''}${h.dead ? ' down' : ''}`;
    if (node.className !== cls) node.className = cls;
    node.style.transform = `translate(${Math.round(x * UI_SCALE)}px, ${Math.round(y * UI_SCALE)}px) translate(-50%, -50%)`;
    if (away) (node.children[0] as HTMLElement).style.transform = `rotate(${Math.atan2(sy - y, sx - x).toFixed(2)}rad)`;
    const name = node.children[1] as HTMLElement;
    const label = h.dead ? `${p.name} is down` : p.name;
    if (name.textContent !== label) {
      name.textContent = label;
      name.style.color = HERO_COLORS[p.color];
    }
    const fill = `${Math.max(0, Math.min(100, (rh.hp / h.stats.maxHp) * 100)).toFixed(0)}%`;
    const bar = node.children[2].firstChild as HTMLElement;
    if (bar.style.width !== fill) bar.style.width = fill;
  });
}

/** Called once per rendered frame. Only touches the DOM when a value changed. */
export function hudFrame(): void {
  if (el.hidden || !G.save?.run || !scene.loaded) return;
  bubbleFrame(el.querySelector('[data-h="bubbles"]') as HTMLElement);
  tagFrame();
  const r = run();
  const rh = activeHero();
  const p = profileOf(rh);
  const h = scene.me;
  const st = h?.stats;
  if (woods && portrait !== p) {
    style('portrait', '--face', `url(${portraitUrl(heroLook(p))})`);
    portrait = p;
  }
  set('name', `<span style="color:${HERO_COLORS[p.color]}">${esc(p.name)}</span>${woods ? ico(IC.HeartUI, 'sm') : ''}`);
  if (st) {
    const bonus = Math.ceil(rh.bonusHp ?? 0);
    const poisoned = !!h && h.poisonT > 0;
    set('hp', `${poisoned ? ico(IC.PoisonUI, 'sm') : ''}${Math.max(0, Math.ceil(rh.hp))}${bonus > 0 ? ` <b class="bonus">+${bonus}</b>` : ''} / ${st.maxHp}`);
    style('hpbonus', 'width', `${Math.max(0, Math.min(100, (bonus / st.maxHp) * 100)).toFixed(0)}%`);
    style('hpfill', 'width', `${Math.max(0, Math.min(100, (rh.hp / st.maxHp) * 100)).toFixed(0)}%`);
    // low health keeps its red warning even while poisoned: the poison mark beside the number still shows
    const low = rh.hp / st.maxHp < 0.3;
    style('hpfill', 'background-color', low ? '#e0483a' : poisoned ? '#9a5fd0' : '#5fc24f');
    el.classList.toggle('critical', woods && low);
    if (lastHp !== Infinity && rh.hp < lastHp) replay(el.querySelector('.hpbar') as HTMLElement, 'hurt'); // not on the first frame, when there is nothing to compare with
    lastHp = rh.hp;
  }
  const gold = set('gold', String(rh.gold));
  if (rh.gold > lastGold && lastGold >= 0) replay(gold, 'bump');
  lastGold = rh.gold;
  set('keys', r.keys.map((k) => ico(k === 'blue' ? IC.KeyBlueUI : IC.KeyRedUI, 'sm')).join(''));
  const lives = set('lives', String(r.lives) + riskNote(livesAtRisk(r)));
  for (const f of scene.lifeFlights) returnLife(f.x, f.y, lives);
  scene.lifeFlights.length = 0;
  const camp = r.campLife;
  set('campbuff', camp?.left && camp.index === r.checkpoint
    ? camp.offer === 'sharpen' ? `Keen edge ×${camp.left}` : camp.offer === 'tend' ? 'Ember ward' : 'A story waits at the fire'
    : '');
  const section = esc(scene.def.sectionNames[r.checkpoint] ?? '');
  set('section', woods ? `<b>${section}</b><span>${scene.tier.name}</span>` : `${section} · ${scene.tier.name}`);
  const total = scene.def.checkpoints.length;
  set('pips', Array.from({ length: total }, (_, i) => `<i class="pip ${i <= r.checkpoint ? 'on' : ''}"></i>`).join('') + '<i class="pip bosspip"></i>');
  const keys = SLOT_KEYS[controlsOf(p)];
  for (let i = 0; i < 3; i++) {
    set(`k${i}`, keys[i]);
    const s = rh.slots[i];
    const def = ITEMS[s?.id ?? 'fists'];
    set(`s${i}`, itemIco(def.id) + (s?.charges !== undefined ? `<b class="ch ${s.charges <= 0 ? 'zero' : ''}">${s.charges}</b>` : ''));
    const frac = h && h.cdMax[i] > 0 ? h.cd[i] / h.cdMax[i] : 0;
    style(`cd${i}`, 'height', `${(Math.max(0, Math.min(1, frac)) * 100).toFixed(0)}%`);
    // a charge being held fills the slot from the bottom, and the slot glows once it is full
    const charge = h ? scene.chargeOf(h, i) : 0;
    style(`ch${i}`, 'height', `${(charge * 100).toFixed(0)}%`);
    (el.querySelectorAll('.slot')[i] as HTMLElement).classList.toggle('full', charge >= 1);
    // the slot dips as its ability goes off
    if (frac > 0.9 && lastCd[i] <= 0) replay(el.querySelectorAll('.slot')[i] as HTMLElement, 'used');
    lastCd[i] = frac;
  }
  set('music', musicIcon());
  set('s3', rh.passive ? itemIco(rh.passive.id) : '<span class="none">-</span>');

  let prompt = h && !h.dead && h.prompt ? `<kbd>E</kbd> ${esc(h.prompt)}` : '';
  for (const secs of Object.values(scene.world.timers)) {
    if (secs <= 0) continue;
    const time = secs.toFixed(1) + 's';
    prompt = woods ? `<span class="gate-clock${secs <= 2 ? ' urgent' : ''}">Gate closes in <b>${time}</b></span>` : `Gate closes in ${time}`;
  }
  set('prompt', scene.paused ? '' : prompt);

  const boss = scene.boss;
  const fight = !!boss && scene.world.bossLocked;
  const bossEl = el.querySelector('[data-h="boss"]') as HTMLElement;
  if (bossEl.hidden === fight) bossEl.hidden = !fight;
  if (fight && boss) {
    set('bossname', esc(boss.def.name));
    style('bossfill', 'width', `${Math.max(0, (boss.hp / boss.maxHp) * 100).toFixed(1)}%`);
    set('bosspips', [0, 1, 2].map((i) => `<i class="pip ${i < boss.boss!.phase ? 'broken' : 'on'}"></i>`).join(''));
  }

  // the minimap follows the hero the screen follows: this player's own, or their partner while they are down
  const eye = scene.eye ?? h;
  if (eye) {
    // the minimap is drawn again when anyone on it changes tile
    const ht = scene.heroes.reduce((key, o) => key * 31 + scene.world.idx(Math.floor(o.x / TILE), Math.floor(o.y / TILE)), 7) % 1e9;
    if (scene.fogVersion !== lastFog || ht !== lastHeroTile) {
      lastFog = scene.fogVersion;
      lastHeroTile = ht;
      const hx = Math.floor(eye.x / TILE);
      const hy = Math.floor(eye.y / TILE);
      drawMap(mini, scene.world, hx - MINI_COLS / 2, hy - MINI_ROWS / 2, MINI_COLS, MINI_ROWS, mini.canvas.width / MINI_COLS, hx, hy);
    }
  }
}

const MAP_COLORS: Record<number, string> = {
  [T.Grass]: '#3f7a3c', [T.Grass2]: '#3f7a3c', [T.Grass3]: '#3f7a3c', [T.Dirt]: '#9a7a4a', [T.Dirt2]: '#9a7a4a',
  [T.Tree]: '#1d4027', [T.Tree2]: '#1d4027', [T.Bush]: '#2c5a30', [T.Rock]: '#6a6a70', [T.Water]: '#3a6ac0',
  [T.CaveFloor]: '#6d6478', [T.CaveFloor2]: '#6d6478', [T.CaveFloor3]: '#6d6478', [T.CaveWall]: '#2a2533', [T.CaveWallFace]: '#3a3445',
  [T.Cracked]: '#3a3445', [T.Rubble]: '#7d7488', [T.Pit]: '#0a0810', [T.PitEdge]: '#0a0810', [T.Planks]: '#8a6a40',
  [T.Mud]: '#5a5338', [T.Mud2]: '#5a5338', [T.Mud3]: '#5a5338', [T.MireTree]: '#16302a', [T.MireTree2]: '#16302a', [T.Reeds]: '#2f5a34',
  [T.Bog]: '#4c7a4e', [T.Bog2]: '#4c7a4e', [T.Murk]: '#12303a', [T.Sinking]: '#7a5c38',
  [T.TempleFloor]: '#6c7c70', [T.TempleFloor2]: '#6c7c70', [T.TempleFloor3]: '#6c7c70', [T.TempleWall]: '#222c29', [T.TempleWallFace]: '#35423d',
  [T.TempleCracked]: '#35423d', [T.TempleRubble]: '#7c8c80', [T.Flood]: '#2a6a80', [T.Drained]: '#4c5a52', [T.Raft]: '#93a394', [T.Crumble]: '#5a685e',
  [T.Sod]: '#4a6650', [T.Sod2]: '#4a6650', [T.Sod3]: '#4a6650', [T.YewTree]: '#14291f', [T.BareTree]: '#262a2c', [T.Fence]: '#5a5a66',
  [T.CryptFloor]: '#5e6480', [T.CryptFloor2]: '#5e6480', [T.CryptFloor3]: '#5e6480', [T.CryptWall]: '#1e2030', [T.CryptWallFace]: '#30344a',
  [T.CryptCracked]: '#30344a', [T.CryptRubble]: '#6e7490', [T.Puddle]: '#3c5072', [T.Pool]: '#2a3c78',
  [T.Scree]: '#6a6c78', [T.Scree2]: '#6a6c78', [T.Scree3]: '#6a6c78', [T.Snow]: '#d8dee6', [T.CragPine]: '#1c3230', [T.Tor]: '#4a4c58',
  [T.CragWall]: '#25262e', [T.CragWallFace]: '#383a46', [T.CragCracked]: '#383a46', [T.CragRubble]: '#7a7c88',
  [T.FortFloor]: '#70624f', [T.FortFloor2]: '#70624f', [T.FortFloor3]: '#70624f', [T.FortWall]: '#2b2521', [T.FortWallFace]: '#453a32',
  [T.FortCracked]: '#453a32', [T.FortRubble]: '#857664',
  [T.Sand]: '#c8a468', [T.Sand2]: '#c8a468', [T.Sand3]: '#c8a468', [T.Shoal]: '#4aa3a8', [T.Sea]: '#2e6876', [T.Swell]: '#163a46',
  [T.Roof]: '#a8644a', [T.Roof2]: '#a8644a', [T.Reef]: '#5a5a66',
  [T.Grit]: '#cdbb88', [T.Grit2]: '#cdbb88', [T.Grit3]: '#cdbb88', [T.Glaze]: '#b9d49a', [T.Road]: '#a8946a', [T.Spire]: '#6f8f3a',
  [T.GlassWall]: '#8a6c34', [T.GlassWallFace]: '#5f7a30', [T.GlassCracked]: '#5f7a30', [T.GlassRubble]: '#cdbb88',
  [T.MirrorFloor]: '#3a3c4c', [T.MirrorFloor2]: '#3a3c4c', [T.MirrorFloor3]: '#3a3c4c', [T.MirrorWall]: '#22242e', [T.MirrorWallFace]: '#7f9db2',
  [T.MirrorCracked]: '#7f9db2', [T.MirrorRubble]: '#4a4c5c',
};

const WOODS_TERRAIN: Record<number, string> = {
  ...MAP_COLORS,
  [T.Grass]: '#609354', [T.Grass2]: '#659955', [T.Grass3]: '#578d52',
  [T.Dirt]: '#c39861', [T.Dirt2]: '#bc8d58', [T.Planks]: '#daae6a',
  [T.Tree]: '#214539', [T.Tree2]: '#204237', [T.Bush]: '#36614b', [T.Rock]: '#656480',
  [T.Water]: '#358aa6', [T.CaveFloor]: '#777895', [T.CaveFloor2]: '#747491', [T.CaveFloor3]: '#70718d',
  [T.CaveWall]: '#32324c', [T.CaveWallFace]: '#47435e', [T.Cracked]: '#47435e', [T.Rubble]: '#878199',
};

/** Centred on the tile. Only the full chart needs the individual symbols. */
function drawPin(ctx: CanvasRenderingContext2D, key: keyof typeof WOODS_PINS, cx: number, cy: number): void {
  const img = WOODS_PINS[key];
  const left = cx - Math.floor(img.w / 2);
  const top = cy - Math.floor(img.h / 2);
  img.px.forEach((ink, i) => {
    if (ink === '.') return;
    ctx.fillStyle = PALETTE_HEX[ink];
    ctx.fillRect(left + i % img.w, top + Math.floor(i / img.w), 1, 1);
  });
}

/** Leave the roads through the hero's tile clear, even at a crossroads. */
function locateHero(ctx: CanvasRenderingContext2D, x: number, y: number): void {
  for (const dx of [-1, 1]) for (const dy of [-1, 1]) {
    const left = x + dx * 10;
    const top = y + dy * 10;
    ctx.fillStyle = '#181426';
    ctx.fillRect(left + dx * 2, top + dy * 2, -dx * 8, -dy * 4);
    ctx.fillRect(left + dx * 2, top + dy * 2, -dx * 4, -dy * 8);
    ctx.fillStyle = '#fff3a8';
    ctx.fillRect(left + dx, top + dy, -dx * 6, -dy * 2);
    ctx.fillRect(left + dx, top + dy, -dx * 2, -dy * 6);
  }
}

const markerColors = {
  campfire: '#ffb030', unlit: '#b06a30', chest: '#ffe14a', gate: '#d04838', shrine: '#7af0ff', pedestal: '#ff8af0',
};

/** Draws explored terrain and landmarks. Used by the minimap and the full map screen. */
export function drawMap(ctx: CanvasRenderingContext2D, w: World, x0: number, y0: number, cols: number, rows: number, scale: number, hx: number, hy: number): void {
  const detailed = w.def.id === 'map1';
  const chart = detailed && ctx !== mini;
  const mid = Math.floor(scale / 2);
  const colors = detailed ? WOODS_TERRAIN : MAP_COLORS;
  ctx.fillStyle = detailed ? '#131a26' : '#07060b';
  ctx.fillRect(0, 0, cols * scale, rows * scale);
  if (detailed) {
    // Faint chart lines on the empty page, independent of unexplored terrain.
    ctx.fillStyle = '#1b2330';
    for (let x = 0; x < cols; x += 8) ctx.fillRect(x * scale + 1, 0, 1, rows * scale);
    for (let y = 2; y < rows; y += 8) ctx.fillRect(0, y * scale + 1, cols * scale, 1);
  }
  for (let y = 0; y < rows; y++)
    for (let x = 0; x < cols; x++) {
      const tx = x0 + x;
      const ty = y0 + y;
      if (!w.inside(tx, ty) || !w.explored[w.idx(tx, ty)]) continue;
      const tile = w.tiles[w.idx(tx, ty)];
      ctx.fillStyle = colors[tile] ?? '#000';
      ctx.fillRect(x * scale, y * scale, scale, scale);
    }
  const heroX = (hx - x0) * scale;
  const heroY = (hy - y0) * scale;
  // Lay the outer points below the map pins. An adjacent chest or party
  // member can cover one point while the centre of the diamond stays white.
  if (chart) locateHero(ctx, heroX + mid, heroY + mid);
  if (detailed) drawPin(ctx, 'hero', heroX + mid, heroY + mid);
  const cp = run().checkpoint;
  for (const o of w.objs) {
    if (!w.inside(o.x, o.y) || !w.explored[w.idx(o.x, o.y)]) continue;
    const t = o.def.type;
    let pin: keyof typeof markerColors;
    if (t === 'campfire') pin = o.def.index! <= cp ? 'campfire' : 'unlit';
    else if (o.open) continue;
    else if (t === 'door' || t === 'gate') pin = 'gate';
    else if (t === 'chest' || t === 'shrine' || t === 'pedestal') pin = t;
    else continue;
    const x = (o.x - x0) * scale;
    const y = (o.y - y0) * scale;
    if (chart) {
      drawPin(ctx, pin, x + mid, y + mid);
      continue;
    }
    if (detailed) {
      ctx.fillStyle = '#181426';
      ctx.fillRect(x - 1, y - 1, scale + 2, scale + 2);
    }
    ctx.fillStyle = markerColors[pin];
    ctx.fillRect(x, y, scale, scale);
  }
  for (const f of fallenOf(run())) {
    const x = (Math.floor(f.x / TILE) - x0) * scale;
    const y = (Math.floor(f.y / TILE) - y0) * scale;
    if (chart) {
      drawPin(ctx, 'fallen', x + mid, y + mid);
      continue;
    }
    ctx.fillStyle = '#6dff8a';
    ctx.fillRect(x, y, scale, scale);
    if (detailed) {
      ctx.fillRect(x - 2, y + 1, 7, 1);
      ctx.fillRect(x + 1, y - 2, 1, 7);
    }
  }
  // the rest of the party, each in their own colour; then this screen's hero in white, on top
  for (const o of scene.heroes) {
    if (o === (scene.eye ?? scene.me) || o.dead) continue;
    const x = (Math.floor(o.x / TILE) - x0) * scale;
    const y = (Math.floor(o.y / TILE) - y0) * scale;
    if (detailed) {
      ctx.fillStyle = '#181426';
      ctx.fillRect(x - 2, y - 2, scale + 4, scale + 4);
    }
    ctx.fillStyle = HERO_COLORS[profileOf(scene.rh(o)).color];
    ctx.fillRect(x - 1, y - 1, scale + 2, scale + 2);
  }
  const size = detailed ? 3 : scale === 1 ? 1 : scale + 2;
  const offset = (scale - size) / 2;
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(heroX + offset, heroY + offset, size, size);
}
