// A debug panel for testing, opened by adding `?debug` to the address. The backquote key (`) shows and hides it.
// At the camp it edits the save: renown, Prowess, upgrades, items, maps and tiers. In the world it bends the run:
// god mode, healing, gold, items, teleporting, clearing monsters and ending the run either way.
import { G, run } from './core';
import * as app from './app';
import { getMap, MAPS } from './data/maps';
import { ITEM_LIST, ITEMS, RARITY_NAMES, newStack } from './data/items';
import { MONSTERS } from './data/monsters';
import { TIERS, TIER_COUNT } from './data/tiers';
import { UPGRADES } from './data/upgrades';
import { GameScene, scene } from './game/scene';
import type { Hero } from './game/ents';
import { damageMon } from './game/monsters';
import { giveItem, heroStats, knowledgeOf, prowess, runTier } from './run';
import { TILE, type HeroProfile, type SaveFile } from './types';
import * as ui from './ui/ui';

const cheats = { god: false, oneHit: false, fast: false, sight: false, noCd: false, endless: false };
type Cheat = keyof typeof cheats;
const CHEAT_LABELS: Record<Cheat, string> = {
  god: 'God mode (no damage)',
  oneHit: 'One-hit kills (×100 damage)',
  fast: 'Fast feet (×2 speed)',
  sight: 'Far sight (+8 light)',
  noCd: 'No cooldowns',
  endless: 'Endless charges and arrows',
};

const SIDE_KEY = 'campfire-crawl.debug.side';
let panel: HTMLDivElement;
let body: HTMLDivElement;
let info: HTMLDivElement;
let shownKey = '';
/** -1: every hero in the save. */
let heroSel = -1;
let itemSel = ITEM_LIST[0].id;
let tpSel = '0';
/** The next click on the world teleports this screen's hero there. */
let clickTeleport = false;

const builtMaps = () => MAPS.filter((m) => m.build);

export function initDebug(): void {
  patchScene();
  buildPanel();
  // caught on the way down, so it works with the panel focused too; a typed name may still hold a backquote
  window.addEventListener(
    'keydown',
    (e) => {
      if ((e.code !== 'Backquote' && e.key !== '`') || e.repeat) return;
      const t = e.target as HTMLElement | null;
      if (t && t.tagName === 'INPUT' && (t as HTMLInputElement).type !== 'checkbox') return;
      if (t?.tagName === 'TEXTAREA') return;
      e.preventDefault();
      toggle();
    },
    true,
  );
  // a click on the world while waiting to teleport goes to the teleport, not to the hero's weapon
  document.getElementById('stage')!.addEventListener(
    'mousedown',
    (e) => {
      if (!clickTeleport || !scene?.loaded) return;
      e.stopPropagation();
      e.preventDefault();
      clickTeleport = false;
      const p = scene.mouseWorld();
      teleport(p.x, p.y);
      render(true);
    },
    true,
  );
  setInterval(() => {
    if (!panel.hidden) render(false);
  }, 400);
  console.info('[debug] Debug menu ready: press ` (backquote) to show or hide it.');
}

function toggle(): void {
  panel.hidden = !panel.hidden;
  if (!panel.hidden) render(true);
}

// ---------------------------------------------------------------- cheats that reach into the scene

/** Wraps the scene's own methods once, so each cheat can be turned on and off without touching game code. */
function patchScene(): void {
  const proto = GameScene.prototype as unknown as Record<string, (...a: unknown[]) => unknown>;
  const wrap = (name: string, fn: (orig: (...a: unknown[]) => unknown, self: GameScene, args: unknown[]) => unknown) => {
    const orig = proto[name];
    proto[name] = function (this: GameScene, ...args: unknown[]) {
      return fn(orig, this, args);
    };
  };
  wrap('hurtHero', (orig, self, args) => (cheats.god ? false : orig.apply(self, args)));
  wrap('poisonHero', (orig, self, args) => (cheats.god ? undefined : orig.apply(self, args)));
  wrap('poisonBite', (orig, self, args) => (cheats.god ? undefined : orig.apply(self, args)));
  wrap('killHero', (orig, self, args) => {
    if (!cheats.god) return orig.apply(self, args);
    const h = args[0] as Hero;
    self.rh(h).hp = Math.max(1, h.stats.maxHp);
  });
  wrap('refreshStats', (orig, self, args) => {
    const out = orig.apply(self, args);
    applyStatCheats(self);
    // the original worked out sight with the old light radius: work it out again with the cheat's
    if (self.loaded) self.updateVision(true);
    return out;
  });
  // leaving the world disarms a click-teleport, so the next run's first click is an ordinary click
  wrap('unloadRun', (orig, self, args) => {
    clickTeleport = false;
    return orig.apply(self, args);
  });
  wrap('addHero', (orig, self, args) => {
    const h = orig.apply(self, args) as Hero;
    applyStatCheats(self);
    return h;
  });
  // once a frame, before the HUD draws: the cheats that hold something at its best. main.ts has set the HUD's hook by now.
  const frame = G.hooks.frame;
  G.hooks.frame = () => {
    holdCheats();
    frame();
  };
}

function applyStatCheats(s: GameScene): void {
  if (!s.loaded || !G.save?.run) return;
  for (const h of s.heroes) {
    const base = heroStats(G.save, s.rh(h));
    h.stats.dmgMult = base.dmgMult * (cheats.oneHit ? 100 : 1);
    h.stats.speed = base.speed * (cheats.fast ? 2 : 1);
    h.stats.light = base.light + (cheats.sight ? 8 : 0);
  }
}

function holdCheats(): void {
  if (!scene?.loaded || G.role === 'guest' || !G.save?.run) return;
  if (!cheats.god && !cheats.noCd && !cheats.endless) return;
  for (const h of scene.heroes) {
    const rh = scene.rh(h);
    if (cheats.god && !h.dead) {
      rh.hp = Math.max(rh.hp, h.stats.maxHp);
      h.poisonT = 0;
    }
    if (cheats.noCd) h.cd.fill(0);
    if (cheats.endless) for (const s of [...rh.slots, rh.passive]) if (s && ITEMS[s.id]?.charges) s.charges = Math.max(s.charges ?? 0, ITEMS[s.id].charges!);
  }
}

// ---------------------------------------------------------------- camp actions: the save

function heroesOf(s: SaveFile): HeroProfile[] {
  return heroSel < 0 ? s.heroes : s.heroes[heroSel] ? [s.heroes[heroSel]] : [];
}

function campAct(what: string, fn: (s: SaveFile) => void): void {
  const s = G.save;
  if (!s) return;
  fn(s);
  app.saveNow();
  ui.campChanged();
  ui.toast(`Debug: ${what}`, 'good');
  render(true);
}

const allFeats = (): string[] =>
  builtMaps().flatMap((m) => [`half:${m.id}`, `deathless:${m.id}`, ...TIERS.map((t) => `clear:${m.id}:${t.tier}`)]);

function clearEveryMap(s: SaveFile, tiers: number): void {
  for (const m of builtMaps()) {
    const k = knowledgeOf(s, m.id);
    const per = (k.tierClears ??= [k.clears]);
    while (per.length < TIER_COUNT) per.push(0);
    for (let t = 0; t < tiers; t++) per[t] = Math.max(1, per[t]);
    k.clears = Math.max(k.clears, 1);
    k.bestCheckpoint = Math.max(k.bestCheckpoint, getMap(m.id).checkpoints.length - 1);
  }
  s.mapsUnlocked = Math.max(s.mapsUnlocked, ...builtMaps().map((m) => m.number + 1));
}

function findEverySecret(s: SaveFile): void {
  for (const m of builtMaps()) {
    const k = knowledgeOf(s, m.id);
    for (const t of TIERS) for (const sec of getMap(m.id, t.tier).secrets) if (!k.secrets.includes(sec.id)) k.secrets.push(sec.id);
  }
}

// ---------------------------------------------------------------- run actions: the world

const myHero = (): Hero | null => scene.me ?? scene.heroes[0] ?? null;

function runAct(what: string, fn: () => void): void {
  if (!scene?.loaded || !G.save?.run) return;
  fn();
  scene.refreshStats();
  ui.runChanged();
  ui.toast(`Debug: ${what}`, 'good');
  render(true);
}

/** The radius of a hero's body, as the scene moves it (HERO_R in game/scene.ts). */
const HERO_R = 4;
/** True when a hero's whole body fits at (x, y), by the same check the scene moves them with. */
const fits = (x: number, y: number): boolean => !scene.heroHits(x, y, HERO_R);

/** Moves this screen's hero. Refuses ground they cannot stand on: the game hurts a hero stuck in a wall. */
function teleport(x: number, y: number): boolean {
  const h = myHero();
  if (!h) return false;
  if (!fits(x, y)) {
    ui.toast('Debug: no ground to stand on there', 'bad');
    return false;
  }
  h.x = h.safeX = x;
  h.y = h.safeY = y;
  h.kx = h.ky = 0;
  h.dash = null;
  scene.updateVision(true);
  return true;
}

/** The nearest tile to (tx, ty) that a hero can stand on, searching outward ring by ring. */
function standable(tx: number, ty: number): { x: number; y: number } | null {
  for (let r = 0; r < 12; r++)
    for (let dy = -r; dy <= r; dy++)
      for (let dx = -r; dx <= r; dx++) {
        if (Math.max(Math.abs(dx), Math.abs(dy)) !== r) continue;
        const p = { x: (tx + dx + 0.5) * TILE, y: (ty + dy + 0.5) * TILE };
        if (fits(p.x, p.y)) return p;
      }
  return null;
}

function teleportTo(sel: string): boolean {
  const d = scene.def;
  // the boss's own spot: stepping into his hall seals it and starts the fight
  const at = sel === 'boss' ? { x: d.boss.x, y: d.boss.y + 3 } : d.checkpoints[Number(sel)];
  const p = at && standable(at.x, at.y);
  return !!p && teleport(p.x, p.y);
}

function killMonsters(near: boolean): number {
  const h = myHero();
  let n = 0;
  for (const m of scene.mons) {
    if (m.dead || m.boss) continue;
    if (near && h && Math.hypot(m.x - h.x, m.y - h.y) > 12 * TILE) continue;
    // a shade in the dark turns every blow: strip its dark for a moment, as the Mourner's Bell does
    if (m.def.shade) m.bareT = Math.max(m.bareT, 1);
    // through the game's own damage so kills, drops and dens all count as usual
    damageMon(scene, m, 1e6, 0, 0, 0, h, true);
    if (m.dead) n++;
  }
  return n;
}

// ---------------------------------------------------------------- the panel

const CSS = `
#dbg.left { right: auto; left: 8px; }
#dbg { position: fixed; top: 8px; right: 8px; width: 310px; max-height: calc(100vh - 16px); overflow: auto; z-index: 99999;
  background: rgba(14, 11, 9, 0.96); border: 1px solid #8a6a44; border-radius: 8px; padding: 8px 10px 10px;
  font: 12px/1.35 ui-monospace, SFMono-Regular, Menlo, monospace; color: #f1ead6; user-select: text; -webkit-user-select: text;
  box-shadow: 0 6px 24px rgba(0,0,0,.6); }
#dbg h3 { font: bold 13px ui-monospace, monospace; color: #f2c84b; margin: 0; }
#dbg h4 { font: bold 11px ui-monospace, monospace; color: #bcaa8c; margin: 10px 0 4px; text-transform: uppercase; letter-spacing: .06em; }
#dbg .bar { display: flex; justify-content: space-between; align-items: center; gap: 6px; }
#dbg .grid { display: flex; flex-wrap: wrap; gap: 4px; }
#dbg button { font: 12px ui-monospace, monospace; background: #3a2c21; color: #f1ead6; border: 1px solid #8a6a44; border-radius: 4px;
  padding: 3px 7px; cursor: pointer; }
#dbg button:hover { background: #5a4430; }
#dbg button.on { background: #2f5a2a; border-color: #8fe07a; }
#dbg button.warn { border-color: #ff7a66; }
#dbg select { font: 12px ui-monospace, monospace; background: #2a1f18; color: #f1ead6; border: 1px solid #8a6a44; border-radius: 4px;
  padding: 2px; max-width: 100%; flex: 1; min-width: 0; }
#dbg label { display: flex; justify-content: flex-start; gap: 6px; align-items: center; cursor: pointer; padding: 1px 0; }
#dbg input[type='checkbox'] { margin: 0; accent-color: #8fe07a; }
#dbg .info { color: #bcaa8c; white-space: pre-wrap; background: #1c1511; border-radius: 4px; padding: 5px 6px; margin-top: 6px; }
#dbg .note { color: #bcaa8c; margin: 4px 0 0; }
#dbg .row { display: flex; gap: 4px; align-items: center; margin-top: 4px; }
`;

function buildPanel(): void {
  const style = document.createElement('style');
  style.textContent = CSS;
  document.head.appendChild(style);
  panel = document.createElement('div');
  panel.id = 'dbg';
  panel.innerHTML = `<div class="bar"><h3>Debug</h3><span class="note" style="margin:0">\` hides</span><span>${btn('side', '⇆')} ${btn('close', '×')}</span></div><div class="info"></div><div class="body"></div>`;
  // the two icon buttons say what they do, to a screen reader and on hover
  const name = (k: string, label: string) => {
    const b = panel.querySelector(`[data-k="${k}"]`)!;
    b.setAttribute('aria-label', label);
    b.setAttribute('title', label);
  };
  name('side', 'Move the debug menu to the other side of the screen');
  name('close', 'Close the debug menu');
  try {
    if (localStorage.getItem(SIDE_KEY) === 'left') panel.classList.add('left');
  } catch {
    /* storage blocked: the panel starts on the right */
  }
  info = panel.querySelector('.info')!;
  body = panel.querySelector('.body')!;
  // keys typed into the panel stay out of the game; clicks never reach the world under it
  panel.addEventListener('keydown', (e) => e.stopPropagation());
  panel.addEventListener('mousedown', (e) => e.stopPropagation());
  panel.addEventListener('click', onClick);
  panel.addEventListener('change', onChange);
  document.body.appendChild(panel);
  panel.hidden = false;
  render(true);
}

/** Where the game is: what the panel shows depends on it. */
function context(): 'none' | 'guest' | 'camp' | 'run' {
  if (!G.save) return 'none';
  if (G.role === 'guest') return 'guest';
  return scene?.loaded && G.save.run ? 'run' : 'camp';
}

function infoText(): string {
  const s = G.save;
  if (!s) return 'No save open. Pick a slot on the title screen.';
  const lines = [`slot ${G.slot + 1} · role ${G.role} · maps open ${s.mapsUnlocked} · runs ${s.runsPlayed} · items ${s.pool.length}/${ITEM_LIST.length}`];
  if (scene?.loaded && s.run) {
    const r = run();
    const h = myHero();
    const rh = h ? scene.rh(h) : null;
    const alive = scene.mons.filter((m) => !m.dead).length;
    lines.push(`${r.mapId} tier ${runTier(r)} · fire ${r.checkpoint}/${scene.def.checkpoints.length - 1} · lives ${r.lives}`);
    if (h && rh) lines.push(`hero ${rh.hp}/${h.stats.maxHp} hp · ${rh.gold} gold · tile ${Math.floor(h.x / TILE)},${Math.floor(h.y / TILE)}`);
    lines.push(`monsters ${alive}${scene.boss && !scene.boss.dead ? ` · boss ${scene.boss.hp}/${scene.boss.maxHp}` : ''} · fps ${Math.round(scene.game.loop.actualFps)}`);
  } else {
    for (const p of heroesOf(s)) lines.push(`${p.name}: ${p.renown} renown · ${prowess(p)} prowess · ${Object.values(p.upgrades).reduce((a, b) => a + b, 0)} upgrade levels`);
  }
  return lines.join('\n');
}

const btn = (k: string, label: string, cls = '') => `<button data-k="${k}" class="${cls}">${label}</button>`;
const esc = (t: string) => t.replace(/[&<>"]/g, (c) => `&#${c.charCodeAt(0)};`);

function render(full: boolean): void {
  if (panel.hidden) return;
  info.textContent = infoText();
  const ctx = context();
  const key = `${ctx}:${G.save?.heroes.length}:${G.save?.run?.mapId ?? ''}:${clickTeleport}`;
  if (!full && key === shownKey) return;
  shownKey = key;
  if (ctx === 'none') body.innerHTML = '';
  else if (ctx === 'guest') body.innerHTML = '<p class="note">Playing as a guest: the host holds the save and runs the world, so there is nothing to change from here.</p>';
  else if (ctx === 'camp') body.innerHTML = campHtml(G.save!);
  else body.innerHTML = runHtml();
}

function campHtml(s: SaveFile): string {
  const heroes = s.heroes.map((p, i) => `<option value="${i}" ${heroSel === i ? 'selected' : ''}>${esc(p.name)}</option>`).join('');
  return `
  <h4>Heroes</h4>
  ${s.heroes.length ? `<div class="row"><select data-k="hero"><option value="-1">Every hero</option>${heroes}</select></div>` : '<p class="note">No heroes yet: make one at the camp first.</p>'}
  <div class="grid" style="margin-top:4px">
    ${btn('renown:100', '+100 renown')}${btn('renown:1000', '+1000 renown')}${btn('renown:0', 'Zero renown', 'warn')}
    ${btn('prowess:5', '+5 Prowess')}${btn('feats', 'Earn every feat')}${btn('nofeats', 'Clear feats', 'warn')}
    ${btn('maxup', 'Max all upgrades')}${btn('noup', 'Clear upgrades', 'warn')}${btn('rerolls', 'Reset re-rolls')}
  </div>
  <h4>Items</h4>
  <div class="grid">${btn('items', 'Unlock every item')}${btn('noitems', 'Starter items only', 'warn')}${btn('bestiary', 'Fill bestiary')}</div>
  <h4>Maps</h4>
  <div class="grid">
    ${btn('maps', 'Open every map')}${btn('clear:1', 'Clear all on tier 1')}${btn('clear:2', '…tiers 1–2')}${btn('clear:3', '…all tiers')}
    ${btn('secrets', 'Find every secret')}${btn('nomaps', 'Reset map progress', 'warn')}
  </div>
  <p class="note">Clearing on tier 2 finds the Sunken Bell; on tier 3 the Barrow. Every secret on map 1 finds the Cove.</p>
  <h4>Save</h4>
  <div class="grid">${btn('export', 'Export save file')}${btn('log', 'Log save to console')}</div>`;
}

function runHtml(): string {
  const d = scene.def;
  // a campfire picked on a longer map may not exist on this one
  if (tpSel !== 'boss' && !d.checkpoints[Number(tpSel)]) tpSel = '0';
  const fires = d.checkpoints.map((_, i) => `<option value="${i}" ${tpSel === String(i) ? 'selected' : ''}>${i === 0 ? 'Start' : `Fire ${i}`}${d.sectionNames[i] ? ` · ${esc(d.sectionNames[i])}` : ''}</option>`).join('');
  const items = [3, 2, 1, 0]
    .map((r) => `<optgroup label="${RARITY_NAMES[r]}">${ITEM_LIST.filter((x) => x.rarity === r).map((x) => `<option value="${x.id}" ${itemSel === x.id ? 'selected' : ''}>${esc(x.name)}${x.slot === 'passive' ? ' (passive)' : ''}</option>`).join('')}</optgroup>`)
    .join('');
  const toggles = (Object.keys(cheats) as Cheat[]).map((c) => `<label><input type="checkbox" data-k="cheat:${c}" ${cheats[c] ? 'checked' : ''}> ${CHEAT_LABELS[c]}</label>`).join('');
  return `
  <h4>Cheats</h4>${toggles}
  <h4>Party</h4>
  <div class="grid">${btn('heal', 'Heal party')}${btn('gold', '+100 gold')}${btn('life', '+1 life')}${btn('refill', 'Refill charges')}</div>
  <h4>Give item</h4>
  <div class="row"><select data-k="item">${items}</select>${btn('give', 'Give')}</div>
  <h4>Teleport</h4>
  <div class="row"><select data-k="tp">${fires}<option value="boss" ${tpSel === 'boss' ? 'selected' : ''}>Boss arena</option></select>${btn('tp', 'Go')}</div>
  <div class="grid" style="margin-top:4px">${btn('clicktp', clickTeleport ? 'Click the world…' : 'Teleport on next click', clickTeleport ? 'on' : '')}</div>
  <p class="note">Stepping onto the next fire opens the camp as usual.</p>
  <h4>World</h4>
  <div class="grid">${btn('reveal', 'Reveal map')}${btn('killnear', 'Kill nearby')}${btn('killall', 'Kill all monsters')}</div>
  <h4>End the run</h4>
  <div class="grid">${btn('win', 'Win (boss beaten)')}${btn('lose', 'Lose run', 'warn')}</div>`;
}

function onChange(e: Event): void {
  const el = e.target as HTMLInputElement | HTMLSelectElement;
  const k = el.dataset.k ?? '';
  if (k === 'hero') {
    heroSel = Number(el.value);
    render(false);
  } else if (k === 'item') itemSel = el.value;
  else if (k === 'tp') tpSel = el.value;
  else if (k.startsWith('cheat:')) {
    const c = k.slice(6) as Cheat;
    cheats[c] = (el as HTMLInputElement).checked;
    if (scene?.loaded) scene.refreshStats();
  }
}

function onClick(e: MouseEvent): void {
  const k = (e.target as HTMLElement).closest('button')?.dataset.k;
  if (!k) return;
  const [cmd, arg] = k.split(':');
  const n = Number(arg);
  switch (cmd) {
    case 'close':
      return toggle();
    case 'side': {
      const left = panel.classList.toggle('left');
      try {
        localStorage.setItem(SIDE_KEY, left ? 'left' : 'right');
      } catch {
        /* storage blocked: the side is kept until the page reloads */
      }
      return;
    }
    // ---- camp
    case 'renown':
      return campAct(n ? `+${n} renown` : 'renown set to 0', (s) => heroesOf(s).forEach((p) => (p.renown = n ? p.renown + n : 0)));
    case 'prowess':
      return campAct(`+${n} Prowess`, (s) =>
        heroesOf(s).forEach((p) => {
          const feats = (p.feats ??= []);
          for (let i = 0, j = 0; i < n; j++) if (!feats.includes(`debug:${j}`)) feats.push(`debug:${j}`), i++;
        }),
      );
    case 'feats':
      return campAct('every feat earned', (s) => heroesOf(s).forEach((p) => (p.feats = [...new Set([...(p.feats ?? []), ...allFeats()])])));
    case 'nofeats':
      return campAct('feats cleared', (s) => heroesOf(s).forEach((p) => (p.feats = [])));
    case 'maxup':
      return campAct('upgrades maxed', (s) => heroesOf(s).forEach((p) => UPGRADES.forEach((u) => (p.upgrades[u.id] = u.costs.length))));
    case 'noup':
      return campAct('upgrades cleared', (s) => heroesOf(s).forEach((p) => (p.upgrades = {})));
    case 'rerolls':
      return campAct('re-rolls reset', (s) => heroesOf(s).forEach((p) => delete p.rerolls));
    case 'items':
      return campAct('every item unlocked', (s) => (s.pool = [...new Set([...s.pool, ...ITEM_LIST.map((x) => x.id)])]));
    case 'noitems':
      return campAct('item pool reset', (s) => {
        s.pool = ITEM_LIST.filter((x) => x.starter).map((x) => x.id);
        s.fresh = [];
      });
    case 'bestiary':
      return campAct('bestiary filled', (s) => (s.bestiary = Object.keys(MONSTERS)));
    case 'maps':
      return campAct('every map open', (s) => (s.mapsUnlocked = Math.max(s.mapsUnlocked, ...builtMaps().map((m) => m.number))));
    case 'clear':
      return campAct(`every map cleared on ${n === 1 ? 'tier 1' : `tiers 1–${n}`}`, (s) => clearEveryMap(s, n));
    case 'secrets':
      return campAct('every secret found', findEverySecret);
    case 'nomaps':
      return campAct('map progress reset', (s) => {
        s.mapsUnlocked = 1;
        s.knowledge = {};
        s.charted = [];
      });
    case 'export':
      return void import('./save').then(({ exportSave }) => G.save && exportSave(G.save, G.slot));
    case 'log':
      console.log('[debug] save', structuredClone(G.save));
      return ui.toast('Debug: save logged to the console', 'info');
    // ---- run
    case 'heal':
      return runAct('party healed', () => {
        for (const h of scene.heroes) {
          scene.rh(h).hp = h.stats.maxHp;
          h.poisonT = 0;
        }
      });
    case 'gold':
      return runAct('+100 gold', () => scene.heroes.forEach((h) => (scene.rh(h).gold += 100)));
    case 'life':
      return runAct('+1 life', () => run().lives++);
    case 'refill':
      return runAct('charges refilled', () => {
        for (const h of scene.heroes) {
          const rh = scene.rh(h);
          for (const s of [...rh.slots, rh.passive, ...rh.pack]) if (s && ITEMS[s.id]?.charges) s.charges = ITEMS[s.id].charges;
        }
      });
    case 'give': {
      const h = myHero();
      if (!h) return;
      const where = giveItem(scene.rh(h), newStack(itemSel));
      if (!where) return ui.toast('Debug: slots and pack are full', 'bad');
      return runAct(`${ITEMS[itemSel].name} → ${where}`, () => {});
    }
    case 'tp':
      if (scene?.loaded && teleportTo(tpSel)) runAct('teleported', () => {});
      return;
    case 'clicktp':
      clickTeleport = !clickTeleport;
      return render(true);
    case 'reveal':
      return runAct('map revealed', () => {
        scene.world.explored.fill(1);
        scene.updateVision(true);
      });
    case 'killnear':
      return runAct(`${killMonsters(true)} monsters killed`, () => {});
    case 'killall':
      return runAct(`${killMonsters(false)} monsters killed`, () => {});
    case 'win':
      if (!scene?.loaded || run().flags.includes('practice')) return;
      return G.hooks.onBossDefeated();
    case 'lose':
      if (!scene?.loaded || run().flags.includes('practice')) return;
      return app.abandonRun();
  }
}
