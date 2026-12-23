// Shared live state. Kept free of imports from the scene and UI so both can depend on it.
import type { SheetKey } from './art/manifest';
import type { RunHero, RunState, SaveFile } from './types';

export interface Hooks {
  toast(msg: string, kind?: 'good' | 'bad' | 'info' | 'tip'): void;
  dialog(name: string, lines: string[]): void;
  onCheckpoint(index: number): void;
  onHeroDeath(x: number, y: number): void; // turns: where the hero fell, in world pixels
  onAttemptLost(): void; // co-op: every hero is down
  onBossDefeated(): void;
  onBossPhase(phase: number): void;
  frame(): void; // HUD refresh, once per rendered frame
}

const noop = () => {};

export const G = {
  /** 'solo': one browser. 'host': this browser runs the game for a guest as well. 'guest': this browser shows the host's game. */
  role: 'solo' as 'solo' | 'host' | 'guest',
  /** With a host or guest role: which of the run's heroes this browser plays. */
  seat: 0,
  slot: 0,
  save: null as SaveFile | null,
  art: {} as Record<SheetKey, HTMLCanvasElement>,
  artUrl: {} as Record<SheetKey, string>,
  hooks: { toast: noop, dialog: noop, onCheckpoint: noop, onHeroDeath: noop, onAttemptLost: noop, onBossDefeated: noop, onBossPhase: noop, frame: noop } as Hooks,
};

// Both a guest and a disposable preview lack a local slot. A guest still has a host saving progress.
export const isTemporarySession = (): boolean => G.slot < 0 && G.role !== 'guest';
export const run = (): RunState => G.save!.run!;
/** The hero this screen plays: in one browser the hero whose turn it is, and across two, each browser's own. */
export const seatOf = (): number => (G.role === 'solo' ? run().active : G.seat);
export const activeHero = (): RunHero => run().heroes[seatOf()];
export const profileOf = (rh: RunHero) => G.save!.heroes[rh.profile];

/** Names in a sentence: "Ann", "Ann and Bo", "Ann, Bo and Cy". */
export const andList = (names: string[]): string => (names.length < 2 ? (names[0] ?? '') : `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}`);
