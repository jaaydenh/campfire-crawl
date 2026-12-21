import type Phaser from 'phaser';
import type { Chat } from '../data/chatter';
import type { Marked } from './combinations';
import type { MonsterDef } from '../data/monsters';
import type { HeroCmd, HeroInput } from '../input';
import type { HeroStats } from '../run';
import type { Combo } from './sequence';
import type { Guard } from './guard';
import type { ShotLook } from './arms';
import type { ControlMode, GroundItem } from '../types';
import type { Obj } from './world';
import type { MonsterSpawn } from '../world/mapdef';

type Img = Phaser.GameObjects.Image;
type Arc = Phaser.GameObjects.Arc;

/**
 * A blow being drawn back before it is let go, or a charge being held: the slot and the item it is for, how long
 * the button has been down (ms), and whether it still is. `full` is set once the charge has been seen to fill.
 */
export interface Wind {
  slot: number;
  id: string;
  t: number;
  held: boolean;
  full: boolean;
}

export interface Hero {
  idx: number; // which of the run's heroes this is
  stats: HeroStats; // what their upgrades and equipment add up to
  input: HeroInput; // this frame's controls
  keys: boolean; // a second hero sharing this keyboard, played on the arrow keys: no mouse, so always facing controls
  remote: boolean; // played from another browser: `cmds` are the frames of controls it has sent and the host has yet to play
  cmds: HeroCmd[];
  seq: number; // the number of the last of those frames played
  ctl: ControlMode | null; // the control style the other browser says its player uses
  shown: number; // slots whose swing that browser has already drawn for the frame being played, one bit a slot
  shownAt: number[]; // by slot: the number of the last frame in which that browser said it had drawn the slot's blow itself
  credit: number; // ms of this hero's time the host will still play: it is earned as time passes here
  visible: Uint8Array; // the tiles this hero can see
  flow: Int16Array; // walking distance from every tile to this hero, for the monsters hunting them
  lastTile: number; // the tile they stood on last frame
  /** Co-op: they were at the fire when a partner went down. The camp will not open for them until they have stepped away and come back. */
  campHold: boolean;
  visionKey: number; // the tile their sight was last worked out from
  pushT: number; // ms spent leaning on a block
  wadeT: number; // ms until the next ripple in the mire
  lanternT: number; // ms until the Wisp Lantern strikes again
  lantern: Img | null;
  /** The skiff under a hero who is on the sound, and which way it last went: 0 right, 1 down, 2 left, 3 up. */
  boat?: Img | null;
  boatDir?: number;
  well?: { i: number; ms: number; arrived?: boolean };
  boatAt?: { x: number; y: number };
  wasRaging: boolean;
  rageTold: boolean; // the Berserker Charm explains itself once a turn
  sniffed: Set<string>; // secrets the Treasure Nose has already chimed for this turn
  prompt: string; // what the interact key would do here
  promptObj: Obj | null;
  offer?: Obj; // this hero heard the terms and has not walked away
  promptGround: GroundItem | null;
  x: number;
  y: number;
  kx: number; // knockback velocity
  ky: number;
  aim: number; // radians: where abilities go. Toward the cursor, or the facing with aim assist applied
  face: number; // radians: the way the hero faces. Follows the cursor, or the last movement when facing controls are on
  faceX: number; // movement keys the facing was last taken from
  faceY: number;
  faceT: number; // ms a diagonal has been held on only one of its keys
  aimHold: number; // ms the aim stays on an assisted target before it returns to the facing
  cd: number[]; // ms left per active slot
  cdMax: number[];
  combo?: Combo;
  iframes: number;
  slowT: number;
  turnT: number; // ms left dazzled by a pane bearer's flash: left is right, and right is left
  shardT?: number; // ms until a shard underfoot can cut again
  poisonT: number; // ms left poisoned: 1 damage a second, whatever the hero is wearing
  poisonTick: number;
  stoneT: number; // ms left as stone: nothing hurts or moves the hero
  safeX: number; // the last sound ground the hero stood on, to climb back to after a fall
  safeY: number;
  blocking: boolean;
  guard: Guard;
  dash: { x0: number; y0: number; x1: number; y1: number; t: number; dur: number } | null;
  wind: Wind | null; // the blow they are winding up or the charge they are holding
  moving: boolean;
  walkT: number; // ms of walking: it turns the walk cycle
  walkSeen: number; // walkT when the sprite was last posed
  walkedAt: number; // the scene's clock when walkT last moved: a while after it stops, the hero stands
  quietAt: number; // the scene's clock when they last did anything at all: left alone long enough, they rest (see REST)
  cdSeen: number[]; // `cd` and `aim` when the sprite was last posed: a cooldown that has grown or an aim that has moved is something done
  aimSeen: number;
  fire: { x: number; y: number } | null | undefined; // the fire they are resting beside, null for none; not looked for yet while undefined
  lx: number; // pixels their sprite leans away from where they stand, into a blow or back from a shot: for the eye only
  ly: number;
  dead: boolean;
  spr: Img;
  shield: Img;
  gustT?: number; // ms for which the wind cannot move them: just hauled back onto a ledge, they have hold of it
  blownAt?: number; // the scene's clock when the wind last moved them, so a fall can be put down to it
  stormN?: number; // Eye of the Storm: blows landed since the last bolt it called
  mailT?: number; // Mirror Mail: the scene's clock when it can next throw a shot back
}

/** A counterattack opening is distinct from recovery after an ordinary attack. */
export function exposeBoss(b: BossState, ms: number): void {
  b.mode = 'stun';
  b.t = b.opening = ms;
}

export interface BossState {
  opening?: number; // duration of the current stun, for the broken guard above the boss
  phase: number;
  mode:
    | 'idle' | 'walk' | 'stun' | 'recover' | 'break'
    // the Bandit Chief
    | 'cleaveWind' | 'chargeWind' | 'charge' | 'throwWind' | 'whirlWind' | 'slamWind' | 'leapWind' | 'leap'
    // the Drowned Priest
    | 'boltWind' | 'geyserWind' | 'surgeWind' | 'poolWind' | 'waveWind' | 'sink' | 'rise'
    // the Pale Sexton
    | 'sweepWind' | 'bonesWind' | 'handsWind' | 'veilWind' | 'reapWind' | 'reap' | 'stormWind' | 'storm'
    // the Storm Warden
    | 'bashWind' | 'maulWind' | 'lineWind' | 'crossWind' | 'brace'
    // the Sunken Bell
    | 'tollWind' | 'echoWind' | 'pealWind' | 'undertone'
    // the Silvered Regent
    | 'discWind' | 'answerWind';
  answers?: number; // answers started by the Sunken Bell in this phase
  t: number;
  ang: number;
  chargeCd: number;
  throwCd: number;
  whirlCd: number;
  chain: number;
  // attacks added on the higher difficulty tiers
  slamCd: number;
  leapCd: number;
  sx: number; // leap: where it starts
  sy: number;
  tx: number; // and where it lands
  ty: number;
  // the Drowned Priest
  cd: Record<string, number>; // ms until each of his spells is ready again
  marks: { x: number; y: number; r: number }[]; // where his geysers are about to burst
  near: number; // ms the hero has been right on top of him
  wave: { side: number; gap: number }; // the wall of water he is calling: which side it comes from and where its gap is
  // the Pale Sexton
  veil: number; // ms left of the dark he has drawn round him: nothing hurts him in it, until soul light strips it off
  told: boolean; // the party has been told what the veil is, this time
  // the Storm Warden
  guard?: number; // the way he holds his tower shield, radians: blows from that side are turned while he walks or stands braced
  gale?: { dir: 1 | -1; warn: number; lead: number; t: number; len: number; again: boolean } | null; // the wind he has called across the hall: which way it blows (1 is east), ms until it starts and how long that warning is in all, ms it has blown and will blow, and whether it has still to turn round
  lines?: { x: number; y: number; a: number; len: number }[]; // strips of floor his lightning is about to run along
  queue?: number; // how many more lines this casting has in it
  fences?: { x: number; y: number; a: number; len: number; t: number; tick: number }[]; // tier 3: lines that stay live, with the ms each has left
  pillars?: { x: number; y: number; wind: number; t: number; tick: number }[]; // pillars the storm has struck or is about to: ms until the bolt, then ms it stays live
  liveT?: number; // ms until the storm picks its next pillar
  // the Silvered Regent
  seam?: 'x' | 'y' | 'both'; // the way his hall is mirrored now: he stands where the hero he is after would be seen in it
  answer?: { x: number; y: number; shot: boolean } | null; // the blow he is about to give back: where it came from, and whether it was a shot
  answerCd?: number; // ms until he can answer another
  turnT?: number; // tier 3: ms until the seam next swings round, and for how long it has been seen coming
  turnTo?: 'x' | 'y' | 'both'; // and the way it will lie then
}

/**
 * Two or three monsters stood together, talking while they think nobody is listening (see chatter.ts). They hear less
 * than they would alone, and what one of them notices, they all notice.
 */
export interface Huddle {
  mons: Mon[];
  /** Where each of them stands, in the order of `mons`. */
  spots: { x: number; y: number }[];
  /** What each is called, for the ones that have names. */
  names: Map<Mon, string>;
  /** Pending first conversation, consumed once by pickChat. */
  opening?: Chat;
  /** The conversation they are in the middle of, and who is speaking each part. */
  chat: Chat | null;
  cast: Mon[];
  /** The line being said, and the ms until the next one. */
  line: number;
  t: number;
  /** ms until they have something new to say. */
  rest: number;
  /** ms until those left look up, after one of them was felled before any of them had noticed anyone. */
  shock: number;
  /** The number its bubbles go by. */
  id: number;
}

export interface Mon extends Marked {
  thrownBy?: Hero;
  role?: MonsterSpawn['role'];
  elite?: import('./elites').Elite;
  usedTrait?: boolean;
  heralded?: boolean;
  spawnId: string | null; // null for hatched and summoned monsters
  def: MonsterDef;
  x: number;
  y: number;
  kx: number;
  ky: number;
  hp: number;
  maxHp: number;
  r: number;
  state: 'idle' | 'chase' | 'windup' | 'attack' | 'recover' | 'flee' | 'down'; // down: a skeleton lying in a heap, waiting to get up
  t: number; // state timer, ms
  cd: number; // attack cooldown, ms
  hitCd: number; // contact damage cooldown, ms
  alerted: boolean;
  target: Hero | null; // the hero it is after: the one that woke it, or whoever hit it last
  burnBy: Hero | null; // whose fire and whose poison it is carrying: their damage bonus applies to each tick
  poisonBy: Hero | null;
  lostT: number;
  slowT: number;
  slowTrail?: { x: number; y: number; at: number }[];
  stunT: number; // ms left stunned by a melee hit: it cannot walk, attack or wind up, but knockback still shoves it
  chain: number; // lunges already made in the current run of lunges
  burnT: number; // ms left burning: it takes a little damage every tick
  burnTick: number; // ms until the next tick of burn damage
  poisonT: number; // ms left poisoned, the same way
  poisonTick: number;
  downT: number; // ms until a fallen skeleton gets up
  rose: boolean; // it has got up once already: the next time it falls, it stays down
  bareT: number; // ms a shade stays stripped of its dark, wherever it stands
  dragT: number; // ms left in the Pale Lantern's cold light: it walks slower
  sx: number; // a leap: where it started
  sy: number;
  orbit?: number; // a shardling: which way round its quarry it walks, 1 or -1
  shed?: number; // a shardling: how far it has walked since it last shed
  aid: Mon | null; // a spell in the making: the ally a shaman is about to mend, or the bones a gravecaller is about to raise
  flashT: number;
  uppercut?: boolean; // visual lift during recoil
  flatten?: boolean; // extra compression during a club hit
  stopT: number; // ms left held still by the blow that has just landed: the pause that gives a hit its weight
  reelT: number; // ms left reeling from a blow: it leans the way the blow was going. For the eye only
  reelX: number; // the way that blow was going
  reelY: number;
  dripT: number; // ms until a badly hurt one next drips
  shedT: number; // ms until a burning monster sheds another ember
  flame: Img | null; // the flame that stands on it while it burns
  glow: Arc | null; // and the firelight it throws on the ground
  face: number; // 1 right, -1 left
  dirX: number;
  dirY: number;
  homeX: number;
  homeY: number;
  wanderT: number;
  wx: number;
  wy: number;
  anim: number;
  seed: number; // per-monster phase offset
  parent: Mon | null;
  children: number;
  dead: boolean;
  boss: BossState | null;
  spr: Img;
  mark: Img | null; // "!" shown briefly when it notices the hero
  doze: boolean; // it sleeps where it was put until it notices someone, and does not wander
  startle: number; // ms left of the little jump it gives on noticing someone
  zT: number; // ms until the next "z" drifts up from it while it sleeps
  chat: Huddle | null; // the others it stands talking with, until any of them notices a hero
  trait?: import('./temper').Trait;
  surprised?: boolean;
  talkT: number; // ms left of the bob it gives as it starts to speak
  pane?: number; // blows the pane of glass it carries can still take. 0 once it is broken
  glass?: Obj; // a reflection: the looking-glass it stepped out of
  beamT?: number; // ms until a sunbeam it stands in burns it again
}

export interface Proj {
  kills?: number;
  x: number;
  y: number;
  vx: number;
  vy: number;
  r: number;
  dmg: number;
  owner: Hero | null; // the hero who fired it; null for a monster's or a trap's
  archer?: Mon; // only arrows fired by an archer can be turned back by a shield
  trap: boolean; // an arrow trap's: how hard it hits depends on who it hits
  life: number; // ms
  pierce: boolean; // passes through monsters, hitting each once
  look?: ShotLook; // a hero's shot: what it leaves in the air, and the sparks it strikes
  trail?: number; // ms until it next leaves something in the air
  /** A thrown weapon that returns: `t` is the ms left flying out, `slot` the slot it was thrown from. */
  back?: { t: number; slot: number; turned: boolean };
  fire: boolean; // bursts and lights braziers
  web: boolean; // slows the hero
  poison: number; // ms of poison it leaves on what it hits
  spin: number; // radians per second
  knock: number; // how hard it shoves what it hits
  heavy: boolean; // loosed at full charge: it lands like a heavy blow, and staggers what it hits
  hit: Set<Mon>;
  spr: Img;
  bounces: number; // times it can still be thrown back off glass
  skips: number; // times it can still be thrown back off any other wall
  bounced: number; // times it has been thrown back so far
  glass?: boolean; // made of glass: a sliver, a bead, a disc. The Glazier's Apron halves what it does
  disc?: 'whole' | 'half'; // one of the Regent's discs. One that has rebounded breaks on him. `whole`: on tier 2 and up it splits in two at its first rebound
  /**
   * Co-op: a guest's own screen fired this shot for itself when the guest clicked, so the host does not send it
   * this sprite, only word of where the shot ended. `q` and `slot` say which click it was.
   */
  tag?: { seat: number; q: number; slot: number };
}

export interface Pickup {
  x: number;
  y: number;
  vx: number;
  vy: number;
  kind: 'coin' | 'heart' | 'arrows';
  value: number;
  age: number;
  spr: Img;
}

export interface Bomb {
  owner: Hero; // who threw it
  x: number;
  y: number;
  x0: number;
  y0: number;
  x1: number;
  y1: number;
  t: number; // ms since thrown
  spr: Img;
}

export const angDiff = (a: number, b: number) => {
  let d = a - b;
  while (d > Math.PI) d -= Math.PI * 2;
  while (d < -Math.PI) d += Math.PI * 2;
  return Math.abs(d);
};
