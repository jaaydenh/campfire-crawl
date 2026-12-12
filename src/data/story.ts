// The story, told in small pieces over many runs (design document, section 13). A piece is a few lines and one
// phrase of the hidden theme, played by the music box at a campfire. Nothing here says what anything means.
import type { RunState, SaveFile } from '../types';
import { tierDef } from './tiers';

export interface StoryPiece {
  id: string;
  map: string;
  /** The layer of its map the piece belongs to: the lowest tier it can be heard on. */
  layer: number;
  /** Which phrase of the hidden theme the music box plays with it. */
  phrase: number;
  /** Short enough to read aloud to everyone at the keyboard. */
  lines: string[];
}

/** Every piece, in the order it is told: for each map, the shallower layers first. The words are a first draft. */
export const PIECES: StoryPiece[] = [
  {
    id: 'map1:1:box',
    map: 'map1',
    layer: 1,
    phrase: 0,
    lines: ['The music box plays on, past the end of its tune.', 'Nobody at the fire has heard these notes before.', 'Someone is humming along.'],
  },
];

/** The first campfire of a run that may bring a piece: the one before it is left as it always was. */
export const STORY_FROM = 2;

const flag = (id: string): string => `story:${id}`;

/** A debug aid: `?story` in the address plays the map's first piece at every campfire, heard already or not. */
const FORCED = typeof location !== 'undefined' && new URLSearchParams(location.search).has('story');

/**
 * The piece the music box has for the party at this campfire, if any: the next one of this map that the save has not
 * heard, from this tier's layer or a shallower one. At most one in a run. A piece that is not heard is never lost: it
 * is still the next one at the next campfire, or on the next run.
 */
export function duePiece(save: SaveFile, run: RunState, index: number): StoryPiece | null {
  if (FORCED) return PIECES.find((p) => p.map === run.mapId) ?? null;
  if (index < STORY_FROM || run.flags.some((f) => f.startsWith(flag('')))) return null;
  const heard = save.story?.heard ?? [];
  const layer = tierDef(run.tier).tier;
  return PIECES.find((p) => p.map === run.mapId && p.layer <= layer && !heard.includes(p.id)) ?? null;
}

/** The party has heard a piece out: the save keeps it, and this run brings no other. */
export function hearPiece(save: SaveFile, run: RunState, piece: StoryPiece): void {
  const story = (save.story ??= { heard: [] });
  if (!story.heard.includes(piece.id)) story.heard.push(piece.id);
  if (!run.flags.includes(flag(piece.id))) run.flags.push(flag(piece.id));
}
