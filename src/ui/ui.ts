// Menu screens. Everything here is plain DOM layered over the game canvas.
import { heroLook } from '../art/looks';
import { WOODS_CHART_SCALE, WOODS_PINS } from '../art/woods/hud';
import { WOODS_PORTRAITS } from '../art/woods/speakers';
import { picture } from './picture';
import './woods-menus.css';
import './woods-camp.css';
import { woodsFall, woodsSummary } from './woods-results';
import { wardrobe } from './wardrobe';
import { IC, O } from '../art/manifest';
import { audio } from '../audio/audio';
import * as app from '../app';
import { G, activeHero, andList, isTemporarySession, profileOf, run, seatOf } from '../core';
import { ITEMS, ITEM_LIST, RARITY_NAMES, STARTER_WEAPON, type ItemDef } from '../data/items';
import { catAt } from '../data/camp';
import { SECRETS as MIRE_SECRETS } from '../data/map2';
import { MAPS, getMap } from '../data/maps';
import { BOSS_LINES, MONSTERS } from '../data/monsters';
import type { StoryPiece } from '../data/story';
import type { MapDef } from '../world/mapdef';
import { TIERS, TIER_COUNT, tierDef, spawnOn } from '../data/tiers';
import { PATHS, UPGRADE, UPGRADES, upgradeDepth } from '../data/upgrades';
import { scene } from '../game/scene';
import { SECOND_KEYS, SLOT_KEYS, input } from '../input';
import { ACTIVITIES, takeActivity, KIT_ROLES, MEAL_HP, mealShared, shareMeal, buyUpgrade, everCleared, fallenOf, featsOpen, giveItem, isCoop, livesAtRisk, heroStats, kitCost, kitOffer, kitPrice, kitRole, outfit, pinSlots, pinsOf, prizeTaken, prowess, rerollBlock, rerollKit, rerollPrice, setPin, shopPrice, shopStock, tierClears, tierUnlocked, toggleKitItem, trimKit, upgradeCost, upgradeLock, type RunSummary } from '../run';
import { SLOT_COUNT, deleteSlot, exportSave, loadSlot, newSave, parseSave, writeSlot } from '../save';
import { GAME_TITLE, LIVES_PER_HERO, MAX_HEROES, TILE, controlsOf, type CampActivity, type ControlMode, type ItemStack, type RunHero, type RunMode, type SaveFile } from '../types';
import { HERO_COLORS, drawMap, esc, ico, itemIco, riskNote } from './hud';
import { mountCampfire } from './campfire';
import { mountTitle } from './titlescene';
import type { Trophy } from '../art/camp';
import { heroUrl, trophyUrl, CAMP_SCALE, type Biome, type CampScene, type CampSetup, type CampSpot, type Seat, biomeAt, merchantUrl, mountCampScene, planCamp, portraitUrl } from './campscene';
import { paintAtlas } from '../art/worldmap';
import { CAMP, PLACES, atlasOf, mapOpen, placeOf, placeState } from '../atlas';
import { type MapMark, centreWorldMap, mountWorldMap, panWorldMap, zoomWorldMap } from './worldmap';
import { CODE_LENGTH, tidyCode } from '../net/transport';
import { applyVolumes, persistSettings, musicIcon, musicToggle, soundHushed, toggleMusic } from './sound';

type Handler = (el: HTMLElement, ev: Event) => void;

let modal: HTMLElement;
let toasts: HTMLElement;
let handlers: Record<string, Handler> = {};
let current = ''; // name of the open screen, '' when none
let overlayResume = false; // closing this screen resumes the simulation

export function initUi(root: HTMLElement): void {
  modal = document.createElement('div');
  modal.id = 'modal';
  modal.hidden = true;
  toasts = document.createElement('div');
  toasts.id = 'toasts';
  toasts.setAttribute('role', 'log');
  toasts.setAttribute('aria-label', 'Notifications');
  root.append(modal, toasts);
  modal.addEventListener('click', (ev) => {
    const t = (ev.target as HTMLElement).closest('[data-act]') as HTMLElement | null;
    if (!t || (t as HTMLButtonElement).disabled || t.tagName === 'SELECT') return;
    const h = handlers[t.dataset.act!];
    if (h) {
      audio.unlock();
      h(t, ev);
    }
  });
  // A dropdown answers when its choice changes, not when it is clicked open. Its screen may redraw itself in answer:
  // the new dropdown takes the focus, so a key pressed next goes to it and not to the screen's default button.
  modal.addEventListener('change', (ev) => {
    const t = ev.target as HTMLElement;
    if (t.tagName !== 'SELECT' || !t.dataset.act) return;
    handlers[t.dataset.act]?.(t, ev);
    if (!t.isConnected) modal.querySelector<HTMLSelectElement>(`select[data-act="${t.dataset.act}"]`)?.focus();
  });
  modal.addEventListener('mouseover', (ev) => {
    const t = (ev.target as HTMLElement).closest('[data-item]') as HTMLElement | null;
    const box = modal.querySelector('#desc:not(.item-detail)');
    if (t && box) box.innerHTML = describe(t.dataset.item!, t.dataset.charges);
    // a thing in the camp scene, or a button that stands for it, is ringed while the pointer is on it
    const hot = (ev.target as HTMLElement).closest('[data-hot]') as HTMLButtonElement | null;
    if (litScene && current === litScene.screen) litScene.scene.hot = hot && !hot.disabled ? (hot.dataset.hot as CampSpot) : null;
  });
  window.addEventListener('keydown', onKey);
  // an item can be dragged from one space to another as well as clicked there
  modal.addEventListener('pointerdown', dragStart);
  window.addEventListener('pointermove', dragMove);
  window.addEventListener('pointerup', dragEnd);
  window.addEventListener('pointercancel', dragStop);
  // the click that ends a drag is not a press on whatever lies under both ends of it
  modal.addEventListener(
    'click',
    (ev) => {
      if (!dragClick) return;
      dragClick = false;
      ev.stopPropagation();
    },
    true,
  );
}

function show(name: string, html: string, h: Record<string, Handler>, cls = ''): void {
  redrawOpen = null; // a screen that can be changed from the other browser sets this again once it is up
  // a screen eases in when it opens, and stays put when it only redraws itself
  const fresh = current !== name || modal.hidden;
  current = name;
  handlers = h;
  modal.className = fresh ? `${cls} enter`.trim() : cls;
  // A teammate can trade or save a look while this player is still trying colours.
  const editor = !fresh && modal.querySelector<HTMLElement>('.wardrobe');
  modal.innerHTML = html;
  modal.hidden = false;
  if (editor && app.canDress(Number(editor.dataset.profile))) attachWardrobe(editor);
  if (drag?.ghost) markDrops(drag.from); // a screen that redraws itself under a drag still shows where the item can go
  fitDesc();
}

/** Heights of a window's description box that fit every item's description, by the box's width. */
const descHeights = new Map<number, number>();

/**
 * A window's description box is as tall as the longest item description needs from the moment it opens, so pointing
 * at items never makes the window grow or shrink. (Its width never follows its text: see .desc in style.css.)
 * The box along the bottom of the camp is not a window, and keeps growing to fit its text.
 */
function fitDesc(again = true): void {
  const box = modal.querySelector<HTMLElement>('#desc');
  if (!box || box.closest('.campbar')) return;
  const width = box.offsetWidth;
  if (!width) return;
  let height = descHeights.get(width);
  if (height === undefined) {
    const probe = box.cloneNode(false) as HTMLElement;
    probe.removeAttribute('id');
    probe.style.cssText = `position:absolute;visibility:hidden;pointer-events:none;left:0;top:0;width:${width}px;height:auto;contain:none`;
    box.parentElement!.append(probe);
    height = probe.offsetHeight; // the empty box, with its hint
    for (const d of Object.values(ITEMS)) {
      probe.innerHTML = describe(d.id);
      height = Math.max(height, probe.offsetHeight);
    }
    probe.remove();
    descHeights.set(width, height);
  }
  box.style.height = `${height}px`;
  // the taller box can bring up a scrollbar in its window, which narrows the box: fit it once more to that width
  if (again && box.offsetWidth !== width) fitDesc(false);
}

// Heights measured before the game's font arrived are wrong: measure again once it is in.
document.fonts?.ready.then(() => {
  descHeights.clear();
  if (modal && !modal.hidden) fitDesc();
});

/** Set while a screen is opened or closed because the other browser said so: there is nothing to tell it back. */
let fromRemote = false;
/** Redraws the open screen from the run as it now stands. Set by the screens another browser can change under you. */
let redrawOpen: (() => void) | null = null;

/** The other browser changed the run: whatever is open shows it. */
export function runChanged(): void {
  if (!modal.hidden) redrawOpen?.();
}

/** The name of the screen that is open, or '' when none is. */
export const showing = (): string => (modal.hidden ? '' : current);

/** Something another browser can see at the camp has changed: the camp shows it, if it is the screen that is open. */
export function campChanged(): void {
  const on = showing();
  if (on === 'hub') hubScreen();
  else if (scene.loaded) return;
  // the upgrade tree's tabs are the heroes this screen sets up, which change as players come and go
  else if (on === 'upgrades') upgradesScreen();
  // a player who has just joined plays the hero this screen was setting up: from here on it is theirs to set up
  else if (CAMP_SETUP.includes(on) && !ownHero(selHero)) hubScreen();
}

/** The camp's screens that set up the selected hero. */
const CAMP_SETUP = ['upgrades', 'pin', 'herosettings'];

/**
 * At the camp: true when this screen may set up this hero of the save. A guest sets up only their own; the host sets
 * up every hero that no other player in the room plays.
 */
function ownHero(i: number): boolean {
  const mine = app.guestHero();
  return mine >= 0 ? i === mine : !app.heroTaken(i);
}

/** Closes whatever lies over the world because the world is going away: there is nothing to resume, and no one to tell. */
export function dropScreens(): void {
  overlayResume = false;
  fromRemote = true;
  closeScreen();
  fromRemote = false;
}

export function closeScreen(): void {
  if (current === 'pause' && !fromRemote) app.netPause(false);
  if (current === 'inventory') sel = null;
  redrawOpen = null;
  modal.hidden = true;
  modal.innerHTML = '';
  handlers = {};
  current = '';
  if (scene) scene.holdInput = false;
  if (overlayResume) {
    overlayResume = false;
    scene.paused = false;
  }
}

/**
 * Opens a screen over live play: the world pauses and resumes when it closes.
 * In co-op only the pause menu stops the world, since it stops it for everyone. Under any other screen the world
 * goes on, and this screen's hero stands still until it closes.
 */
function overlay(name: string, html: string, h: Record<string, Handler>, cls = ''): void {
  if (name !== 'pause' && !overlayResume && G.save?.run && isCoop(run())) {
    scene.holdInput = true;
    cls = (cls + ' live').trim();
  } else {
    if (!overlayResume) overlayResume = !scene.paused;
    scene.paused = true;
  }
  show(name, html, h, cls);
}

function onKey(e: KeyboardEvent): void {
  const editor = modal.querySelector('.wardrobe');
  if (editor) {
    if (e.key === 'Escape') {
      e.preventDefault();
      editor.querySelector<HTMLButtonElement>('[data-cancel]')?.click();
    }
    return;
  }
  const t = e.target instanceof HTMLElement ? e.target : null;
  // The game captures Space before the browser can activate the focused button.
  if (t && (t.dataset.act === 'appearance' || t.dataset.act === 'wide' || t.matches('.woods-menu button, .woods-camp button')) && (e.code === 'Enter' || e.code === 'Space')) {
    e.preventDefault();
    if (!e.repeat) t.click();
    return;
  }
  if (t && (t.tagName === 'INPUT' || t.tagName === 'SELECT') && !(current === 'pause' && e.code === 'Escape')) return;
  if (current === 'practice' && e.code === 'Escape') return hubScreen();
  if (current) {
    if (current === 'hub' && hubKey(e)) return e.preventDefault();
    if (e.code === 'Enter' || e.code === 'Space' || (current === 'dialog' && e.code === 'KeyE')) {
      // Holding an action through the fall or the last hit must not skip the result.
      if (e.repeat && (current === 'camp' || (modal.classList.contains('woods-menu') && (current === 'death' || current === 'summary')))) return e.preventDefault();
      const def = modal.querySelector('[data-default]') as HTMLElement | null;
      if (def) {
        e.preventDefault();
        if (current === 'dialog') {
          // Closing a line with E or Space must not also interact or attack on the next frame.
          if (e.repeat) return;
          input.pressed.delete(e.code);
          input.down.delete(e.code);
        }
        def.click();
      }
    } else if (e.code === 'Escape' && current === 'camp' && campWin) {
      e.preventDefault();
      shutCampWin();
    } else if (e.code === 'Escape' || (current === 'inventory' && (e.code === 'Tab' || e.code === 'KeyI')) || (current === 'map' && e.code === 'KeyM')) {
      if (['inventory', 'map', 'pause', 'bestiary', 'upgrades', 'pin', 'herosettings'].includes(current)) {
        e.preventDefault();
        if (current === 'bestiary' || current === 'upgrades' || current === 'pin') hubScreen();
        else if (current === 'herosettings') settingsBack();
        else closeScreen();
      }
    }
    return;
  }
  if (!scene?.loaded || scene.paused || !scene.me) return;
  if (run().flags.includes('practice')) {
    if (e.code === 'Escape') app.endPractice();
    return;
  }
  if (scene.me.dead) {
    // co-op: a player whose hero is down can still pause for the party, while someone is standing
    if (e.code === 'Escape' && scene.heroes.some((h) => !h.dead)) pauseScreen();
    return;
  }
  if (e.code === 'Tab' || e.code === 'KeyI') inventoryScreen();
  else if (e.code === 'KeyM') mapScreen();
  else if (e.code === 'Escape') pauseScreen();
}

/** A line across the top of the screen. A 'tip' explains how something is used, and stays up long enough to be read and tried. */
export function toast(msg: string, kind: 'good' | 'bad' | 'info' | 'tip' = 'info'): void {
  const t = document.createElement('div');
  t.className = 'toast ' + kind;
  t.textContent = msg;
  toasts.appendChild(t);
  while (toasts.children.length > 4) toasts.firstChild!.remove();
  const ms = kind === 'tip' ? 9000 : 3600;
  // The Woods menus pause the expiry of messages carried over from play.
  // Feedback from the menu itself still appears and expires normally.
  if (scene?.loaded && G.save?.run?.mapId === 'map1' && (modal.hidden || current === 'dialog')) {
    t.classList.add('world-notice');
    t.style.setProperty('--lifetime', ms + 'ms');
    t.addEventListener('animationend', ev => { if (ev.animationName === 'notice-fade') t.remove(); });
    return;
  }
  setTimeout(() => t.classList.add('out'), ms);
  setTimeout(() => t.remove(), ms + 600);
}

function describe(id: string, charges?: string, detail = false): string {
  const d = ITEMS[id];
  if (!d) return '';
  const tags = [RARITY_NAMES[d.rarity], d.cat, d.slot + ' slot'];
  const usage = [];
  if (d.ammo) usage.push(`${charges || d.charges} arrows`);
  else if (d.charges) usage.push(`${charges || d.charges} uses left`);
  if (d.cooldown && !d.hold) usage.push(`${(d.cooldown / 1000).toFixed(1)}s cooldown`);
  if (detail) return `<div class="item-title">${itemIco(id)}
      <div><b class="r${d.rarity}">${esc(d.name)}</b><div class="muted">${tags.join(' · ')}</div></div></div>
    <p>${esc(d.desc)}</p><strong>${usage.join(' · ')}</strong>`;
  return `<b class="r${d.rarity}">${esc(d.name)}</b><span class="muted"> ${tags.concat(usage).join(' · ')}</span><br>${esc(d.desc)}`;
}

const heroIco = (hero: number | SaveFile['heroes'][number], cls = '', side = false) => {
  const image = typeof hero === 'number' ? `var(--hero${hero})` : `url(${heroUrl(heroLook(hero), side)})`;
  return `<i class="heroico ${cls}" style="--hero:${image}"></i>`;
};

function attachWardrobe(editor: HTMLElement): void {
  (modal.firstElementChild as HTMLElement).inert = true;
  modal.append(editor);
  editor.querySelector<HTMLButtonElement>('[data-field][aria-pressed="true"]')?.focus();
}

function editAppearance(idx: number, redraw: () => void): void {
  if (!app.canDress(idx)) return;
  const choices = current === 'camp' ? run().heroes.map(rh => rh.profile).filter(app.canDress) : [idx];
  const editor = wardrobe(G.save!.heroes, choices, idx, changes => {
    editor.remove();
    (modal.firstElementChild as HTMLElement).inert = false;
    if (!changes) return;
    for (const [target, look] of changes) {
      if (!app.saveAppearance(target, look)) toast('That hero is now being played elsewhere.', 'info');
    }
    audio.sfx('ui');
    if (current === 'hub') setupOpen = false;
    redraw();
  });
  attachWardrobe(editor);
}

/** The fire burning on the hub, and the screen it was lit on. */
let litFire: { host: HTMLElement; screen: string } | null = null;

/**
 * Lights the fire on the screen that has just been drawn. `again` is true when the screen only redrew itself: it keeps
 * the fire it had, moved into the new drawing, so the flames do not start over each time something on it changes.
 */
function tendFire(again: boolean): void {
  const spot = modal.querySelector('.hubstrip .campfire') as HTMLElement | null;
  if (!spot) return;
  if (again && litFire?.screen === current && litFire.host.firstChild) {
    spot.replaceWith(litFire.host);
    return;
  }
  litFire = { host: spot, screen: current };
  mountCampfire(spot);
}

// ---------------------------------------------------------------- the camp scene

/** The scene burning on a camp or story screen, and the screen it was lit on. */
let litScene: { scene: CampScene; screen: string } | null = null;

/** The kind of place a campfire of the run's map stands in. */
function campBiome(index: number): Biome {
  const def = getMap(run().mapId, run().tier);
  const at = def.objects.find((o) => o.type === 'campfire' && o.index === index) ?? def.checkpoints[index] ?? { x: 0, y: 0 };
  return biomeAt(def, at.x, at.y);
}

/** Where the scene goes in a screen's drawing. tendScene puts the picture into it. */
const SCENE_SLOT = '<div class="campstage"></div>';

/**
 * Lights the scene in the screen that has just been drawn. `again` is true when the screen only redrew itself: it
 * keeps the scene it had, moved into the new drawing, so the fire does not start over each time something changes.
 */
function tendScene(again: boolean, setup: CampSetup, fed: boolean): void {
  const spot = modal.querySelector('.campstage') as HTMLElement | null;
  if (!spot) return;
  if (again && litScene?.screen === current && litScene.scene.host.firstChild) {
    spot.replaceWith(litScene.scene.host);
    litScene.scene.set(setup);
  } else litScene = { scene: mountCampScene(spot, setup, () => audio.sfx('pop')), screen: current };
  if (again && fed && !litScene.scene.fed) litScene.scene.eat();
  litScene.scene.fed = fed;
  litScene.scene.hot = null;
}

/** A place in the scene, in the stage's pixels. */
const at = (x: number, y: number): string => `left:${x * CAMP_SCALE}px;top:${y * CAMP_SCALE}px`;

// ---------------------------------------------------------------- title and save files

export function saveLabel(): string {
  if (G.role === 'guest') return "The host's save";
  return isTemporarySession() ? 'Temporary session' : `Save ${G.slot + 1}`;
}

export function titleScreen(): void {
  audio.music(null); // only the fire is heard here; the music starts at the camp
  audio.ambience('campfire');
  const slots = Array.from({ length: SLOT_COUNT }, (_, i) => loadSlot(i));
  const card = (i: number) => {
    const s = slots[i];
    if (!s)
      return `<div class="panel slotcard"><h3>Save ${i + 1}</h3><p class="muted">Empty</p>
        <div class="row"><button class="btn" data-act="new" data-i="${i}">New game</button><button class="btn ghost" data-act="import" data-i="${i}">Import file</button></div></div>`;
    const heroes = s.heroes.map((h) => `<span style="color:${HERO_COLORS[h.color]}">${esc(h.name)}</span>`).join(', ') || '<span class="muted">no heroes yet</span>';
    return `<div class="panel slotcard"><h3>Save ${i + 1}${s.run ? '<span class="good">Run in progress</span>' : ''}</h3>
      <p class="saveheroes">${heroes}</p>
      <p class="muted">Runs: ${s.runsPlayed} · Maps open: ${s.mapsUnlocked} of 8</p>
      <p class="muted">Last played ${new Date(s.updated).toLocaleDateString()}</p>
      <div class="row"><button class="btn" data-act="open" data-i="${i}">Continue</button><button class="btn ghost" data-act="export" data-i="${i}">Export</button><button class="btn ghost danger" data-act="delete" data-i="${i}">Delete</button></div></div>`;
  };
  show(
    'title',
    `<div class="screen title">
      <div class="title-stage">
        <div class="campfire"></div><h1 aria-label="${GAME_TITLE}" data-title="${GAME_TITLE}">${GAME_TITLE}</h1>
        <p class="tag">A pass-the-controls dungeon crawl for 1 to 4 players</p>
        <div class="row slots">${slots.map((_, i) => card(i)).join('')}</div>
        <div class="row center titlejoin"><button class="btn ghost" data-act="join">Join a co-op game</button><span class="muted small">Playing with someone who is hosting? Join with the code they give you.</span></div>
        <p class="muted small titlebackup">Progress is stored in this browser. Export a save to back it up or move it to another computer.</p>
        <input type="file" id="importfile" accept=".json,application/json" hidden>
      </div>
    </div>`,
    {
      join: () => app.joinLobby(),
      new: (el) => {
        G.slot = Number(el.dataset.i);
        selTier = 0;
        G.save = newSave();
        applyVolumes();
        app.saveNow();
        hubScreen();
      },
      open: (el) => {
        G.slot = Number(el.dataset.i);
        selTier = 0;
        G.save = loadSlot(G.slot);
        if (!G.save) return titleScreen();
        applyVolumes();
        hubScreen();
      },
      export: (el) => {
        const i = Number(el.dataset.i);
        const s = loadSlot(i);
        if (s) exportSave(s, i);
      },
      delete: (el) => {
        const i = Number(el.dataset.i);
        confirmBox(`Delete save ${i + 1}? Its heroes and all their progress will be gone for good.`, 'Delete', () => {
          deleteSlot(i);
          titleScreen();
        }, titleScreen);
      },
      import: (el) => {
        const i = Number(el.dataset.i);
        const inp = modal.querySelector('#importfile') as HTMLInputElement;
        inp.onchange = async () => {
          const f = inp.files?.[0];
          if (!f) return;
          try {
            const s = parseSave(await f.text());
            if (!writeSlot(i, s)) throw new Error('This browser would not store the save.');
            toast(`Imported into save ${i + 1}.`, 'good');
          } catch (err) {
            toast((err as Error).message, 'bad');
          }
          titleScreen();
        };
        inp.click();
      },
    },
  );
  const newest = slots.reduce((best, s, i) => (s?.updated ?? 0) > (slots[best]?.updated ?? 0) ? i : best, 0);
  const progress = slots.map(s => {
    const maps = Object.values(s?.knowledge ?? {});
    return {
      trophies: s ? trophies(s).map(t => t.kind) : [],
      checkpoints: maps.reduce((sum, k) => sum + k.bestCheckpoint, 0),
      secrets: maps.reduce((sum, k) => sum + k.secrets.length, 0),
      tier: s && everCleared(s, 3) ? 3 : s && everCleared(s, 2) ? 2 : 1,
    };
  });
  mountTitle(modal.querySelector<HTMLElement>('.title-stage')!, progress, G.save && slots[G.slot] ? G.slot : newest);
}

function confirmBox(msg: string, yes: string, onYes: () => void, onNo: () => void): void {
  show('confirm', `<div class="screen dim"><div class="panel narrow"><p>${esc(msg)}</p><div class="row"><button class="btn danger" data-act="yes">${esc(yes)}</button><button class="btn ghost" data-act="no" data-default>Cancel</button></div></div></div>`, { yes: onYes, no: onNo });
}

// ---------------------------------------------------------------- hub

let party: number[] = [];
let selHero = 0;
let addingHero = false;
/** True while the selected hero's setup window is open over the camp. */
let setupOpen = false;
/** The difficulty tier chosen for the next run. 0: not chosen yet, so the camp suggests one. */
let selTier = 0;
/** The map chosen for the next run. Empty: not chosen yet, so the camp suggests one. */
let selMap = '';
/** The place on the world map the camp is looking at. It need not be one the party can set out for. */
let selArea = '';
/** The window that lay over the camp when it was last drawn: 'add', 'setup' or none. */
let hubWindow = '';
/** The save and how far it had come when the camp was last drawn. When that changes, the map turns to where the party is headed. */
let campKey = '';
/**
 * How the next run is played. 'online' is co-op with every other player on their own browser. 'coop' is co-op on this
 * keyboard alone, where the second hero has no screen of their own and any after it stand still: a debug aid, offered
 * only with `?coop` in the address.
 */
type HubMode = RunMode | 'online';
const COOP_DEBUG = new URLSearchParams(location.search).has('coop');
let selMode: HubMode = 'turns';

/** Keys at the camp: the arrows or W A S D scroll the map, + and - zoom it, and Escape closes a window lying over it. */
function hubKey(e: KeyboardEvent): boolean {
  if (setupOpen || addingHero) {
    if (e.code !== 'Escape') return false;
    setupOpen = addingHero = false;
    hubScreen();
    return true;
  }
  const way: Record<string, [number, number]> = { ArrowLeft: [-1, 0], KeyA: [-1, 0], ArrowRight: [1, 0], KeyD: [1, 0], ArrowUp: [0, -1], KeyW: [0, -1], ArrowDown: [0, 1], KeyS: [0, 1] };
  if (way[e.code]) panWorldMap(way[e.code][0] * 0.12, way[e.code][1] * 0.12);
  else if (e.code === 'Equal' || e.code === 'NumpadAdd') zoomWorldMap(1);
  else if (e.code === 'Minus' || e.code === 'NumpadSubtract') zoomWorldMap(-1);
  else return false;
  return true;
}

/**
 * Makes the camp's choice for the next run one the save can make: a map that is open and built, and a tier open on
 * it. Not chosen yet, it suggests the furthest map, and its hardest open tier that is still to be cleared. The host of
 * a co-op room tells the other players whenever it changes; `by` is the player who changed it.
 */
function settleChoice(s: SaveFile, by?: string): void {
  // While a run is in progress its heroes are the party, seat by seat: a co-op room's players keep their heroes when
  // the run ends, and the next run sets out with the same party unless someone changes it.
  if (s.run) party = s.run.heroes.map((rh) => rh.profile);
  party = party.filter((i) => i < s.heroes.length);
  if (!party.length && !s.run) party = s.heroes.map((_, i) => i);
  const playable = MAPS.filter((m) => mapOpen(s, m.id));
  if (!playable.some((m) => m.id === selMap)) {
    // the furthest map along the road: a hidden place is somewhere to turn aside to, not where the party is headed
    const road = playable.filter((m) => !m.place);
    selMap = road[road.length - 1].id;
    selTier = 0;
  }
  if (!tierUnlocked(s, selMap, selTier)) selTier = suggestTier(s, selMap);
  if (app.guestHero() < 0) app.shareChoice({ map: selMap, tier: selTier, party: [...party] }, by);
}

/** The tier the camp suggests on a map: the hardest one open there that is still to be cleared, or the hardest open. */
function suggestTier(s: SaveFile, map: string): number {
  const open = TIERS.filter((t) => tierUnlocked(s, map, t.tier));
  return ([...open].reverse().find((t) => !tierClears(s, map, t.tier)) ?? open[open.length - 1]).tier;
}

const choiceName = (map: string, tier: number): string => `${MAPS.find((m) => m.id === map)?.name ?? 'a map'} on ${tierDef(tier).name}`;

/** Guest: the host says what the party will set out for next. `by` names the player who changed it, if one did. */
export function takeChoice(c: app.CampChoice, by: string): void {
  if (!MAPS.some((m) => m.id === c.map) || !TIERS.some((t) => t.tier === c.tier)) return;
  const changed = c.map !== selMap || c.tier !== selTier;
  if (c.map !== selMap) selArea = c.map; // everyone's map turns to where the party is now headed
  selMap = c.map;
  selTier = c.tier;
  party = [...c.party];
  if (changed && by && !G.save?.run) toast(`${by} chose ${choiceName(selMap, selTier)}.`, 'info');
  campChanged();
}

/** Host: true when the camp could set out for this map on this tier, so a vote for it can be counted. */
export function canVote(map: string, tier: number): boolean {
  const s = G.save;
  return !!s && !s.run && placeState(s, map) === 'play' && TIERS.some((t) => t.tier === tier) && tierUnlocked(s, map, tier);
}

/** Another player in the room voted for a map and a tier: a note on this screen, then the camp shows it. */
export function voted(by: string, map: string, tier: number): void {
  if (G.save?.run) return;
  const host = app.guestHero() < 0;
  toast(`${by} votes for ${choiceName(map, tier)}.${host && (map !== selMap || tier !== selTier) ? ' Choose it from the room panel, or keep your own choice.' : ''}`, 'info');
  campChanged();
}

/**
 * Guest: this player voted for a map and a tier. Their screen shows it at once, and the host's camp and every other
 * screen hear of it; the party's choice stays the host's.
 */
function voting(s: SaveFile, map: string, tier: number): void {
  if (s.run || placeState(s, map) !== 'play' || !tierUnlocked(s, map, tier)) return;
  app.vote(map, tier);
}

/** The heroes of the players in the room who voted for this map, and this tier if one is given, as small icons. */
function voters(v: app.RoomView | null, map: string, tier?: number): string {
  const s = G.save;
  if (!v || !s) return '';
  return v.seats
    .filter((x) => x.vote?.map === map && (tier === undefined || x.vote.tier === tier))
    .map((x) => `<span class="voter" title="${esc(x.you ? 'Your vote' : `${x.name}'s vote`)}${tier === undefined ? `: ${esc(tierDef(x.vote!.tier).name)}` : ''}">${s.heroes[x.hero] ? heroIco(s.heroes[x.hero]) : ''}</span>`)
    .join('');
}

/** The co-op room as the camp shows it: the code to give out, who plays each hero, and who is still to come. */
function roomPanel(v: app.RoomView): string {
  const others = v.seats.filter((x) => !x.you);
  const missing = v.seats.slice(1).filter((x) => !x.here);
  const one = v.seats.length === 2;
  // Under each player, their vote for the next run. The host can take it up as the party's choice with one click.
  const voteLine = (x: app.RoomView['seats'][number], i: number): string => {
    if (!x.vote) return '';
    const chosen = x.vote.map === selMap && x.vote.tier === selTier;
    const take = v.host && !chosen ? `<button class="btn tiny" data-act="takevote" data-i="${i}" title="Set out for ${esc(choiceName(x.vote.map, x.vote.tier))}">Choose</button>` : '';
    return `<div class="row nowrap vote"><span class="grow small">votes for <b>${esc(choiceName(x.vote.map, x.vote.tier))}</b>${chosen ? ' <span class="good">· chosen</span>' : ''}</span>${take}</div>`;
  };
  const list = v.seats
    .map((x, i) => `<div class="row nowrap"><span class="grow">Player ${i + 1}: <b>${esc(x.name)}</b></span><span class="${x.here ? 'good' : 'muted'} small">${x.you ? 'you' : x.here ? (i === 0 ? 'host' : 'joined') : 'waiting...'}</span></div>${voteLine(x, i)}`)
    .join('');
  const code = v.host
    ? v.open
      ? `<p class="muted small">Give this code to ${others.length === 1 ? 'the other player' : 'the other players'}. They choose "Join a co-op game" on the title screen.</p><div class="roomcode">${esc(v.code)}</div>`
      : '<p class="muted small">Opening a room...</p>'
    : `<p class="muted small">Room ${esc(v.code)}. Choose a place and a tier to vote for where the party goes next. Everyone sees your vote; the host decides, and starts the run.</p>`;
  const keysNote =
    v.host && v.open && missing.length
      ? `<p class="muted small">${one ? 'Without a second player, their hero' : `Until ${missing.length === 1 ? 'their player joins' : 'their players join'}, ${esc(missing[0].name)}`} shares this keyboard: ${SECOND_KEYS.move.toLowerCase()}, ${SECOND_KEYS.slots.join(' ')} and ${SECOND_KEYS.interact.toLowerCase()}.${missing.length > 1 ? ` ${andList(missing.slice(1).map((x) => esc(x.name)))} ${missing.length > 2 ? 'stand' : 'stands'} still, and ${missing.length > 2 ? "don't" : "doesn't"} hold up the camp.` : ''} ${one ? 'They' : 'Anyone missing'} can still join later with the same code.</p>`
      : '';
  return `<div class="panel inset room"><b>Co-op room</b>${code}${v.open ? list : ''}${v.note ? `<p class="bad small">${esc(v.note)}</p>` : ''}${keysNote}</div>`;
}

/** The host's button that sets out with the room: "Start run", or "Start run without Bo" while a player is missing. */
function roomGo(go: string, v: app.RoomView): string {
  const others = v.seats.slice(1);
  const missing = others.filter((x) => !x.here);
  if (!missing.length) return go;
  return `${go} without ${missing.length === 1 && others.length > 1 ? esc(missing[0].name) : 'them'}`;
}

const TROPHIES: { map: string; kind: Trophy; name: string }[] = [
  { map: 'map1', kind: 'helm', name: 'The Bandit Chief’s dented helm' },
  { map: 'map2', kind: 'bell', name: 'The Drowned Priest’s bell' },
  { map: 'map3', kind: 'lamp', name: 'The Pale Sexton’s soul lamp' },
  { map: 'map4', kind: 'shield', name: 'The Storm Warden’s riven shield' },
  { map: 'map5', kind: 'mirror', name: 'The Silvered Regent’s hand mirror' },
];
const trophies = (s: SaveFile) => TROPHIES.filter(t => tierClears(s, t.map, 1) > 0);

function practiceScreen(profile: number, mapId: string): void {
  const keys = SLOT_KEYS[controlsOf(G.save!.heroes[profile])];
  const options = Object.values(ITEMS).filter(item => item.slot === 'active' && (item.cat === 'offensive' || item.id === 'shield'));
  const slots = ['sword', 'shield', 'spear'].map((id, i) => `<label class="row"><b class="grow">${keys[i]}</b>
    <select class="btn ghost" data-practice>${options.map(o => `<option value="${o.id}" ${o.id === id ? 'selected' : ''}>${esc(o.name)}</option>`).join('')}</select></label>`);
  show('practice', `<div class="screen dim"><div class="panel narrow"><h2>Practice clearing</h2>
    <div class="muted small">Try three weapons or a shield with unlimited ammunition. Hold to charge. Raise a shield just before a post swings to parry.</div>
    ${slots.join('')}<div class="small">Your kit and progress stay at camp. Esc takes you back.</div>
    <div class="row"><button class="btn ghost" data-act="back">Back</button><button class="btn grow" data-act="train">Practise</button></div>
    </div></div>`, { back: hubScreen, train: () => {
      const items = Array.from(modal.querySelectorAll<HTMLSelectElement>('[data-practice]'), el => el.value);
      closeScreen();
      app.startPractice(profile, mapId, items);
    } });
}

export function hubScreen(): void {
  const s = G.save!;
  // A guest waiting in a host's room sees the host's camp, but only to set up the one hero they will play.
  const mine = app.guestHero();
  const guest = mine >= 0;
  if (guest) selHero = mine;
  audio.music('hub');
  audio.ambience(null); // the fire is on the title screen
  const room = app.roomView();
  // a guest's pick of a map and tier is their vote; the party's choice is the host's
  const myVote = guest ? (room?.seats.find((x) => x.you)?.vote ?? null) : null;
  const own = ownHero;
  settleChoice(s);
  if (selHero >= s.heroes.length) selHero = Math.max(0, s.heroes.length - 1);
  if (!own(selHero)) selHero = Math.max(0, s.heroes.findIndex((_, i) => own(i)));
  const HUB_MAP = selMap;
  s.heroes.forEach((_, i) => trimKit(s, i)); // last run's choices are not on offer any more
  const p = s.heroes[selHero];
  if (!p || !own(selHero)) setupOpen = false;
  const fresh = s.fresh ?? [];

  // The map turns to where the party is headed when the camp is come back to with something changed: another
  // save, a run begun or ended, a new map opened.
  const key = `${s.created}:${s.runsPlayed}:${s.run?.mapId ?? ''}:${s.mapsUnlocked}`;
  const turned = key !== campKey;
  campKey = key;
  if (turned) setupOpen = addingHero = false; // a window left open before a run is not still open after it
  if (turned || selArea === CAMP || placeState(s, selArea) === 'hidden') selArea = s.run?.mapId ?? HUB_MAP;

  // a hidden place the save has just earned is announced once, and its mark is inked in as the map is shown
  const news: string[] = [];
  if (!guest) {
    for (const pl of PLACES) {
      const st = placeState(s, pl.id);
      if (!pl.hidden || st === 'hidden') continue;
      const tag = `${pl.id}:${st}`;
      if (s.charted?.includes(tag)) continue;
      (s.charted ??= []).push(tag);
      news.push(pl.id);
      toast(st === 'rumour' ? 'A rumour is marked on the map.' : `A hidden place is marked on the map: ${pl.hidden.name}.`, 'good'); // found, with a map or without
    }
    if (news.length) app.saveNow();
  }

  // ---- the heroes, sat round the fire along the bottom of the screen
  const card = (i: number, side: string): string => {
    const h = s.heroes[i];
    const order = party.indexOf(i);
    const out = s.run ? !s.run.heroes.some((rh) => rh.profile === i) : order < 0;
    // the starter kit chosen for the next run, or what the hero is carrying on the run in progress
    const rh = s.run?.heroes.find((x) => x.profile === i);
    const held = rh ? [...rh.slots, rh.passive].map((st) => st?.id) : h.kit;
    const kit = Array.from({ length: 4 }, (_, k) => {
      const d = ITEMS[held[k] ?? ''];
      return `<span class="kitcell ${k === 3 ? 'passive' : ''}" ${d ? `title="${esc(d.name)}"` : ''}>${d ? itemIco(d.id, 'sm') : ''}</span>`;
    }).join('');
    const tag = guest
      ? i === mine ? '<span class="good small">yours</span>' : !s.run && order >= 0 ? `<span class="muted small">Player ${order + 1}</span>` : '<span></span>'
      : s.run
        ? out ? '<span></span>' : '<span class="good small">on the run</span>'
        : `<button class="btn tiny ${order >= 0 ? '' : 'ghost'}" data-act="party" data-i="${i}" title="Who plays the next run, and in what order">${order >= 0 ? `Player ${order + 1}` : 'Sitting out'}</button>`;
    const yours = own(i);
    const isNew = yours && !s.run && kitOffer(s, i).some((id) => fresh.includes(id));
    return `<div class="herocard ${out ? 'out' : ''} ${setupOpen && i === selHero ? 'sel' : ''}">
      <button class="seat ${side}" data-act="appearance" data-i="${i}" ${yours ? '' : 'disabled'} title="${yours ? 'Change appearance' : esc(h.name)}" aria-label="Appearance for ${esc(h.name)}" style="--n:${i}">${heroIco(h, '', true)}</button>
      <div class="who"><b style="color:${HERO_COLORS[h.color]}">${esc(h.name)}</b><span class="nobr small"><span class="gold">${ico(IC.Renown, 'sm')}${h.renown}</span> <span class="prow">${ico(IC.Prowess, 'sm')}${prowess(h)}</span></span></div>
      ${tag}
      <div class="kitrow"><span class="muted small">${rh ? 'Gear' : 'Kit'}</span>${kit}<span class="grow"></span>${yours ? `<button class="btn tiny pick-up" data-act="setup" data-i="${i}" title="Starter kit, upgrades and controls">Set up${isNew ? '<span class="new">new</span>' : ''}</button>` : ''}</div>
    </div>`;
  };
  const half = Math.ceil(s.heroes.length / 2);
  const strip = `<div class="hubstrip">
    ${s.heroes.length ? '' : '<p class="muted">Add a hero to begin. Each player gets their own.</p>'}
    ${s.heroes.slice(0, half).map((_, i) => card(i, 'l')).join('')}
    <div class="campfire"></div>
    ${s.heroes.slice(half).map((_, i) => card(half + i, 'r')).join('')}
    ${s.heroes.length < MAX_HEROES && !guest ? `<button class="btn ghost addhero" data-act="add" ${s.heroes.length ? '' : 'data-default'}>+ Add a hero</button>` : ''}
  </div>`;

  // ---- a window over the camp: naming a new hero, or the selected hero's full setup
  let windowHtml = '';
  // it eases in when it opens, and stays put while it only redraws itself
  const opened = addingHero ? 'add' : setupOpen && p ? 'setup' : '';
  const pop = opened && (opened !== hubWindow || current !== 'hub') ? 'pop' : '';
  hubWindow = opened;
  if (addingHero) {
    windowHtml = `<div class="screen dim over"><div class="panel narrow ${pop}"><h3>A new hero</h3>
      <input id="heroname" maxlength="10" placeholder="Hero name" autocomplete="off">
      <div class="row">${HERO_COLORS.map((_, c) => `<button class="colorpick" data-act="create" data-c="${c}">${heroIco(c)}</button>`).join('')}</div>
      <p class="muted small">Type a name, then pick a colour.</p>
      <button class="btn ghost" data-act="canceladd">Cancel</button></div></div>`;
  } else if (setupOpen && p) {
    const levels = UPGRADES.reduce((n, u) => n + (p.upgrades[u.id] ?? 0), 0);
    const levelsMax = UPGRADES.reduce((n, u) => n + u.costs.length, 0);
    const ready = UPGRADES.filter((u) => !upgradeLock(p, u.id) && (upgradeCost(p, u.id) ?? Infinity) <= p.renown).length;
    const kc = kitCost(p);
    const pw = prowess(p);
    const activeFull = p.kit.slice(0, 3).every(Boolean);
    const pick = (id: string): string => {
      const d = ITEMS[id];
      const chosen = p.kit.includes(id);
      const price = kitPrice(id);
      const refund = d.slot === 'passive' && p.kit[3] ? kitPrice(p.kit[3]) : 0;
      const dear = kc - refund + price > pw;
      const blocked = !chosen && (!!s.run || dear || (d.slot === 'active' && activeFull));
      const why = chosen || s.run ? '' : price > pw ? `Needs ${price} Prowess: ${esc(p.name)} has ${pw}` : dear ? 'Not enough Prowess left' : '';
      return `<button class="pick ${chosen ? 'on' : ''}" data-act="pick" data-id="${id}" data-item="${id}" ${blocked ? 'disabled' : ''} title="${why}">${itemIco(id, 'sm')}<span class="r${d.rarity}">${esc(d.name)}</span>${fresh.includes(id) ? '<span class="new">new</span>' : ''}<span class="cost">${ico(IC.Prowess, 'sm')}${price}</span></button>`;
    };
    const offer = kitOffer(s, selHero);
    const pins = pinsOf(s, selHero);
    const offers =
      `<span class="muted small">Pinned</span><div class="picks">${pins.map(pick).join('')}<button class="btn tiny ghost" data-act="pin">${pins.length ? (pinSlots(s) > 1 ? 'Change pins' : 'Change pin') : 'Pin an item'}</button></div>` +
      KIT_ROLES.map((r) => {
        const ids = offer.filter((id) => kitRole(ITEMS[id]) === r.role);
        return ids.length ? `<span class="muted small">${r.name}</span><div class="picks">${ids.map(pick).join('')}</div>` : '';
      }).join('');
    const block = rerollBlock(s, selHero);
    const rp = rerollPrice(s, selHero);
    const rerollWhy = block === 'cost' ? 'Not enough renown' : block === 'same' ? 'Everything unlocked is already on offer' : block === 'running' ? 'A run is in progress' : 'Draw a new offer. The price doubles each time and starts again after the run.';
    // a guest sets up their own hero only
    const tabs = guest ? '' : s.heroes.map((h, i) => (own(i) ? `<button class="btn tiny ${i === selHero ? '' : 'ghost'}" data-act="sel" data-i="${i}">${esc(h.name)}</button>` : '')).join('');
    windowHtml = `<div class="screen dim over"><div class="panel setup ${pop}">
      <div class="row nowrap setuphead">${heroIco(p)}<h3 class="grow" style="color:${HERO_COLORS[p.color]}">${esc(p.name)} <span class="muted small">${ico(IC.Renown, 'sm')}${p.renown} renown to spend · <span class="prow">${ico(IC.Prowess, 'sm')}${pw} Prowess</span></span></h3>${tabs}<button class="btn" data-act="done" data-default>Done</button></div>
      <div class="row"><button class="btn" data-act="upgrades">Open upgrade tree</button><span class="muted small">Permanent upgrades: ${levels} of ${levelsMax} levels bought · ${ready ? `${ready} within reach right now` : 'nothing affordable yet'}</span></div>
      <div class="row"><button class="btn ghost tiny" data-act="appearance" data-i="${selHero}">Appearance</button><button class="btn ghost tiny" data-act="settings">Hero settings</button><span class="muted small">Controls: ${CONTROLS[controlsOf(p)].name}</span></div>
      <h4>Starter kit <span class="muted small">${s.run ? 'for the next run: finish or abandon this one first' : `<span class="prow">${ico(IC.Prowess, 'sm')}${kc} of ${pw} Prowess used</span>`}</span>
        <button class="btn tiny ghost" data-act="reroll" ${block ? 'disabled' : ''} title="${rerollWhy}">Re-roll offer · ${rp ? `${ico(IC.Renown, 'sm')}${rp}` : 'free'}</button></h4>
      <div class="picker">${offers}</div>
      <p class="muted small">${ico(ITEMS[STARTER_WEAPON].icon, 'sm')}Every hero also sets out with a ${esc(ITEMS[STARTER_WEAPON].name)}, free. Prowess is full again every run. It grows by one for each first: a map's halfway campfire, a clear on each tier, and a clear without falling.</p>
      <div id="desc" class="desc"></div>
      ${s.run || guest || room ? '' : `<div class="row right"><button class="btn ghost tiny danger" data-act="retire">Retire this hero</button></div>`}</div></div>`;
  }
  // Space and Enter go to the window while one is open, and to the camp's own main button otherwise
  const main = windowHtml ? '' : 'data-default';

  // ---- the place the map is turned to, and what the party can do about it
  const k = s.knowledge;
  const state = placeState(s, selArea);
  const here = placeOf(selArea)!;
  const info = MAPS.find((m) => m.id === selArea);
  let about: string;
  if (state === 'play' || state === 'unbuilt') {
    about = `<b>${info!.place ? '' : `Map ${info!.number}: `}${esc(info!.name)}</b>${info!.place ? ' <span class="good small">hidden place</span>' : ''}<p class="muted small">${esc(info!.blurb)}${k[selArea]?.clears ? ` · cleared ×${k[selArea].clears}` : ''}</p>${state === 'unbuilt' ? '<p class="small">The way here is open, but this map is not built yet.</p>' : ''}`;
  } else if (state === 'next') {
    about = `<b>Map ${info!.number}: ???</b><p class="small">Nobody at the camp has been this far. Clear ${esc(MAPS.find((m) => m.number === info!.number - 1)!.name)} to open the way.</p>`;
  } else if (state === 'rumour') {
    about = `<b>A rumour</b><p class="small">${esc(here.hidden!.rumour)}</p>`;
  } else {
    about = `<b>${esc(here.hidden!.name)}</b> <span class="good small">found</span><p class="muted small">${esc(here.hidden!.blurb)}</p><p class="small">Nobody has charted it yet: this place has no map so far.</p>`;
  }

  // a guest sets up their own hero, and can leave; the host starts the run
  const guestGo = (line: string): string => `<p class="muted small">${line} What you choose for ${esc(p.name)} is kept in the host's save.</p>
      <div class="row"><button class="btn" data-act="setup" data-i="${mine}" ${main}>Set up ${esc(p.name)}</button><button class="btn ghost" data-act="leave">Leave the room</button></div>`;
  const closeRoom = '<button class="btn ghost" data-act="closeroom" title="Every other player goes back to their title screen">Close the room</button>';
  const roomHtml = room ? roomPanel(room) : '';
  let runBox: string;
  if (s.run) {
    const r = s.run;
    const def = getMap(r.mapId, r.tier);
    // a co-op run is offered to the other browsers again in a room; the host can also carry on without them
    const offer = isCoop(r) && r.heroes.length > 1;
    const go = guest
      ? guestGo('The host resumes the run.')
      : `<div class="row"><button class="btn" data-act="resume" ${main}>${room ? roomGo('Resume', room) : offer ? 'Open a co-op room' : 'Resume'}</button><button class="btn ghost danger" data-act="abandon">Abandon</button>${room ? closeRoom : ''}</div>
        ${offer && !room ? '<p class="muted small">The other players join with the room\'s code before the run carries on.</p>' : ''}`;
    runBox = `<div class="panel inset"><b class="good">Run in progress</b><p class="muted small">${esc(def.name)} · ${tierDef(r.tier).name} · ${esc(def.sectionNames[r.checkpoint])} · ${r.lives} ${r.lives === 1 ? 'life' : 'lives'} left${riskNote(livesAtRisk(r), ' (', ')')} · ${isCoop(r) ? 'co-op' : `next up: ${esc(s.heroes[r.heroes[r.active].profile].name)}`}</p></div>
      ${roomHtml}${go}`;
  } else if (state !== 'play') {
    const back = myVote?.map ?? HUB_MAP;
    runBox = `<p class="muted small">The party can set out for any place with a name and a map.</p><button class="btn ghost" data-act="place" data-id="${back}">Back to ${esc(MAPS.find((m) => m.id === back)!.name)}</button>
      ${roomHtml}${guest ? guestGo('Vote for a map on the sheet, or wait for the host to start.') : room ? `<div class="row">${closeRoom}</div>` : ''}`;
  } else {
    const lives = party.length * LIVES_PER_HERO + party.reduce((n, i) => n + (s.heroes[i]?.upgrades.wind ?? 0), 0);
    // co-op takes two heroes or more: each player after the first on a browser of their own
    if (room && !guest) selMode = 'online';
    else if (party.length < 2 || (selMode === 'coop' && !COOP_DEBUG)) selMode = 'turns';
    const coop = guest || selMode !== 'turns';
    const few = party.length < 2 ? 'disabled' : '';
    const browsers = party.length < 2 ? 'own browsers' : `${party.length} browsers`;
    const modeBtn = (m: HubMode, name: string, note: string, title: string) => `<button class="pick ${selMode === m ? 'on' : ''}" data-act="mode" data-m="${m}" ${m === 'turns' ? '' : few} title="${title}"><span>${name}</span><span class="cost">${note}</span></button>`;
    // in a co-op room the run is played in co-op, each player on their own browser
    const modeBtns = room || guest ? '' : `<div class="tiers modes">${modeBtn('turns', 'Turns', 'one screen', 'One hero in the world at a time, passing the controls')}${modeBtn('online', 'Co-op', browsers, 'Every hero in the world at once, each player on their own browser. Needs two to four heroes in the party')}${COOP_DEBUG ? modeBtn('coop', 'Co-op', 'one keyboard · debug', `Every hero in the world at once on this keyboard: ${SECOND_KEYS.move.toLowerCase()}, ${SECOND_KEYS.slots.join(' ')} and ${SECOND_KEYS.interact.toLowerCase()} for the second. Any more stand still`) : ''}</div>`;
    // The host's panel is the party's choice. A guest's is what they are looking at: their vote, or else the host's
    // choice, or else the tier the camp would suggest there.
    const viewMap = guest ? selArea : selMap;
    const viewTier = !guest ? selTier : myVote?.map === viewMap ? myVote.tier : viewMap === selMap ? selTier : suggestTier(s, viewMap);
    const def = getMap(viewMap, viewTier);
    const t = tierDef(viewTier);
    const tierBtns = TIERS.map((x) => {
      const open = tierUnlocked(s, viewMap, x.tier);
      const n = tierClears(s, viewMap, x.tier);
      const note = !open ? 'locked' : n ? `cleared${n > 1 ? ` ×${n}` : ''}` : 'not cleared';
      // a guest's own pick is their vote: the tier the host has chosen is marked on their screen too
      const chosen = guest && viewMap === selMap && x.tier === selTier;
      return `<button class="pick ${x.tier === viewTier ? 'on' : ''} ${chosen ? 'chosen' : ''}" data-act="tier" data-i="${x.tier}" ${open ? '' : 'disabled'} title="${open ? esc(x.blurb) : `Clear ${TIERS[x.tier - 2].name} to open this tier`}">${chosen ? '<span class="pickflag">host</span>' : ''}<span>${x.name}</span><span class="cost">${note}</span><span class="voters">${voters(room, viewMap, x.tier)}</span></button>`;
    }).join('');
    // what a run on this tier can still win, for this party and for the save
    const toWin: string[] = [];
    const feats = party.filter((i) => s.heroes[i]).map((i) => ({ name: s.heroes[i].name, n: featsOpen(s.heroes[i], viewMap, viewTier) })).filter((x) => x.n);
    if (feats.length) toWin.push(`<span class="prow" title="Prowess each hero can still earn here: the halfway campfire, the clear, and a clear without falling">${ico(IC.Prowess, 'sm')}${feats.map((x) => `${esc(x.name)} +${x.n}`).join(', ')}</span>`);
    const prizes = def.objects.filter((o) => o.type === 'pedestal' && o.secret && !prizeTaken(s, viewMap, o.secret)).length;
    if (prizes) toWin.push(`${prizes} secret ${prizes === 1 ? 'prize' : 'prizes'}`);
    // items found only on this tier and not discovered yet, as silhouettes: its secret prizes and what the boss's first defeat here unlocks
    const items = [...new Set([...def.objects.filter((o) => o.type === 'pedestal' && o.item).map((o) => o.item!), ...def.clearUnlocks])].filter((id) => !s.pool.includes(id));
    if (items.length) toWin.push(`<span class="nobr" title="${items.length} undiscovered ${items.length === 1 ? 'item' : 'items'}">${items.map((id) => ico(ITEMS[id].icon, 'sm sil')).join('')}</span>`);
    if (viewTier < TIER_COUNT && !tierUnlocked(s, viewMap, viewTier + 1)) toWin.push(`${TIERS[viewTier].name} tier`);
    if (viewTier === 2 && pinSlots(s) < 2) toWin.push('a second pinned item');
    if (viewTier === 3 && !everCleared(s, 3)) toWin.push('a wider kit offer');
    const kn = k[viewMap];
    const found = (ids?: string[]) => def.secrets.filter((x) => ids?.includes(x.id)).length; // each tier has its own secrets
    const names = party.filter((i) => s.heroes[i]).map((i) => esc(s.heroes[i].name));
    const who = party.length ? `${party.length} ${party.length === 1 ? 'player' : 'players'}: ${coop ? andList(names) : names.join(', then ')}${coop ? ', together' : ''} · ${lives} shared lives` : 'Choose at least one hero to play.';
    // with no room yet, a co-op run across browsers starts by opening one
    const startLabel = room ? roomGo('Start run', room) : selMode === 'online' ? 'Open a co-op room' : 'Start run';
    const go = guest
      ? `<div class="go"><p class="small">The host has chosen <b>${esc(choiceName(selMap, selTier))}</b>.${myVote ? (myVote.map === selMap && myVote.tier === selTier ? ' <span class="good">Your vote</span>' : ` You vote for ${esc(choiceName(myVote.map, myVote.tier))}.`) : ''}</p><p class="muted small">${who}</p>${guestGo('The host decides and starts the run.')}</div>`
      : `<div class="go"><p class="muted small">${who}</p>
      <button class="btn big wide" data-act="start" ${party.length && (!room || party.length > 1) ? '' : 'disabled'} ${s.heroes.length ? main : ''}>${startLabel}</button>${room ? `<div class="row center">${closeRoom}</div>` : ''}</div>`;
    runBox = `<div class="tiers">${tierBtns}</div>
      <p class="muted small">${esc(t.blurb)} A clear pays ${t.clearBonus} renown each.</p>
      <p class="muted small">On this tier: secrets ${found(kn?.secrets)}/${def.secrets.length} · prizes ${found(kn?.prizes)}/${def.objects.filter((o) => o.type === 'pedestal' && o.secret).length}</p>
      <p class="small">${toWin.length ? `To win: ${toWin.join(' · ')}` : '<span class="muted">Nothing new is left to win on this tier.</span>'}</p>
      ${modeBtns}${roomHtml}
      ${go}`;
  }

  // ---- what lies on the sheet: a name under every place the save knows, and the party's pieces where they are headed
  const going = s.run?.mapId ?? HUB_MAP;
  const pieces = (s.run ? s.run.heroes.map((rh) => rh.profile) : party).slice(0, MAX_HEROES);
  const marks: MapMark[] = [
    { x: 150, y: 46, cls: 'lettering big', html: 'The Known Lands' },
    { x: 574, y: 452, cls: 'lettering', html: 'here be monsters' },
  ];
  for (const pl of PLACES) {
    const st = placeState(s, pl.id);
    if (st === 'hidden') continue;
    const map = MAPS.find((m) => m.id === pl.id);
    let name = map?.name ?? pl.hidden?.name ?? 'The Camp';
    let sub = '';
    if (st === 'play') sub = `<span class="wm-pips" title="Tiers cleared">${TIERS.map((t) => `<i class="${tierClears(s, pl.id, t.tier) ? 'on' : ''}"></i>`).join('')}</span>`;
    else if (st === 'unbuilt') sub = '<span>not built yet</span>';
    else if (st === 'found') sub = '<span>uncharted</span>';
    else if (st === 'next') name = '???';
    else if (st === 'rumour') name = 'A rumour';
    marks.push({
      x: pl.x,
      y: pl.y,
      cls: `place ${st} ${pl.id === selArea ? 'sel' : ''} ${news.includes(pl.id) ? 'fresh' : ''}`,
      html: `<span class="wm-ring"></span>${pl.id === going && pieces.length ? `<span class="wm-party">${pieces.map((i) => heroIco(s.heroes[i])).join('')}</span>` : ''}${st === 'play' && !s.run ? `<span class="wm-votes">${voters(room, pl.id)}</span>` : ''}<span class="wm-label"><b>${esc(name)}</b>${sub}</span>`,
      act: st === 'camp' ? undefined : { name: 'place', id: pl.id },
    });
  }
  const atlas = atlasOf(s);

  const keep = (sel: string): number => (current === 'hub' ? (modal.querySelector(sel)?.scrollTop ?? 0) : 0);
  const typed = current === 'hub' ? ((modal.querySelector('#heroname') as HTMLInputElement | null)?.value ?? '') : '';
  const scrolled = [keep('.setup'), keep('.hubside')];
  const hubAgain = current === 'hub' && !modal.hidden;
  show(
    'hub',
    `<div class="screen hub">
      <div class="wmhost"></div>
      <div class="hubhead"><h2>The Camp</h2>${trophies(s).map(t => `<img class="keepsake" width="32" height="32" alt="${t.name}" title="${t.name}" src="${trophyUrl(t.kind)}">`).join('')}<span class="muted">${saveLabel()}</span><span class="muted small hint">Drag the map to look around · scroll to zoom</span><span class="grow"></span>
        ${p && !guest && !room ? '<button class="btn ghost tiny" data-act="practice">Practice</button>' : ''}
        <button class="btn ghost tiny" data-act="bestiary">Bestiary (${s.bestiary.length})</button>${guest ? '' : `<button class="btn ghost tiny" data-act="title">${isTemporarySession() ? 'Exit to title' : 'Save &amp; exit to title'}</button>`}${musicToggle()}</div>
      <div class="wmtools"><button class="btn ghost" data-act="zoomin" title="Zoom in (+)" aria-label="Zoom in">+</button><button class="btn ghost" data-act="zoomout" title="Zoom out (-)" aria-label="Zoom out">&minus;</button><button class="btn ghost" data-act="centre" title="Back to the chosen place" aria-label="Back to the chosen place"><i class="aim"></i></button></div>
      <div class="panel col hubside">${about}${runBox}</div>
      ${strip}
      ${windowHtml}
    </div>`,
    {
      leave: () => app.leaveGame(),
      place: (el) => {
        const id = el.dataset.id!;
        if (id === selArea) return centreWorldMap(placeOf(id)!.x, placeOf(id)!.y);
        selArea = id;
        // With no run in progress, turning to a place the party can play chooses it for the next run, for everyone in
        // the room. A guest's choice is their vote, on the tier they had voted for there or the one the host has chosen.
        if (guest) voting(s, id, myVote?.map === id ? myVote.tier : id === selMap ? selTier : placeState(s, id) === 'play' ? suggestTier(s, id) : 0);
        else if (!s.run && placeState(s, id) === 'play' && id !== selMap) {
          selMap = id;
          selTier = 0;
        }
        audio.sfx('ui');
        hubScreen();
        // chosen from the panel, not on the map: the place may be out of sight
        if (!el.closest('.wm')) centreWorldMap(placeOf(id)!.x, placeOf(id)!.y);
      },
      zoomin: (el) => (zoomWorldMap(1), el.blur()),
      zoomout: (el) => (zoomWorldMap(-1), el.blur()),
      centre: (el) => (centreWorldMap(here.x, here.y), el.blur()),
      practice: () => practiceScreen(selHero, HUB_MAP),
      appearance: el => editAppearance(Number(el.dataset.i), hubScreen),
      setup: (el) => {
        selHero = Number(el.dataset.i);
        setupOpen = true;
        audio.sfx('ui');
        hubScreen();
      },
      done: () => {
        setupOpen = false;
        hubScreen();
      },
      sel: (el) => {
        selHero = Number(el.dataset.i);
        hubScreen();
      },
      party: (el) => {
        const i = Number(el.dataset.i);
        const next = party.includes(i) ? party.filter((x) => x !== i) : [...party, i];
        const why = app.partyBlocked(next);
        if (why) return toast(why, 'bad');
        party = next;
        hubScreen();
      },
      add: () => {
        addingHero = true;
        setupOpen = false;
        hubScreen();
      },
      canceladd: () => {
        addingHero = false;
        hubScreen();
      },
      create: (el) => {
        const name = (modal.querySelector('#heroname') as HTMLInputElement).value.trim();
        if (!name) return toast('Give the hero a name first.', 'bad');
        const reeds = MIRE_SECRETS.flat().every(secret => s.knowledge.map2?.secrets.includes(secret.id));
        s.heroes.push({ name, color: Number(el.dataset.c), renown: 0, upgrades: {}, kit: [null, null, null, null],
          ...(reeds ? { honours: { reeds } } : {}) });
        party.push(s.heroes.length - 1);
        selHero = s.heroes.length - 1;
        addingHero = false;
        app.saveNow();
        hubScreen();
      },
      retire: () =>
        confirmBox(`Retire ${p.name}? Their renown and upgrades are lost for good.`, 'Retire', () => {
          s.heroes.splice(selHero, 1);
          party = [];
          setupOpen = false;
          app.saveNow();
          hubScreen();
        }, hubScreen),
      upgrades: () => upgradesScreen(),
      settings: () => heroSettingsScreen(selHero, hubScreen),
      pin: pinScreen,
      reroll: () => {
        if (!rerollKit(s, selHero)) return;
        audio.sfx('ui');
        app.saveNow();
        hubScreen();
      },
      pick: (el) => {
        const res = toggleKitItem(s, selHero, el.dataset.id!);
        if (res === 'full') return toast('All three active slots are taken. Remove one first.', 'bad');
        if (res === 'cost') return toast('Not enough Prowess for that.', 'bad');
        if (res === 'running') return toast('A run is in progress. A starter kit is handed out when a new run starts.', 'bad');
        if (res === 'none') return;
        audio.sfx(res === 'added' ? 'buy' : 'ui');
        app.saveNow();
        hubScreen();
      },
      tier: (el) => {
        if (guest) voting(s, selArea, Number(el.dataset.i));
        else selTier = Number(el.dataset.i);
        audio.sfx('ui');
        hubScreen();
      },
      takevote: (el) => {
        // the host takes up a player's vote as the party's choice
        const v = room?.seats[Number(el.dataset.i)]?.vote;
        if (guest || s.run || !v || placeState(s, v.map) !== 'play' || !tierUnlocked(s, v.map, v.tier)) return;
        selMap = selArea = v.map;
        selTier = v.tier;
        audio.sfx('ui');
        hubScreen();
        centreWorldMap(placeOf(v.map)!.x, placeOf(v.map)!.y);
      },
      mode: (el) => {
        selMode = (el.dataset.m as HubMode) ?? 'turns';
        audio.sfx('ui');
        hubScreen();
      },
      start: () => {
        if ((room || selMode !== 'turns') && party.length < 2) return toast('Co-op needs at least two heroes in the party.', 'bad');
        // co-op across browsers opens a room first: the others join at the camp, and the run starts from there
        if (selMode === 'online' && !room) {
          app.openRoom([...party]);
          audio.sfx('ui');
          return hubScreen();
        }
        closeScreen();
        app.startRun([...party], HUB_MAP, selTier, selMode === 'turns' ? 'turns' : 'coop');
      },
      closeroom: () => {
        app.closeRoom();
        hubScreen();
      },
      resume: () => {
        // Co-op takes a party of two or more. A co-op run saved with a party of one carries on in turns: at a
        // campfire the two kinds of run are stored the same way.
        if (isCoop(s.run!) && s.run!.heroes.length < 2) {
          delete s.run!.mode;
          app.saveNow();
          toast('Co-op takes a party of two or more. This run carries on in turns.', 'info');
        }
        // a co-op run is offered to the other browsers again in a room; the host can also carry on without them
        if (isCoop(s.run!) && !room) {
          app.openRoom(s.run!.heroes.map((rh) => rh.profile));
          return hubScreen();
        }
        closeScreen();
        app.resumeRun();
      },
      abandon: () => confirmBox('Abandon this run? Gold carried so far still becomes renown.', 'Abandon', () => app.abandonRun(), hubScreen),
      bestiary: bestiaryScreen,
      music: musicButton,
      title: () => {
        app.saveNow();
        app.closeRoom();
        G.save = null;
        titleScreen();
      },
    },
  );
  // every click redraws the screen: keep the windows where the player had scrolled them
  for (const [i, sel] of ['.setup', '.hubside'].entries()) {
    const box = modal.querySelector(sel);
    if (box) box.scrollTop = scrolled[i];
  }
  // the map keeps clear of what lies over it: the place's panel on the right, the heroes along the bottom
  const side = modal.querySelector('.hubside') as HTMLElement;
  const foot = modal.querySelector('.hubstrip') as HTMLElement;
  mountWorldMap(modal.querySelector('.wmhost') as HTMLElement, {
    key: atlas.key,
    paint: () => paintAtlas(atlas.art),
    marks,
    pad: { top: 50, right: side.offsetWidth + 24, bottom: foot.offsetHeight, left: 0 },
    // Leave room for the first mystery on the right, even on the narrowest stage.
    focus: turned ? { x: here.x + (here.id === 'map1' && s.mapsUnlocked === 1 ? 26 : 0), y: here.y } : null,
  });
  const name = modal.querySelector('#heroname') as HTMLInputElement | null;
  if (name) {
    name.value = typed;
    name.focus();
    name.addEventListener('keydown', (e) => {
      if (e.code !== 'Escape') return;
      addingHero = false;
      hubScreen();
    });
  }
  tendFire(hubAgain);
}

/** Choosing the selected hero's signature item: anything in the unlocked pool, always available for their starter kit. */
function pinScreen(): void {
  const s = G.save!;
  const p = s.heroes[selHero];
  if (!p || !ownHero(selHero)) return hubScreen();
  const pins = pinsOf(s, selHero);
  const known = ITEM_LIST.filter((d) => s.pool.includes(d.id));
  const groups = KIT_ROLES.map((r) => {
    const items = known.filter((d) => kitRole(d) === r.role);
    const picks = items.map((d) => `<button class="pick ${pins.includes(d.id) ? 'on' : ''}" data-act="pin" data-id="${d.id}" data-item="${d.id}">${itemIco(d.id, 'sm')}<span class="r${d.rarity}">${esc(d.name)}</span><span class="cost">${pins.includes(d.id) ? 'pinned · ' : ''}${ico(IC.Prowess, 'sm')}${d.kit}</span></button>`);
    return items.length ? `<span class="muted small">${r.name}</span><div class="picks">${picks.join('')}</div>` : '';
  }).join('');
  const slots = pinSlots(s);
  const pin = (id: string | null) => {
    if (!ownHero(selHero)) return hubScreen();
    if (!setPin(s, selHero, id)) return;
    audio.sfx(id ? 'buy' : 'ui');
    app.saveNow();
    if (slots > 1) pinScreen(); // with two to choose, stay until the player is done
    else hubScreen();
  };
  show(
    'pin',
    `<div class="screen dim"><div class="panel mid">
      <h2>${esc(p.name)}'s signature ${slots > 1 ? 'items' : 'item'}</h2>
      <p class="muted small">${slots > 1 ? `Up to ${slots} pinned items` : 'The pinned item'} can always be chosen for the starter kit, at the usual price in Prowess, whatever the offer holds. ${esc(p.name)} has <span class="prow">${ico(IC.Prowess, 'sm')}${prowess(p)}</span>. ${slots > 1 ? 'Click a pinned item to unpin it.' : 'Change the pin whenever you like. A second pin is won by clearing any map on Veteran.'}</p>
      <div class="picker">${groups}</div>
      <div id="desc" class="desc"></div>
      <div class="row"><button class="btn" data-act="back" data-default>Back to camp</button><button class="btn ghost" data-act="clear" ${pins.length ? '' : 'disabled'}>${slots > 1 ? 'Clear the pins' : 'Clear the pin'}</button></div></div></div>`,
    { pin: (el) => pin(el.dataset.id!), clear: () => pin(null), back: hubScreen },
  );
}

/** The upgrade tree of the selected hero: four paths side by side. */
function upgradesScreen(): void {
  const s = G.save!;
  const p = s.heroes[selHero];
  if (!p || !ownHero(selHero)) return hubScreen();
  const node = (id: string): string => {
    const u = UPGRADE[id];
    const lv = p.upgrades[id] ?? 0;
    const cost = upgradeCost(p, id);
    const lock = upgradeLock(p, id);
    const action =
      cost === null
        ? '<span class="muted small">Max</span>'
        : lock
          ? ico(IC.Lock, 'sm')
          : `<button class="btn tiny" data-act="buy" data-id="${id}" ${cost > p.renown ? 'disabled' : ''}>${ico(IC.Renown, 'sm')}${cost}</button>`;
    return `<div class="upnode d${upgradeDepth(id)} ${lv ? 'own' : ''} ${lock ? 'locked' : ''}" title="${esc(u.more ?? u.desc)}">
      <div class="l1"><b>${u.name}</b><span class="muted pips">${'●'.repeat(lv)}${'○'.repeat(u.costs.length - lv)}</span></div>
      <div class="l2"><span class="muted small">${u.desc}</span>${action}</div>
      ${lock ? `<div class="need">Needs ${UPGRADE[lock.id].name} ${lock.level}</div>` : ''}</div>`;
  };
  const cols = PATHS.map(
    (path) => `<div class="panel upcol"><div class="l1"><h3>${path.name}</h3><span class="muted small">${path.blurb}</span></div>${UPGRADES.filter((u) => u.path === path.id).map((u) => node(u.id)).join('')}</div>`,
  ).join('');
  // only the heroes this screen sets up: in a co-op room, each player buys for their own hero
  const tabs = s.heroes
    .map((h, i) => (ownHero(i) ? `<button class="btn tiny ${i === selHero ? '' : 'ghost'}" data-act="hero" data-i="${i}">${esc(h.name)} ${ico(IC.Renown, 'sm')}${h.renown}</button>` : ''))
    .join('');
  show(
    'upgrades',
    `<div class="screen upgrades">
      <div class="hubhead"><h2>Upgrades</h2>${tabs}<span class="grow"></span><span class="muted small">Each upgrade opens once the one above it is high enough.</span>
        <button class="btn ghost tiny" data-act="back" data-default>Back to camp</button></div>
      <div class="upcols">${cols}</div>
    </div>`,
    {
      back: hubScreen,
      hero: (el) => {
        const i = Number(el.dataset.i);
        if (!ownHero(i)) return; // another player's hero is theirs to set up
        selHero = i;
        upgradesScreen();
      },
      buy: (el) => {
        if (!ownHero(selHero)) return hubScreen();
        if (!buyUpgrade(p, el.dataset.id!)) return;
        audio.sfx('buy');
        app.saveNow();
        upgradesScreen();
      },
    },
  );
}

const CONTROLS: Record<ControlMode, { name: string; desc: string; notes: string }> = {
  mouse: {
    name: 'Mouse aim',
    desc: 'Abilities go toward the mouse cursor, wherever the hero is walking.',
    notes: 'Move with W A S D or the arrow keys · aim with the mouse',
  },
  facing: {
    name: 'Facing aim',
    desc: 'Abilities go the way the hero faces: the way they last moved. Swings and shots turn toward a monster roughly ahead, and that monster is marked.',
    notes: 'Move with W A S D or the arrow keys · the mouse buttons also work · a raised shield keeps its facing while you move',
  },
};

let settingsBack: () => void = () => {};

/** Settings that belong to one hero, so every player at the keyboard keeps their own. Opened from the camp and from the pause menu. */
function heroSettingsScreen(heroIdx: number, back: () => void): void {
  const p = G.save!.heroes[heroIdx];
  const woods = scene.loaded && G.save?.run?.mapId === 'map1';
  // out in the world it is this screen's own hero; at the camp, one this screen sets up
  if (!p || (!scene.loaded && !ownHero(heroIdx))) return back();
  settingsBack = back;
  const mode = controlsOf(p);
  const choice = (m: ControlMode) => {
    const c = CONTROLS[m];
    return `<button class="choice ${m === mode ? 'on' : ''}" data-act="mode" data-m="${m}">
      <b>${c.name}</b>${m === mode ? '<span class="good small">in use</span>' : ''}
      <span class="small">${c.desc}</span>
      <span class="muted small">Slots: ${SLOT_KEYS[m].map((k) => `<kbd>${k}</kbd>`).join(' ')}</span>
      <span class="muted small">${c.notes}</span></button>`;
  };
  show(
    'herosettings',
    `<div class="screen dim"><div class="panel ${woods ? 'woods-controls' : 'mid'}">
      ${woods ? `<header>${heroIco(p)}<h3>${esc(p.name)}’s settings</h3></header>` :
        `<div class="row">${heroIco(p)}<h3 class="grow" style="color:${HERO_COLORS[p.color]}">${esc(p.name)}'s settings</h3></div>`}
      <h4>Control style</h4>
      <div class="choices">${choice('mouse')}${choice('facing')}</div>
      <p class="muted small">Each hero keeps their own control style, so players can pass the keyboard without changing it back.</p>
      <button class="btn" data-act="back" data-default>Done</button>
    </div></div>`,
    {
      mode: (el) => {
        if (!scene.loaded && !ownHero(heroIdx)) return back();
        p.controls = el.dataset.m as ControlMode;
        audio.sfx('ui');
        // in the middle of a turn the save on disk is still the last campfire: the choice is written with the next save
        if (!scene.loaded) app.saveNow();
        else app.controlsChanged(p.controls);
        heroSettingsScreen(heroIdx, back);
      },
      back,
    },
    woods ? 'woods-menu' : '',
  );
}

function bestiaryScreen(): void {
  const s = G.save!;
  const rows = Object.values(MONSTERS)
    .map((m) => {
      const known = s.bestiary.includes(m.id);
      return `<div class="uprow"><div class="grow"><b>${known ? esc(m.name) : '???'}</b><br><span class="muted small">${known ? esc(m.desc) : 'Not yet defeated.'}</span></div>${known ? `<span class="muted small">HP ${m.hp}${m.dmg ? ` · hits for ${m.dmg}` : ''}</span>` : ''}</div>`;
    })
    .join('');
  show('bestiary', `<div class="screen dim"><div class="panel mid"><h3>Bestiary</h3>${rows}<button class="btn" data-act="back" data-default>Back</button></div></div>`, { back: hubScreen });
}

// ---------------------------------------------------------------- inventory (shared by pack and camp screens)

export type Loc = { h: number; where: 'slot' | 'passive' | 'pack'; i: number };

/**
 * Something a player does to the run from a menu. On one browser, or on the host, it is done at once. A guest
 * sends it to the host, who does it and sends the run back.
 */
export type Act =
  | { a: 'move'; from: Loc; to: Loc }
  | { a: 'drop'; at: Loc }
  | { a: 'shop'; index: number; buyer: number; key: string }
  | { a: 'activity'; index: number; offer: CampActivity }
  | { a: 'meal'; index: number };
let sel: Loc | null = null;

const getAt = (l: Loc): ItemStack | null => {
  const rh = run().heroes[l.h];
  return l.where === 'slot' ? rh.slots[l.i] : l.where === 'passive' ? rh.passive : rh.pack[l.i];
};
const setAt = (l: Loc, v: ItemStack | null) => {
  const rh = run().heroes[l.h];
  if (l.where === 'slot') {
    if (rh.slots[l.i] !== v) {
      const hero = scene.heroes.find(h => h.idx === l.h);
      if (hero?.combo?.slot === l.i) hero.combo = undefined;
    }
    rh.slots[l.i] = v;
  } else if (l.where === 'passive') rh.passive = v;
  else rh.pack[l.i] = v;
};
const fits = (v: ItemStack | null, l: Loc) => !v || l.where === 'pack' || ITEMS[v.id].slot === (l.where === 'passive' ? 'passive' : 'active');

const canMove = (a: Loc, b: Loc): boolean => fits(getAt(a), b) && fits(getAt(b), a);

/**
 * Does what a menu asked for, if the run allows it. `inWorld` is true for an act that comes while the heroes are
 * out in the world, and `by` is the hero of the player who asked. Out in the world a player may only move or drop
 * their own hero's gear, and only while no monster is after them; trading and the merchant are for the camp.
 */
export function applyAct(m: Act, inWorld: boolean, by: number = seatOf()): boolean {
  const r = run();
  const s = G.save!;
  const safe = (h: number) => scene.isSafe(scene.heroes.find((x) => x.idx === h) ?? null);
  const loc = (l: Loc) => !!l && !!r.heroes[l.h] && (l.where === 'passive' ? l.i === 0 : Number.isInteger(l.i) && l.i >= 0 && l.i < (l.where === 'slot' ? 3 : r.heroes[l.h].pack.length));
  if (inWorld && (m.a === 'shop' || m.a === 'meal' || m.a === 'activity')) return false;
  if (m.a === 'activity') {
    if (showing() !== 'camp' || m.index !== campIndex) return false;
    const def = getMap(r.mapId, r.tier);
    const cp = def.checkpoints[m.index];
    if (!cp) return false;
    const tier = tierDef(r.tier);
    const next = def.spawns.find(sp => sp.section === m.index && !r.dead.includes(sp.id) && spawnOn(sp, r.seed, tier));
    const ok = takeActivity(r, m.index, m.offer, () => {
      const foe = next ? spawnOn(next, r.seed, tier)! : def.boss.type;
      const at = next ?? def.boss;
      const dx = at.x - cp.x, dy = at.y - cp.y;
      const direction = Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? 'east' : 'west') : (dy > 0 ? 'south' : 'north');
      return `To the ${direction}, you hear the ${MONSTERS[foe].name.toLowerCase()}.`;
    });
    if (!ok) return false;
    if (m.offer === 'study') {
      const at = next ?? def.boss;
      r.campLife!.sketch = { x: at.x, y: at.y };
      scene.world.revealAround(at.x, at.y, 10);
      scene.fogVersion++;
    }
    return true;
  }
  if (m.a === 'meal') return shareMeal(s, r, m.index);
  if (m.a === 'move') {
    if (!loc(m.from) || !loc(m.to) || !canMove(m.from, m.to)) return false;
    if (inWorld && (m.from.h !== by || m.to.h !== by || !safe(by))) return false;
    const A = getAt(m.from);
    setAt(m.from, getAt(m.to));
    setAt(m.to, A);
    if (inWorld) scene.refreshStats();
    return true;
  }
  if (m.a === 'drop') {
    if (!loc(m.at) || m.at.h !== by) return false;
    const item = getAt(m.at);
    const h = scene.heroes.find((x) => x.idx === m.at.h);
    if (!item || !h || !safe(m.at.h)) return false;
    setAt(m.at, null);
    scene.dropGround(item, h.x, h.y + 6);
    scene.refreshStats();
    return true;
  }
  // the merchant sells only at the campfire the party has just reached, and only if that campfire has one
  if (m.index !== r.checkpoint || !getMap(r.mapId, r.tier).objects.some((o) => o.type === 'campfire' && o.index === m.index && o.merchant)) return false;
  const buyer = r.heroes[m.buyer];
  const e = shopStock(r, s, m.index).find((x) => x.key === m.key);
  if (!buyer || !e) return false;
  const price = shopPrice(s, buyer, e);
  if (price > buyer.gold) return false;
  if (e.kind === 'item') {
    if (!giveItem(buyer, outfit(s.heroes[buyer.profile], e.item!))) return false;
  } else if (e.kind === 'heal') {
    const max = heroStats(s, buyer).maxHp;
    if (buyer.hp >= max) return false;
    buyer.hp = Math.min(max, buyer.hp + 10);
  } else if (e.kind === 'charmHp') {
    buyer.charmHp++;
    buyer.hp += 4;
  } else buyer.charmDmg++;
  buyer.gold -= price;
  if (e.kind !== 'heal') r.flags.push(`shop:${m.index}:${e.key}`);
  return true;
}

/** Asks for an act: done here, or by the host when this browser is a guest. Returns false when it was refused here. */
const act = (m: Act): boolean => app.act(m);

const same = (a: Loc, b: Loc): boolean => a.h === b.h && a.where === b.where && a.i === b.i;
const locOf = (el: HTMLElement): Loc => ({ h: Number(el.dataset.h), where: el.dataset.w as Loc['where'], i: Number(el.dataset.i) });

function invGrid(h: number, locked: boolean, woods = false): string {
  const rh = run().heroes[h];
  const cell = (l: Loc, st: ItemStack | null, label: string) => {
    // with an item picked up, every space it could go to is marked
    const mark = !sel ? '' : same(sel, l) ? 'sel' : canMove(sel, l) ? 'ok' : '';
    const name = st ? ITEMS[st.id].name : label || 'Empty';
    return `<button class="cell ${mark}" aria-label="${esc(name)} · ${l.where} ${l.i + 1}" data-act="cell" data-h="${l.h}" data-w="${l.where}" data-i="${l.i}" ${locked ? 'disabled' : ''} ${st ? `data-item="${st.id}" data-charges="${st.charges ?? ''}"` : ''}>
      ${st ? itemIco(st.id) + (st.charges !== undefined ? `<b class="ch${woods && !st.charges ? ' zero' : ''}">${st.charges}</b>` : '') : `<span class="empty">${label}</span>`}</button>`;
  };
  const keys = SLOT_KEYS[controlsOf(profileOf(rh))];
  return `<div class="invgrid">
    ${woods ? '<h4>Equipped</h4>' : ''}
    <div class="row">${rh.slots.map((st, i) => `<div class="cellwrap">${cell({ h, where: 'slot', i }, st, 'fists')}<span class="key">${keys[i]}</span></div>`).join('')}
      <div class="cellwrap gap">${cell({ h, where: 'passive', i: 0 }, rh.passive, 'none')}<span class="key">Passive</span></div></div>
    ${woods ? `<h4>Backpack <span>${rh.pack.filter(Boolean).length} / ${rh.pack.length}</span></h4>` : ''}
    <div class="row pack">${rh.pack.map((st, i) => cell({ h, where: 'pack', i }, st, '')).join('')}</div></div>`;
}

/** Moves an item to another space, swapping with whatever is there, and says so if it does not fit. */
function moveItem(from: Loc, to: Loc): void {
  if (canMove(from, to) && act({ a: 'move', from, to })) audio.sfx('pickup');
  else {
    audio.sfx('deny');
    toast('That does not fit there: active items go in the three action slots, passive items in the passive slot.', 'bad');
  }
}

function clickCell(el: HTMLElement, redraw: () => void): void {
  const l = locOf(el);
  if (!sel) {
    if (getAt(l)) sel = l;
  } else if (same(sel, l)) {
    sel = null;
  } else {
    moveItem(sel, l);
    sel = null;
  }
  redraw();
}

// ---------------------------------------------------------------- dragging an item

/** How far the pointer moves with the button down before a press becomes a drag, in screen pixels. */
const DRAG_SLOP = 6;
/** The item being dragged: where it came from, where the press began, and its picture under the pointer once it has moved. */
let drag: { from: Loc; id: number; x: number; y: number; ghost: HTMLElement | null } | null = null;
/** True from the end of a drag until the click the browser makes of it: that click, and no later one, is swallowed. */
let dragClick = false;
/** The browser sends that click straight after the release, if it sends one at all: a click later than this is the player's own. */
const DRAG_CLICK_MS = 50;

/** Out in the world an item may only be moved while no monster is after the hero; a camp is always safe. */
const mayMove = (): boolean => current !== 'inventory' || scene.isSafe();

function dragStart(ev: PointerEvent): void {
  const cell = (ev.target as HTMLElement).closest('.cell[data-item]') as HTMLButtonElement | null;
  if (ev.button !== 0 || !cell || cell.disabled || !handlers.cell || drag) return;
  drag = { from: locOf(cell), id: ev.pointerId, x: ev.clientX, y: ev.clientY, ghost: null };
}

/** Marks the space an item is being dragged from, and every space it could be dropped on. */
function markDrops(from: Loc): void {
  for (const cell of modal.querySelectorAll<HTMLButtonElement>('.cell')) {
    const l = locOf(cell);
    cell.classList.remove('sel', 'ok');
    if (same(from, l)) cell.classList.add('lift');
    else if (!cell.disabled && canMove(from, l)) cell.classList.add('ok');
  }
}

function dragMove(ev: PointerEvent): void {
  if (!drag || ev.pointerId !== drag.id) return;
  const ui = modal.parentElement!;
  if (!drag.ghost) {
    const item = getAt(drag.from);
    if (Math.hypot(ev.clientX - drag.x, ev.clientY - drag.y) < DRAG_SLOP) return;
    if (!item || modal.hidden || !mayMove()) return dragStop();
    // the picture rides in the layer the menus are in, so it outlives a screen that redraws itself
    drag.ghost = document.createElement('div');
    drag.ghost.className = 'dragghost';
    drag.ghost.innerHTML = itemIco(item.id);
    ui.append(drag.ghost);
    sel = null;
    const detail = modal.querySelector('#desc.item-detail');
    if (detail) detail.innerHTML = describe(item.id, String(item.charges ?? ''), true);
    markDrops(drag.from);
  }
  // the stage is scaled to the window: the pointer's place in the stage's own pixels
  const box = ui.getBoundingClientRect();
  const k = box.width / ui.offsetWidth || 1;
  drag.ghost.style.left = `${(ev.clientX - box.left) / k}px`;
  drag.ghost.style.top = `${(ev.clientY - box.top) / k}px`;
}

function dragEnd(ev: PointerEvent): void {
  if (!drag || ev.pointerId !== drag.id) return;
  const { from, ghost } = drag;
  dragStop();
  if (!ghost) return; // the press never moved: it is a click, and the click does what clicks do
  dragClick = true;
  setTimeout(() => (dragClick = false), DRAG_CLICK_MS);
  const cell = (document.elementFromPoint(ev.clientX, ev.clientY) as HTMLElement | null)?.closest('.cell') as HTMLButtonElement | null;
  if (cell && !cell.disabled && modal.contains(cell) && getAt(from) && mayMove()) {
    const to = locOf(cell);
    if (!same(from, to)) moveItem(from, to);
  }
  redrawOpen?.();
}

function dragStop(): void {
  drag?.ghost?.remove();
  drag = null;
}

/** The pack, party and merchant use the same inspector. Pointer events reach
 * disabled wares too. Keep the source visible while choosing a destination. */
function inspectGear(scope: Element, offers?: Map<string, string>): void {
  const box = modal.querySelector('#desc')!;
  const inspect = (ev: Event) => {
    if (sel || drag?.ghost) return;
    const cell = (ev.target as HTMLElement).closest<HTMLElement>('[data-item], .ware');
    if (!cell) return;
    const { key, item, charges } = cell.dataset;
    const detail = key && offers?.get(key);
    if (detail) box.innerHTML = detail;
    else if (item) box.innerHTML = describe(item, charges, true);
  };
  scope.addEventListener('pointerover', inspect);
  scope.addEventListener('focusin', inspect);
}

function woodsPack(rh: RunHero, st: ReturnType<typeof heroStats>, safe: boolean, selected: ItemStack | null): string {
  const hero = profileOf(rh);
  const item = selected ?? rh.slots.find(Boolean) ?? rh.passive ?? rh.pack.find(Boolean);
  const bonus = Math.ceil(rh.bonusHp ?? 0);
  const hint = !safe ? 'Enemies nearby. You can inspect gear, but you can’t move or drop it yet.'
    : selected ? 'Choose a highlighted slot or click the item again to cancel.'
    : 'Drag an item or click it, then click a slot.';
  return `<div class="screen dim"><div class="panel woods-pack">
    <header>
      <div class="hud-portrait" style="--face:url(${portraitUrl(heroLook(hero))})"></div>
      <h3 class="grow">${esc(hero.name)}’s pack</h3>
      <b>${ico(IC.HeartUI, 'sm')}${Math.max(0, Math.ceil(rh.hp))}${bonus ? ` <span class="bonus">+${bonus}</span>` : ''} / ${st.maxHp}</b>
      <b class="coins">${ico(IC.GoldUI, 'sm')}${rh.gold}</b>
    </header>
    <div class="pack-body">
      ${invGrid(seatOf(), !safe, true)}
      <div id="desc" class="item-detail">${describe(item?.id ?? 'fists', String(item?.charges ?? ''), true)}</div>
    </div>
    <div class="pack-stats">
      <span>Damage <b>×${st.dmgMult.toFixed(2)}</b></span><span>Light <b>${st.light}</b></span><span>Gold <b>×${st.goldMult.toFixed(2)}</b></span>
      ${rh.charmHp || rh.charmDmg ? `<span>Charms <b>${rh.charmHp} vigor · ${rh.charmDmg} might</b></span>` : ''}
    </div>
    <footer>
      <p class="${safe ? 'muted' : 'bad'}">${hint}</p>
      <button class="btn ghost" data-act="drop" ${selected && safe ? '' : 'disabled'}>Drop selected</button>
      <button class="btn" data-act="close" data-default>Close</button>
    </footer>
  </div></div>`;
}

export function inventoryScreen(): void {
  const woods = run().mapId === 'map1';
  const rh = activeHero();
  const safe = scene.isSafe();
  if (woods && !safe) sel = null;
  const st = heroStats(G.save!, rh);
  const selItem = sel ? getAt(sel) : null;
  overlay(
    'inventory',
    woods ? woodsPack(rh, st, safe, selItem) : `<div class="screen dim"><div class="panel mid">
      <h3>${esc(profileOf(rh).name)}'s pack</h3>
      ${safe ? '<p class="muted small">Drag an item to where it should go, or click it and then the space.</p>' : '<p class="bad">Enemies are close. You can look, but you cannot change your gear until it is safe.</p>'}
      ${invGrid(seatOf(), !safe)}
      <div id="desc" class="desc">${selItem ? describe(selItem.id, String(selItem.charges ?? '')) : ''}</div>
      <p class="muted small">Max HP ${st.maxHp} · Damage x${st.dmgMult.toFixed(2)} · Light ${st.light} · Gold x${st.goldMult.toFixed(2)}${rh.charmHp || rh.charmDmg ? ` · Charms: ${rh.charmHp} vigor, ${rh.charmDmg} might` : ''}</p>
      <div class="row"><button class="btn" data-act="close" data-default>Close</button>
        <button class="btn ghost" data-act="drop" ${sel && safe ? '' : 'disabled'}>Drop selected</button></div>
    </div></div>`,
    {
      // in co-op the world goes on under this screen, so it may have stopped being safe since it was drawn
      cell: (el) => (scene.isSafe() ? clickCell(el, inventoryScreen) : inventoryScreen()),
      drop: () => {
        if (!sel) return;
        if (!scene.isSafe()) return inventoryScreen();
        act({ a: 'drop', at: sel });
        sel = null;
        inventoryScreen();
      },
      close: () => {
        if (G.role !== 'guest') scene.refreshStats();
        closeScreen();
      },
    },
    woods ? 'woods-menu' : '',
  );
  if (woods) inspectGear(modal.querySelector('.invgrid')!);
  redrawOpen = inventoryScreen;
}

function woodsMap(canvas: string): string {
  const hero = scene.eye ?? scene.me!;
  const pin = (key: keyof typeof WOODS_PINS, label: string) =>
    `<li><img alt="" src="${picture('pin-' + key, () => WOODS_PINS[key])}">${label}</li>`;
  const party = scene.heroes.filter(h => h !== hero && !h.dead).map(h => {
    const p = profileOf(scene.rh(h));
    return `<li><i style="background:${HERO_COLORS[p.color]}"></i>${esc(p.name)}</li>`;
  });
  return `<div class="screen dim"><div class="panel woods-chart">
    <header><h3 class="grow">${esc(scene.def.name)}</h3>
      <b>${esc(scene.def.sectionNames[run().checkpoint] ?? '')}</b><span class="muted">${scene.tier.name}</span>
    </header>
    <div class="chart-body">${canvas}
      <aside>
        <ul>${pin('hero', hero === scene.me ? 'You' : esc(profileOf(scene.rh(hero)).name))}${party.join('')}</ul>
        <h4>Map key</h4>
        <ul>
          ${pin('campfire', 'Lit campfire')}${pin('unlit', 'Unlit campfire')}
          ${pin('chest', 'Unopened chest')}${pin('gate', 'Closed door or gate')}
          ${pin('shrine', 'Shrine')}${pin('pedestal', 'Pedestal')}${pin('fallen', 'Hero to rescue')}
        </ul>
        <button class="btn" data-act="close" data-default>Close</button>
      </aside>
    </div>
  </div></div>`;
}

export function mapScreen(): void {
  const woods = run().mapId === 'map1';
  const scale = woods ? WOODS_CHART_SCALE : 2;
  const canvas = `<canvas id="bigmap" aria-label="Explored terrain and landmarks" width="${scene.world.w * scale}" height="${scene.world.h * scale}"></canvas>`;
  overlay('map', woods ? woodsMap(canvas) : `<div class="screen dim"><div class="panel mapbox"><h3>${esc(scene.def.name)}</h3>${canvas}
    <p class="muted small">Orange: campfires · Yellow: unopened chests · Red: closed doors and gates · Cyan: shrines · Pink: pedestals · Green: a fallen hero to rescue</p>
    <button class="btn" data-act="close" data-default>Close</button></div></div>`, { close: closeScreen }, woods ? 'woods-menu' : '');
  const ctx = (modal.querySelector('#bigmap') as HTMLCanvasElement).getContext('2d')!;
  const h = scene.eye ?? scene.me!; // the hero the screen follows
  drawMap(ctx, scene.world, 0, 0, scene.world.w, scene.world.h, scale, Math.floor(h.x / 16), Math.floor(h.y / 16));
}

/** Click handler for the music toggle on any menu screen. */
function musicButton(el: HTMLElement): void {
  toggleMusic();
  el.innerHTML = musicIcon();
  modal.querySelector('.hushnote')?.remove(); // pressing the button is what ends the hush
  el.blur(); // so Space and Enter keep going to the screen's main button
}

/** `by`: the name of another player, when it was they who paused. */
export function pauseScreen(by?: string): void {
  const v = G.save!.settings;
  const rh = activeHero();
  const woods = run().mapId === 'map1';
  const guest = G.role === 'guest';
  if (by) pausedBy = by;
  else if (current !== 'pause' && current !== 'herosettings') {
    pausedBy = '';
    app.netPause(true);
  }
  const title = pausedBy ? `Paused by ${esc(pausedBy)}` : isCoop(run()) ? 'Paused for everyone' : 'Paused';
  const volume = (key: 'music' | 'sfx', label: string) =>
    `<label class="grow">${label} <input type="range" id="v${key}" min="0" max="1" step="0.05" value="${v[key]}">${woods ? `<output for="v${key}"></output>` : ''}</label>`;
  const hush = woods ? 'Local audio is muted. Press the music button to listen.' :
    'All sound is off while testing on this computer. Press the music button to hear it, or add ?sound to the address.';
  overlay(
    'pause',
    `<div class="screen dim"><div class="panel ${woods ? 'woods-pause' : 'narrow'}">
      ${woods ? `<header><h3>${title}</h3><span>${esc(scene.def.name)} · ${scene.tier.name}</span></header>` : `<h3>${title}</h3>`}
      <div class="row nowrap volrow">${volume('music', 'Music')}${musicToggle()}</div>
      ${volume('sfx', 'Sound')}
      ${soundHushed() ? `<p class="muted small hushnote">${hush}</p>` : ''}
      <button class="btn ghost wide" data-act="wide" aria-pressed="${!!v.wideDaylight}" title="Daylight outdoors only. Sight range stays the same.">Wide daylight view · ${v.wideDaylight ? 'On' : 'Off'}</button>
      <button class="btn wide" data-act="close" data-default>Resume</button>
      <button class="btn ghost wide" data-act="settings">${esc(profileOf(rh).name)}'s controls${woods ? ' ·' : ':'} ${CONTROLS[controlsOf(profileOf(rh))].name}</button>
      <button class="btn ghost wide" data-act="quit">${guest ? 'Leave the game' : 'Quit to camp'}</button>
      <p class="muted small">${guest ? 'Leaving hands your hero to the host. You can join again with the same code.' : 'Quitting returns the party to the last campfire when you resume. The run is kept.'}</p>
    </div></div>`,
    {
      close: closeScreen,
      music: musicButton,
      wide: el => {
        const settings = G.save!.settings;
        settings.wideDaylight = !settings.wideDaylight;
        persistSettings();
        scene.updateView();
        el.setAttribute('aria-pressed', String(settings.wideDaylight));
        el.textContent = 'Wide daylight view · ' + (settings.wideDaylight ? 'On' : 'Off');
      },
      settings: () => heroSettingsScreen(rh.profile, () => pauseScreen()), // not `pauseScreen` itself: a handler is passed the button, which is not a name
      quit: () => {
        overlayResume = false;
        fromRemote = true; // the session is ending: there is no one to tell that the pause is over
        closeScreen();
        fromRemote = false;
        if (guest) app.leaveGame();
        else app.quitToHub();
      },
    },
    woods ? 'woods-menu' : '',
  );
  for (const key of ['music', 'sfx'] as const) {
    const input = modal.querySelector<HTMLInputElement>('#v' + key)!;
    const output = input.nextElementSibling;
    const readout = () => {
      if (!output) return;
      const percent = Math.round(input.valueAsNumber * 100) + '%';
      output.textContent = percent;
      input.style.setProperty('--volume', percent);
    };
    readout();
    input.addEventListener('input', () => {
      readout();
      G.save!.settings[key] = input.valueAsNumber;
      applyVolumes();
    });
  }
}

let pausedBy = '';

/** The other player has resumed: the pause they or this player opened closes without being told back. */
export function remoteResume(): void {
  if (current !== 'pause' && current !== 'herosettings') return;
  fromRemote = true;
  closeScreen();
  fromRemote = false;
}

/** Opens the pause menu because another player paused. */
export function remotePause(by: string): void {
  if (current === 'pause' || current === 'herosettings' || !scene.loaded) return;
  // a screen that does not pause the world (the pack, the map) gives way to the pause
  if (current === 'inventory' || current === 'map' || current === 'dialog') closeScreen();
  if (current) return; // the party is at a screen between attempts: nothing is running to pause
  pauseScreen(by);
}

/** How deep or light each speaker's voice is, as a multiple of the usual pitch. */
const VOICES: Record<string, number> = { 'Old Hermit': 0.84, Captive: 1.08, 'Old Ferryman': 0.72, 'The Penitent': 0.95 };

/** The pitch of somebody's voice. One not listed gets a voice of their own from their name, the same every time. */
function voiceOf(name: string): number {
  if (VOICES[name]) return VOICES[name];
  let h = 0;
  for (const ch of name) h = (h * 31 + ch.charCodeAt(0)) % 997;
  return 0.75 + (h % 45) / 100;
}

/** Resolve the speaker from this run, including seeded visitors on a guest's screen. */
function woodsSpeaker(name: string): string {
  const speaker = name ? scene.world.objs.find(o => o.def.name === name) : undefined;
  const cave = speaker ? scene.world.indoor(speaker.x, speaker.y)
    : scene.eye && scene.world.indoor(Math.floor(scene.eye.x / TILE), Math.floor(scene.eye.y / TILE));
  let art: string;
  if (speaker?.def.type === 'npc') {
    const frame = speaker.def.sprite ?? 0;
    const paint = WOODS_PORTRAITS[frame];
    art = paint ? `<img alt="" src="${picture('speaker-' + frame, paint)}">`
      : `<i class="speaker-npc" style="--frame:${frame}"></i>`;
  } else {
    const frame = !name ? O.Sign : speaker?.def.type === 'shrine' ? O.Shrine : O.CampfireOn0;
    art = `<i class="speaker-object" style="--frame:${frame}"></i>`;
  }
  return `<div aria-hidden="true" class="speaker-picture${cave ? ' cave' : ''}">${art}</div>`;
}

function woodsLine(portrait: string, name: string, lines: string[], i: number): string {
  const pages = lines.length > 1 ? `<span class="dialog-pages" aria-label="Line ${i + 1} of ${lines.length}">
    ${lines.map((_, n) => `<i class="pip${n <= i ? ' on' : ''}"></i>`).join('')}</span>` : '';
  return `<div class="screen clear"><div class="panel dialog" role="button" tabindex="0" data-act="next" data-default>
      ${portrait}
      <div class="dialog-copy">
        <div class="dialog-heading"><b class="speaker">${esc(name || 'Signpost')}</b>${pages}</div>
        <p>${esc(lines[i]).replace(/\b[LR]-click\b/g, '<span class="nobr">$&</span>')}</p>
        <span class="dialog-action"><kbd>Space</kbd> ${i < lines.length - 1 ? 'Next' : 'Close'}</span>
      </div>
    </div></div>`;
}

export function dialog(name: string, lines: string[]): void {
  let i = 0;
  const woods = G.save?.run?.mapId === 'map1';
  const portrait = woods ? woodsSpeaker(name) : '';
  // somebody speaking greets the hero with a murmur in their own voice; a sign says nothing
  if (name) audio.sfx('talk', { pitch: voiceOf(name) });
  const draw = () =>
    overlay('dialog', woods ? woodsLine(portrait, name, lines, i) : `<div class="screen clear"><div class="panel dialog" data-act="next" data-default>${name ? `<b class="speaker">${esc(name)}</b>` : ''}<p>${esc(lines[i])}</p><span class="muted small more">${i < lines.length - 1 ? 'Space: more' : 'Space: close'}</span></div></div>`, {
      next: () => {
        audio.sfx('ui');
        if (++i >= lines.length) closeScreen();
        else draw();
      },
    }, woods ? 'woods-dialog' : '');
  draw();
}

// ---------------------------------------------------------------- turn flow screens

function loadoutIcons(rh: RunHero): string {
  return rh.slots.map((s) => itemIco(s?.id ?? 'fists')).join('') + (rh.passive ? itemIco(rh.passive.id) : '');
}

/** Co-op: the screen before the party sets out. Everyone is listed with their health, their gear and their keys. */
function partyReadyScreen(onGo: ReadyGo): void {
  const r = run();
  const def = getMap(r.mapId, r.tier);
  const rows = r.heroes
    .map((rh, i) => {
      const p = profileOf(rh);
      const st = heroStats(G.save!, rh);
      const mode = controlsOf(p);
      // everyone but this screen's hero is on another browser, or failing that one of them shares the host's keyboard
      const by = app.playedBy(i);
      const keys =
        by === 'here' ? `W A S D · ${CONTROLS[mode].name.toLowerCase()} · slots on ${SLOT_KEYS[mode].join(', ')} · interact on E`
        : by === 'browser' ? 'on their own browser'
        : by === 'keys' ? `${G.role === 'guest' ? "On the host's keyboard: " : ''}${SECOND_KEYS.move} · slots on ${SECOND_KEYS.slots.join(' ')} · interact on ${SECOND_KEYS.interact}`
        : G.role === 'solo' ? 'nobody plays them: stands still' // one keyboard: nobody else can join
        : 'nobody yet: stands still until their player joins';
      return `<div class="panel inset"><div class="row nowrap">${heroIco(p)}<div class="grow"><b style="color:${HERO_COLORS[p.color]}">${esc(p.name)}</b>
        <span class="small nobr">${ico(IC.HeartUI, 'sm')}${Math.ceil(rh.hp)}${rh.bonusHp ? ` <b class="bonus">+${Math.ceil(rh.bonusHp)}</b>` : ''} / ${st.maxHp}</span><br>
        <span class="muted small">${keys}</span></div><div class="row nowrap">${loadoutIcons(rh)}</div></div></div>`;
    })
    .join('');
  show(
    'ready',
    `<div class="screen dim"><div class="panel ready">
      <p class="muted">Co-op: everyone sets out together</p>
      <p>${esc(def.sectionNames[r.checkpoint])} <span class="muted">· section ${r.checkpoint + 1} of ${def.sectionNames.length} · ${tierDef(r.tier).name}</span></p>
      <p>${ico(IC.LifeUI, 'sm')} ${r.lives} shared ${r.lives === 1 ? 'life' : 'lives'}</p>
      ${r.lives <= 0 ? '<p class="bad small">No lives are left. A hero who goes down can still be helped up, but if everyone is down at once the run is over.</p>' : ''}
      ${rows}
      ${r.heroes.some((rh) => rh.bonusHp) ? '<p class="bonus small">Comeback health lasts until the next campfire.</p>' : ''}
      ${r.lives > 0 ? '<p class="muted small">A hero who goes down lies where they fell until a partner reaches them. If everyone is down at once, the attempt is lost.</p>' : ''}
      <button class="btn big" data-act="go" data-default>${G.role === 'guest' ? 'Ready' : 'Begin'}</button>
      <p class="muted small">Space or Enter</p>
    </div></div>`,
    { go: (el) => readyGo(el, onGo) },
  );
}

/**
 * What a ready screen does when its button is pressed. It returns nothing when play begins, or the words to put
 * on the button while this player waits for the other.
 */
type ReadyGo = () => string | void;

function readyGo(el: HTMLElement, onGo: ReadyGo): void {
  audio.sfx('turn');
  const wait = onGo();
  if (!wait) return closeScreen();
  el.textContent = wait;
  (el as HTMLButtonElement).disabled = true;
}

export function readyScreen(onGo: ReadyGo): void {
  const r = run();
  if (isCoop(r)) return partyReadyScreen(onGo);
  const rh = activeHero();
  const p = profileOf(rh);
  const def = getMap(r.mapId, r.tier);
  const st = heroStats(G.save!, rh);
  show(
    'ready',
    `<div class="screen dim"><div class="panel ready">
      ${r.heroes.length > 1 ? `<p class="muted">Pass the controls to</p><h4>Player ${r.active + 1}</h4>` : ''}
      <div class="row center">${heroIco(p, 'big')}<h2 style="color:${HERO_COLORS[p.color]}">${esc(p.name)}</h2></div>
      <p>${esc(def.sectionNames[r.checkpoint])} <span class="muted">· section ${r.checkpoint + 1} of ${def.sectionNames.length} · ${tierDef(r.tier).name}</span></p>
      <p>${ico(IC.HeartUI, 'sm')} ${Math.ceil(rh.hp)}${rh.bonusHp ? ` <b class="bonus">+${Math.ceil(rh.bonusHp)}</b>` : ''} / ${st.maxHp} &nbsp; ${ico(IC.LifeUI, 'sm')} ${r.lives} shared ${r.lives === 1 ? 'life' : 'lives'}</p>
      ${rh.bonusHp ? `<p class="bonus small">Comeback: +${Math.ceil(rh.bonusHp)} health for this turn.</p>` : ''}
      ${rescueNote()}
      <div class="row center">${loadoutIcons(rh)}</div>
      <p class="muted small">${CONTROLS[controlsOf(p)].name} · slots on ${SLOT_KEYS[controlsOf(p)].join(', ')}</p>
      <button class="btn big" data-act="go" data-default>Begin</button>
      <p class="muted small">Space or Enter to begin</p>
    </div></div>`,
    { go: (el) => readyGo(el, onGo) },
  );
}

/** Who is waiting for rescue and what it takes, for the screen before a turn. Empty when nobody is. */
function rescueNote(): string {
  const r = run();
  const f = fallenOf(r)[0];
  if (!f) return '';
  const own = f.hero === r.active;
  const name = esc(G.save!.heroes[r.heroes[f.hero].profile].name);
  const last = r.lives <= 0 ? ' It is the last life the party has.' : '';
  return `<p class="good small">${own ? 'Your life waits where you fell' : `${name} lies where they fell`}: reach the spot to win the life back. Fall first and both lives are lost.${last}</p>`;
}

/** `lostRescue`: someone was waiting to be rescued when this hero fell, so two lives went at once. */
export function deathScreen(fallen: number, lostRescue: boolean, onNext: () => void): void {
  const r = run();
  const go = () => { closeScreen(); onNext(); };
  if (r.mapId === 'map1') return show('death', woodsFall(r, { fallen, lostRescue }), { go }, 'woods-menu');
  const rh = r.heroes[fallen];
  const p = G.save!.heroes[rh.profile];
  const fate = lostRescue
    ? 'Nobody reached the hero who fell before: both lives are lost.'
    : `This life is not lost yet. It waits where ${esc(p.name)} fell: the next hero to reach the spot wins it back.`;
  show(
    'death',
    `<div class="screen dim red"><div class="panel ready"><h2 style="color:${HERO_COLORS[p.color]}">${esc(p.name)} has fallen</h2>
      <p>${ico(IC.LifeUI, 'sm')} ${r.lives} shared ${r.lives === 1 ? 'life' : 'lives'} left${riskNote(livesAtRisk(r))}</p>
      <p class="${lostRescue ? 'bad' : 'good'}">${fate}</p>
      <p class="bonus small">${esc(p.name)} returns next turn at full health with +${Math.ceil(rh.bonusHp ?? 0)} comeback health.</p>
      <p class="muted">The party regroups at the last campfire. Monsters ahead have returned; opened doors, solved puzzles and looted chests stay as they are.</p>
      <button class="btn big" data-act="go" data-default>Continue</button></div></div>`,
    { go },
  );
}

/** Co-op: everyone went down. `lost` is how many lives were waiting at the fallen and went with the attempt. */
export function lostScreen(lost: number, onNext: (() => void) | null): void {
  const r = run();
  const go = () => { closeScreen(); onNext?.(); };
  if (r.mapId === 'map1') return show('death', woodsFall(r, { lost, waiting: !onNext }), { go }, 'woods-menu');
  show(
    'death',
    `<div class="screen dim red"><div class="panel ready"><h2>Everyone is down</h2>
      <p>${ico(IC.LifeUI, 'sm')} ${r.lives} shared ${r.lives === 1 ? 'life' : 'lives'} left</p>
      <p class="bad">Nobody was left standing to reach the fallen: ${lost} ${lost === 1 ? 'life is' : 'lives are'} lost.${r.lives <= 0 ? ' This is the last attempt.' : ''}</p>
      <p class="bonus small">Everyone returns at full health, with comeback health until the next campfire.</p>
      <p class="muted">The party regroups at the last campfire. Monsters ahead have returned; opened doors, solved puzzles and looted chests stay as they are.</p>
      ${onNext ? '<button class="btn big" data-act="go" data-default>Continue</button>' : '<p class="muted small">Waiting for the host to continue.</p>'}</div></div>`,
    { go },
  );
}

let shopBuyer = 0;
/** The window open over the camp: the party's packs, to trade from, or the merchant's stock. */
let campWin: 'trade' | 'shop' | null = null;
/** The window the camp last drew: one that is only redrawn, as an item moves in it, does not settle into place again. */
let campWinUp: 'trade' | 'shop' | null = null;

/** The campfire the camp on screen, or the last one that was, is at. */
let campIndex = -1;

/** Shuts the window over the camp, and lets go of an item picked up in it. */
function shutCampWin(redraw = true): void {
  campWin = null;
  sel = null;
  if (redraw) redrawOpen?.();
}

/**
 * What resting at a campfire gave the party: each hero's health back, and the renown each earned there (`gain`), out
 * of what each has earned this run with it (`earned`).
 */
export interface CampRest {
  healed: number[];
  gain: number;
  earned: number[];
}

/** When the first hero's health starts to float up, and how much later each next one's does, in milliseconds. */
const HEAL_DELAY = 500;
const HEAL_STAGGER = 350;
/** The renown counter climbs from its old number to its new one over this stretch of the rest, in milliseconds. */
const COUNT_FROM = 900;
const COUNT_MS = 1100;
/** How long the rest's numbers are on the camp: a redraw after this shows the camp as it is. */
const REST_MS = 4200;
/** How long "Progress saved." stays by the title after the party arrives, fading in and out. */
const SAVED_MS = 3000;

/** The rest being shown, and when it began: a camp that redraws itself while it plays picks it up where it was. */
let resting: { rest: CampRest; at: number } | null = null;

/** Hero `h`'s renown counter `t` ms into a rest. */
const renownAt = (rest: CampRest, h: number, t: number): number =>
  (rest.earned[h] ?? 0) - rest.gain + Math.round(rest.gain * Math.min(1, Math.max(0, (t - COUNT_FROM) / COUNT_MS)));

/** True when the player has asked for less motion: counters jump to their new number instead of counting. */
const stillMotion = (): boolean => typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;

/** Counts the renown up on whatever camp screen is up, until the count is done or another rest begins. */
function countRenown(now: { rest: CampRest; at: number }): void {
  const still = stillMotion();
  const tick = (): void => {
    if (resting !== now || current !== 'camp' || modal.hidden) return;
    const t = still ? Infinity : performance.now() - now.at;
    const els = [...modal.querySelectorAll<HTMLElement>('[data-renown]')];
    for (const el of els) el.textContent = String(renownAt(now.rest, Number(el.dataset.renown), t));
    if (t < COUNT_FROM + COUNT_MS) requestAnimationFrame(tick);
    else for (const el of els) el.classList.add('bump');
  };
  requestAnimationFrame(tick);
}

function campFace(p: SaveFile['heroes'][number], woods: boolean): string {
  const image = `url(${portraitUrl(heroLook(p))})`;
  return woods ? `<i class="hud-portrait" style="--face:${image}"></i>` : `<i class="np-face" style="background-image:${image}"></i>`;
}

function campName(p: SaveFile['heroes'][number]): string {
  return `<b class="${p.name.length > 8 ? 'long-name' : ''}" style="color:${HERO_COLORS[p.color]}">${esc(p.name)}</b>`;
}

/** The merchant and party both let the player rearrange the gear on display. */
function campWindow(index: number, woods: boolean, campAgain: boolean): { html: string; offers?: Map<string, string> } {
  if (!campWin) return { html: '' };
  const r = run();
  const s = G.save!;
  // who a column or a panel in a window belongs to: their face, name, health and gold
  const who = (h: number): string => {
    const rh = r.heroes[h];
    const p = s.heroes[rh.profile];
    const st = heroStats(s, rh);
    const buying = woods && campWin === 'shop' ? '<span class="muted small">Buying for</span>' : '';
    return `<div class="win-who">${campFace(p, woods)}<div class="grow">${buying}${campName(p)}
      <span class="small nobr">${ico(IC.HeartUI, 'sm')}${Math.ceil(Math.min(rh.hp, st.maxHp))}/${st.maxHp} &nbsp;${ico(IC.GoldUI, 'sm')}${rh.gold}</span></div></div>`;
  };
  const pack = (h: number): string => `<div class="${woods ? 'camp-pack' : 'panel inset tradecol'}">${who(h)}${invGrid(h, false, woods)}</div>`;
  let win = '';
  let banner = '';
  const offers = new Map<string, string>();
  if (campWin === 'trade') {
    // everyone's gear side by side: an item goes from any space to any other
    win = `<div class="tradecols">${r.heroes.map((_, h) => pack(h)).join('')}</div>`;
    if (woods) {
      banner = `<p>${sel ? 'Pick a highlighted slot or click the item again to cancel.' :
        'Drag or click to move an item. Pick a filled slot to swap.'}</p>`;
    } else win += '<p class="muted small">Drag an item to any space on any hero, or click it and then the space. Dropping it on another item swaps them.</p>';
  } else {
    const buyer = r.heroes[shopBuyer];
    const stock = shopStock(r, s, index);
    // who is buying: one of the party's heroes, each with the gold they carry
    const buyers = r.heroes
      .map((rh, h) => {
        const p = s.heroes[rh.profile];
        return `<button class="pick buyer ${h === shopBuyer ? 'on' : ''}" aria-pressed="${h === shopBuyer}" data-act="buyer" data-h="${h}" title="Shop as ${esc(p.name)}">${campName(p)}<span class="cost">${ico(IC.GoldUI, 'sm')}${rh.gold}</span></button>`;
      })
      .join('');
    const wares = stock
      .map((e) => {
        const d = e.item ? ITEMS[e.item.id] : null;
        const name = d ? `<span class="r${d.rarity}">${esc(d.name)}</span>` : e.kind === 'heal' ? 'Bandages' : e.kind === 'charmHp' ? 'Vigor charm' : 'Might charm';
        const note = d ? `${RARITY_NAMES[d.rarity]} · ${d.slot === 'passive' ? 'passive' : 'active'}` : e.kind === 'heal' ? 'Heal 10 HP' : e.kind === 'charmHp' ? '+4 max HP this run' : '+10% damage this run';
        const icon = d ? d.icon : e.kind === 'heal' ? IC.Heal : e.kind === 'charmHp' ? IC.CharmHp : IC.CharmDmg;
        const price = shopPrice(s, buyer, e);
        if (woods) {
          const service = e.kind === 'heal' ? 'Restores up to 10 HP immediately.' :
            e.kind === 'charmHp' ? 'Raises maximum health by 4 for the rest of this run.' : 'Increases damage by 10% for the rest of this run.';
          const detail = e.item ? describe(e.item.id, String(outfit(profileOf(buyer), { ...e.item }).charges ?? ''), true) :
            `<div class="item-title">${ico(icon)}<div><b>${name}</b><div class="muted">${e.kind === 'heal' ? 'Healing' : 'Charm'} · No slot needed</div></div></div><p>${service}</p>`;
          const short = price - buyer.gold;
          offers.set(e.key, detail + (short > 0 ? `<b class="bad">${short} gold short</b>` : ''));
        }
        return `<button class="pick ware" data-act="shop" data-key="${e.key}" ${d ? `data-item="${d.id}"` : ''} ${price > buyer.gold ? 'disabled' : ''}>${ico(icon)}<span class="grow">${name}<br><span class="muted small">${note}</span></span><span class="cost">${ico(IC.GoldUI, 'sm')}${price}</span></button>`;
      })
      .join('');
    const greeting = `<div class="shopkeep"><i style="background-image:url(${merchantUrl()})"></i><span class="muted small">${stock.length > 3 ? 'Have a look. Gold only, and no haggling. Well, a little.' : 'That is all I have left, friend.'}</span></div>`;
    if (woods) banner = greeting;
    const side = woods ? `${who(shopBuyer)}${r.heroes.length > 1 ? `<div class="buyers">${buyers}</div>` : ''}${invGrid(shopBuyer, false, true)}` :
      `<div class="buyers"><span class="muted small">Buying for</span>${buyers}</div>${pack(shopBuyer)}`;
    win = `<div class="shopcols"><div class="shop">${woods ? '' : greeting}${wares}</div>
      <div class="col shopside">${side}</div></div>`;
  }

  const title = campWin === 'shop' ? 'Merchant' : "The party's packs";
  const close = '<button class="btn ghost tiny" data-act="shut" data-default>Close</button>';
  const pop = campAgain && campWinUp === campWin ? '' : 'pop';
  if (!woods) {
    return { html: `<div class="screen dim over campwin" data-act="shut"><div class="panel ${pop} campwinbox ${campWin}">
      <div class="row nowrap"><h3 class="grow">${title}</h3>${close}</div>${win}<div id="desc" class="desc"></div></div></div>` };
  }

  const from = drag?.from ?? sel;
  const held = from ? getAt(from) : null;
  const first = r.heroes[0];
  const item = held ?? first.slots.find(Boolean) ?? first.passive ?? first.pack.find(Boolean);
  const detail = held || !offers.size ? describe(item?.id ?? 'fists', String(item?.charges ?? ''), true) : offers.values().next().value;
  const inspector = `<div id="desc" class="item-detail">${detail}</div>`;
  const solo = campWin === 'trade' && r.heroes.length === 1;
  const html = `<div class="screen dim over campwin woods-menu" data-act="shut">
    <div class="panel ${pop} campwinbox ${campWin} ${solo ? 'woods-pack' : ''}" data-party="${r.heroes.length}" role="dialog" aria-modal="true" aria-label="${title}">
      <header><h3>${title}</h3>${banner}${close}</header>
      ${solo ? `<div class="pack-body">${win}${inspector}</div>` : win + inspector}
    </div></div>`;
  return { html, offers };
}

/**
 * `onLeave` is null on a guest's screen: the host breaks camp for the party. `rest` is given when the party has just
 * arrived: what the rest gave them floats up over the camp once. A guest who joins the camp later is sent none.
 */
export function campScreen(index: number, onLeave: (() => void) | null, rest?: CampRest): void {
  const r = run();
  const s = G.save!;
  const def = getMap(r.mapId, r.tier);
  const woods = r.mapId === 'map1';
  const merchant = def.objects.some((o) => o.type === 'campfire' && o.index === index && o.merchant);
  if (shopBuyer >= r.heroes.length) shopBuyer = 0;
  const last = index === def.checkpoints.length - 1;
  const redraw = () => campScreen(index, onLeave);
  // A camp newly put up has no window open: a guest's last camp was shut for them by the host, with a window still up.
  const campAgain = current === 'camp' && !modal.hidden && campIndex === index;
  if (!campAgain && campWin) shutCampWin(false);
  campIndex = index;
  if (rest) resting = { rest, at: performance.now() };
  const lag = resting ? performance.now() - resting.at : Infinity;
  const fx = resting && lag < REST_MS ? resting : null;
  // each hero's renown this run, counting up while the rest plays, with what this fire gave them rising beside it
  const renown = (h: number): string => {
    const n = fx ? renownAt(fx.rest, h, stillMotion() ? Infinity : lag) : r.heroes[h].earned;
    const gain = fx && lag < COUNT_FROM + COUNT_MS ? `<b class="gain" style="animation-delay:${-lag}ms">+${fx.rest.gain}</b>` : '';
    return `<span class="campstat" title="Renown ${esc(s.heroes[r.heroes[h].profile].name)} has earned this run">${ico(IC.Renown, 'sm')}<b data-renown="${h}">${n}</b>${gain}</span>`;
  };
  const setup: CampSetup = { biome: campBiome(index), heroes: r.heroes.map(rh => heroLook(s.heroes[rh.profile])), trophies: trophies(s).map(t => t.kind), merchant, props: true, cat: catAt(index, def.checkpoints.length - 1) };
  const plan = planCamp(setup);
  const life = r.campLife?.index === index ? r.campLife : undefined;
  const offer = life?.offer;
  const activity = offer ? `<div class="campactivity">${life.result ? `<span class="good">${esc(life.result)}</span>` :
    `<button class="btn ghost tiny" data-act="activity">${ACTIVITIES[offer][0]}</button><span>${ACTIVITIES[offer][1]}</span>`}</div>` : '';
  setup.gear = r.heroes.map(rh => [...rh.slots, rh.passive, ...rh.pack].flatMap(item => item ? [item.id] : []));
  setup.injured = r.heroes.map(rh => rh.hp < heroStats(s, rh).maxHp);
  setup.wet = life?.wet;
  const fed = mealShared(r, index);
  if (campWin === 'shop' && !merchant) campWin = null;

  // each hero's plate, hung beside them in the scene: who they are and what they carry into the next fight
  const gear = (st: ItemStack | null, label: string): string =>
    st ? `<span class="np-item" data-item="${st.id}" data-charges="${st.charges ?? ''}">${itemIco(st.id, 'sm')}</span>` : `<span class="np-item none" title="${label}"></span>`;
  const plates = r.heroes
    .map((rh, h) => {
      const p = s.heroes[rh.profile];
      const st = heroStats(s, rh);
      const hp = Math.ceil(Math.min(rh.hp, st.maxHp));
      const seat = plan.seats[h];
      return `<button class="nameplate ${seat.plate.grow}${rh.hp / st.maxHp < 0.3 ? ' critical' : ''}" style="${at(seat.plate.x, seat.plate.y)}" data-act="win" data-win="trade" title="Open the party's packs">
        ${campFace(p, woods)}
        <span class="np-who">${campName(p)}${h === r.active && !isCoop(r) ? '<span class="good small">up next</span>' : ''}</span>
        <span class="np-hp" title="Health"><span class="np-bar"><i style="width:${Math.round((hp / st.maxHp) * 100)}%"></i></span>${hp}/${st.maxHp}</span>
        <span class="np-stats"><span class="campstat" title="Gold">${ico(IC.GoldUI, 'sm')}${rh.gold}</span>${renown(h)}</span>
        <span class="np-gear">${rh.slots.map((x) => gear(x, 'Empty hand')).join('')}<i class="np-gap"></i>${gear(rh.passive, 'No passive item')}</span>
      </button>`;
    })
    .join('');
  // Keep nameplates for trading. The seated figures open their own wardrobe.
  const seats = plan.seats.map((seat, n) => {
    const idx = r.heroes[n].profile;
    if (!app.canDress(idx)) return '';
    return `<button class="camphot" data-act="appearance" data-i="${idx}" aria-label="Appearance for ${esc(s.heroes[idx].name)}"
      style="${at(seat.x - 11, seat.top)};width:${22 * CAMP_SCALE}px;height:${(seat.y - seat.top) * CAMP_SCALE}px"><span>Appearance</span></button>`;
  }).join('');
  // what the rest and the meal gave each hero rises over their head
  const served = fed && (stillMotion() || (campAgain && !litScene?.scene.fed));
  const marks = plan.seats
    .map((seat: Seat, n) => {
      const healed = fx?.rest.healed[n] ? `<b class="healmark" style="animation-delay:${HEAL_DELAY + n * HEAL_STAGGER - lag}ms">+${fx.rest.healed[n]}${ico(IC.HeartUI, 'sm')}</b>` : '';
      return healed || served ? `<span class="seatmark" style="${at(seat.x, seat.top)};--n:${n}">${served ? ico(IC.HeartUI, 'sm fedmark') : ''}${healed}</span>` : '';
    })
    .join('');
  // the things in the scene that can be pressed: each is also a button on the bar
  const mealTitle = `Once at each campfire: every hero gets ${MEAL_HP} health back`;
  const hot = (spot: CampSpot, act: string, label: string, attrs = ''): string => {
    const box = plan.spots[spot];
    return box ? `<button class="camphot" data-act="${act}" data-hot="${spot}" ${attrs} style="${at(box.x, box.y)};width:${box.w * CAMP_SCALE}px;height:${box.h * CAMP_SCALE}px"><span>${label}</span></button>` : '';
  };
  const spots = `${hot('cat', 'pet', 'Stroke the cat')}${hot('packs', 'win', 'Trade', 'data-win="trade"')}${hot('merchant', 'win', 'Shop', 'data-win="shop"')}${hot('pot', 'meal', fed ? 'Meal shared' : `Share a meal ${ico(IC.HeartUI, 'sm')}+${MEAL_HP}`, fed ? 'disabled' : `title="${mealTitle}"`)}`;

  const { html: win, offers } = campWindow(index, woods, campAgain);
  // Keep keyboard navigation at the same pack slot or buyer after a redraw.
  const focused = woods && win ? modal.querySelector<HTMLElement>('.campwin :is(.cell, .buyer):focus-visible') : null;
  const next = last ? esc(BOSS_LINES[def.boss.type].ahead) : `Next: ${esc(def.sectionNames[index])}.`;
  // what the camp has to say about how they got here, over what lies ahead
  const remark = r.remark?.index === index ? `<span class="remark">${esc(r.remark.text)}</span><br>` : '';
  const hint = `${remark}<span class="muted">${next}</span>`;
  const inert = woods && win ? 'inert' : '';
  show(
    'camp',
    `<div class="screen camp${woods ? ' woods-camp' : ''}">
      <div class="campview" ${inert}>${SCENE_SLOT}${spots}${marks}${plates}${seats}</div>
      <div class="hubhead" ${inert}><h2>Campfire ${index} of ${def.checkpoints.length - 1}</h2>${fx && lag < SAVED_MS && !isTemporarySession() ? `<span class="muted saved" style="animation-delay:${-lag}ms">Progress saved.</span>` : ''}<span class="grow"></span>
        <span class="campstat">${ico(IC.LifeUI, 'sm')} ${r.lives} ${r.lives === 1 ? 'life' : 'lives'}${riskNote(livesAtRisk(r))}</span>
        ${musicToggle()}</div>
      ${activity}
      <div class="campbar" ${inert}><div class="desc" ${win || woods ? '' : 'id="desc"'}>${hint}</div>
        <div class="campacts"><button class="btn ghost" data-act="appearance">Appearance</button><button class="btn ghost" data-act="win" data-win="trade" data-hot="packs">Trade</button>
        ${merchant ? '<button class="btn ghost" data-act="win" data-win="shop" data-hot="merchant">Shop</button>' : ''}
        <button class="btn ghost" data-act="meal" data-hot="pot" ${fed ? 'disabled' : ''} title="${mealTitle}">${fed ? 'Meal shared' : `Share a meal ${ico(IC.HeartUI, 'sm')}+${MEAL_HP}`}</button>
        <button class="btn big" data-act="leave" ${onLeave ? (win ? '' : 'data-default') : 'disabled title="The host breaks camp for the party"'}>${onLeave ? 'Break camp' : 'The host breaks camp'}</button></div></div>
      ${win || (woods ? '<div id="desc" class="item-detail camp-peek"></div>' : '')}
    </div>`,
    {
      cell: (el) => clickCell(el, redraw),
      music: musicButton,
      appearance: el => editAppearance(el.dataset.i === undefined ? activeHero().profile : Number(el.dataset.i), redraw),
      win: (el) => {
        campWin = el.dataset.win as typeof campWin;
        redraw();
      },
      shut: (el, ev) => {
        // the dark round the window shuts it; a press inside the window is not a press on the dark
        if (el.classList.contains('campwin') && ev.target !== el) return;
        shutCampWin();
      },
      buyer: (el) => {
        shopBuyer = Number(el.dataset.h);
        sel = null;
        redraw();
      },
      // only on this screen: the cat is nobody's, and a stroke changes nothing
      pet: () => {
        if (litScene?.screen !== 'camp') return;
        litScene.scene.pet();
        audio.sfx('purr');
      },
      activity: () => {
        if (!offer || life?.result) return;
        if (!act({ a: 'activity', index, offer })) return toast('Check your gear before trying that.', 'info');
        audio.sfx('pop');
        redraw();
      },
      meal: () => {
        if (fed || !act({ a: 'meal', index })) return;
        audio.sfx('heart');
        toast('Everyone shares a warm meal.', 'good');
        redraw();
      },
      shop: (el) => {
        const buyer = r.heroes[shopBuyer];
        const e = shopStock(r, s, index).find((x) => x.key === el.dataset.key);
        if (!e || shopPrice(s, buyer, e) > buyer.gold) return;
        // The buyer can change while a warning is still on screen.
        const name = profileOf(buyer).name;
        const full = woods ? `${name}’s pack is full.` : 'Their pack is full.';
        // Say why before asking: a guest only hears back through the run changing.
        if (e.kind === 'item' && !buyer.slots.some((x) => !x) && !buyer.pack.some((x) => !x) && !(ITEMS[e.item!.id].slot === 'passive' && !buyer.passive)) return toast(full, 'bad');
        if (e.kind === 'heal' && buyer.hp >= heroStats(s, buyer).maxHp) return toast(woods ? `${name} is at full health.` : 'Already at full health.', 'info');
        if (!act({ a: 'shop', index, buyer: shopBuyer, key: e.key })) return toast(full, 'bad');
        audio.sfx('buy');
        redraw();
      },
      leave: () => {
        if (!onLeave) return;
        sel = null;
        campWin = null;
        closeScreen();
        onLeave();
      },
    },
  );
  redrawOpen = redraw;
  campWinUp = campWin;
  tendScene(campAgain, setup, fed);
  if (woods) inspectGear(modal.querySelector(win ? '.campwinbox' : '.campview')!, offers);
  if (focused) {
    const { h, w, i } = focused.dataset;
    const selector = w ? `.cell[data-h="${h}"][data-w="${w}"][data-i="${i}"]` : `.buyer[data-h="${h}"]`;
    modal.querySelector<HTMLElement>(selector)?.focus();
  }
  if (rest && resting) countRenown(resting);
}

/** Counts the story pieces shown, so a timer left over from one does nothing to the next. */
let storyShown = 0;
/** How often a story piece looks at its phrase's clock, in milliseconds. */
const STORY_TICK = 100;

/**
 * A story piece at a campfire, before the camp opens: the party round the fire, and a few lines that come up one by
 * one as the music box plays its phrase. Nothing can be pressed until the last note has rung out, so a piece is not
 * skipped by a key that was already on its way down. The lines and the button go by the phrase's own clock: a page
 * that is hidden half way through picks up where the sound does. `onDone` is null on a guest's screen: the host goes
 * on for the party. `over` is called once, when this screen's phrase has rung out. `hold` is asked from then on, for
 * as long as the screen is up, and whenever the button is pressed: while it gives a reason to wait, the reason stands
 * where the button would. Across two browsers each has its own phrase, and one who joins late starts theirs late.
 */
export function storyScreen(piece: StoryPiece, onDone: (() => void) | null, opts: { over?: () => void; hold?: () => string | null } = {}): void {
  const r = run();
  const s = G.save!;
  const vision = audio.vision(piece.phrase);
  // the lines are spread over the phrase, each coming up on a note
  const at = (i: number): number => vision.notes[Math.floor((i * vision.notes.length) / piece.lines.length)] ?? 0;
  show(
    'story',
    `<div class="screen story${r.mapId === 'map1' ? ' woods-camp' : ''}">
      <div class="campview">${SCENE_SLOT}</div>
      <div class="storylines">${piece.lines.map((line) => `<p>${esc(line)}</p>`).join('')}</div>
      <div class="storyfoot"></div>
    </div>`,
    {
      go: () => {
        if (opts.hold?.()) return; // the reason to wait may be newer than the button
        closeScreen();
        onDone?.();
      },
    },
  );
  tendScene(false, { biome: campBiome(r.checkpoint), heroes: r.heroes.map(rh => heroLook(s.heroes[rh.profile])), trophies: trophies(s).map(t => t.kind), merchant: false, props: false, cat: catAt(r.checkpoint, getMap(r.mapId, r.tier).checkpoints.length - 1) }, false);
  const shown = ++storyShown;
  const lines = [...modal.querySelectorAll('.storylines p')];
  const foot = modal.querySelector('.storyfoot') as HTMLElement;
  let told = false;
  let footer = '';
  const timer = setInterval(() => {
    if (current !== 'story' || shown !== storyShown || !foot.isConnected) return clearInterval(timer);
    const t = vision.now();
    lines.forEach((p, i) => p.classList.toggle('up', t >= at(i)));
    if (t < vision.end) return;
    if (!told) {
      told = true;
      opts.over?.();
    }
    const why = opts.hold?.() ?? '';
    const want = why ? `<p class="muted small">${esc(why)}</p>` : onDone ? '<button class="btn" data-act="go" data-default>Make camp</button>' : '<p class="muted small">Waiting for the host to make camp.</p>';
    if (want !== footer) foot.innerHTML = footer = want;
    // with nothing that could ask for a wait, the footer is settled; otherwise it is looked at for as long as the screen is up
    if (!opts.hold) clearInterval(timer);
  }, STORY_TICK);
}

export function summaryScreen(sum: RunSummary, def: MapDef, onDone: () => void): void {
  const mapName = def.name;
  // a hidden place is on no road: clearing it opens nothing further along
  const next = def.number ? MAPS.find((m) => m.number === def.number + 1) : undefined;
  const onward = !next ? '' : next.build ? ` The way to ${next.name} is open.` : ' The next map is unlocked (it will be playable once it is built).';
  if (def.id === 'map1') return show('summary', woodsSummary(sum, def, onward), { done: onDone }, 'woods-menu');
  const rows = sum.rows
    .map((row) => `<div class="uprow">${heroIco(G.save?.heroes[row.profile] ?? row.color)}<div class="grow"><b style="color:${HERO_COLORS[row.color]}">${esc(row.name)}</b><br><span class="muted small">${row.gold} gold carried + ${row.bonus} bonus</span>${row.feats.length ? `<br><span class="prow small">${ico(IC.Prowess, 'sm')}+${row.feats.length} Prowess, now ${row.prowess}: ${row.feats.map(esc).join(' · ')}</span>` : ''}</div><b>${ico(IC.Renown, 'sm')}+${row.total}</b></div>`)
    .join('');
  const unlocks =
    (sum.unlockedItems.length ? `<p class="good">New items join the pool: ${sum.unlockedItems.map((id) => `${itemIco(id, 'sm')}<span class="r${ITEMS[id].rarity}">${esc(ITEMS[id].name)}</span>`).join(', ')}</p>` : '') +
    sum.opened.map((line) => `<p class="good">${esc(line)}</p>`).join('');
  const tier = tierDef(sum.tier);
  show(
    'summary',
    `<div class="screen dim ${sum.won ? 'gold' : 'dusk'}"><div class="panel mid">
      <h2>${sum.won ? `${esc(mapName)} is cleared on ${tier.name}!` : 'The party heads home'}</h2>
      <p class="muted">${sum.won ? esc(BOSS_LINES[def.boss.type].beaten + onward) : 'Not this time, but not empty-handed. The fire at camp is still burning: what you earned comes home with you, to spend there and go further next time.'}</p>
      <p class="small">${tier.name} tier · Reached campfire ${sum.checkpoint} · ${sum.kills} monsters defeated · ${sum.secrets} secrets found</p>
      ${rows}${unlocks}
      <button class="btn big" data-act="done" data-default>Back to camp</button></div></div>`,
    { done: onDone },
  );
}

// ---------------------------------------------------------------- co-op across browsers

/** The guest's side: typing the code, then waiting to be let into the host's camp. */
export function joinScreen(v: { state: 'ask' | 'trying' | 'in'; code: string; note: string; join: (code: string) => void; cancel: () => void }): void {
  const body =
    v.state === 'in'
      ? '<p class="good">Connected. Going to the host\'s camp...</p>'
      : v.state === 'trying'
        ? `<p class="muted">Looking for game ${esc(v.code)}...</p>`
        : `<p class="muted">Type the code the host gives you.</p>
           <input id="roomcode" maxlength="${CODE_LENGTH}" value="${esc(v.code)}" placeholder="CODE" autocomplete="off" spellcheck="false" style="text-transform:uppercase;letter-spacing:.3em;text-align:center">`;
  show(
    'join',
    `<div class="screen dim"><div class="panel ready"><h2>Join a co-op game</h2>${body}
      ${v.note ? `<p class="bad small">${esc(v.note)}</p>` : ''}
      <div class="row center">${v.state === 'ask' ? '<button class="btn big" data-act="join" data-default>Join</button>' : ''}<button class="btn ghost" data-act="cancel">${v.state === 'in' ? 'Leave' : 'Cancel'}</button></div>
      <p class="muted small">You play one of the host's heroes. The run and everything it earns are kept in the host's browser.</p>
    </div></div>`,
    {
      join: () => {
        const code = tidyCode((modal.querySelector('#roomcode') as HTMLInputElement).value);
        if (code.length === CODE_LENGTH) v.join(code);
        else toast(`A code is ${CODE_LENGTH} letters and numbers.`, 'bad');
      },
      cancel: v.cancel,
    },
  );
  const box = modal.querySelector('#roomcode') as HTMLInputElement | null;
  if (!box) return;
  box.focus();
  box.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') (modal.querySelector('[data-act="join"]') as HTMLElement).click();
  });
}

/** One line over everything, for news about the other players. */
export function notice(msg: string, onOk: () => void): void {
  show('notice', `<div class="screen dim"><div class="panel narrow"><p>${esc(msg)}</p><button class="btn" data-act="ok" data-default>OK</button></div></div>`, { ok: onOk });
}
