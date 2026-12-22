// What monsters say to each other while they think nobody is listening (design document, section 10, "Overheard").
// The Woods, Mire, Graves, Pass and Waste each have their own voices. Slimes talk in pictures.
//
// Like the story (section 13), nothing here explains anything. A conversation reads as fantasy first; the deeper
// layers read a second way as well, and never say which.
import { IC } from '../art/manifest';

/** Who can hold a conversation with whom: monsters of one voice talk among themselves. */
export type Voice = 'outlaw' | 'slime' | 'marsh' | 'bones' | 'watch' | 'veiled';

/** What one bubble holds: words, a picture off the icon sheet, or a picture with a mark after it. */
export interface Said {
  text?: string;
  pic?: IC;
}

/** One line: which of the speakers says it (0, 1 or 2), and what. In words, `{0}` is the name of speaker 0, and so on. */
export type ChatLine = [who: number, said: string | Said];

export interface Chat {
  id: string;
  voice: Voice;
  /** The lowest difficulty tier it is heard on: a layer of the map, as the story counts them. Missing means 1. */
  layer?: number;
  /** This speaker has been beaten already in this run and has come back, as monsters in an unfinished section do. */
  back?: number;
  lines: ChatLine[];
}

/** A voice for each monster that talks, and how deep or light it is, as a multiple of the usual pitch. */
export const VOICE_OF: Record<string, { voice: Voice; pitch: number }> = {
  bandit: { voice: 'outlaw', pitch: 0.8 },
  archer: { voice: 'outlaw', pitch: 1.02 },
  marksman: { voice: 'outlaw', pitch: 0.94 },
  brute: { voice: 'outlaw', pitch: 0.62 },
  slime: { voice: 'slime', pitch: 2.05 },
  brood: { voice: 'slime', pitch: 1.6 },
  lizard: { voice: 'marsh', pitch: 0.89 },
  stalker: { voice: 'marsh', pitch: 0.76 },
  shaman: { voice: 'marsh', pitch: 1.17 },
  witch: { voice: 'marsh', pitch: 1.28 },
  skeleton: { voice: 'bones', pitch: 1.25 },
  boneknight: { voice: 'bones', pitch: 0.72 },
  caller: { voice: 'bones', pitch: 0.96 },
  prelate: { voice: 'bones', pitch: 0.66 },
  watchman: { voice: 'watch', pitch: 0.78 },
  bulwark: { voice: 'watch', pitch: 0.6 },
  stormcaller: { voice: 'watch', pitch: 1.1 },
  tempest: { voice: 'watch', pitch: 0.98 },
  glazier: { voice: 'veiled', pitch: 1.12 },
  master: { voice: 'veiled', pitch: 0.92 },
  bearer: { voice: 'veiled', pitch: 0.82 },
  knight: { voice: 'veiled', pitch: 0.64 },
};

/** The maps monsters talk on. Elsewhere nobody gathers, so nobody's hearing changes. */
export const CHAT_MAPS = ['map1', 'map2', 'map3', 'map4', 'map5'];

/** First words when the party finds a pair guarding the wayside chest. */
export const QUARRELS: Record<string, Chat> = {
  map1: { id: 'split', voice: 'outlaw', lines: [[0, 'Half the chest is mine!'], [1, 'Fine. Take the lid.'], [0, 'I meant the gold, {1}.']] },
  map2: { id: 'sunk', voice: 'marsh', lines: [[0, 'I fished it out. Mine.'], [1, 'I sank it first!'], [0, 'Then take the water.']] },
  map3: { id: 'inherit', voice: 'bones', lines: [[0, 'Over my dead body.'], [1, 'We’ve done that bit.'], [0, 'The chest stays shut.']] },
  map4: { id: 'backpay', voice: 'watch', lines: [[0, 'That chest is back pay.'], [1, 'Yours or mine?'], [0, 'Eleven years. Both.']] },
  map5: { id: 'lid', voice: 'veiled', lines: [[0, 'I saw it first.'], [1, 'You saw me see it.'], [0, 'In the lid. It counts.']] },
};

/** What the outlaws call each other. One is a monster's own for the whole run. */
export const NAMES = ['Gus', 'Mab', 'Odo', 'Pell', 'Wren', 'Tam', 'Hob', 'Nan', 'Brin', 'Ivo', 'Dag', 'Sal'];

/** No line is longer than this, so a bubble is never more than two short rows. */
export const LINE_MAX = 30;

const pic = (p: IC, text?: string): Said => ({ pic: p, text });

export const CHATS: Chat[] = [
  // ---- bandits: the first layer. Everyday talk
  { id: 'dogkey', voice: 'outlaw', back: 1, lines: [[0, 'Who gave the dog a key?'], [1, 'You did.'], [0, 'Again?']] },
  { id: 'fires', voice: 'outlaw', lines: [[0, 'Chief says no fires.'], [1, 'Chief has a fire.'], [0, 'Chief has a hall.']] },
  { id: 'baker', voice: 'outlaw', lines: [[0, 'What did you do, before?'], [1, 'Baker.'], [0, 'Miss it?'], [1, 'Every morning.']] },
  { id: 'wind', voice: 'outlaw', lines: [[0, 'Hear that?'], [1, "It's the wind."], [0, "It's always the wind."]] },
  { id: 'turns', voice: 'outlaw', lines: [[0, "Somebody's coming, I heard."], [1, 'They take turns.'], [0, "That's almost polite."]] },
  { id: 'feet', voice: 'outlaw', lines: [[0, 'My feet hurt.'], [1, "We haven't moved all day."], [0, "That's why."]] },
  { id: 'snore', voice: 'outlaw', lines: [[0, 'You snore.'], [1, "I don't sleep."], [0, '...Then who snores?']] },
  { id: 'boot', voice: 'outlaw', lines: [[0, 'Is that a slime on your boot?'], [1, "He's with me."]] },
  { id: 'nice', voice: 'outlaw', lines: [[0, "What if they're nice?"], [1, 'They have swords.'], [0, 'Nice people have swords.']] },
  { id: 'path', voice: 'outlaw', lines: [[0, 'Why do we guard this path?'], [1, 'Chief said to.'], [0, "Why'd he say?"], [1, 'Nobody asks.']] },
  { id: 'stew', voice: 'outlaw', lines: [[0, "What's for supper?"], [1, 'Stew.'], [0, "What's in it?"], [1, 'Best not to ask.']] },
  { id: 'spoon', voice: 'outlaw', lines: [[0, 'Who took my spoon?'], [1, 'Not me.'], [2, 'Not me.'], [1, "We're thieves, {0}."]] },
  { id: 'watch', voice: 'outlaw', lines: [[0, "I'm on watch."], [1, "No, I'm on watch."], [2, 'Then who is asleep?'], [0, '...The wolves.']] },
  { id: 'tune', voice: 'outlaw', lines: [[0, 'That tune again.'], [1, 'What tune?'], [0, 'You were humming it.']] },
  // one of them has been here before
  { id: 'twice', voice: 'outlaw', back: 1, lines: [[0, "Didn't that one kill you?"], [1, 'Twice.'], [0, 'And you came back?'], [1, 'Where else would I go?']] },
  // ---- the second layer: the same things keep turning up
  { id: 'woods', voice: 'outlaw', layer: 2, lines: [[0, 'I keep dreaming of woods.'], [1, 'We live in the woods.'], [0, 'Not these.']] },
  { id: 'again', voice: 'outlaw', layer: 2, lines: [[0, "They'll come again."], [1, 'They always do.'], [0, 'So do we.']] },
  { id: 'leaving', voice: 'outlaw', layer: 2, lines: [[0, 'Ever try just... leaving?'], [1, 'Once.'], [0, 'And?'], [1, 'Woke up here.']] },
  // ---- the third: things from early in one life, almost remembered
  { id: 'small', voice: 'outlaw', layer: 3, lines: [[0, 'Were you ever small?'], [1, "Don't remember."], [0, "Me neither. That's odd."]] },
  { id: 'angry', voice: 'outlaw', layer: 3, lines: [[0, "I'm not angry at them."], [1, 'No?'], [0, "I just can't stop."]] },
  { id: 'light', voice: 'outlaw', layer: 3, lines: [[0, 'Someone left a light on, once.'], [1, 'For you?'], [0, '...I think so.']] },

  // ---- lizardfolk
  { id: 'bait', voice: 'marsh', lines: [[0, 'Any bites?'], [1, 'Three.'], [0, 'Where?'], [1, 'Both ankles.']] },
  { id: 'catch', voice: 'marsh', lines: [[0, 'Caught a frog.'], [1, 'Have you told him?'], [0, 'He disagrees.']] },
  { id: 'ferry', voice: 'marsh', lines: [[0, 'The ferry is late.'], [1, 'The ferry is a reef.']] },
  { id: 'tide', voice: 'marsh', back: 0, lines: [[0, 'I washed up here again.'], [1, 'Same tide as last time?']] },
  { id: 'bell', voice: 'marsh', layer: 2, lines: [[0, 'Hear the bell under us?'], [1, 'Only when I hold my breath.']] },
  { id: 'shore', voice: 'marsh', layer: 3, lines: [[0, 'I knew a dry road once.'], [1, 'Where did it lead?'], [0, 'To our kitchen.']] },

  // ---- the dead
  { id: 'elbow', voice: 'bones', lines: [[0, 'Is that my elbow?'], [1, 'I was keeping it warm.']] },
  { id: 'wreath', voice: 'bones', lines: [[0, 'Someone left me flowers.'], [1, 'Who?'], [0, 'My handwriting.']] },
  { id: 'knees', voice: 'bones', lines: [[0, 'Stop rattling.'], [1, 'Those are your knees.'], [0, 'Oh. Carry on.']] },
  { id: 'assemble', voice: 'bones', back: 1, lines: [[0, 'All there this time?'], [1, 'Give me a minute.']] },
  { id: 'names', voice: 'bones', layer: 2, lines: [[0, 'They changed my stone.'], [1, 'Better spelling?'], [0, 'Later date.']] },
  { id: 'songbirds', voice: 'bones', layer: 3, lines: [[0, 'There were birds here.'], [1, 'You remember them too?']] },

  // ---- the garrison of the pass
  { id: 'relief', voice: 'watch', lines: [[0, 'When is the relief due?'], [1, 'Eleven years ago.'], [0, 'Any day, then.']] },
  { id: 'numb', voice: 'watch', lines: [[0, 'My arm has gone numb.'], [1, 'Put the shield down.'], [0, 'It will not go down.']] },
  { id: 'rain', voice: 'watch', lines: [[0, 'Looks like rain.'], [1, 'It always looks like rain.'], [0, 'Still. Looks like rain.']] },
  { id: 'password', voice: 'watch', lines: [[0, "What's the password?"], [1, 'Nobody ever comes.'], [0, 'Correct.']] },
  { id: 'statue', voice: 'watch', lines: [[0, 'That statue moved.'], [1, 'They do that.'], [2, 'Do not feed it.']] },
  { id: 'post', voice: 'watch', back: 1, lines: [[0, 'You left your post.'], [1, 'I was killed.'], [0, 'That is no excuse.']] },
  { id: 'orders', voice: 'watch', layer: 2, lines: [[0, 'Who gave the order?'], [1, 'To hold the pass?'], [0, 'I never saw a face.']] },
  { id: 'garden', voice: 'watch', layer: 3, lines: [[0, 'I held a gate shut, once.'], [1, 'This one?'], [0, 'A small one. A garden.']] },
  // ---- the veiled, who keep the mirrors of the waste
  { id: 'smudge', voice: 'veiled', lines: [[0, 'You missed a spot.'], [1, 'That is your face.'], [0, 'Polish it anyway.']] },
  { id: 'pane', voice: 'veiled', lines: [[0, 'My pane has a crack.'], [1, 'Turn it round.'], [0, 'It is round the back too.']] },
  { id: 'sand', voice: 'veiled', lines: [[0, 'More sand got in.'], [1, 'Melt it.'], [0, 'That is how this began.']] },
  { id: 'waved', voice: 'veiled', lines: [[0, 'Someone waved at me.'], [1, 'You were by the glass.'], [0, 'I waved back. To be safe.']] },
  { id: 'bead', voice: 'veiled', lines: [[0, 'My light went behind a wall.'], [1, 'And?'], [2, 'It went out. They always do.']] },
  { id: 'pieces', voice: 'veiled', back: 1, lines: [[0, 'You broke.'], [1, 'I was swept up.'], [0, 'You are short a piece.']] },
  { id: 'veil', voice: 'veiled', layer: 2, lines: [[0, 'Why do we wear the veil?'], [1, 'So he need not look.'], [0, 'At us? Or at him?']] },
  { id: 'looked', voice: 'veiled', layer: 3, lines: [[0, 'Someone used to look at me.'], [1, 'And then?'], [0, 'Then they looked away.']] },

  // ---- slimes: pictures
  { id: 'hearts', voice: 'slime', lines: [[0, pic(IC.HeartUI)], [1, pic(IC.HeartUI)], [0, pic(IC.HeartUI, '!')]] },
  { id: 'coin', voice: 'slime', lines: [[0, pic(IC.GoldUI, '?')], [1, '...'], [0, pic(IC.GoldUI, '!')]] },
  { id: 'sword', voice: 'slime', lines: [[0, pic(IC.Sword, '?')], [1, pic(IC.Sword, '!')], [0, '...']] },
  { id: 'song', voice: 'slime', lines: [[0, pic(IC.MusicOn)], [1, pic(IC.MusicOn)], [0, pic(IC.MusicOn)], [1, pic(IC.HeartUI)]] },
  { id: 'star', voice: 'slime', lines: [[0, pic(IC.Renown)], [1, '?'], [0, pic(IC.Renown, '!')], [1, '...']] },
];

/** What is said over one who was just felled beside them, before they look up: `{0}` is the fallen one's name. */
export const LOSS: Record<Voice, Said> = { outlaw: { text: '...{0}?' }, slime: { text: '?' }, marsh: { text: 'Under again?' }, bones: { text: 'Stay in one piece!' }, watch: { text: 'Man down!' }, veiled: { text: 'Mind the pieces!' } };

export const CHEST: Record<Voice, Said> = {
  outlaw: { text: 'Did you hear that?' },
  slime: pic(IC.GoldUI, '?!'),
  marsh: { text: 'That was our bait money.' },
  bones: { text: 'There goes my burial fund.' },
  watch: { text: 'That was the pay chest!' },
  veiled: { text: 'Seven years of bad luck!' },
};

/** How many speakers a conversation needs. */
export const castOf = (c: Chat): number => Math.max(...c.lines.map(([who]) => who)) + 1;

/** A line as it is shown, with each `{n}` replaced by that speaker's name. */
export function wordsOf(said: string | Said, names: string[]): Said {
  const s = typeof said === 'string' ? { text: said } : said;
  return s.text ? { ...s, text: s.text.replace(/\{(\d)\}/g, (_, n: string) => names[Number(n)] ?? 'you') } : s;
}

/**
 * The conversations a group could hold now: of its voice, for no more speakers than it has, from this tier's layer
 * or a shallower one, and one about coming back only where somebody has.
 */
export function chatsFor(voice: Voice, speakers: number, tier: number, anyBack: boolean): Chat[] {
  return CHATS.filter((c) => c.voice === voice && castOf(c) <= speakers && (c.layer ?? 1) <= tier && (c.back === undefined || anyBack));
}
