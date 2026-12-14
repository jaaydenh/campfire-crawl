// The page at /music.html: a place's music on its own, for listening to while it is being written.

import { audio, classicMusic, renderMusic } from './audio/audio';
import type { Ambience, Mood, MusicTrack, Room } from './audio/manifest';
import { SCAPES } from './audio/scape';

const TRACKS: MusicTrack[] = ['hub', 'forest', 'cave', 'swamp', 'temple', 'graveyard', 'crypt', 'boss'];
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
  const air = state.air && state.track && state.track !== 'hub' && state.track !== 'boss' ? (state.track as Ambience) : null;
  audio.ambience(air);
  draw();
}

function group(title: string, buttons: string): string {
  return `<h2>${title}</h2><div class="row">${buttons}</div>`;
}

function button(act: string, value: string, label: string, on: boolean, disabled = false): string {
  return `<button data-act="${act}" data-value="${value}" aria-pressed="${on}"${disabled ? ' disabled' : ''}>${label}</button>`;
}

function draw(): void {
  const hasNew = state.track !== null && SCAPES[state.track] !== undefined;
  app.innerHTML =
    group('Place', TRACKS.map((t) => button('track', t, `${t}${SCAPES[t] ? '<small>new</small>' : ''}`, state.track === t)).join('') + button('track', '', 'Stop', false, state.track === null)) +
    group('Version', button('old', '', 'New', !state.old && hasNew, !hasNew) + button('old', '1', 'Old loop', state.old || !hasNew)) +
    group('Mood', MOODS.map(([m, label]) => button('mood', m, label, state.mood === m)).join('')) +
    group('Echo', ROOMS.map(([r, label]) => button('room', r, label, state.room === r)).join('')) +
    group('Air of the place', button('air', '', 'Off', !state.air) + button('air', '1', 'Wind, birds, water', state.air)) +
    `<h2>Volume</h2><div class="row"><input type="range" min="0" max="1" step="0.01" value="${state.volume}" aria-label="Music volume" /></div>`;
  nowEl.textContent =
    state.track === null
      ? 'Nothing is playing. Pick a place.'
      : `Playing ${state.track}, ${hasNew && !state.old ? 'new version' : 'old loop'}. Only the hub and the boss ignore the mood.`;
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

// for measuring a piece from the console: renderMusic('forest', 'calm', 120) gives two minutes of it as a buffer
(window as unknown as { renderMusic: typeof renderMusic }).renderMusic = renderMusic;

draw();
