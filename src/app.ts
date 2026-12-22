// Turn flow: what happens between the hub, the world and the screens in between.
import { heroLook, setLook } from './art/looks';
import { audio } from './audio/audio';
import { G, andList, profileOf, run, seatOf } from './core';
import { getMap } from './data/maps';
import { newStack } from './data/items';
import { BOSS_LINES } from './data/monsters';
import { PIECES, duePiece, hearPiece } from './data/story';
import { tierDef } from './data/tiers';
import { scene } from './game/scene';
import { CAMP_RENOWN, advanceTurn, attemptLost, buyUpgrade, campRest, createRun, makeRemark, markCamp, discoverItem, fallenOf, finishRun, heroFell, isCoop, livesAtRisk, pinsOf, rerollCount, rerollKit, trimKit } from './run';
import { UPGRADE } from './data/upgrades';
import * as sync from './net/sync';
import { hostRoom, joinRoom, newCode, type Opening, type Transport } from './net/transport';
import { loadSlot, newSave, writeSlot } from './save';
import { MAX_HEROES, type ControlMode, type HeroLook, type HeroProfile, type RunMode, type SaveFile } from './types';
import type { MapDef } from './world/mapdef';
import type { RunSummary } from './run';
import { invalidateHudPortrait, showHud } from './ui/hud';
import * as ui from './ui/ui';

let original: SaveFile | undefined;
export function startPractice(profile: number, mapId: string, items: string[]): void {
  if (!G.save || original || G.role !== 'solo' || scene.loaded) return;
  const scratch = structuredClone(G.save);
  const r = createRun(scratch, [profile], mapId);
  r.flags.push('practice', 'boss:dead');
  r.heroes[0].slots = items.map(id => id === 'fists' ? null : newStack(id));
  r.heroes[0].passive = null;
  scratch.run = r;
  original = G.save;
  G.save = scratch;
  scene.loadRun();
  showHud(true);
  scene.beginTurn();
  ui.toast('Step up to a post to practise blocking. Esc returns to camp.', 'tip');
}

export function endPractice(): void {
  if (!original) return;
  scene.unloadRun();
  showHud(false);
  original.settings = { ...G.save!.settings };
  G.save = original;
  original = undefined;
  ui.hubScreen();
}

export function saveNow(): void {
  if (original) return;
  if (!G.save) return;
  if (G.role === 'guest') {
    // A guest plays in the host's save: nothing of it is stored here. At the camp, what the guest chose for
    // their own hero goes to the host, who keeps it.
    if (!scene.loaded && S.guestHero >= 0) send({ t: 'profile', idx: S.guestHero, p: G.save.heroes[S.guestHero] });
    return;
  }
  if (G.save.run && scene?.loaded) scene.syncRun();
  if (!writeSlot(G.slot, G.save)) ui.toast('Could not save: this browser is not storing data (private window or storage full).', 'bad');
  shareCamp();
}

function nextTurn(): void {
  showHud(true);
  if (G.role !== 'host') return ui.readyScreen(() => scene.beginTurn());
  // across browsers every player says when they are ready
  S.ready = run().heroes.map(() => false);
  screen({ t: 'screen', s: 'ready' });
  ui.readyScreen(() => {
    S.ready[0] = true;
    return tryBegin();
  });
}

/** Host: begins the attempt once every player is ready. Until then, returns what the host's button should say. */
function tryBegin(): string | void {
  if (!S.ready[0]) return;
  const waiting = [...S.guests.keys()].filter((seat) => !S.ready[seat]);
  if (waiting.length) return `Waiting for ${andList(waiting.map(seatName))}...`;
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

/**
 * Leaves the world without ending the run. The save on disk is the last campfire, so this attempt is discarded.
 * A co-op room stays open: every guest goes back to the camp with the host, and the host can resume from there.
 */
export function quitToHub(): void {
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
  campForAll('The host has gone back to camp. The run is kept: it carries on from the last campfire when the host resumes it.');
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
    // a hidden place (number 0) is on no road, and opens no map
    if (def.number) s.mapsUnlocked = Math.max(s.mapsUnlocked, def.number + 1);
  }
  const summary = finishRun(s, won, unlocked, Math.ceil((def.checkpoints.length - 1) / 2));
  scene.unloadRun();
  showHud(false);
  saveNow();
  audio.music(null);
  audio.sfx(won ? 'victory' : 'gameover');
  screen({ t: 'screen', s: 'summary', sum: summary, mapId: def.id, tier: summary.tier });
  // the room stays open: every player goes back to the camp from their summary, to choose the next run together
  campForAll();
  ui.summaryScreen(summary, def, () => ui.hubScreen());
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
    if (index >= Math.ceil((getMap(r.mapId, r.tier).checkpoints.length - 1) / 2)) {
      for (const rh of r.heroes) {
        const honours = profileOf(rh).honours ??= {};
        const halfway = honours.halfway ??= [];
        const id = 'half:' + r.mapId;
        if (!halfway.includes(id)) halfway.push(id);
      }
    }
    // what the camp has to say about how they got here: before the rest, while it can still be seen on them
    makeRemark(G.save!, r, index, getMap(r.mapId, r.tier).checkpoints.length - 1, scene.campSeen());
    // and where the next camp's remark is measured from: noted now, so a game closed at the fire has it in its save
    markCamp(r);
    const healed = campRest(G.save!, r);
    scene.commitKills();
    for (const rh of r.heroes) rh.earned += CAMP_RENOWN;
    // what each hero's renown counts up to: what they have earned this run, with this fire's share in it
    const rest: ui.CampRest = { healed, gain: CAMP_RENOWN, earned: r.heroes.map((rh) => rh.earned) };
    if (!coop) advanceTurn(r);
    saveNow();
    const camp = (): void => {
      screen({ t: 'screen', s: 'camp', index, rest, honours: G.save!.heroes.map(p => p.honours) });
      ui.campScreen(
        index,
        () => {
          markCamp(r); // again as they leave: gold has changed hands at the fire
          saveNow();
          nextTurn();
        },
        rest,
      );
    };
    // The music box may have a piece of the story for the party first. It is kept only once it has been heard out:
    // closing the game in the middle of one leaves it to be told at the next campfire.
    const piece = duePiece(G.save!, r, index);
    if (piece) {
      S.heard.clear();
      screen({ t: 'screen', s: 'story', piece: piece.id });
      ui.storyScreen(
        piece,
        () => {
          hearPiece(G.save!, r, piece);
          saveNow();
          camp();
        },
        // Every browser plays the phrase on a clock of its own, which stops while its page is hidden. Making camp
        // sends them all the camp screen, so the host waits until each guest's phrase is over too, or that guest has gone.
        { hold: () => storyWait() },
      );
    } else camp();
    if (coop && down.length) {
      const cost = lost ? ` Nobody reached them: ${lost} ${lost === 1 ? 'life is' : 'lives are'} lost.` : '';
      ui.toast(`${andList(down)} ${down.length === 1 ? 'gets' : 'get'} up at the fire.${cost}`, lost ? 'bad' : 'info');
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

// ---------------------------------------------------------------- co-op across browsers
//
// One browser hosts: it owns the save and runs the game. The host opens a room at the camp, and up to three others join
// with its code. Each plays one of the host's heroes: the party's second, third or fourth, in the order they arrive.
// Everyone in the room sees the camp and the world map, and the map and tier the party will set out for: any player
// can change them, and the host starts the run. When a run ends, or the host goes back to camp, the room stays open and
// every player goes back to the camp with the host. What the world looks like travels in `net/sync`; this part is the
// room, and keeping every browser on the same screen between attempts.

/** Every browser must speak the same version of the messages below and in `net/sync`. Raise it when they change. */
const NET_VERSION = 7;

/** A player's vote at the camp: the map and tier they would like the party to set out for next. */
export interface Vote {
  map: string;
  tier: number;
}

/** What the party will set out for next, as the camp shows it: the map, its tier, and the heroes, in seat order. */
export interface CampChoice {
  map: string;
  tier: number;
  party: number[];
}

type ScreenMsg =
  | { t: 'screen'; s: 'ready' }
  | { t: 'screen'; s: 'story'; piece: string }
  | { t: 'screen'; s: 'camp'; index: number; rest?: ui.CampRest; honours?: HeroProfile['honours'][] }
  | { t: 'screen'; s: 'lost'; lost: number }
  | { t: 'screen'; s: 'summary'; sum: RunSummary; mapId: string; tier: number };

type FlowMsg =
  | { t: 'hello'; v: number; seat?: number }
  | { t: 'refuse'; why: string }
  | { t: 'setup'; save: SaveFile; hero: number; seat: number; note?: string }
  | { t: 'camp'; save: SaveFile }
  | ({ t: 'choice'; by?: string } & CampChoice)
  | { t: 'vote'; map: string; tier: number }
  | { t: 'votes'; votes: (Vote | null)[]; by?: number }
  | { t: 'profile'; idx: number; p: HeroProfile }
  | { t: 'start'; save: SaveFile; seat: number }
  | { t: 'seats'; on: number[]; keys: number }
  | ScreenMsg
  | { t: 'ready' }
  | { t: 'heard'; piece: string }
  | { t: 'act'; act: ui.Act }
  | { t: 'pause'; on: boolean; by: string }
  | { t: 'look'; idx: number; look: HeroLook }
  | { t: 'controls'; m: ControlMode }
  | { t: 'bye'; why: string };

const S = {
  room: null as Opening | null,
  /** Guest: the link to the host. */
  link: null as Transport | null,
  /** Host: each guest's link, by the seat they play: the index of their hero in the run. Seat 0 is the host's own. */
  guests: new Map<number, Transport>(),
  code: '',
  /** Host: who has said they are ready for the next attempt, by seat. */
  ready: [] as boolean[],
  /** Host: the screen every browser is on between attempts, to show a guest who joins in the middle of it. */
  screen: null as ScreenMsg | null,
  /** Host: the seats whose browsers have played the story piece on screen to its end. */
  heard: new Set<number>(),
  /** Host: the room this session opened, as a token. A room from an earlier try at hosting is not this one, and counts for nothing. */
  hosting: null as object | null,
  /** Host: the code can be given out. */
  open: false,
  /** Host: why the room could not be opened, if it could not. */
  note: '',
  /** Which of the save's heroes sits in each seat: of the run, or of the party the camp has chosen for the next one. */
  seats: [] as number[],
  /** Host: the camp's choice as it was last sent to the guests, as JSON. */
  choice: '',
  /**
   * Each seat's vote for the next run, as the host last said: the map and tier that player would like the party to set
   * out for. Only a guest votes; the host's own pick is the choice itself. Cleared when a run starts.
   */
  votes: [] as (Vote | null)[],
  /** Host: the save as the guests at the camp last had it, as JSON. */
  campSent: '',
  /** Guest: which of the save's heroes this browser plays, or -1. At the camp the guest sets this hero up themselves. */
  guestHero: -1,
  /** Guest: the seats played on a browser of their own, as the host last said. */
  online: [] as number[],
  /** Guest: the seat on the host's second set of keys, as the host last said, or -1. */
  keys: -1,
};

/** From a guest, to the host. From the host, to every guest. */
const send = (m: FlowMsg | sync.SyncMsg): void => {
  if (S.link) S.link.send(m);
  else for (const t of S.guests.values()) t.send(m);
};

/** Host: why a story piece cannot be left yet: the guests whose browsers are still playing it. Null when there are none. */
function storyWait(): string | null {
  const waiting = [...S.guests.keys()].filter((seat) => !S.heard.has(seat)).sort((a, b) => a - b);
  return G.role === 'host' && waiting.length ? `Waiting for ${andList(waiting.map(seatName))} to hear it out.` : null;
}

/** Host: puts every guest on the same screen, and remembers it for a guest who arrives late. */
function screen(m: ScreenMsg): void {
  if (G.role !== 'host') return;
  S.screen = m;
  send(m);
}

/** The name of the hero in a seat: of the run, or of the room's party before the run has begun. */
function seatName(seat: number): string {
  const s = G.save;
  const rh = s?.run?.heroes[seat];
  return (rh ? s!.heroes[rh.profile] : s?.heroes[S.seats[seat]])?.name ?? 'another player';
}
const myName = (): string => seatName(G.role === 'guest' ? G.seat : 0);

/** True when this hero of the run is played on a browser of its own: the host's, or a guest's. */
const online = (idx: number): boolean => (G.role === 'guest' ? idx === 0 || S.online.includes(idx) : S.guests.has(idx));

/**
 * Who plays this hero of a co-op run, as this screen sees it: this screen, another browser, the host's keyboard on
 * its second set of keys, or nobody yet. Only one hero can have the second keys: the first left over after the host's.
 */
export function playedBy(idx: number): 'here' | 'browser' | 'keys' | 'nobody' {
  if (idx === seatOf()) return 'here';
  if (G.role !== 'solo' && online(idx)) return 'browser';
  return idx === (G.role === 'guest' ? S.keys : scene.keysHero()) ? 'keys' : 'nobody';
}

/** Local players can share the keyboard. A remote seat owns only its assigned hero. */
export function canDress(idx: number): boolean {
  if (!G.save?.heroes[idx]) return false;
  if (!scene.loaded) return G.role === 'guest' ? idx === S.guestHero : !heroTaken(idx);
  const seat = G.save.run?.heroes.findIndex(h => h.profile === idx) ?? -1;
  return seat >= 0 && (G.role === 'guest' ? seat === G.seat : !S.guests.has(seat));
}

/** Local saves and incoming looks use the same live texture update. */
function applyAppearance(idx: number, look: HeroLook): boolean {
  const p = G.save?.heroes[idx];
  if (!p || !setLook(p, look)) return false;
  if (scene.loaded) {
    scene.refreshAppearance(idx);
    invalidateHudPortrait();
  }
  return true;
}

/** At a checkpoint, a look belongs to the profile and isn't part of the run snapshots. */
export function saveAppearance(idx: number, look: HeroLook): boolean {
  if (ui.showing() !== (scene.loaded ? 'camp' : 'hub')) return false;
  if (!canDress(idx) || !applyAppearance(idx, look)) return false;
  if (G.role === 'guest') send({ t: 'look', idx, look });
  else publishAppearance(idx);
  return true;
}

function publishAppearance(idx: number): void {
  saveNow();
  if (scene.loaded) send({ t: 'look', idx, look: heroLook(G.save!.heroes[idx]) });
}

/** Host: tells every guest which seats are played on a browser and which on the second keys, so their screens can say who plays whom. */
function seatsChanged(): void {
  send({ t: 'seats', on: [0, ...S.guests.keys()], keys: scene.keysHero() });
}

/** A menu asks for something to be done to the run. A guest sends it to the host and hears back as the run changes. */
export function act(m: ui.Act): boolean {
  if (G.role !== 'guest') return ui.applyAct(m, scene.loaded && !scene.paused);
  send({ t: 'act', act: m });
  return true;
}

/**
 * A guest changed their hero's control style in the middle of a run. The host is told at once, so the choice is in
 * the host's save even if the guest leaves before playing another frame.
 */
export function controlsChanged(m: ControlMode): void {
  if (G.role === 'guest' && S.link) send({ t: 'controls', m });
}

/**
 * Another player paused or resumed. What they sent is checked first: a name that is not text would break the pause
 * screen. On the host, `from` is the guest who sent it: the host passes it on to every other guest.
 */
function takePause(f: { on: unknown; by: unknown }, from?: number): void {
  if (typeof f.on !== 'boolean') return;
  const by = typeof f.by === 'string' && f.by ? f.by.slice(0, 40) : 'another player';
  if (from !== undefined) for (const [seat, t] of S.guests) if (seat !== from) t.send({ t: 'pause', on: f.on, by });
  if (!f.on) return ui.remoteResume();
  ui.remotePause(by);
}

/** This player opened or closed the pause menu: every other browser pauses and resumes with it. */
export function netPause(on: boolean): void {
  if ((S.link || S.guests.size) && scene.loaded) send({ t: 'pause', on, by: myName() });
}

// ---- host

/** The hero of the save a guest is setting up at the camp, or -1 when this browser is not a guest there. */
export const guestHero = (): number => (G.role === 'guest' ? S.guestHero : -1);

/** What the camp shows of the co-op room this browser is in: its code, and who plays each hero of the party. */
export interface RoomView {
  host: boolean;
  code: string;
  /** The code can be given out. */
  open: boolean;
  /** Why the room could not be opened, on the host. */
  note: string;
  /** Each seat of the party: its hero of the save, and the vote of its player, if they have voted. */
  seats: { name: string; hero: number; here: boolean; you: boolean; vote: Vote | null }[];
}

/** The co-op room this browser is in at the camp, or null when it is in none. */
export function roomView(): RoomView | null {
  const s = G.save;
  const host = G.role === 'host' && !!S.hosting;
  if (!s || (!host && !(G.role === 'guest' && S.link))) return null;
  const heroes = s.run ? s.run.heroes.map((rh) => rh.profile) : S.seats;
  const me = host ? 0 : G.seat;
  return {
    host,
    code: S.code,
    open: host ? S.open : true,
    note: host ? S.note : '',
    seats: heroes.map((hero, seat) => ({ name: s.heroes[hero]?.name ?? '?', hero, here: seat === me || online(seat), you: seat === me, vote: s.run ? null : (S.votes[seat] ?? null) })),
  };
}

/** Host: true when another player in the room plays this hero of the save. Only they set it up. */
export const heroTaken = (idx: number): boolean => G.role === 'host' && [...S.guests.keys()].some((seat) => S.seats[seat] === idx);

/**
 * Host: why the camp's party cannot become `next`, or '' when it can. A hero whose player is in the room keeps their
 * seat: the party can grow and change around them, but not move or drop them.
 */
export function partyBlocked(next: number[]): string {
  if (G.role !== 'host') return '';
  const moved = [...S.guests.keys()].filter((seat) => next[seat] !== S.seats[seat]).sort((a, b) => a - b);
  if (!moved.length) return '';
  const names = andList(moved.map(seatName));
  return `${names} ${moved.length === 1 ? 'has a player' : 'have players'} in the room: ${moved.length === 1 ? 'their' : 'each'} place in the party stays as it is while they are here.`;
}

/**
 * Host: the camp's choice for the next run has been drawn. Every guest is told when it has changed, with the name of
 * the player who changed it. The party is the room's seats while no run is in progress.
 */
export function shareChoice(c: CampChoice, by = myName()): void {
  if (G.role !== 'host' || !S.hosting || scene.loaded || !G.save) return;
  S.seats = G.save.run ? G.save.run.heroes.map((rh) => rh.profile) : [...c.party];
  const j = JSON.stringify(c);
  if (j === S.choice) return;
  const first = !S.choice;
  S.choice = j;
  send({ t: 'choice', ...c, ...(first ? {} : { by }) });
}

/**
 * Guest: this player chose a map or a tier at the camp. It is their vote, not the party's choice: every screen shows
 * it at once, and the host decides where the party sets out for.
 */
export function vote(map: string, tier: number): void {
  if (G.role !== 'guest' || !S.link) return;
  const mine = S.votes[G.seat];
  if (mine?.map === map && mine.tier === tier) return;
  S.votes[G.seat] = { map, tier };
  send({ t: 'vote', map, tier });
}

/** Host: tells every guest how the room has voted. `by` is the seat whose vote changed, for the note on their screens. */
function shareVotes(by?: number): void {
  if (G.role === 'host') send({ t: 'votes', votes: S.votes, ...(by !== undefined ? { by } : {}) });
}

/**
 * Host: every guest at the camp sees the host's save as it now stands: what each hero carries and has bought. It is
 * sent only when it has changed since they last had it, so a save that changed nothing sends nothing.
 */
function shareCamp(): void {
  if (G.role !== 'host' || scene?.loaded || !G.save || !S.guests.size) return;
  const j = JSON.stringify(G.save);
  if (j === S.campSent) return;
  S.campSent = j;
  for (const t of S.guests.values()) t.send({ t: 'camp', save: G.save });
}

/** Host: sends one guest the camp: the save, and the hero they set up there. */
function sendSetup(seat: number, t: Transport, note = ''): void {
  S.campSent = JSON.stringify(G.save);
  t.send({ t: 'setup', save: G.save!, hero: S.seats[seat], seat, ...(note ? { note } : {}) });
}

/**
 * Host: the party is back at the camp, with the room still open: the run has ended, or the host left the world.
 * Each guest is sent the save as it now stands and goes to the camp too: at once, or from the summary of the run.
 */
function campForAll(note = ''): void {
  if (G.role !== 'host') return;
  sync.stopHost();
  S.screen = null;
  S.ready = [];
  S.heard.clear();
  S.seats = G.save?.run ? G.save.run.heroes.map((rh) => rh.profile) : S.seats;
  for (const [seat, t] of S.guests) sendSetup(seat, t, note);
  seatsChanged();
}

/**
 * Opens a co-op room at the camp and gives it a code. `seats` are the heroes of the save in the party, in order: the
 * host plays the first, and each guest who joins takes the next one nobody is playing. Guests arrive at the camp,
 * where everyone sees the map and tier the party will set out for and can vote for another; the host decides, and starts the run.
 */
export function openRoom(seats: number[]): void {
  endSession('');
  G.role = 'host';
  G.seat = 0;
  S.seats = [...seats];
  S.open = false;
  S.note = '';
  S.choice = '';
  S.votes = [];
  // Opening a room takes a moment. If this room is closed and another opened meanwhile, the first must not arrive
  // late and pass for the second: everything it does is checked against this token.
  const mine = (S.hosting = {});
  const live = () => S.hosting === mine;
  S.code = newCode();
  hostRoom(S.code, {
    ready: () => {
      if (!live()) return;
      S.open = true;
      ui.campChanged();
    },
    peer: (t) => {
      if (!live()) return t.close();
      let seat = -1;
      t.onMessage = (raw) => {
        if (!live()) return;
        const m = raw as FlowMsg;
        if (seat >= 0) return S.guests.get(seat) === t ? hostMessage(seat, m) : undefined;
        if (m?.t !== 'hello') return;
        // A player coming back asks for the seat they had, and gets it if nobody has taken it meanwhile.
        const want = m.seat;
        const free = Number.isInteger(want) && want! > 0 && want! < S.seats.length && !S.guests.has(want!) ? want! : S.seats.findIndex((_, i) => i > 0 && !S.guests.has(i));
        const why =
          m.v !== NET_VERSION ? 'The browsers are running different versions of the game. Reload every page and try again.'
          : free < 0 ? 'That game is full: every hero in the party already has a player.'
          : '';
        if (why) {
          t.send({ t: 'refuse', why });
          return setTimeout(() => t.close(), 200);
        }
        seat = free;
        S.guests.set(seat, t);
        t.onClose = () => guestLeft(seat, t);
        t.send({ t: 'hello', v: NET_VERSION });
        // at the camp the guest sets up their hero and votes on the next run; out in the world they join the attempt
        if (!scene.loaded) {
          sendSetup(seat, t);
          if (S.choice) t.send({ t: 'choice', ...(JSON.parse(S.choice) as CampChoice) });
          if (S.votes.some(Boolean)) t.send({ t: 'votes', votes: S.votes });
          ui.toast(`${seatName(seat)}'s player has joined.`, 'good');
          ui.campChanged();
        } else welcomeLate(seat, t);
        seatsChanged();
      };
    },
    error: (msg) => {
      if (!live()) return;
      S.note = msg;
      if (scene.loaded) ui.toast(msg, 'bad');
      else ui.campChanged();
    },
  }).then((room) => {
    if (live()) S.room = room;
    else room.close();
  });
}

/** Host: closes the co-op room, sending every guest back to their title screen. */
export function closeRoom(): void {
  endSession('The host closed the room.');
}

/** Host: tells one guest which run to load and which hero is theirs, and starts reporting the world to them. */
function startGuest(seat: number, t: Transport): void {
  sync.hostGuest(seat, (m) => t.send(m));
  t.send({ t: 'start', save: G.save!, seat });
}

/** Host: tells every guest which run to load. */
function sendStart(): void {
  if (G.role !== 'host') return;
  S.votes = []; // a vote is for the run that has now started: the next one is voted for afresh
  for (const [seat, t] of S.guests) startGuest(seat, t);
  seatsChanged();
}

/** Host: a guest has joined a run that is already going. They get the run, then the screen or the attempt as it stands. */
function welcomeLate(seat: number, t: Transport): void {
  startGuest(seat, t);
  ui.toast(`${seatName(seat)} has joined.`, 'good');
  S.ready[seat] = false;
  S.heard.delete(seat); // a story piece on screen starts from its beginning for them
  ui.runChanged();
  // the rest is shown to those who were there when the party arrived: a late arrival sees the camp as it is now
  if (S.screen) t.send(S.screen.s === 'camp' ? { t: 'screen', s: 'camp', index: S.screen.index } : S.screen);
  else sync.sendBegin(seat);
  if (scene.loaded && !S.screen && scene.paused) t.send({ t: 'pause', on: true, by: myName() });
}

function guestLeft(seat: number, t: Transport): void {
  if (S.guests.get(seat) !== t) return;
  S.guests.delete(seat);
  S.heard.delete(seat);
  const name = seatName(seat);
  sync.dropGuest(seat);
  seatsChanged();
  if (S.votes[seat]) {
    S.votes[seat] = null;
    shareVotes();
  }
  if (!scene.loaded) {
    ui.toast(`${name}'s player has left the room.`, 'info');
    return ui.campChanged();
  }
  if (!G.save?.run) return;
  const where = playedBy(seat) === 'keys' ? 'Their hero is on the arrow keys now' : 'Their hero stands still until someone plays them';
  ui.toast(`${name} has left. ${where}, and they can join again with the code ${S.code}.`, 'bad');
  ui.runChanged();
  // one fewer to wait for
  if (S.screen?.s === 'ready' && S.ready[0] && !tryBegin()) ui.closeScreen();
}

function hostMessage(seat: number, m: FlowMsg | sync.SyncMsg): void {
  if (!m || typeof m !== 'object') return; // not a message at all
  if (sync.receive(m, seat)) return;
  const f = m as FlowMsg;
  if (f.t === 'ready') {
    S.ready[seat] = true;
    if (S.screen?.s !== 'ready') return;
    if (!S.ready[0]) ui.toast(`${seatName(seat)} is ready.`, 'info');
    else if (!tryBegin()) ui.closeScreen();
  } else if (f.t === 'heard') {
    if (S.screen?.s === 'story' && f.piece === S.screen.piece) S.heard.add(seat);
  } else if (f.t === 'look') {
    const idx = scene.loaded ? G.save?.run?.heroes[seat]?.profile : S.seats[seat];
    if (idx === undefined || idx !== f.idx || (scene.loaded && S.screen?.s !== 'camp')) return;
    if (!applyAppearance(idx, f.look)) return;
    publishAppearance(idx);
    if (scene.loaded) ui.runChanged();
    else ui.campChanged();
  } else if (f.t === 'profile') takeProfile(seat, f.idx, f.p);
  else if (f.t === 'vote') {
    // A guest at the camp voted for a map and a tier. Every screen shows it; the host decides. A vote the camp could
    // not set out for is not counted, and the guest is put back in step.
    if (scene.loaded || typeof f.map !== 'string' || !Number.isInteger(f.tier)) return;
    if (!ui.canVote(f.map, f.tier)) return S.guests.get(seat)?.send({ t: 'votes', votes: S.votes });
    const was = S.votes[seat];
    if (was?.map === f.map && was.tier === f.tier) return;
    S.votes[seat] = { map: f.map, tier: f.tier };
    shareVotes(seat);
    ui.voted(seatName(seat), f.map, f.tier);
  }
  else if (f.t === 'act') {
    // A guest's menus can change the run in two places only: out in the world, where it is their own hero's gear,
    // and at the camp everyone is looking at. Not from a pause, a ready screen or a lost-attempt screen.
    const inWorld = scene.loaded && !scene.paused;
    if (!G.save?.run || !f.act || (!inWorld && S.screen?.s !== 'camp')) return;
    if (ui.applyAct(f.act, inWorld, seat)) ui.runChanged();
  } else if (f.t === 'pause') takePause(f, seat);
  else if (f.t === 'controls') {
    const rh = G.save?.run?.heroes[seat];
    if (rh && (f.m === 'mouse' || f.m === 'facing')) profileOf(rh).controls = f.m;
  }
}

/**
 * Host: the guest in `seat` has changed their own hero at the camp: a starter kit, a pin, an upgrade, their controls.
 * Nothing a guest's browser says about renown or upgrades is taken on trust. The host buys, with its own rules
 * and from its own copy of the hero, each upgrade level and each re-roll the guest says it bought; a level that
 * cannot be bought (too dear, locked, unknown) is not granted. Pins and the kit pass through the host's own checks.
 * If the guest's screen then disagrees with the host's hero, it is sent the camp again.
 */
function takeProfile(seat: number, idx: number, p: HeroProfile): void {
  const s = G.save;
  const old = s?.heroes[idx];
  if (!s || !old || idx !== S.seats[seat] || scene.loaded || !p || typeof p !== 'object') return;
  const next: HeroProfile = JSON.parse(JSON.stringify(old));
  s.heroes[idx] = next;
  const wants = (p.upgrades && typeof p.upgrades === 'object' ? p.upgrades : {}) as Record<string, number>;
  // an upgrade may wait on another, so keep buying until a whole pass buys nothing
  for (let bought = true; bought; ) {
    bought = false;
    for (const id of Object.keys(wants)) {
      if (!UPGRADE[id] || !Number.isInteger(wants[id]) || (next.upgrades[id] ?? 0) >= wants[id]) continue;
      if (buyUpgrade(next, id)) bought = true;
    }
  }
  const rerolls = p.rerolls?.at === s.runsPlayed && Number.isInteger(p.rerolls.n) ? p.rerolls.n : 0;
  while (rerollCount(s, next) < rerolls && rerollKit(s, idx)) {
    /* each one is paid for from the host's copy */
  }
  if (p.controls === 'mouse' || p.controls === 'facing') next.controls = p.controls;
  if (Array.isArray(p.pins)) next.pins = p.pins.filter((id) => typeof id === 'string');
  next.pins = pinsOf(s, idx);
  if (Array.isArray(p.kit) && !s.run) next.kit = [0, 1, 2, 3].map((i) => (typeof p.kit[i] === 'string' ? p.kit[i] : null));
  trimKit(s, idx);
  saveNow();
  ui.campChanged(); // the host's camp shows the guest's hero as it now is
  const levels = (x: HeroProfile) => Object.entries(x.upgrades ?? {}).filter(([, n]) => n).sort(([a], [b]) => a.localeCompare(b));
  const same = (x: HeroProfile) => JSON.stringify([x.renown, levels(x), x.kit, x.pins ?? [], x.rerolls?.at === s.runsPlayed ? x.rerolls.n : 0]);
  const link = S.guests.get(seat);
  if (link && same(next) !== same(p)) sendSetup(seat, link); // put the guest back in step
}

/** Ends co-op across browsers on this side, telling every guest why. Safe to call when there is none. */
function endSession(why: string): void {
  if (G.role === 'guest') return;
  send({ t: 'bye', why });
  const links = [...S.guests.values()];
  S.guests.clear();
  setTimeout(() => links.forEach((l) => l.close()), 300); // give the goodbye time to leave
  S.room?.close();
  S.room = null;
  S.screen = null;
  S.hosting = null;
  S.open = false;
  S.note = '';
  S.choice = '';
  S.votes = [];
  S.campSent = '';
  S.seats = [];
  S.ready = [];
  if (scene) sync.stopHost();
  G.role = 'solo';
}

// ---- guest

/** The title screen's "Join a co-op game": asks for the host's code and waits to be let in. */
export function joinLobby(): void {
  // One try at joining. Cancelling ends it for good: whatever it had opened is shut, and nothing it does later counts.
  let attempt: { opening: Opening | null; link: Transport | null; over: boolean } | null = null;
  const back = () => {
    const a = attempt;
    attempt = null;
    if (a) {
      a.over = true;
      a.opening?.close();
      a.link?.close();
      if (S.link === a.link) S.link = null;
    }
    ui.titleScreen();
  };
  const draw = (state: 'ask' | 'trying' | 'in', code: string, note: string) => ui.joinScreen({ state, code, note, join, cancel: state === 'in' ? () => leaveGame() : back });
  const join = (code: string) => {
    const a = (attempt = { opening: null as Opening | null, link: null as Transport | null, over: false });
    draw('trying', code, '');
    joinRoom(code, {
      open: (t) => {
        if (a.over) return t.close(); // cancelled while the link was opening
        a.link = S.link = t;
        S.code = code;
        t.onMessage = (raw) => !a.over && guestMessage(raw as FlowMsg, () => draw('in', code, ''), (why) => draw('ask', code, why));
        t.onClose = () => !a.over && hostGone('The connection to the host was lost.');
        t.send({ t: 'hello', v: NET_VERSION, ...(lastSeat(code) > 0 ? { seat: lastSeat(code) } : {}) });
      },
      error: (msg) => !a.over && draw('ask', code, msg),
    }).then((o) => {
      if (a.over) o.close(); // cancelled before the search had even been set up
      else a.opening = o;
    });
  };
  draw('ask', '', '');
}

/**
 * The seat this tab last had in the room with this code, or 0. A player who drops out and joins again asks for it,
 * so they come back to their own hero and not whichever seat happens to be free first.
 */
function lastSeat(code: string): number {
  try {
    return Number(sessionStorage.getItem(`campfire-crawl.seat.${code}`)) || 0;
  } catch {
    return 0;
  }
}

function keepSeat(): void {
  try {
    sessionStorage.setItem(`campfire-crawl.seat.${S.code}`, String(G.seat));
  } catch {
    /* a browser that stores nothing: a player coming back takes the first free seat */
  }
}

/** A seat the host names, or 1 if what it sent is not one. */
const seatFrom = (v: unknown): number => (Number.isInteger(v) && (v as number) > 0 && (v as number) < MAX_HEROES ? (v as number) : 1);

function guestMessage(m: FlowMsg | sync.SyncMsg, joined: () => void, refused: (why: string) => void): void {
  if (!m || typeof m !== 'object') return; // not a message at all
  if (m.t === 'begin') ui.closeScreen();
  if (sync.receive(m)) return;
  const f = m as FlowMsg;
  if (f.t === 'hello') joined();
  else if (f.t === 'setup') {
    // The party is at the host's camp: this player has just joined, or the run has ended, or the host has left the
    // world. Here they set up their own hero and vote on the next run.
    if (!f.save || typeof f.save !== 'object') return;
    leaveRun();
    G.role = 'guest';
    G.seat = seatFrom(f.seat);
    G.slot = -1;
    G.save = { ...f.save, settings: G.save?.settings ?? newSave().settings };
    S.guestHero = Number.isInteger(f.hero) ? f.hero : -1;
    keepSeat();
    if (typeof f.note === 'string' && f.note) ui.toast(f.note.slice(0, 200), 'info');
    // a player reading the summary of the run goes to the camp from there
    if (ui.showing() !== 'summary') ui.hubScreen();
  } else if (f.t === 'look') {
    if (scene.loaded && applyAppearance(f.idx, f.look)) ui.runChanged();
  } else if (f.t === 'camp') {
    // Something changed at the host's camp. This player's own hero is theirs to set up: what they have chosen and
    // not yet heard back about is kept, and the host puts them back in step with `setup` if it disagrees.
    if (scene.loaded || !G.save || S.guestHero < 0 || !f.save || typeof f.save !== 'object' || !Array.isArray(f.save.heroes)) return;
    const mine = G.save.heroes[S.guestHero];
    G.save = { ...f.save, settings: G.save.settings };
    if (mine && G.save.heroes[S.guestHero]) G.save.heroes[S.guestHero] = mine;
    ui.campChanged();
  } else if (f.t === 'choice') {
    if (typeof f.map !== 'string' || !Number.isInteger(f.tier) || !Array.isArray(f.party)) return;
    const party = f.party.filter((x) => Number.isInteger(x));
    S.seats = party;
    ui.takeChoice({ map: f.map, tier: f.tier, party }, typeof f.by === 'string' ? f.by.slice(0, 40) : '');
  } else if (f.t === 'votes') {
    if (!Array.isArray(f.votes)) return;
    const votes = f.votes.map((v) => (v && typeof v === 'object' && typeof v.map === 'string' && Number.isInteger(v.tier) ? { map: v.map, tier: v.tier } : null));
    const by = Number.isInteger(f.by) ? f.by! : -1;
    S.votes = votes;
    // a vote of this player's own is shown already; someone else's gets a note
    const v = votes[by];
    if (v && by !== G.seat) ui.voted(seatName(by), v.map, v.tier);
    ui.campChanged();
  } else if (f.t === 'seats') {
    S.online = Array.isArray(f.on) ? f.on.filter((x) => Number.isInteger(x)) : [];
    S.keys = Number.isInteger(f.keys) ? f.keys : -1;
    ui.runChanged();
    ui.campChanged();
  } else if (f.t === 'refuse') {
    const link = S.link;
    S.link = null;
    link?.close();
    refused(f.why);
  } else if (f.t === 'start') {
    if (!f.save?.run) return; // nothing to load: a run that has ended is not started again
    S.votes = [];
    G.role = 'guest';
    G.seat = seatFrom(f.seat);
    keepSeat();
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
        return 'Waiting for the others...';
      });
    else if (f.s === 'story') {
      const piece = PIECES.find((p) => p.id === f.piece);
      if (piece) ui.storyScreen(piece, null, { over: () => send({ t: 'heard', piece: piece.id }) });
    } else if (f.s === 'camp') {
      f.honours?.forEach((honours, i) => { if (G.save?.heroes[i]) G.save.heroes[i].honours = honours; });
      ui.campScreen(f.index, null, f.rest);
    }
    else if (f.s === 'lost') ui.lostScreen(f.lost, null);
    else showSummary(f.sum, getMap(f.mapId, f.tier));
  } else if (f.t === 'pause') takePause(f);
  else if (f.t === 'bye') hostGone(typeof f.why === 'string' ? f.why : '');
}

/** Guest: the run is over. The host sends the camp next, and this player goes there from the summary. */
function showSummary(sum: RunSummary, def: MapDef): void {
  leaveRun();
  audio.music(null);
  audio.sfx(sum.won ? 'victory' : 'gameover');
  ui.summaryScreen(sum, def, () => ui.hubScreen());
}

/** Guest: leaves the host's world, if it is loaded here, and whatever screen lay over it. The link stays open. */
function leaveRun(): void {
  sync.stopGuest();
  if (!scene.loaded) return;
  ui.dropScreens();
  scene.unloadRun();
  showHud(false);
}

/** Guest: drops the link and everything of the host's that was loaded here. */
function leaveWorld(): void {
  const link = S.link;
  S.link = null;
  link?.close();
  leaveRun();
  showHud(false);
  G.save = null;
  G.role = 'solo';
  S.guestHero = -1;
  S.votes = [];
  S.online = [];
  S.keys = -1;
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

// Browsers all but stop a tab that is not showing. A hidden host would freeze the world for the guests; a hidden guest
// would leave their hero standing frozen, timers and all, while the monsters carried on. Either way: pause for everyone.
document.addEventListener('visibilitychange', () => {
  if (document.hidden && G.role !== 'solo' && (S.link || S.guests.size) && scene?.loaded && !scene.paused) ui.pauseScreen();
});
