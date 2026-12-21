import { F, O, type SheetKey } from '../art/manifest';

export type MonsterAi = 'hopper' | 'lunger' | 'melee' | 'ranged' | 'flyer' | 'spitter' | 'leaper' | 'swimmer' | 'creeper' | 'wisp' | 'carom' | 'wake' | 'burner' | 'dazzler' | 'reflection' | 'generator' | 'boss' | 'bombard' | 'pincer' | 'arc' | 'pulse' | 'grapple';

export const flies = (def: MonsterDef): boolean =>
  def.ai === 'flyer' || def.ai === 'wisp' || def.ai === 'bombard' || def.ai === 'pulse';

export interface MonsterDef {
  id: string;
  name: string;
  desc: string;
  sheet: SheetKey | 'objects';
  ai: MonsterAi;
  hp: number;
  dmg: number;
  speed: number; // pixels per second
  aggro: number; // tiles
  radius: number; // pixels
  gold: [number, number];
  // What sets a variant apart from the monster it grows out of:
  scale?: number; // drawn this much larger
  split?: string; // hopper: bursts into two of these when it dies
  lunges?: number; // lunger: lunges in a row before it rests
  volley?: number; // ranged: arrows loosed at once, in a fan
  heavy?: boolean; // melee: a slower, wider, longer swing, and hard to stagger
  // Map 2:
  frame?: O; // generator: its frame on the objects sheet
  swims?: boolean; // shallow mire does not slow it, and rising water does not sweep it away. It still cannot cross deep water: nothing on foot can
  land?: number; // swimmer: speed multiplier on dry ground
  poison?: number; // ms of poison its hit leaves on the hero
  slows?: boolean; // its hit leaves the hero slowed
  thrust?: { from: number; reach: number; half: number; windup: number; recover: number; combo?: number }; // melee: a long, narrow spear thrust, `combo` in a row
  lurks?: boolean; // lies under the surface until the hero is close, showing only ripples
  bolt?: { frame: F; speed: number; reach: number }; // ranged: what it shoots instead of an arrow
  heals?: number; // ranged: HP it restores to a wounded ally near it instead of shooting
  cloud?: number; // leaves a poison cloud this many ms long where it dies
  sparks?: number; // wisp: sparks thrown outward by its burst
  // Map 3:
  lurkFx?: F; // lurks: what shows where it lies, the first of two frames. Missing means rings on the water
  revives?: { after: number; hp: number }; // falls into a heap of bones when beaten, and gets up once, `after` ms later, at this share of its health, unless the bones are struck first
  phases?: boolean; // flyer: passes through walls
  chill?: boolean; // its touch, or its bolt, leaves the hero slowed
  relentless?: boolean; // flyer: does not back off after it strikes
  shade?: boolean; // nothing hurts it outside soul light
  raises?: boolean; // ranged: stands a fallen skeleton near it back up at once, instead of shooting
  // Map 4:
  shove?: number; // its hit throws the hero this hard, further than a blow usually does
  guard?: boolean; // carries a shield: blows from the side of the hero it is after are turned, except while it swings, recovers or reels
  strike?: { r: number; wind: number }; // ranged: calls lightning down on where the hero stands, instead of shooting. `volley` is how many bolts
  // The Sunken Bell:
  sea?: boolean; // lives in the sound: it goes only where a skiff can, and never comes ashore
  rooted?: boolean; // nothing moves it
  // Map 5: nothing here attacks the way anything on another map does. Each has an `ai` of its own
  wake?: { ms: number; keeps?: boolean }; // wake: how long the shards it sheds lie where it walked. `keeps`: they lie until it dies, and go with it
  spot?: { n: number; speed: number; ms: number }; // burner: how many burning spots it walks after the hero at once, how fast they go and how long they last
  pane?: number; // dazzler: carries a pane of glass. Any shot that reaches it is sent back at whoever loosed it, and a blow breaks the pane and does no more. This many blows break it. Without it, it has no attack
  swaps?: boolean; // dazzler: it changes places with whoever its flash catches
  glances?: boolean; // a shot glances off its shell and flies on. Only a blow hurts it
}

/** HP of each boss phase. A boss's entry in the table below starts with the first. */
export const CHIEF_PHASES = [50, 55, 65];
export const PRIEST_PHASES = [48, 56, 66];
export const SEXTON_PHASES = [54, 62, 74];
/** A full boss: four phases to a mini-boss's three. */
export const WARDEN_PHASES = [52, 58, 66, 78];
export const BELL_PHASES = [64, 74, 86];
export const REGENT_PHASES = [56, 66, 78];

const defs: MonsterDef[] = [
  { id: 'slime', name: 'Slime', desc: 'Hops at you. Harmless alone, a nuisance in groups.', sheet: 'slime', ai: 'hopper', hp: 6, dmg: 3, speed: 34, aggro: 6, radius: 5, gold: [1, 3] },
  { id: 'bear', name: 'Honey Bear', desc: 'Sleeps by the grove chest. Slip past quietly or sidestep its heavy rush.', sheet: 'bear', ai: 'lunger', hp: 16, dmg: 5, speed: 55, aggro: 4, radius: 6, gold: [5, 8], scale: 1.25 },
  { id: 'wolf', name: 'Wolf', desc: 'Faster than you. Crouches, then lunges: sidestep it and strike while it recovers.', sheet: 'wolf', ai: 'lunger', hp: 8, dmg: 4, speed: 84, aggro: 8, radius: 5, gold: [2, 4] },
  { id: 'bandit', name: 'Bandit', desc: 'Winds up a heavy club swing. Step out of reach, then punish.', sheet: 'bandit', ai: 'melee', hp: 13, dmg: 5, speed: 52, aggro: 7, radius: 5, gold: [3, 6] },
  { id: 'archer', name: 'Bandit Archer', desc: 'Keeps its distance and shoots. Close in or use cover.', sheet: 'archer', ai: 'ranged', hp: 8, dmg: 4, speed: 46, aggro: 9, radius: 5, gold: [3, 6] },
  { id: 'bat', name: 'Cave Bat', desc: 'Swoops in erratic arcs. Fragile.', sheet: 'bat', ai: 'flyer', hp: 4, dmg: 2, speed: 88, aggro: 7, radius: 4, gold: [1, 2] },
  { id: 'spider', name: 'Cave Spider', desc: 'Spits webbing that slows you, then bites.', sheet: 'spider', ai: 'spitter', hp: 10, dmg: 4, speed: 48, aggro: 7, radius: 5, gold: [2, 5] },
  // Variants: only met on the higher difficulty tiers, where they take the place of some of the monsters above
  { id: 'brood', name: 'Brood Slime', desc: 'Bloated and slow. Bursts into two slimes when it dies.', sheet: 'brood', ai: 'hopper', hp: 12, dmg: 3, speed: 30, aggro: 6, radius: 6, gold: [3, 5], scale: 1.3, split: 'slime' },
  { id: 'dire', name: 'Dire Wolf', desc: 'Bigger and meaner. Lunges twice before it rests: sidestep both.', sheet: 'dire', ai: 'lunger', hp: 13, dmg: 5, speed: 88, aggro: 9, radius: 6, gold: [4, 7], scale: 1.2, lunges: 2 },
  { id: 'marksman', name: 'Bandit Marksman', desc: 'Looses three arrows in a fan. Slip between the shafts or get behind cover.', sheet: 'marksman', ai: 'ranged', hp: 10, dmg: 4, speed: 46, aggro: 10, radius: 5, gold: [5, 8], volley: 3 },
  { id: 'brute', name: 'Bandit Brute', desc: 'Slow, armoured and hard to stagger. His swing is wide and long: back right out of it.', sheet: 'brute', ai: 'melee', hp: 26, dmg: 7, speed: 40, aggro: 7, radius: 6, gold: [6, 10], scale: 1.3, heavy: true },
  // Map 2: the swamp and the sunken temple
  { id: 'toad', name: 'Bog Toad', desc: 'Sits, then leaps onto where you stand. Its slime is poison. Step out of the circle and strike while it squats.', sheet: 'toad', ai: 'leaper', hp: 11, dmg: 4, speed: 30, aggro: 7, radius: 6, gold: [3, 5], swims: true, poison: 3000 },
  { id: 'leech', name: 'Mire Leech', desc: 'Quick in the water, sluggish on land. Fights in swarms: lure them onto dry ground.', sheet: 'leech', ai: 'swimmer', hp: 4, dmg: 2, speed: 86, aggro: 7, radius: 4, gold: [1, 2], swims: true, land: 0.4, poison: 2000 },
  { id: 'wisp', name: "Will-o'-wisp", desc: 'Drifts close, flares, and bursts. Back away from the flare, then hit it before it blinks off.', sheet: 'wisp', ai: 'wisp', hp: 6, dmg: 4, speed: 58, aggro: 8, radius: 4, gold: [2, 4] },
  { id: 'lizard', name: 'Lizardfolk Spearman', desc: 'Thrusts a long way in a narrow line. Sidestep the spear, never back away from it.', sheet: 'lizard', ai: 'melee', hp: 15, dmg: 5, speed: 58, aggro: 8, radius: 5, gold: [4, 7], swims: true, thrust: { from: 34, reach: 44, half: 0.34, windup: 470, recover: 650 } },
  { id: 'shaman', name: 'Lizardfolk Shaman', desc: 'Throws hexes that poison, and mends its wounded friends. Kill it first.', sheet: 'shaman', ai: 'ranged', hp: 9, dmg: 3, speed: 46, aggro: 9, radius: 5, gold: [5, 8], swims: true, poison: 4000, bolt: { frame: F.Hex, speed: 112, reach: 170 }, heals: 5 },
  { id: 'drowned', name: 'Drowned Dead', desc: 'Lies under the water until you are close: watch for ripples. Slow, tough, and its grip leaves you sluggish.', sheet: 'drowned', ai: 'melee', hp: 19, dmg: 5, speed: 36, aggro: 3.2, radius: 5, gold: [4, 8], swims: true, slows: true, lurks: true },
  // Their variants on the higher tiers
  { id: 'bloat', name: 'Bloat Toad', desc: 'Swollen with gas. It leaves a cloud of poison where it dies: finish it and step back.', sheet: 'bloat', ai: 'leaper', hp: 16, dmg: 4, speed: 30, aggro: 7, radius: 7, gold: [5, 8], scale: 1.25, swims: true, poison: 3000, cloud: 3500 },
  { id: 'gravelight', name: 'Grave Light', desc: 'A wisp that has fed. Its burst throws sparks in every direction.', sheet: 'gravelight', ai: 'wisp', hp: 9, dmg: 4, speed: 62, aggro: 9, radius: 4, gold: [4, 7], sparks: 6 },
  { id: 'stalker', name: 'Marsh Stalker', desc: 'A lizardfolk veteran. It thrusts twice, turning between them: sidestep both.', sheet: 'stalker', ai: 'melee', hp: 22, dmg: 6, speed: 62, aggro: 9, radius: 5, gold: [6, 10], scale: 1.15, swims: true, thrust: { from: 36, reach: 46, half: 0.34, windup: 430, recover: 750, combo: 2 } },
  { id: 'witch', name: 'Mire Witch', desc: 'Throws three hexes in a fan and mends more than a shaman does.', sheet: 'witch', ai: 'ranged', hp: 12, dmg: 3, speed: 46, aggro: 10, radius: 5, gold: [7, 11], swims: true, poison: 4000, bolt: { frame: F.Hex, speed: 112, reach: 170 }, heals: 8, volley: 3 },
  // Map 3: the graveyard and the crypt
  { id: 'skeleton', name: 'Skeleton', desc: 'Falls into a heap of bones and gets up again a few seconds later. Strike the bones before they knit.', sheet: 'skeleton', ai: 'melee', hp: 12, dmg: 5, speed: 54, aggro: 7, radius: 5, gold: [3, 6], revives: { after: 4200, hp: 0.5 } },
  { id: 'ghoul', name: 'Ghoul', desc: 'Lies under heaped earth until you are close, then bursts out and lunges. Watch for graves that shift.', sheet: 'ghoul', ai: 'lunger', hp: 13, dmg: 5, speed: 80, aggro: 3.4, radius: 5, gold: [4, 7], lurks: true, lurkFx: F.Mound0 },
  { id: 'wraith', name: 'Wraith', desc: 'Drifts through walls as if they were not there. Its touch chills you to a crawl. It is frail: hit it as it comes.', sheet: 'wraith', ai: 'flyer', hp: 6, dmg: 4, speed: 80, aggro: 8, radius: 4, gold: [2, 5], phases: true, chill: true },
  { id: 'shade', name: 'Shade', desc: 'Nothing bites on it in the dark. Light a soul lamp and fight it in the glow.', sheet: 'gloom', ai: 'creeper', hp: 14, dmg: 5, speed: 34, aggro: 7, radius: 5, gold: [5, 9], shade: true, chill: true },
  { id: 'caller', name: 'Gravecaller', desc: 'Throws chilling curses, and stands fallen skeletons back up at once. Kill it first.', sheet: 'caller', ai: 'ranged', hp: 9, dmg: 3, speed: 46, aggro: 9, radius: 5, gold: [5, 8], chill: true, bolt: { frame: F.CurseBolt, speed: 108, reach: 168 }, raises: true },
  // Their variants on the higher tiers
  { id: 'boneknight', name: 'Bone Knight', desc: 'A skeleton in rusted mail. It gets up sooner, and whole.', sheet: 'boneknight', ai: 'melee', hp: 20, dmg: 6, speed: 50, aggro: 8, radius: 5, gold: [6, 10], scale: 1.15, revives: { after: 3000, hp: 1 } },
  { id: 'rotghoul', name: 'Rot Ghoul', desc: 'Its bite poisons, and it leaves a cloud of rot where it dies.', sheet: 'rotghoul', ai: 'lunger', hp: 18, dmg: 5, speed: 80, aggro: 3.4, radius: 6, gold: [6, 9], scale: 1.2, lurks: true, lurkFx: F.Mound0, poison: 2500, cloud: 3200 },
  { id: 'banshee', name: 'Banshee', desc: 'A wraith that does not back off after it strikes. It stays on you until it is dead.', sheet: 'banshee', ai: 'flyer', hp: 10, dmg: 5, speed: 88, aggro: 9, radius: 4, gold: [5, 8], phases: true, chill: true, relentless: true },
  { id: 'prelate', name: 'Bone Prelate', desc: 'Throws three curses in a fan, and raises the fallen as a gravecaller does.', sheet: 'prelate', ai: 'ranged', hp: 12, dmg: 3, speed: 46, aggro: 10, radius: 5, gold: [7, 11], chill: true, bolt: { frame: F.CurseBolt, speed: 108, reach: 168 }, raises: true, volley: 3 },
  // Map 4: the pass and the fortress
  { id: 'ram', name: 'Crag Ram', desc: 'Lowers its head and charges. Its butt throws you a long way: never stand between a ram and a drop.', sheet: 'ram', ai: 'lunger', hp: 11, dmg: 4, speed: 80, aggro: 8, radius: 5, gold: [3, 6], shove: 330 },
  { id: 'harpy', name: 'Harpy', desc: 'Rides the wind over chasm and crag alike, and swoops to claw. Frail: hit it as it comes in.', sheet: 'harpy', ai: 'flyer', hp: 6, dmg: 4, speed: 84, aggro: 8, radius: 4, gold: [2, 5] },
  { id: 'gargoyle', name: 'Gargoyle', desc: 'Sits as still as carved stone until you are close: watch for eyes that light. Tough, and it does not let go.', sheet: 'gargoyle', ai: 'flyer', hp: 15, dmg: 5, speed: 66, aggro: 3.2, radius: 5, gold: [5, 8], lurks: true, lurkFx: F.Perch0, relentless: true },
  { id: 'watchman', name: 'Watchman', desc: 'An empty suit of plate behind a tall shield. Blows from in front are turned: strike as it swings, or stagger it with something heavy.', sheet: 'watchman', ai: 'melee', hp: 14, dmg: 5, speed: 46, aggro: 7, radius: 5, gold: [4, 7], guard: true },
  { id: 'stormcaller', name: 'Stormcaller', desc: 'Calls lightning down on where you stand. Step out of the ring, and kill it first.', sheet: 'stormcaller', ai: 'ranged', hp: 9, dmg: 5, speed: 46, aggro: 9, radius: 5, gold: [5, 8], strike: { r: 13, wind: 900 } },
  // Their variants on the higher tiers
  { id: 'thunderram', name: 'Thunder Ram', desc: 'Bigger, and it charges twice before it rests: sidestep both.', sheet: 'thunderram', ai: 'lunger', hp: 17, dmg: 5, speed: 84, aggro: 9, radius: 6, gold: [5, 8], scale: 1.2, lunges: 2, shove: 360 },
  { id: 'fury', name: 'Storm Fury', desc: 'A harpy that does not back off after it strikes, and whose claws throw you.', sheet: 'fury', ai: 'flyer', hp: 10, dmg: 5, speed: 90, aggro: 9, radius: 4, gold: [5, 8], relentless: true, shove: 240 },
  { id: 'bulwark', name: 'Bulwark', desc: 'A watchman in heavier plate. Slow and hard to stagger, and its swing is wide and long: back right out of it.', sheet: 'bulwark', ai: 'melee', hp: 26, dmg: 7, speed: 38, aggro: 7, radius: 6, gold: [7, 11], scale: 1.25, heavy: true, guard: true },
  { id: 'tempest', name: 'Tempest', desc: 'Calls three bolts at once: one on you and two beside you.', sheet: 'tempest', ai: 'ranged', hp: 12, dmg: 5, speed: 46, aggro: 10, radius: 5, gold: [7, 11], strike: { r: 13, wind: 900 }, volley: 3 },
  // The Sunken Bell: the drowned town
  { id: 'gull', name: 'Wreck Gull', desc: 'Banks across your path and drops three shells in a row. Step off the trail of shadows.', sheet: 'gull', ai: 'bombard', hp: 6, dmg: 3, speed: 84, aggro: 7, radius: 4, gold: [1, 3] },
  { id: 'crab', name: 'Wrecker Crab', desc: 'Sidesteps to line up its claws, then snips twice. Slip behind it while the pincers close.', sheet: 'crab', ai: 'pincer', hp: 12, dmg: 5, speed: 65, aggro: 6, radius: 5, gold: [3, 5], swims: true },
  { id: 'eel', name: 'Sound Eel', desc: 'Stretches a live wire through the water. Row across its wake before it flashes, or land on a jetty.', sheet: 'eel', ai: 'arc', hp: 9, dmg: 4, speed: 82, aggro: 7, radius: 4, gold: [2, 4], swims: true, sea: true },
  { id: 'jelly', name: 'Chime Jelly', desc: 'Drifts on the sea air. Its stinging skirt reaches out in a ring. Stand close under the cap to strike.', sheet: 'jelly', ai: 'pulse', hp: 10, dmg: 4, speed: 45, aggro: 7, radius: 5, gold: [3, 5] },
  { id: 'hookhand', name: 'Hookhand', desc: 'A lost salvage diver. Sidestep the chain or get hauled into the path of the anchor.', sheet: 'hookhand', ai: 'grapple', hp: 17, dmg: 5, speed: 42, aggro: 7, radius: 6, gold: [5, 8], swims: true },
  // Map 5: the glass waste and the mausoleum
  { id: 'scarab', name: 'Glass Scarab', desc: 'Rolls itself into a ball and caroms off the walls, and never alone. It turns toward you only where it strikes one: watch the walls, not the scarab, and hit it when it stops to unroll.', sheet: 'scarab', ai: 'carom', hp: 5, dmg: 3, speed: 96, aggro: 7, radius: 4, gold: [1, 2] },
  { id: 'shardling', name: 'Shardling', desc: 'A walking heap of broken glass. It never comes at you: it walks round you, shedding, and what it sheds cuts whoever steps on it. Break it before the ring closes.', sheet: 'shardling', ai: 'wake', hp: 12, dmg: 4, speed: 64, aggro: 7, radius: 5, gold: [3, 6], wake: { ms: 3400 } },
  { id: 'glazier', name: 'Glazier', desc: 'Gathers the light in a glass and walks a burning spot after you. Keep moving, put something solid between you and the glazier, or stagger it: the spot goes out.', sheet: 'glazier', ai: 'burner', hp: 9, dmg: 4, speed: 46, aggro: 9, radius: 5, gold: [5, 8], spot: { n: 1, speed: 56, ms: 3200 } },
  { id: 'bearer', name: 'Pane Bearer', desc: 'Its pane sends every shot back at whoever loosed it, and when it glints it flashes: whoever is looking at it has left for right until their eyes clear. Look away from the glint. One blow breaks the pane, and without it the bearer has nothing.', sheet: 'bearer', ai: 'dazzler', hp: 14, dmg: 3, speed: 44, aggro: 7, radius: 5, gold: [4, 7], pane: 1 },
  { id: 'reflection', name: 'Reflection', desc: 'It steps out of a looking-glass and moves as you move, mirrored. No blow touches it. Walk it into a pit, onto raised spikes or through a sunbeam.', sheet: 'reflection', ai: 'reflection', hp: 1, dmg: 4, speed: 0, aggro: 0, radius: 5, gold: [0, 0] },
  // Their variants on the higher tiers
  { id: 'mirrorscarab', name: 'Mirror Scarab', desc: 'A scarab with a shell of mirror. Shots glance off it and fly on: it takes a blow to break one.', sheet: 'mirrorscarab', ai: 'carom', hp: 8, dmg: 3, speed: 100, aggro: 8, radius: 4, gold: [3, 5], glances: true },
  { id: 'prism', name: 'Prism', desc: 'A shardling of clear glass. What it sheds does not fade while it stands: break the prism and its whole wake goes with it.', sheet: 'prism', ai: 'wake', hp: 18, dmg: 4, speed: 64, aggro: 8, radius: 6, gold: [6, 9], scale: 1.2, wake: { ms: 3400, keeps: true } },
  { id: 'master', name: 'Master Glazier', desc: 'Walks two burning spots at once, one from either side of you. Do not let them meet.', sheet: 'master', ai: 'burner', hp: 12, dmg: 4, speed: 46, aggro: 10, radius: 5, gold: [7, 11], spot: { n: 2, speed: 56, ms: 3600 } },
  { id: 'knight', name: 'Mirror Knight', desc: 'Its pane is a mirror, and takes two blows to break. Whoever its flash catches it changes places with: you are standing where it stood, among its friends.', sheet: 'knight', ai: 'dazzler', hp: 24, dmg: 4, speed: 40, aggro: 7, radius: 6, gold: [7, 11], scale: 1.2, pane: 2, swaps: true },
  { id: 'inverse', name: 'Inversion', desc: 'A reflection turned right round: it goes left when you go right, and up when you go down. No blow touches it.', sheet: 'inverse', ai: 'reflection', hp: 1, dmg: 5, speed: 0, aggro: 0, radius: 5, gold: [0, 0] },
  { id: 'den', name: 'Wolf Den', desc: 'Wolves keep coming until the den is destroyed.', sheet: 'objects', ai: 'generator', hp: 28, dmg: 0, speed: 0, aggro: 9, radius: 7, gold: [8, 12], frame: O.Den },
  { id: 'nest', name: 'Spider Nest', desc: 'Hatches spiders until it is destroyed.', sheet: 'objects', ai: 'generator', hp: 28, dmg: 0, speed: 0, aggro: 9, radius: 7, gold: [8, 12], frame: O.Nest },
  { id: 'clutch', name: 'Leech Clutch', desc: 'A rotten log full of eggs. Leeches keep hatching until it is destroyed.', sheet: 'objects', ai: 'generator', hp: 30, dmg: 0, speed: 0, aggro: 9, radius: 7, gold: [9, 13], frame: O.Clutch },
  { id: 'coffin', name: 'Sunken Coffin', desc: 'The drowned keep climbing out of it until it is destroyed.', sheet: 'objects', ai: 'generator', hp: 34, dmg: 0, speed: 0, aggro: 9, radius: 7, gold: [10, 14], frame: O.Coffin },
  { id: 'grave', name: 'Restless Grave', desc: 'Skeletons keep climbing out of it until it is destroyed.', sheet: 'objects', ai: 'generator', hp: 32, dmg: 0, speed: 0, aggro: 9, radius: 7, gold: [10, 14], frame: O.GraveGen },
  { id: 'urn', name: 'Spirit Urn', desc: 'Wraiths keep seeping out of it until it is broken.', sheet: 'objects', ai: 'generator', hp: 34, dmg: 0, speed: 0, aggro: 9, radius: 7, gold: [11, 15], frame: O.Urn },
  { id: 'roost', name: 'Harpy Roost', desc: 'Harpies keep taking wing from it until it is destroyed.', sheet: 'objects', ai: 'generator', hp: 32, dmg: 0, speed: 0, aggro: 9, radius: 7, gold: [10, 14], frame: O.Roost },
  { id: 'rack', name: 'Armour Rack', desc: 'The storm keeps filling the suits on it until it is broken.', sheet: 'objects', ai: 'generator', hp: 36, dmg: 0, speed: 0, aggro: 9, radius: 7, gold: [11, 15], frame: O.Rack },
  { id: 'burrow', name: 'Scarab Burrow', desc: 'Scarabs keep boiling out of it until it is broken in.', sheet: 'objects', ai: 'generator', hp: 34, dmg: 0, speed: 0, aggro: 9, radius: 7, gold: [11, 15], frame: O.Burrow },
  { id: 'kiln', name: 'Annealing Kiln', desc: 'Shardlings keep climbing out of it until it is broken.', sheet: 'objects', ai: 'generator', hp: 38, dmg: 0, speed: 0, aggro: 9, radius: 7, gold: [12, 16], frame: O.Kiln },
  { id: 'chief', name: 'The Bandit Chief', desc: 'Lord of the cave. Cleaves, charges and hurls axes.', sheet: 'chief', ai: 'boss', hp: CHIEF_PHASES[0], dmg: 6, speed: 40, aggro: 30, radius: 10, gold: [40, 40] },
  { id: 'priest', name: 'The Drowned Priest', desc: 'Keeper of the sunken temple. Hurls water, calls geysers and floods his own sanctum: keep to dry ground.', sheet: 'priest', ai: 'boss', hp: PRIEST_PHASES[0], dmg: 6, speed: 26, aggro: 30, radius: 9, gold: [50, 50] },
  { id: 'bell', name: 'The Sunken Bell', desc: 'It hangs where it always hung. Count your blows. Dodge the red floor and find the quiet ring when the surf rises. Strike as the sound fades.', sheet: 'bell', ai: 'boss', hp: BELL_PHASES[0], dmg: 7, speed: 0, aggro: 30, radius: 10, gold: [55, 55], rooted: true },
  { id: 'sexton', name: 'The Pale Sexton', desc: 'Keeper of the crypt. He reaps, hurls bones and calls up the dead, and when he draws the dark round him only soul light will strip it off.', sheet: 'sexton', ai: 'boss', hp: SEXTON_PHASES[0], dmg: 6, speed: 36, aggro: 30, radius: 9, gold: [60, 60] },
  { id: 'warden', name: 'The Storm Warden', desc: 'Lord of Stormwatch. His tower shield turns every blow from in front, and he brings it round slowly. He calls a gale across his hall: shelter behind a pillar, or get behind him while he stands braced against it. When the shield goes down the storm comes in.', sheet: 'warden', ai: 'boss', hp: WARDEN_PHASES[0], dmg: 6, speed: 34, aggro: 30, radius: 10, gold: [80, 80] },
  { id: 'regent', name: 'The Silvered Regent', desc: 'He stands where your reflection would: across the seam of his hall from you, step for step. He never strikes first, and gives back every blow a beat later. His discs rebound off every wall, and one that has rebounded breaks on him: put your reflection in its way.', sheet: 'regent', ai: 'boss', hp: REGENT_PHASES[0], dmg: 6, speed: 46, aggro: 30, radius: 9, gold: [70, 70] },
];

export const MONSTERS: Record<string, MonsterDef> = Object.fromEntries(defs.map((d) => [d.id, d]));
/** What each generator hatches. */
export const GENERATOR_SPAWN: Record<string, string> = { den: 'wolf', nest: 'spider', clutch: 'leech', coffin: 'drowned', grave: 'skeleton', urn: 'wraith', roost: 'harpy', rack: 'watchman', burrow: 'scarab', kiln: 'shardling' };
export const BOSS_PHASES: Record<string, number[]> = { chief: CHIEF_PHASES, priest: PRIEST_PHASES, sexton: SEXTON_PHASES, warden: WARDEN_PHASES, bell: BELL_PHASES, regent: REGENT_PHASES };
/** What the party is told when a boss's guard breaks: one line for each break, in order. */
export const BOSS_LINES: Record<string, { short: string; breaks: string[]; help: string; beaten: string; ahead: string }> = {
  chief: { short: 'The Chief', breaks: ["The Chief's guard is broken", 'The Chief is enraged! His guard is broken again'], help: 'He calls for help!', beaten: 'The Bandit Chief is beaten.', ahead: "The Chief's hall lies ahead." },
  priest: { short: 'The Priest', breaks: ['The Priest falters and the water rises', 'The Priest howls and the sanctum floods'], help: 'The drowned answer him!', beaten: 'The Drowned Priest sinks for the last time.', ahead: 'The Drowned Sanctum lies ahead.' },
  bell: { short: 'The Bell', breaks: ['The Bell cracks, and its voice comes twice', 'The Bell splits, and answers sooner'], help: 'The tide brings company!', beaten: 'The Sunken Bell is silent.', ahead: 'The belfry lies ahead.' },
  sexton: { short: 'The Sexton', breaks: ['The Sexton staggers, and the graves stir', 'The Sexton shrieks and pulls the dark about him'], help: 'The dead answer him!', beaten: 'The Pale Sexton is laid to rest.', ahead: "The Sexton's hall lies ahead." },
  regent: { short: 'The Regent', breaks: ['The Regent cracks, and his seam turns', 'The Regent cracks through, and stands opposite you every way at once'], help: 'His court steps out of the walls!', beaten: 'The Silvered Regent falls in pieces, and every piece shows an empty hall.', ahead: "The Regent's chamber lies ahead." },
  warden: { short: 'The Warden', breaks: ['The Warden reels, and the storm in him burns brighter', 'The Warden hurls his shield aside', 'The Warden roars and the storm breaks into the hall'], help: 'The Watch answers him!', beaten: 'The Storm Warden falls, and the wind drops.', ahead: "The Warden's keep lies ahead." },
};
