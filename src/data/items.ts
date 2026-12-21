import { IC } from '../art/manifest';

export type ItemSlot = 'active' | 'passive';
export type ItemCat = 'offensive' | 'defensive' | 'utility';

export interface ItemDef {
  id: string;
  name: string;
  desc: string;
  slot: ItemSlot;
  cat: ItemCat;
  rarity: 0 | 1 | 2 | 3; // common, uncommon, rare, legendary
  icon: IC;
  cooldown: number; // ms
  charges?: number; // limited use when set
  ammo?: boolean; // charges are ammunition: the item is kept at zero and refills from pickups
  hold?: boolean; // works while the button is held
  price: number; // merchant gold
  kit: number; // Prowess to start a run with it: common 1-2, uncommon 3-4, rare 5-7, legendary 8-10
  starter: boolean; // in the item pool of a brand-new save
}

/** Blades can be sharpened, cut marked trees and pull wisps from shades. */
export const BLADES: ReadonlySet<string> = new Set(['sword', 'longsword', 'cleaver', 'ember', 'dawn', 'sickle', 'scythe', 'halberd', 'glasscutter']);

export const RARITY_NAMES = ['Common', 'Uncommon', 'Rare', 'Legendary'];

const defs: ItemDef[] = [
  // Offensive
  { id: 'fists', name: 'Fists', desc: 'Two quick punches and a rising uppercut. Stay close.', slot: 'active', cat: 'offensive', rarity: 0, icon: IC.Fists, cooldown: 320, price: 0, kit: 0, starter: false },
  { id: 'club', name: 'Club', desc: 'Heavy blows stun and shove foes. The third comes down in an overhead slam.', slot: 'active', cat: 'offensive', rarity: 0, icon: IC.Club, cooldown: 480, price: 30, kit: 2, starter: true },
  { id: 'sword', name: 'Short Sword', desc: 'Cut across, slash back, then step forward and shove foes away. Keep swinging to finish the sequence.', slot: 'active', cat: 'offensive', rarity: 0, icon: IC.Sword, cooldown: 380, price: 0, kit: 0, starter: false },
  { id: 'longsword', name: 'Longsword', desc: 'Long, wide slashes. The third sweeps even wider to catch foes on both sides.', slot: 'active', cat: 'offensive', rarity: 1, icon: IC.Longsword, cooldown: 380, price: 70, kit: 4, starter: false },
  { id: 'spear', name: 'Spear', desc: 'Tap for two quick jabs and a longer third thrust. Each pierces foes in a line. Hold to charge a lunge that reaches even further.', slot: 'active', cat: 'offensive', rarity: 1, icon: IC.Spear, cooldown: 520, price: 60, kit: 3, starter: true },
  { id: 'bow', name: 'Bow', desc: 'Looses arrows toward the cursor. Comes with 120 arrows; monsters sometimes drop more while it is equipped.', slot: 'active', cat: 'offensive', rarity: 0, icon: IC.Bow, cooldown: 620, charges: 120, ammo: true, price: 35, kit: 2, starter: true },
  { id: 'knives', name: 'Throwing Knives', desc: 'Very fast to throw. Limited supply.', slot: 'active', cat: 'offensive', rarity: 0, icon: IC.Knives, cooldown: 220, charges: 14, price: 20, kit: 1, starter: true },
  { id: 'firebolt', name: 'Fire Bolt', desc: 'Bursts on impact and lights braziers. Burns through poison gas, bursting the cloud.', slot: 'active', cat: 'offensive', rarity: 1, icon: IC.Firebolt, cooldown: 1100, price: 80, kit: 4, starter: false },
  { id: 'frost', name: 'Frost Nova', desc: 'Slows nearby foes for 3 seconds. Freezes soaked foes. A Club, Spade or Cleaver can shatter the frost for extra damage.', slot: 'active', cat: 'offensive', rarity: 2, icon: IC.Frost, cooldown: 4200, price: 110, kit: 6, starter: false },
  { id: 'bombs', name: 'Bombs', desc: 'Thrown, then explode. Break cracked walls. Limited supply.', slot: 'active', cat: 'offensive', rarity: 0, icon: IC.Bombs, cooldown: 900, charges: 5, price: 25, kit: 1, starter: true },
  { id: 'cleaver', name: "Chief's Cleaver", desc: 'A brutal, slow cleave with huge knockback and a long stun. Hold to wind it up, and let go at full charge to cleave all the way round you.', slot: 'active', cat: 'offensive', rarity: 2, icon: IC.Cleaver, cooldown: 680, price: 120, kit: 6, starter: false },
  { id: 'warbow', name: 'War Bow', desc: 'A tall bow with 120 arrows of its own; monsters sometimes drop more while it is equipped. Tap for a quick shot, or hold to draw it full: the arrow then flies through every monster in its path.', slot: 'active', cat: 'offensive', rarity: 1, icon: IC.WarBow, cooldown: 620, charges: 120, ammo: true, price: 75, kit: 4, starter: true },
  // Found only on the higher difficulty tiers. A rare has a second power; a legendary changes how its hero plays.
  { id: 'ember', name: 'Emberbrand', desc: 'A burning blade. Its wide slashes set monsters alight, and it lights braziers.', slot: 'active', cat: 'offensive', rarity: 2, icon: IC.Ember, cooldown: 400, price: 115, kit: 6, starter: false },
  { id: 'berserk', name: 'Berserker Charm', desc: 'Passive. +50% damage while at half health or less.', slot: 'passive', cat: 'offensive', rarity: 2, icon: IC.Berserk, cooldown: 0, price: 105, kit: 5, starter: false },
  { id: 'dawn', name: 'Dawnbreaker', desc: 'A blade of light. Every slash sends a wave flying on, through every monster in its path.', slot: 'active', cat: 'offensive', rarity: 3, icon: IC.Dawn, cooldown: 440, price: 220, kit: 8, starter: false },
  { id: 'kingsplitter', name: 'Kingsplitter', desc: "The Chief's own throwing axe. It cuts through everything on the way out and again on the way back. Catch it to throw again at once.", slot: 'active', cat: 'offensive', rarity: 3, icon: IC.Kingsplitter, cooldown: 1500, price: 200, kit: 8, starter: false },
  // Found in the Drowned Mire
  { id: 'blowpipe', name: 'Blowpipe', desc: 'Quick poisoned darts. Each one does little, but the poison keeps working.', slot: 'active', cat: 'offensive', rarity: 1, icon: IC.Blowpipe, cooldown: 420, price: 65, kit: 3, starter: false },
  { id: 'tide', name: 'Tidecaller', desc: 'Hurls foes back and leaves them soaked and slow. Follow with Frost Nova to freeze them in place.', slot: 'active', cat: 'offensive', rarity: 2, icon: IC.Tide, cooldown: 3200, price: 115, kit: 6, starter: false },
  { id: 'crown', name: 'The Drowned Crown', desc: "The Priest's crown. It opens a whirlpool at the cursor that drags monsters in, holds them and grinds them down.", slot: 'active', cat: 'offensive', rarity: 3, icon: IC.Crown, cooldown: 7000, price: 210, kit: 8, starter: false },
  // Found in Hollow Graves
  { id: 'spade', name: "Gravedigger's Spade", desc: 'A heavy swing with a long stun. What it kills is buried: bones it breaks do not get up. Hold to raise it, and let go at full charge to slam the ground.', slot: 'active', cat: 'offensive', rarity: 1, icon: IC.Spade, cooldown: 520, price: 70, kit: 4, starter: false },
  { id: 'javelin', name: 'Bone Javelins', desc: 'A hard throw that goes on through every monster in its path. Limited supply.', slot: 'active', cat: 'offensive', rarity: 1, icon: IC.Javelins, cooldown: 520, charges: 10, price: 55, kit: 3, starter: false },
  { id: 'sickle', name: "Reaper's Sickle", desc: 'A quick, wide cut. What it kills bursts, hurting everything that stands near.', slot: 'active', cat: 'offensive', rarity: 2, icon: IC.Sickle, cooldown: 330, price: 115, kit: 6, starter: false },
  { id: 'scythe', name: 'Harrow', desc: "The Sexton's scythe. It cuts all the way round you, and every kill readies the next sweep at once.", slot: 'active', cat: 'offensive', rarity: 3, icon: IC.Scythe, cooldown: 700, price: 215, kit: 9, starter: false },
  // Found in Stormwatch Pass
  { id: 'halberd', name: 'Watch Halberd', desc: 'A long cut that reaches a fifth further than a longsword, in a narrower arc.', slot: 'active', cat: 'offensive', rarity: 1, icon: IC.Halberd, cooldown: 500, price: 70, kit: 4, starter: false },
  { id: 'maul', name: 'Watch Maul', desc: 'A crushing blow that staggers what it hits, shield or no shield. Hold to raise it, and let go at full charge to shake the ground.', slot: 'active', cat: 'offensive', rarity: 1, icon: IC.Maul, cooldown: 560, price: 75, kit: 4, starter: false },
  { id: 'stormrod', name: 'Storm Rod', desc: 'Calls a bolt of lightning down at the cursor. It strikes through any guard and stuns what it hits.', slot: 'active', cat: 'offensive', rarity: 2, icon: IC.StormRod, cooldown: 2600, price: 115, kit: 6, starter: false },
  { id: 'stormeye', name: 'Eye of the Storm', desc: 'Passive. Every fourth blow you land calls lightning down on what you struck, and it leaps on to two more monsters.', slot: 'passive', cat: 'offensive', rarity: 3, icon: IC.StormEye, cooldown: 0, price: 230, kit: 9, starter: false },
  { id: 'stormbreaker', name: 'Stormbreaker', desc: "The Warden's maul. Every blow shakes the ground round where it lands. Hold to raise it, and let go at full charge for a thunderclap all the way round you.", slot: 'active', cat: 'offensive', rarity: 3, icon: IC.Stormbreaker, cooldown: 640, price: 220, kit: 9, starter: false },
  // Found in the Scoured Waste
  { id: 'shardfan', name: 'Shard Fan', desc: 'Throws three slivers of glass in a fan. Each rebounds off glass, as every shot does, and once off any other wall.', slot: 'active', cat: 'offensive', rarity: 1, icon: IC.ShardFan, cooldown: 560, price: 70, kit: 4, starter: false },
  { id: 'glasscutter', name: 'Glasscutter', desc: 'A thin, quick blade. It cuts through a shield or a pane as if neither were there.', slot: 'active', cat: 'offensive', rarity: 1, icon: IC.Glasscutter, cooldown: 340, price: 75, kit: 4, starter: false },
  { id: 'sunlens', name: 'Sun Lens', desc: 'Throws a beam of light toward the cursor. It burns everything along it, turns at a mirror, and is thrown back once off glass.', slot: 'active', cat: 'offensive', rarity: 2, icon: IC.SunLens, cooldown: 2400, price: 115, kit: 6, starter: false },
  { id: 'secondself', name: 'The Second Self', desc: 'Passive. Every blow you land, your reflection lands again a beat later, for half as much.', slot: 'passive', cat: 'offensive', rarity: 3, icon: IC.SecondSelf, cooldown: 0, price: 230, kit: 9, starter: false },
  { id: 'sundisc', name: "The Regent's Disc", desc: 'A disc of mirror glass. It cuts through every monster in its path and rebounds off any wall, six times off glass and six off stone: throw it where the walls will bring it back through them.', slot: 'active', cat: 'offensive', rarity: 3, icon: IC.SunDisc, cooldown: 1700, price: 220, kit: 9, starter: false },
  // Defensive
  { id: 'shield', name: 'Shield', desc: 'Hold to block ahead and walk slowly. Raise just before a melee hit or archer’s shot to stagger the attacker or return the arrow.', slot: 'active', cat: 'defensive', rarity: 0, icon: IC.Shield, cooldown: 0, hold: true, price: 30, kit: 2, starter: true },
  { id: 'dash', name: 'Dash Boots', desc: 'A quick dash that passes through danger and over gaps.', slot: 'active', cat: 'defensive', rarity: 1, icon: IC.DashBoots, cooldown: 1500, price: 70, kit: 4, starter: false },
  { id: 'armour', name: 'Leather Armour', desc: 'Passive. Take a quarter less damage.', slot: 'passive', cat: 'defensive', rarity: 0, icon: IC.Armour, cooldown: 0, price: 40, kit: 2, starter: true },
  { id: 'vigor', name: 'Vigor Ring', desc: 'Passive. +8 maximum HP.', slot: 'passive', cat: 'defensive', rarity: 2, icon: IC.VigorRing, cooldown: 0, price: 100, kit: 5, starter: false },
  { id: 'stoneskin', name: 'Stone Skin', desc: 'Turn to stone for a few seconds: nothing hurts or moves you, but you walk at half speed.', slot: 'active', cat: 'defensive', rarity: 1, icon: IC.StoneSkin, cooldown: 9000, price: 75, kit: 4, starter: false },
  { id: 'antivenom', name: 'Antivenom Charm', desc: 'Passive. Poison cannot touch you.', slot: 'passive', cat: 'defensive', rarity: 1, icon: IC.Antivenom, cooldown: 0, price: 55, kit: 3, starter: false },
  { id: 'leechring', name: 'Leech Ring', desc: 'Passive. Every monster you kill gives you 1 HP back.', slot: 'passive', cat: 'defensive', rarity: 2, icon: IC.LeechRing, cooldown: 0, price: 110, kit: 6, starter: false },
  { id: 'ward', name: 'Ward Charm', desc: 'Passive. Nothing slows you or turns you about: not webs, not a cold touch, not a dead hand, not the flash of a pane.', slot: 'passive', cat: 'defensive', rarity: 1, icon: IC.Ward, cooldown: 0, price: 55, kit: 3, starter: false },
  { id: 'locket', name: "Mourner's Locket", desc: 'Passive. Every heart heals 2 more HP.', slot: 'passive', cat: 'defensive', rarity: 1, icon: IC.Locket, cooldown: 0, price: 55, kit: 3, starter: false },
  { id: 'bell', name: "Mourner's Bell", desc: 'Its toll stuns everything near you, shatters bones that lie waiting, and strips the dark from shades for a few seconds.', slot: 'active', cat: 'defensive', rarity: 2, icon: IC.Bell, cooldown: 7000, price: 110, kit: 6, starter: false },
  { id: 'ground', name: 'Grounding Charm', desc: 'Passive. Lightning does you half its harm.', slot: 'passive', cat: 'defensive', rarity: 1, icon: IC.Ground, cooldown: 0, price: 55, kit: 3, starter: false },
  { id: 'mantle', name: 'Storm Mantle', desc: 'Passive. Whatever hurts you, lightning answers: everything standing near you is struck.', slot: 'passive', cat: 'defensive', rarity: 2, icon: IC.Mantle, cooldown: 0, price: 110, kit: 6, starter: false },
  { id: 'smokedlens', name: 'Smoked Lenses', desc: 'Passive. A sunbeam does you half its harm, and so does a glazier\'s burning spot.', slot: 'passive', cat: 'defensive', rarity: 1, icon: IC.SmokedLens, cooldown: 0, price: 50, kit: 3, starter: false },
  { id: 'apron', name: "Glazier's Apron", desc: 'Passive. Glass cuts you half as deep: shards underfoot, a rolling scarab, a pane\'s flash, slivers, discs and the touch of a reflection.', slot: 'passive', cat: 'defensive', rarity: 1, icon: IC.Apron, cooldown: 0, price: 55, kit: 3, starter: false },
  { id: 'mirrormail', name: 'Mirror Mail', desc: 'Passive. Every few seconds, the first shot to reach you is thrown straight back the way it came.', slot: 'passive', cat: 'defensive', rarity: 2, icon: IC.MirrorMail, cooldown: 0, price: 110, kit: 6, starter: false },
  // Utility
  { id: 'lantern', name: 'Lantern', desc: 'Passive. See much further through the dark.', slot: 'passive', cat: 'utility', rarity: 0, icon: IC.Lantern, cooldown: 0, price: 30, kit: 2, starter: true },
  { id: 'magnet', name: 'Magnet Charm', desc: 'Passive. Pulls in coins and hearts, and finds a fifth more gold.', slot: 'passive', cat: 'utility', rarity: 1, icon: IC.Magnet, cooldown: 0, price: 50, kit: 3, starter: true },
  { id: 'waders', name: 'Wading Boots', desc: 'Passive. Mire does not slow you, and floors that give way hold a little longer.', slot: 'passive', cat: 'utility', rarity: 1, icon: IC.Waders, cooldown: 0, price: 50, kit: 3, starter: false },
  { id: 'wisplantern', name: 'Wisp Lantern', desc: 'Passive. A caught wisp circles you: it lights the dark like a lantern and strikes the nearest monster every moment or two.', slot: 'passive', cat: 'utility', rarity: 3, icon: IC.WispLantern, cooldown: 0, price: 230, kit: 9, starter: false },
  { id: 'candle', name: 'Corpse Candle', desc: 'Passive. You carry a little soul light: shades close to you can be hurt, and you see a little further.', slot: 'passive', cat: 'utility', rarity: 1, icon: IC.Candle, cooldown: 0, price: 50, kit: 3, starter: false },
  { id: 'palelantern', name: 'The Pale Lantern', desc: 'Passive. It lights the dark like a lantern, and wraps you in cold soul light: monsters in it are slowed, shades can be hurt, and bones that fall in it stay down.', slot: 'passive', cat: 'utility', rarity: 3, icon: IC.PaleLantern, cooldown: 0, price: 235, kit: 10, starter: false },
  { id: 'crampons', name: 'Iron Crampons', desc: 'Passive. The wind cannot move you, and a blow throws you only half as far.', slot: 'passive', cat: 'utility', rarity: 1, icon: IC.Crampons, cooldown: 0, price: 50, kit: 3, starter: false },
  { id: 'cloak', name: 'Tailwind Cloak', desc: 'Passive. You walk a tenth faster.', slot: 'passive', cat: 'utility', rarity: 1, icon: IC.Cloak, cooldown: 0, price: 55, kit: 3, starter: false },
  { id: 'skipstone', name: 'Skipping Stone', desc: 'Passive. Your shots rebound once off any wall, not only off glass.', slot: 'passive', cat: 'utility', rarity: 1, icon: IC.SkipStone, cooldown: 0, price: 50, kit: 3, starter: false },
  { id: 'scroll', name: 'Reveal Scroll', desc: 'Reveals the map far around you. Limited supply.', slot: 'active', cat: 'utility', rarity: 0, icon: IC.Scroll, cooldown: 1500, charges: 3, price: 20, kit: 1, starter: true },
];

export const ITEMS: Record<string, ItemDef> = Object.fromEntries(defs.map((d) => [d.id, d]));
/** The weapon every hero is handed at the start of a run. It is never loot, never sold and never a kit offer. */
export const STARTER_WEAPON = 'sword';
/** Everything that can be found, bought or offered: all items but the fists and the starter weapon. */
export const ITEM_LIST = defs.filter((d) => d.id !== 'fists' && d.id !== STARTER_WEAPON);
export const STARTER_POOL = defs.filter((d) => d.starter).map((d) => d.id);

/** A weapon that never leaves the hero's hands: unlimited use, or ammunition that can be refilled. */
export const isLastingWeapon = (d: ItemDef): boolean => d.slot === 'active' && d.cat === 'offensive' && (!d.charges || !!d.ammo);

export function newStack(id: string) {
  const d = ITEMS[id];
  return d.charges ? { id, charges: d.charges } : { id };
}
