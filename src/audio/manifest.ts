// The contract between the audio module and the rest of the game.

export type SfxName =
  | 'ui' // menu move / click blip
  | 'deny' // action not allowed
  | 'buy' // purchase
  | 'punch' // fist swing
  | 'swing' // weapon swing
  | 'shoot' // bow / knife release
  | 'fire' // fire bolt cast
  | 'frost' // frost nova
  | 'shatter' // a heavy blow breaking ice
  | 'explode' // bomb
  | 'dash' // dash boots
  | 'parry' // perfect block
  | 'block' // shield blocks a hit
  | 'hit' // hero hits a monster
  | 'thud' // the same, with a heavy weapon: lower, with a crunch under it
  | 'slam' // a fully charged blow lands
  | 'heave' // a heavy weapon is drawn back before it is swung
  | 'charged' // a held attack has reached its full charge
  | 'sizzle' // something burning spits and crackles
  | 'monsterDie'
  | 'hurt' // hero takes damage
  | 'death' // hero dies
  | 'pickup' // item picked up
  | 'coin'
  | 'heart'
  | 'key'
  | 'door' // door or gate opens
  | 'lever'
  | 'plate' // pressure plate clicks
  | 'push' // block scrapes
  | 'chest'
  | 'torch' // brazier lights
  | 'wrong' // puzzle mistake
  | 'solved' // puzzle solved jingle
  | 'secret' // secret found jingle
  | 'checkpoint' // campfire lit fanfare
  | 'rescue' // gold thread between heroes
  | 'life' // extra life gained
  | 'bossRoar'
  | 'phase' // boss phase broken
  | 'victory' // map complete fanfare
  | 'gameover' // run failed
  | 'turn' // next player's turn
  | 'splash' // something heavy hits the water
  | 'poison' // a hiss of gas: the hero is poisoned
  | 'zap' // a wisp's spark
  | 'crumble' // a floor starts to give way
  | 'valve' // water rushing after a sluice wheel turns
  | 'bones' // a skeleton clatters down into a heap
  | 'rise' // something heaves itself up: bones knitting, a ghoul out of its grave
  | 'lamp' // a soul lamp catches: a soft, cold chime
  | 'snuff' // a soul lamp goes out: a breath and a hiss
  | 'toll' // a deep bell
  | 'bellEast' | 'bellNorth' | 'bellWest' | 'bellSouth' // the four submerged bells
  | 'wail' // a ghost's cry
  | 'chime' // a shot rebounds off glass: one small, clear ping
  | 'pivot' // a mirror is turned on its brass pivot, and seats
  | 'sunlit' // a sun seal catches a beam and wakes: a warm note that rises as it comes
  | 'pop' // a log in the title screen's campfire pops and spits sparks
  // a footfall, by what is underfoot
  | 'stepGrass'
  | 'stepDirt'
  | 'stepStone'
  | 'stepWood'
  | 'stepMud'
  | 'stepWater'
  // traps at work: short and soft, because they come round again and again
  | 'spikesUp' // floor spikes come up
  | 'spikesDown' // and draw back
  | 'dart' // an arrow trap looses a dart
  | 'vent' // a gas vent starts to breathe out
  | 'gust' // a burst of wind crossing a ledge
  | 'thunder' // a storm's thunder: pitched up for a strike close by, down for one far off
  | 'settle' // the last monster of a section has fallen: three soft, rising notes, like a bird trying the air
  | 'purr' // the camp's cat, stroked
  | 'talk'; // somebody greets the hero with a murmur as a conversation opens: "hmm", "oh", "mm-hm"

/**
 * How a map's music is played: its quiet parts alone while nothing is wrong, every part while a fight is on, or the
 * tune by itself on a music box, beside a burning campfire.
 */
export type Mood = 'calm' | 'fight' | 'camp';

export type MusicTrack = 'hub' | 'forest' | 'cave' | 'swamp' | 'temple' | 'graveyard' | 'crypt' | 'pass' | 'fortress' | 'harbour' | 'belfry' | 'waste' | 'mausoleum' | 'boss';

/**
 * A continuous background sound, played under the music on the sound-effects volume: the title screen's fire, or the
 * air of a place (wind and birdsong, drips, frogs and crickets, water running in the dark, a cold wind and an owl, a
 * gale over a mountain pass, a draught moaning through a fortress, the swell in a drowned harbour, the still air of
 * its bell tower, a dry wind over a desert of glass, the hush of a hall of mirrors).
 */
export type Ambience = 'campfire' | 'forest' | 'cave' | 'swamp' | 'temple' | 'graveyard' | 'crypt' | 'pass' | 'fortress' | 'harbour' | 'belfry' | 'waste' | 'mausoleum';

/** One of the small sounds the air of a place makes that something on the screen can be seen to make (see critters.ts). */
export type AirSound = 'frog' | 'owl' | 'drip';

/**
 * Rain this heavy (0 to 1) sends the birds off: they stop singing, the ones on the grass fly, and the fireflies are
 * gone by the time it is reached. One number, so what is heard and what is seen change together.
 */
export const RAINED_OFF = 0.15;

/** How a place answers a sound: open air gives a short, faint tail, stone walls a long one. */
export type Room = 'open' | 'stone';

/**
 * When a story piece's phrase is heard, in seconds from the start of the piece: each note's start, so the words can
 * keep time with them, and when the last note has rung out.
 */
export interface VisionTimes {
  notes: number[];
  end: number;
  /**
   * How far into the piece the phrase is, in seconds. It is the phrase's own clock, not the wall's: it stops while
   * the page is hidden, as the sound does. Ask it several times a second.
   */
  now(): number;
}

export interface AudioApi {
  /** Create/resume the AudioContext. Safe to call repeatedly; must be called from a user gesture at least once. */
  unlock(): void;
  /**
   * Plays a sound effect. `vol` (0..1) plays it quieter, for one heard from a distance. `pitch` moves it up or down,
   * as a multiple: a deeper or a lighter voice.
   */
  sfx(name: SfxName, how?: { vol?: number; pitch?: number }): void;
  /** Switch looping music (cross-fades briefly). null stops music. Calling with the current track is a no-op. */
  music(track: MusicTrack | null): void;
  /** Changes how the map's music is played. The camp's music and a boss's are always played whole. */
  mood(mood: Mood): void;
  /** Fades a background sound in, or out with null. Like music, it waits for unlock() if there is no context yet. */
  ambience(name: Ambience | null): void;
  /** How near a burning campfire is, 0 (out of earshot) to 1 (beside it): it crackles louder the closer it is. */
  fire(near: number): void;
  /**
   * How hard it is raining for the listener, 0 (dry, or too far under a roof to hear it) to 1. Heard from indoors it is
   * dulled, as through a doorway.
   */
  rain(level: number, indoors: boolean): void;
  /**
   * The music box plays a phrase of the hidden theme, by number: whatever music is on sinks away, a low drone comes
   * up under a long echo, the phrase is played, and the music comes back after it. The times and the clock are
   * given even when nothing can be heard.
   */
  vision(phrase: number): VisionTimes;
  /**
   * Asks to be told each time the air of a place is about to make one of its small sounds, and in how many ms it
   * will be heard, so that what makes it can be shown making it. null stops the telling. Nothing is told while
   * there is no sound.
   */
  onAir(fn: ((what: AirSound, ms: number) => void) | null): void;
  /** Sets the echo of the place the listener stands in. */
  room(name: Room): void;
  /** Volumes 0..1. */
  setVolumes(music: number, sfx: number): void;
  getVolumes(): { music: number; sfx: number };
}
