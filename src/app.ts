// Turn flow: what happens between the hub, the world and the screens in between.
import { audio } from './audio/audio';
import { G, profileOf, run } from './core';
import { getMap } from './data/maps';
import { BOSS_LINES } from './data/monsters';
import { tierDef } from './data/tiers';
import { scene } from './game/scene';
import { advanceTurn, attemptLost, campRest, createRun, discoverItem, fallenOf, finishRun, heroFell, isCoop, livesAtRisk } from './run';
import * as sync from './net/sync';
import { hostRoom, joinRoom, newCode, type Opening, type Transport } from './net/transport';
import { loadSlot, newSave, writeSlot } from './save';
import type { RunMode, SaveFile } from './types';
import type { MapDef } from './world/mapdef';
import type { RunSummary } from './run';
import { showHud } from './ui/hud';
import * as ui from './ui/ui';

export function saveNow(): void {
  if (!G.save || G.role === 'guest') return; // a guest plays in the host's save: nothing of it is stored here
  if (G.save.run && scene?.loaded) scene.syncRun();
  if (!writeSlot(G.slot, G.save)) ui.toast('Could not save: this browser is not storing data (private window or storage full).', 'bad');
}

function nextTurn(): void {
  showHud(true);
  if (G.role !== 'host') return ui.readyScreen(() => scene.beginTurn());
  // across two browsers both players say when they are ready
  S.ready = [false, false];
  screen({ t: 'screen', s: 'ready' });
  ui.readyScreen(() => {
    S.ready[0] = true;
    return tryBegin();
  });
}

/** Host: begins the attempt once both players are ready. Until then, returns what the host's button should say. */
function tryBegin(): string | void {
  if (!S.ready[0]) return;
  if (S.link && !S.ready[1]) return `Waiting for ${partnerName()}...`;
  S.screen = null;
  scene.beginTurn();
  sync.sendBegin();
}

export function startRun(party: number[], mapId: string, tier: number, mode: RunMode = 'turns'): void {
  G.save!.run = createRun(G.save!, party, mapId, tier, mode);
  scene.loadRun();
  saveNow();
  sendStart();
  nextTurn();
}

export function resumeRun(): void {
  scene.loadRun();
  sendStart();
  nextTurn();
}

/** Leaves the world without ending the run. The save on disk is the last campfire, so this attempt is discarded. */
export function quitToHub(): void {
  endSession('The host has gone back to camp. The run is kept in their browser.');
  scene.unloadRun();
  showHud(false);
  const { settings, heroes } = G.save!;
  const disk = loadSlot(G.slot);
  if (disk) {
    disk.settings = settings;
    disk.heroes.forEach((h, i) => (h.controls = heroes[i]?.controls)); // set from the pause menu, like the volume
    G.save = disk;
    writeSlot(G.slot, disk);
  }
  ui.hubScreen();
}

export function abandonRun(): void {
  endRun(false);
}

function endRun(won: boolean): void {
  const s = G.save!;
  const r = run();
  if (scene.loaded) scene.syncRun(); // so the map knowledge kept after the run includes this attempt's exploring
  const def = getMap(r.mapId, r.tier);
  const unlocked: string[] = [];
  if (won) {
    for (const id of def.clearUnlocks) if (discoverItem(s, id)) unlocked.push(id);
    s.mapsUnlocked = Math.max(s.mapsUnlocked, def.number + 1);
  }
  const summary = finishRun(s, won, unlocked, Math.ceil((def.checkpoints.length - 1) / 2));
  scene.unloadRun();
  showHud(false);
  saveNow();
  audio.music(null);
  audio.sfx(won ? 'victory' : 'gameover');
  screen({ t: 'screen', s: 'summary', sum: summary, mapId: def.id, tier: summary.tier });
  ui.summaryScreen(summary, def, () => {
    endSession('');
    ui.hubScreen();
  });
}

export function wireHooks(): void {
  G.hooks.toast = ui.toast;
  G.hooks.dialog = ui.dialog;

  G.hooks.onCheckpoint = (index) => {
    const r = run();
    const coop = isCoop(r);
    // co-op: whoever is still down gets up at the fire, and the life that waited with them is lost
    const down = fallenOf(r).map((f) => G.save!.heroes[r.heroes[f.hero].profile].name);
    const lost = livesAtRisk(r);
    r.checkpoint = index;
    campRest(G.save!, r);
    scene.commitKills();
    for (const rh of r.heroes) rh.earned += 5;
    const arrived = r.active;
    if (!coop) advanceTurn(r);
    saveNow();
    screen({ t: 'screen', s: 'camp', index, arrived });
    ui.campScreen(index, arrived, () => {
      saveNow();
      nextTurn();
    });
    if (coop && down.length) {
      const cost = lost ? ` Nobody reached them: ${lost} ${lost === 1 ? 'life is' : 'lives are'} lost.` : '';
      ui.toast(`${down.join(' and ')} ${down.length === 1 ? 'gets' : 'get'} up at the fire.${cost}`, lost ? 'bad' : 'info');
    }
  };

  G.hooks.onHeroDeath = (x, y) => {
    const r = run();
    const fallen = r.active;
    const lostRescue = fallenOf(r).length > 0; // someone was waiting for this hero to reach them
    if (heroFell(G.save!, r, x, y)) return endRun(false);
    advanceTurn(r);
    saveNow();
    ui.deathScreen(fallen, lostRescue, nextTurn);
  };

  G.hooks.onAttemptLost = () => {
    const r = run();
    const lost = livesAtRisk(r);
    if (attemptLost(G.save!, r)) return endRun(false);
    saveNow();
    screen({ t: 'screen', s: 'lost', lost });
    ui.lostScreen(lost, nextTurn);
  };

  G.hooks.onBossPhase = (phase) => {
    const r = run();
    r.lives++;
    for (const rh of r.heroes) rh.earned += 10;
    audio.sfx('phase');
    const boss = getMap(r.mapId, r.tier).boss.type;
    const lines = BOSS_LINES[boss];
    const help = (tierDef(r.tier).bossHelp[boss]?.[phase - 1] ?? []).length > 0;
    ui.toast(`${lines.breaks[Math.min(phase, lines.breaks.length) - 1]}: +1 life.${help ? ` ${lines.help}` : ''}`, 'good');
  };

  G.hooks.onBossDefeated = () => endRun(true);
}

// ---------------------------------------------------------------- co-op across two browsers
//
// One browser hosts: it owns the save and runs the game. The other joins with the host's code and plays one of the
// host's heroes. What the world looks like travels in `net/sync`; this part is the room, and keeping the two
// browsers on the same screen between attempts.

/** Both browsers must speak the same version of the messages below and in `net/sync`. Raise it when they change. */
const NET_VERSION = 1;
const GUEST_SEAT = 1;

type ScreenMsg =
  | { t: 'screen'; s: 'ready' }
  | { t: 'screen'; s: 'camp'; index: number; arrived: number }
  | { t: 'screen'; s: 'lost'; lost: number }
  | { t: 'screen'; s: 'summary'; sum: RunSummary; mapId: string; tier: number };

type FlowMsg =
  | { t: 'hello'; v: number }
  | { t: 'refuse'; why: string }
  | { t: 'start'; save: SaveFile; seat: number }
  | ScreenMsg
  | { t: 'ready' }
  | { t: 'act'; act: ui.Act }
  | { t: 'pause'; on: boolean; by: string }
  | { t: 'bye'; why: string };

const S = {
  room: null as Opening | null,
  link: null as Transport | null,
  code: '',
  /** Host: who has said they are ready for the next attempt: the host, then the guest. */
  ready: [false, false],
  /** Host: the screen both browsers are on between attempts, to show a guest who joins in the middle of it. */
  screen: null as ScreenMsg | null,
  /** Host: redraws the waiting room, while it is up. */
  lobby: null as (() => void) | null,
};

const send = (m: FlowMsg | sync.SyncMsg): void => S.link?.send(m);

/** Host: puts the guest on the same screen, and remembers it for a guest who arrives late. */
function screen(m: ScreenMsg): void {
  if (G.role !== 'host') return;
  S.screen = m;
  send(m);
}

const partnerName = (): string => (G.save?.run ? profileOf(run().heroes[G.role === 'guest' ? 0 : GUEST_SEAT] ?? run().heroes[0]).name : 'the other player');
const myName = (): string => (G.save?.run ? profileOf(run().heroes[G.role === 'guest' ? G.seat : 0]).name : 'The other player');

/** True when this hero of the run is played on another browser. */
export const partnerHere = (idx: number): boolean => !!S.link && idx === (G.role === 'guest' ? 0 : GUEST_SEAT);

/** A menu asks for something to be done to the run. A guest sends it to the host and hears back as the run changes. */
export function act(m: ui.Act): boolean {
  if (G.role !== 'guest') return ui.applyAct(m, scene.loaded && !scene.paused);
  send({ t: 'act', act: m });
  return true;
}

/** This player opened or closed the pause menu: the other browser pauses and resumes with it. */
export function netPause(on: boolean): void {
  if (S.link && scene.loaded) send({ t: 'pause', on, by: myName() });
}

// ---- host

/** Opens a room for a co-op run and shows its code. `go` starts or resumes the run when the host says so. */
export function hostLobby(go: () => void, resume: boolean): void {
  endSession('');
  G.role = 'host';
  G.seat = 0;
  S.code = newCode();
  let open = false;
  let note = '';
  const draw = () =>
    ui.lobbyScreen({
      code: S.code, open, partner: !!S.link, note, resume,
      start: () => {
        S.lobby = null;
        ui.closeScreen();
        go();
      },
      cancel: () => {
        endSession('The host closed the room.');
        ui.hubScreen();
      },
    });
  // a guest may arrive in the lobby, or later, in the middle of the run
  const lobby = () => !!S.lobby;
  S.lobby = draw;
  draw();
  hostRoom(S.code, {
    ready: () => {
      open = true;
      if (lobby()) draw();
    },
    peer: (t) => {
      t.onMessage = (raw) => {
        const m = raw as FlowMsg;
        if (S.link === t) return hostMessage(m);
        if (m.t !== 'hello') return;
        const why = m.v !== NET_VERSION ? 'The two browsers are running different versions of the game. Reload both pages and try again.' : S.link ? 'That game already has its second player.' : '';
        if (why) {
          t.send({ t: 'refuse', why });
          return setTimeout(() => t.close(), 200);
        }
        S.link = t;
        t.onClose = () => guestLeft(t);
        t.send({ t: 'hello', v: NET_VERSION });
        if (lobby()) draw();
        else welcomeLate();
      };
    },
    error: (msg) => {
      note = msg;
      if (lobby()) draw();
      else ui.toast(msg, 'bad');
    },
  }).then((room) => {
    if (G.role === 'host') S.room = room;
    else room.close();
  });
}

/** Host: tells the guest which run to load, and starts reporting the world to them. */
function sendStart(): void {
  if (G.role !== 'host' || !S.link) return;
  sync.startHost(GUEST_SEAT, send);
  send({ t: 'start', save: G.save!, seat: GUEST_SEAT });
}

/** Host: a guest has joined a run that is already going. They get the run, then the screen or the attempt as it stands. */
function welcomeLate(): void {
  sendStart();
  const h = scene.heroes.find((x) => x.idx === GUEST_SEAT);
  if (h) {
    h.keys = false;
    h.remote = true;
  }
  ui.toast(`${partnerName()} has joined.`, 'good');
  S.ready[1] = false;
  ui.runChanged();
  if (S.screen) send(S.screen);
  else sync.sendBegin();
  if (scene.loaded && !S.screen && scene.paused) send({ t: 'pause', on: true, by: myName() });
}

function guestLeft(t: Transport): void {
  if (S.link !== t) return;
  S.link = null;
  const name = partnerName();
  sync.stopHost();
  if (S.lobby) return S.lobby(); // still in the waiting room
  if (!G.save?.run || !scene.loaded) return;
  ui.toast(`${name} has left. Their hero is on the arrow keys now, and they can join again with the code ${S.code}.`, 'bad');
  ui.runChanged();
  // nobody is left to wait for
  S.ready[1] = true;
  if (S.screen?.s === 'ready' && S.ready[0] && !tryBegin()) ui.closeScreen();
}

function hostMessage(m: FlowMsg | sync.SyncMsg): void {
  if (sync.receive(m)) return;
  const f = m as FlowMsg;
  if (f.t === 'ready') {
    S.ready[1] = true;
    if (S.screen?.s !== 'ready') return;
    if (!S.ready[0]) ui.toast(`${partnerName()} is ready.`, 'info');
    else if (!tryBegin()) ui.closeScreen();
  } else if (f.t === 'act') {
    if (ui.applyAct(f.act, scene.loaded && !scene.paused)) ui.runChanged();
  } else if (f.t === 'pause') {
    if (f.on) ui.remotePause(f.by);
    else ui.remoteResume();
  }
}

/** Ends co-op across two browsers on this side, telling the other why. Safe to call when there is none. */
function endSession(why: string): void {
  if (G.role === 'guest') return;
  if (S.link) send({ t: 'bye', why });
  const link = S.link;
  S.link = null;
  setTimeout(() => link?.close(), 300); // give the goodbye time to leave
  S.room?.close();
  S.room = null;
  S.screen = null;
  S.lobby = null;
  if (scene) sync.stopHost();
  G.role = 'solo';
}

// ---- guest

/** The title screen's "Join a co-op game": asks for the host's code and waits to be let in. */
export function joinLobby(): void {
  let opening: Opening | null = null;
  const back = () => {
    opening?.close();
    ui.titleScreen();
  };
  const draw = (state: 'ask' | 'trying' | 'in', code: string, note: string) => ui.joinScreen({ state, code, note, join, cancel: state === 'in' ? () => leaveGame() : back });
  const join = (code: string) => {
    draw('trying', code, '');
    joinRoom(code, {
      open: (t) => {
        S.link = t;
        S.code = code;
        t.onMessage = (raw) => guestMessage(raw as FlowMsg, () => draw('in', code, ''), (why) => draw('ask', code, why));
        t.onClose = () => hostGone('The connection to the host was lost.');
        t.send({ t: 'hello', v: NET_VERSION });
      },
      error: (msg) => draw('ask', code, msg),
    }).then((o) => (opening = o));
  };
  draw('ask', '', '');
}

function guestMessage(m: FlowMsg | sync.SyncMsg, joined: () => void, refused: (why: string) => void): void {
  if (m.t === 'begin') ui.closeScreen();
  if (sync.receive(m)) return;
  const f = m as FlowMsg;
  if (f.t === 'hello') joined();
  else if (f.t === 'refuse') {
    const link = S.link;
    S.link = null;
    link?.close();
    refused(f.why);
  } else if (f.t === 'start') {
    G.role = 'guest';
    G.seat = f.seat;
    G.slot = -1;
    G.save = { ...f.save, settings: G.save?.settings ?? newSave().settings };
    sync.startGuest(send, ui.runChanged);
    scene.loadRun();
    showHud(true);
    ui.closeScreen();
  } else if (f.t === 'screen') {
    if (!G.save?.run && f.s !== 'summary') return;
    scene.paused = true;
    if (f.s === 'ready')
      ui.readyScreen(() => {
        send({ t: 'ready' });
        return 'Waiting for the host...';
      });
    else if (f.s === 'camp') ui.campScreen(f.index, f.arrived, null);
    else if (f.s === 'lost') ui.lostScreen(f.lost, null);
    else showSummary(f.sum, getMap(f.mapId, f.tier));
  } else if (f.t === 'pause') {
    if (f.on) ui.remotePause(f.by);
    else ui.remoteResume();
  } else if (f.t === 'bye') hostGone(f.why);
}

/** Guest: the run is over. The summary is the last thing the host sends. */
function showSummary(sum: RunSummary, def: MapDef): void {
  leaveWorld();
  audio.music(null);
  audio.sfx(sum.won ? 'victory' : 'gameover');
  ui.summaryScreen(sum, def, () => ui.titleScreen());
}

/** Guest: drops the link and everything of the host's that was loaded here. */
function leaveWorld(): void {
  const link = S.link;
  S.link = null;
  link?.close();
  sync.stopGuest();
  if (scene.loaded) scene.unloadRun();
  showHud(false);
  G.save = null;
  G.role = 'solo';
}

function hostGone(why: string): void {
  if (!S.link) return;
  leaveWorld();
  if (why) ui.notice(why, () => ui.titleScreen());
  else ui.titleScreen();
}

/** Guest: leaves the game on purpose. */
export function leaveGame(): void {
  leaveWorld();
  ui.titleScreen();
}

// Browsers all but stop a tab that is not showing, which would freeze the guest's world: pause for both instead.
document.addEventListener('visibilitychange', () => {
  if (document.hidden && G.role === 'host' && S.link && scene?.loaded && !scene.paused) ui.pauseScreen();
});
