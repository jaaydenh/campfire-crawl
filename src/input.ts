// Keyboard and mouse state for the game world. Menus handle their own clicks.
import { VIEW_H, VIEW_W, type ControlMode } from './types';

export const input = {
  down: new Set<string>(),
  pressed: new Set<string>(), // went down since the last frame
  mx: VIEW_W / 2, // mouse position in game pixels
  my: VIEW_H / 2,
  buttons: [false, false, false],
  clicked: [false, false, false],
  endFrame() {
    this.pressed.clear();
    this.clicked = [false, false, false];
  },
  reset() {
    this.down.clear();
    this.pressed.clear();
    this.buttons = [false, false, false];
    this.clicked = [false, false, false];
  },
};

/** What each control style calls the three ability inputs, for the HUD and the menus. */
export const SLOT_KEYS: Record<ControlMode, string[]> = { mouse: ['L-click', 'R-click', 'Space'], facing: ['J', 'K', 'Space'] };

/** True while the input for an active slot is held. The mouse buttons work in both styles; J and K only when facing. */
export function slotHeld(i: number, mode: ControlMode): boolean {
  if (i === 2) return input.down.has('Space');
  return input.buttons[i === 0 ? 0 : 2] || (mode === 'facing' && input.down.has(i === 0 ? 'KeyJ' : 'KeyK'));
}

/** Movement keys as a direction: each axis is -1, 0 or 1. Either set of keys moves the hero unless `keys` names one. */
export function moveKeys(keys: 'both' | 'wasd' | 'arrows' = 'both'): { x: number; y: number } {
  const d = input.down;
  const on = (wasd: string, arrow: string) => ((keys !== 'arrows' && d.has(wasd)) || (keys !== 'wasd' && d.has(arrow)) ? 1 : 0);
  return { x: on('KeyD', 'ArrowRight') - on('KeyA', 'ArrowLeft'), y: on('KeyS', 'ArrowDown') - on('KeyW', 'ArrowUp') };
}

/**
 * One frame of one hero's controls, as plain data. The hero update reads only this, never the keyboard or mouse,
 * so in co-op the guest's can be sent to the host and played there.
 */
export interface HeroInput {
  mx: number; // movement keys: each axis is -1, 0 or 1
  my: number;
  cx: number; // the cursor, in world pixels: where mouse controls aim, and how far a throw goes
  cy: number;
  slots: [boolean, boolean, boolean]; // the input for each active slot is held
  interact: boolean; // the interact key went down this frame
}

/** One frame of a guest's controls on its way to the host: its number, how long the frame was (ms), and the controls. */
export interface HeroCmd {
  q: number;
  dt: number;
  i: HeroInput;
  /** Slots whose swing the guest's own screen has already shown for this frame, one bit a slot. Missing means none. */
  p?: number;
}

/** A frame with nothing pressed and the cursor at (cx, cy). */
export const idleInput = (cx: number, cy: number): HeroInput => ({ mx: 0, my: 0, cx, cy, slots: [false, false, false], interact: false });

/** The cursor has already been projected into world pixels by this player's camera. */
export function readHeroInput(mode: ControlMode, cursor: { x: number; y: number }, keys: 'both' | 'wasd' = 'both'): HeroInput {
  const { x, y } = moveKeys(keys);
  return { mx: x, my: y, cx: cursor.x, cy: cursor.y, slots: [slotHeld(0, mode), slotHeld(1, mode), slotHeld(2, mode)], interact: input.pressed.has('KeyE') };
}

/** What the keys of a second hero sharing this keyboard are called, for the menus. */
export const SECOND_KEYS = { move: 'Arrow keys', slots: [',', '.', '/'], interact: 'Right Shift' };

export function controlSign(mode: ControlMode, second: boolean): string {
  const slots = second ? SECOND_KEYS.slots : SLOT_KEYS[mode];
  const aim = second || mode === 'facing' ? 'Face your target to aim.' : 'Aim with the mouse.';
  return `${second ? SECOND_KEYS.move : 'WASD'} to move. ${aim} Use your three slots with ${slots.join('  ·  ')}. ${second ? SECOND_KEYS.interact : 'E'} interacts. Tab opens the pack. M shows the map.`;
}

/**
 * Co-op on one keyboard, until each player has their own browser: the controls of a second hero sharing this keyboard. Arrow keys move; the three slots are on the numpad's 1, 2 and 3
 * or on comma, full stop and slash; interact is the numpad's 0 or the right Shift. There is no cursor: (x, y) is where the hero stands.
 */
export function readSecondInput(x: number, y: number): HeroInput {
  const d = input.down;
  const m = moveKeys('arrows');
  const slot = (a: string, b: string) => d.has(a) || d.has(b);
  return { mx: m.x, my: m.y, cx: x, cy: y, slots: [slot('Numpad1', 'Comma'), slot('Numpad2', 'Period'), slot('Numpad3', 'Slash')], interact: input.pressed.has('Numpad0') || input.pressed.has('ShiftRight') };
}

const GAME_KEYS = new Set(['KeyW', 'KeyA', 'KeyS', 'KeyD', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space', 'KeyE', 'Tab', 'KeyI', 'KeyM', 'Escape', 'Slash']);

let surface: HTMLElement | null = null;
/** Where the pointer last was in the window, or null before it has moved over the page. */
let pointer: { x: number; y: number } | null = null;

/** Works out the game pixel under the pointer again: after it moves, or after the view or the stage changes under it.
 * Before the pointer has moved at all, it aims at the middle of the view. */
export function repoint(): void {
  if (!surface || !pointer) {
    input.mx = VIEW_W / 2;
    input.my = VIEW_H / 2;
    return;
  }
  const r = surface.getBoundingClientRect();
  input.mx = ((pointer.x - r.left) / r.width) * VIEW_W;
  input.my = ((pointer.y - r.top) / r.height) * VIEW_H;
}

export function initInput(gameEl: HTMLElement): void {
  window.addEventListener('keydown', (e) => {
    const t = e.target as HTMLElement | null;
    // a field or a dropdown keeps its own keys: arrows choose, Tab moves on, Space opens
    if (t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.tagName === 'SELECT')) return;
    if (GAME_KEYS.has(e.code)) e.preventDefault();
    // A menu can consume a press until keyup. Auto-repeat must not restore it.
    if (e.repeat) return;
    input.pressed.add(e.code);
    input.down.add(e.code);
  });
  window.addEventListener('keyup', (e) => input.down.delete(e.code));
  window.addEventListener('blur', () => input.reset());
  surface = gameEl;
  window.addEventListener('mousemove', (e) => {
    pointer = { x: e.clientX, y: e.clientY };
    repoint();
  });
  gameEl.addEventListener('mousedown', (e) => {
    if (e.button > 2) return;
    input.buttons[e.button] = true;
    input.clicked[e.button] = true;
    e.preventDefault();
  });
  window.addEventListener('mouseup', (e) => {
    if (e.button <= 2) input.buttons[e.button] = false;
  });
  window.addEventListener('contextmenu', (e) => e.preventDefault());
}
