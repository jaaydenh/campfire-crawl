// Sound settings shared by the HUD and the menus.
import { IC } from '../art/manifest';
import { audio } from '../audio/audio';
import { G } from '../core';
import { loadSlot, writeSlot } from '../save';

/** A host the game is only ever tested on: this computer, by any of its names. */
export const isLocalHost = (host: string): boolean => /^(localhost|127\.0\.0\.1|\[::1\]|.+\.localhost)$/i.test(host);

/**
 * Testing is quiet. On a local host every load starts with music and sound off, whatever the save
 * says, so the game can be reloaded all day without a tune starting each time. To hear it there,
 * add `?sound` to the address (kept across reloads), or press a music button (until the next load).
 * The hush never changes the save's own sound settings, so they are what a player gets everywhere else.
 */
let hushed = typeof location !== 'undefined' && isLocalHost(location.hostname) && !new URLSearchParams(location.search).has('sound');
export const soundHushed = (): boolean => hushed;

export const musicOn = (): boolean => !hushed && G.save?.settings.musicOn !== false;
/** The two-state icon shown inside every music toggle button. */
export const musicIcon = (): string => `<i class="ico" style="--i:${musicOn() ? IC.MusicOn : IC.MusicOff}"></i>`;
/** A music toggle for a menu screen; the screen maps data-act="music" to its handler. */
export const musicToggle = (): string => `<button class="btn ghost iconbtn" data-act="music" title="Music on / off" aria-label="Music on / off">${musicIcon()}</button>`;

/**
 * Pushes the save's sound settings to the audio engine. Music off keeps the chosen volume for when it comes back.
 * While testing is hushed, nothing is heard at all, even before a save is open.
 */
export function applyVolumes(): void {
  const st = G.save?.settings;
  if (hushed) audio.setVolumes(0, 0);
  else if (st) audio.setVolumes(st.musicOn === false ? 0 : st.music, st.sfx);
}

/**
 * Stores the local settings without saving the rest of the game: mid-section the save on disk
 * must stay at the last campfire, so only its settings are replaced.
 */
export function persistSettings(): void {
  if (!G.save) return;
  const disk = loadSlot(G.slot);
  if (!disk) return;
  disk.settings = { ...G.save.settings };
  writeSlot(G.slot, disk);
}

export function toggleMusic(): void {
  if (!G.save) return;
  audio.unlock();
  if (hushed) {
    // The first press while testing only lifts the hush: all sound comes back as the save has it,
    // and the save is neither changed nor written. A save with music off stays that way.
    hushed = false;
    applyVolumes();
    return;
  }
  G.save.settings.musicOn = !musicOn();
  applyVolumes();
  persistSettings();
}
