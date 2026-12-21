// The page at /music.html: a place's music on its own, for listening to while it is being written.

import { audio, classicMusic, renderAir, renderMusic, renderSfx } from './audio/audio';
import type { Ambience, Mood, MusicTrack, Room } from './audio/manifest';
import { SCAPES } from './audio/scape';

const TRACKS: MusicTrack[] = ['hub', 'forest', 'cave', 'swamp', 'temple', 'graveyard', 'crypt', 'pass', 'fortress', 'harbour', 'belfry', 'waste', 'mausoleum', 'boss'];
const MOODS: Array<[Mood, string]> = [['calm', 'Calm'], ['fight', 'Fight'], ['camp', 'At a campfire']];
const ROOMS: Array<[Room, string]> = [['open', 'Open air'], ['stone', 'Stone walls']];

const state = { track: null as MusicTrack | null, old: false, mood: 'calm' as Mood, room: 'open' as Room, air: false, volume: 0.35 };

const app = document.getElementById('app')!;
const nowEl = document.getElementById('now')!;

function apply(): void {
  audio.unlock();
  audio.setVolumes(state.volume, 0.6);
  classicMusic(state.old);
  audio.room(state.room);
  audio.mood(state.mood);
  audio.music(state.track);
  audio.ambience(state.air && state.track && hasAir(state.track) ? (state.track as Ambience) : null);
  draw();
}

function group(title: string, buttons: string): string {
  return `<h2>${title}</h2><div class="row">${buttons}</div>`;
}

/** A button of a group. `on`: whether it is the one chosen; null for a button that does something and chooses nothing. */
function button(act: string, value: string, label: string, on: boolean | null, disabled = false): string {
  return `<button data-act="${act}" data-value="${value}"${on === null ? '' : ` aria-pressed="${on}"`}${disabled ? ' disabled' : ''}>${label}</button>`;
}

/** The camp and a boss have no air of their own. */
const hasAir = (track: MusicTrack | null): boolean => track !== 'hub' && track !== 'boss';

function draw(): void {
  // only a place that is picked and has no new version is held to its old loop
  const noNew = state.track !== null && SCAPES[state.track] === undefined;
  const old = state.old || noNew;
  const air = state.air && hasAir(state.track);
  // the page is drawn afresh, so whichever button the keyboard was on is found again afterwards
  const held = document.activeElement instanceof HTMLButtonElement && app.contains(document.activeElement) ? document.activeElement.dataset : null;
  app.innerHTML =
    group('Place', TRACKS.map((t) => button('track', t, `${t}${SCAPES[t] ? '<small>new</small>' : ''}`, state.track === t)).join('') + button('track', '', 'Stop', null, state.track === null)) +
    group('Version', button('old', '', 'New', !old, noNew) + button('old', '1', 'Old loop', old)) +
    group('Mood', MOODS.map(([m, label]) => button('mood', m, label, state.mood === m)).join('')) +
    group('Echo', ROOMS.map(([r, label]) => button('room', r, label, state.room === r)).join('')) +
    group('Air of the place', button('air', '', 'Off', !air, !hasAir(state.track)) + button('air', '1', 'Wind, birds, water', air, !hasAir(state.track))) +
    `<h2>Volume</h2><div class="row"><input type="range" min="0" max="1" step="0.01" value="${state.volume}" aria-label="Music volume" /></div>`;
  if (held) {
    const again = [...app.querySelectorAll<HTMLButtonElement>('button[data-act]')].find((b) => b.dataset.act === held.act && b.dataset.value === held.value);
    // a button that has just gone dead cannot take the keyboard: the first live one of its group does
    const live = again?.disabled ? [...app.querySelectorAll<HTMLButtonElement>(`button[data-act="${held.act}"]`)].find((b) => !b.disabled) : again;
    live?.focus();
  }
  nowEl.textContent =
    state.track === null
      ? 'Nothing is playing. Pick a place.'
      : `Playing ${state.track}, ${old ? 'old loop' : 'new version'}. The hub is always calm and the boss is always a fight, whatever mood is picked.`;
}

app.addEventListener('click', (ev) => {
  const el = (ev.target as HTMLElement).closest<HTMLButtonElement>('button[data-act]');
  if (!el || el.disabled) return;
  const value = el.dataset.value ?? '';
  switch (el.dataset.act) {
    case 'track':
      state.track = value ? (value as MusicTrack) : null;
      break;
    case 'old':
      state.old = value === '1';
      break;
    case 'mood':
      state.mood = value as Mood;
      break;
    case 'room':
      state.room = value as Room;
      break;
    case 'air':
      state.air = value === '1';
      break;
  }
  apply();
});
app.addEventListener('input', (ev) => {
  const el = ev.target as HTMLInputElement;
  if (el.type !== 'range') return;
  state.volume = Number(el.value);
  audio.setVolumes(state.volume, 0.6);
});

// for measuring a piece from the console: await renderMusic('forest', 'calm', 120) gives two minutes of it as a buffer
// await renderAir('swamp', 60) a minute of the air of a place, and await renderSfx('coin', 1) one sound, which starts a
// second into the buffer and has a second after that to ring in
Object.assign(window, { renderMusic, renderAir, renderSfx });

draw();
