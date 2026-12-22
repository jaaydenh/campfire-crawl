// The contract between the art module and the rest of the game.
// Every sheet holds equally sized frames in enum order: a horizontal strip, or rows of `cols` frames for a
// sheet too long for one strip (see SHEETS).

/** Terrain tiles (sheet 'tiles', 16x16). The numeric value is the frame index. The sheet goes on past them: see SWAYING and RIPPLING. */
export enum T {
  Void = 0, // solid black, outside the map
  Grass, // plain grass
  Grass2, // grass with tufts
  Grass3, // grass with small flowers
  Dirt, // trodden dirt path
  Dirt2, // dirt with pebbles
  Tree, // the foot of a leafy tree: trunk and lower leaves. Its top is drawn over the tile behind it (solid, blocks sight)
  Tree2, // the foot of a pine, the same way (solid, blocks sight)
  Bush, // low bush (solid, does not block sight)
  Rock, // outdoor boulder (solid, does not block sight)
  Water, // pond water (solid, does not block sight)
  CaveFloor, // plain cave floor
  CaveFloor2, // cave floor with cracks
  CaveFloor3, // cave floor with pebbles
  CaveWall, // top of rock wall (solid, blocks sight)
  CaveWallFace, // front face of a rock wall, drawn where floor lies directly below (solid, blocks sight)
  Cracked, // wall face with obvious cracks, can be bombed (solid, blocks sight)
  Rubble, // floor with rubble where a cracked wall was blown open
  Pit, // bottomless chasm (not walkable, does not block sight)
  PitEdge, // chasm tile directly below floor, showing the lip of the ledge at its top
  Planks, // wooden plank floor (camp platforms, bridges)
  // --- map 2: the swamp ---
  Mud, // plain swamp ground: dark wet earth with moss
  Mud2, // mud with puddles
  Mud3, // mud with reeds and toadstools
  MireTree, // drooping swamp tree canopy from above (solid, blocks sight)
  MireTree2, // dead, moss-hung tree (solid, blocks sight)
  Reeds, // a thick stand of reeds (solid, does not block sight)
  Bog, // shallow mire: walkable, but wading through it is slow
  Bog2, // shallow mire with lily pads
  Murk, // deep swamp water: nothing walks or dashes across it, but shots and flyers cross
  Sinking, // a raft of rotten planks on deep water: it sinks a moment after it is stepped on, then bobs back up
  // --- map 2: the sunken temple ---
  TempleFloor, // worn green-grey flagstones
  TempleFloor2, // flagstones with a cracked slab
  TempleFloor3, // flagstones with moss in the joints
  TempleWall, // top of a temple wall (solid, blocks sight)
  TempleWallFace, // carved front face of a temple wall, drawn where floor lies directly below (solid, blocks sight)
  TempleCracked, // temple wall face with obvious cracks, can be bombed (solid, blocks sight)
  TempleRubble, // flagstones strewn with rubble where a cracked wall was blown open
  Flood, // a flooded channel at high water: deep, like Murk
  Drained, // the same channel at low water: wet, weedy floor
  Raft, // a stone float riding at high water: walkable. At low water it lies at the bottom of its shaft (a Pit)
  Crumble, // a cracked slab over a drop: it falls away a moment after it is stepped on, then grinds back up
  // --- map 3: the graveyard ---
  Sod, // plain graveyard ground: thin, withered grey-green grass
  Sod2, // sod strewn with dead leaves
  Sod3, // sod with pale grave-flowers and a bone or two
  YewTree, // the foot of a dark yew. Its top is drawn over the tile behind it (solid, blocks sight)
  BareTree, // the foot of a bare, twisted tree, the same way (solid, blocks sight)
  Fence, // iron railings with spear points (solid, does not block sight)
  // --- map 3: the crypt ---
  CryptFloor, // cold blue-grey paving slabs
  CryptFloor2, // paving with a cracked slab
  CryptFloor3, // paving with a scatter of small bones
  CryptWall, // top of a crypt wall: dressed dark stone (solid, blocks sight)
  CryptWallFace, // front face of a crypt wall, with burial niches, drawn where floor lies directly below (solid, blocks sight)
  CryptCracked, // crypt wall face with obvious cracks, can be bombed (solid, blocks sight)
  CryptRubble, // paving strewn with rubble where a cracked wall was blown open
  // --- standing water, only to look at: walked through like the ground it lies on ---
  Puddle, // rainwater standing on the graveyard's sod
  Pool, // a seep lying on the floor of a cave or a crypt
  // --- map 4: the mountain pass ---
  Scree, // plain mountain ground: loose grey stones
  Scree2, // scree with a few larger stones
  Scree3, // scree with tufts of dry mountain grass
  Snow, // old snow lying on the scree: walked on like the ground it lies on
  CragPine, // the foot of a pine standing in scree. Its top is drawn over the tile behind it (solid, blocks sight)
  Tor, // a boulder on scree (solid, does not block sight)
  CragWall, // top of a crag: grey mountain rock with snow on it (solid, blocks sight)
  CragWallFace, // the face of a crag, drawn where ground lies directly below (solid, blocks sight)
  CragCracked, // a crag face with obvious cracks, can be bombed (solid, blocks sight)
  CragRubble, // scree strewn with rubble where a cracked crag was blown open
  // --- map 4: the fortress ---
  FortFloor, // warm grey flagstones, worn by boots
  FortFloor2, // flagstones with a cracked slab
  FortFloor3, // flagstones with a scatter of straw
  FortWall, // top of a fortress wall: big dressed blocks (solid, blocks sight)
  FortWallFace, // front face of a fortress wall, coursed stone, drawn where floor lies directly below (solid, blocks sight)
  FortCracked, // fortress wall face with obvious cracks, can be bombed (solid, blocks sight)
  FortRubble, // flagstones strewn with rubble where a cracked wall was blown open
  // --- the Sunken Bell: a drowned town out at sea ---
  Sand, // plain shore sand
  Sand2, // sand with shells and pebbles
  Sand3, // sand with dry wrack and a starfish
  Shoal, // ankle-deep sea over sand: walkable, slowly, like mire
  Sea, // the sound: calm, pale water over the drowned streets. Nothing walks on it, but a hero rows a boat over it
  Swell, // open sea: dark and deep. Nothing crosses it but shots and flyers, and no boat goes out on it
  Roof, // the tiled roof of a drowned house, just clear of the water (solid, does not block sight)
  Roof2, // the same roof with a chimney stack
  Reef, // a rock standing out of the sea (solid, does not block sight)
  // --- map 5: the glass waste ---
  Grit, // plain ground of the waste: pale sand scoured fine, with a glint of glass in it
  Grit2, // grit with slivers of glass lying on it
  Grit3, // grit the wind has combed into ripples
  Glaze, // a sheet of fused glass lying on the grit, pale green and bright: walked on like the ground it lies on
  Road, // the old processional road: worn paving slabs half under the grit
  Spire, // a spire of fused glass standing in the grit (solid, does not block sight; shots rebound off it)
  GlassWall, // top of a glass dune: a crest of fused sand, wind-polished (solid, blocks sight; shots rebound off it)
  GlassWallFace, // the face of a glass dune, drawn where ground lies directly below: green-gold glass with the sky in it (solid, blocks sight)
  GlassCracked, // a dune face with obvious cracks, can be bombed (solid, blocks sight)
  GlassRubble, // grit strewn with broken glass where a cracked dune was blown open
  // --- map 5: the mausoleum ---
  MirrorFloor, // polished black stone with a thin gold line at each slab's edge
  MirrorFloor2, // the same with a cracked slab
  MirrorFloor3, // the same with a drift of grit blown in
  MirrorWall, // top of a mausoleum wall: black stone capped with a gold band (solid, blocks sight; shots rebound off it)
  MirrorWallFace, // front face of a mausoleum wall: a tall panel of mirror in a black and gold frame, drawn where floor lies directly below (solid, blocks sight)
  MirrorCracked, // a mirror panel with obvious cracks, can be bombed (solid, blocks sight)
  MirrorRubble, // black flagstones strewn with broken mirror where a cracked wall was blown open
  COUNT,
}

/**
 * Ground that the wind moves. Each has two more frames after the terrain in sheet 'tiles': what grows there leaning
 * to the left, then to the right.
 */
export const SWAYING = [T.Grass2, T.Grass3, T.Bush, T.Mud3, T.Reeds, T.Sod3, T.Scree3] as const;
/**
 * Water. Each is the first frame of a loop of RIPPLE_FRAMES, and the rest come after the leaning ground in sheet
 * 'tiles': the same water with its glints slid along.
 */
export const RIPPLING = [T.Water, T.Bog, T.Bog2, T.Murk, T.Sinking, T.Flood, T.Raft, T.Puddle, T.Pool, T.Shoal, T.Sea, T.Swell, T.Reef] as const;
export const RIPPLE_FRAMES = 4;
const SWAY_AT = T.COUNT;
const RIPPLE_AT = SWAY_AT + SWAYING.length * 2;
/** How many frames sheet 'tiles' holds: the terrain, then the frames that make some of it move. */
export const TILE_FRAMES = RIPPLE_AT + RIPPLING.length * (RIPPLE_FRAMES - 1);
/** The frame for a tile of ground leaning one way (`lean` below zero is left, above is right), or the tile itself if it never leans. */
export function swayTile(t: number, lean: number): number {
  const i = (SWAYING as readonly number[]).indexOf(t);
  return i < 0 || !lean ? t : SWAY_AT + i * 2 + (lean > 0 ? 1 : 0);
}
/** The frame for a tile of water at one moment of its loop, or the tile itself if it is not water. */
export function rippleTile(t: number, frame: number): number {
  const i = (RIPPLING as readonly number[]).indexOf(t);
  return i < 0 || !frame ? t : RIPPLE_AT + i * (RIPPLE_FRAMES - 1) + frame - 1;
}

/** World objects (sheet 'objects', 16x16). */
export enum O {
  CampfireOff = 0, // unlit checkpoint campfire: logs in a stone ring
  CampfireOn0, // lit, flame frame 1
  CampfireOn1, // lit, flame frame 2
  ChestClosed,
  ChestOpen,
  Pot, // breakable clay pot
  PotBroken, // shards
  Sign, // wooden signpost
  DoorRed, // locked door with a red lock plate
  DoorBlue, // locked door with a blue lock plate
  Gate, // iron-barred gate (opened by puzzles)
  PlateUp, // stone pressure plate, raised
  PlateDown, // pressed
  Block, // pushable stone block / boulder with a carved face
  LeverOff, // floor lever leaning left
  LeverOn, // leaning right
  BrazierOff, // unlit standing brazier
  BrazierOn0, // lit, flame frame 1
  BrazierOn1, // lit, flame frame 2
  SpikesDown, // floor spike holes, retracted (safe)
  SpikesUp, // spikes extended (dangerous)
  ArrowTrap, // stone face with a dart hole, shooting DOWNWARD (rotated in code for other directions)
  Shrine, // glowing life shrine (small statue or ankh on a plinth)
  ShrineUsed, // same, dim
  Pedestal, // stone pedestal that displays an item on top (leave top area empty)
  Den, // wolf den: mound of earth with a dark hole (monster generator, outdoors)
  Nest, // spider nest: webbed egg sac cluster (monster generator, cave)
  Sconce, // wall-mounted torch on a cave wall face background
  SconceOdd, // same sconce but subtly different (unlit, slightly tilted): a hidden switch
  Tent, // small bandit tent
  Crate, // wooden crate
  Barrel,
  Mushroom, // small decorative cave mushrooms (non-blocking)
  Bones, // decorative bones (non-blocking)
  Stump, // tree stump
  // --- map 2 ---
  ValveHigh, // sluice wheel on a stone post, turned to "high water" (blue mark)
  ValveLow, // the same wheel turned to "low water" (amber mark)
  VentOff, // gas vent: a rusted grate in the floor, quiet
  VentOn, // the grate with green gas boiling out of it
  Clutch, // leech clutch: a rotten log packed with glistening eggs (monster generator, swamp)
  Coffin, // sunken coffin: a stone sarcophagus with its lid ajar (monster generator, temple)
  Statue, // weathered temple statue of a robed figure (solid)
  Totem, // lizardfolk totem: a skull on a feathered pole (solid)
  Hut, // small reed hut on stilts (solid)
  Boat, // a wrecked rowing boat (solid)
  Lily, // a flowering lily pad (non-blocking, drawn on bog)
  TSconce, // wall torch on a temple wall face background
  TSconceOdd, // the same, unlit and slightly tilted: a hidden switch
  TreeMark, // a woodcutter's blaze, drawn over the trunk of a tree tile: two pixels, easy to miss. Everything else is clear
  // --- map 3 ---
  LampOff, // soul lamp: an iron lantern on a stone post, dark (solid)
  LampOn0, // the lamp lit: a pale blue-white flame, frame 1
  LampOn1, // lit, flame frame 2
  Headstone, // a rounded headstone (solid)
  Headstone2, // a leaning, cracked headstone (solid)
  Cross, // a stone cross over a grave (solid)
  Tomb, // a low stone tomb chest with a carved lid (solid)
  Angel, // a weeping stone angel on a plinth (solid)
  GraveGen, // restless grave: an open grave with bony fingers on its rim (monster generator, graveyard)
  Urn, // spirit urn: a cracked funerary urn leaking pale mist (monster generator, crypt)
  CSconce, // wall candle-bracket on a crypt wall face background
  CSconceOdd, // the same, unlit and slightly tilted: a hidden switch
  Skulls, // a small heap of skulls (non-blocking)
  // --- signs that somebody lives here ---
  Bedroll, // a blanket and a pillow laid out on the ground (non-blocking)
  CookPot, // a black pot hung on three sticks over the ash of a small fire (solid)
  Washing, // a line between two poles with a shirt and two socks on it (solid)
  // --- map 4 ---
  Roost, // harpy roost: a nest of sticks and bones on a rock (monster generator, the pass)
  Rack, // armour rack: a stand of helms and breastplates that the storm fills (monster generator, fortress)
  FSconce, // wall torch on a fortress wall face background
  FSconceOdd, // the same, unlit and slightly tilted: a hidden switch
  Cairn, // a heap of stacked stones marking the way (solid)
  Banner, // the Watch's banner on a pole: storm-blue with a white bolt (solid)
  Suit, // an empty suit of armour on a stand (solid)
  // --- the Sunken Bell ---
  Bollard, // a mooring post with a turn of rope round it (solid)
  Anchor, // a rusted anchor half sunk in the sand (solid)
  CrabPot, // a wicker crab pot with a cork float (non-blocking)
  Mast, // the stump of a broken mast with a rag of sail (solid)
  Buoy, // a cork-and-barrel marker afloat on the sound (solid: it stands in the water, and a skiff steers round it)
  // --- map 5 ---
  Burrow, // scarab burrow: a mound of fused sand with a dark hole in it (monster generator, the waste)
  Kiln, // annealing kiln: a squat brick oven with a glowing mouth (monster generator, the mausoleum)
  MSconce, // a glass lamp on a mausoleum wall face background: a gold bracket holding a globe of white light
  MSconceOdd, // the same, dark and slightly tilted: a hidden switch
  Lens, // sun lens: a great glass lens in a brass ring on a stand, blazing white. A sunbeam leaves it (solid)
  PivotA, // a mirror on a brass pivot, standing like a forward slash: its top to the right (solid)
  PivotB, // the same mirror turned a quarter: standing like a backslash, its top to the left (solid)
  Seal, // sun seal: a dark disc of smoked glass set in a gold ring on a short pillar (solid)
  SealLit, // the same with a beam on it: the disc blazing gold-white
  Looking, // a tall looking-glass in a black frame, standing on clawed feet: reflections step out of it (solid)
  Obelisk, // a waymark of the waste: a slim obelisk of green glass (solid)
  GlassFigure, // a robed figure turned to clear glass, hands over its face (solid)
  Veil, // a long silver veil hung from a gold rod on a stand (solid)
  COUNT,
}

/** Effects, projectiles and pickups (sheet 'fx', 16x16). Directional sprites point RIGHT. */
export enum F {
  Slash0 = 0, // a bright crescent opening to the right: a monster's blow, and Dawnbreaker's wave of light
  Punch, // impact star where a fist or a heavy weapon lands
  Thrust, // spear thrust streak pointing right
  Arrow, // hero arrow
  EnemyArrow, // darker / red-fletched arrow
  Knife, // throwing knife
  Firebolt0,
  Firebolt1,
  Web, // spider web glob
  Rock, // thrown rock
  Axe, // spinning thrown axe (boss)
  Bomb0, // round bomb with fuse
  Bomb1, // same with bright fuse spark (blink frame)
  Explosion0,
  Explosion1,
  Explosion2,
  Spark, // small white hit spark
  Poof0, // death smoke puff
  Poof1,
  Shield, // curved shield arc held to the right of the hero
  Alert, // "!" mark shown above an alerted monster
  Heart, // heart pickup
  Coin0, // gold coin
  Coin1, // coin, turned (spin frame)
  KeyRed,
  KeyBlue,
  Sparkle, // twinkle used on secrets and pickups
  Frost, // ice shard / snowflake
  Slow, // small blue swirl shown over slowed creatures
  ArrowPile, // a tied bundle of arrows: ammunition pickup
  // --- map 2 ---
  Glob, // a toad's or vent's glob of green poison
  Hex, // a shaman's hex bolt: a purple-green skull-ish spark
  WaterBolt, // the Drowned Priest's bolt of water
  Dart, // blowpipe dart with a green tip
  Gas0, // a puff of green gas
  Gas1, // the puff thinning out
  Ripple0, // rings on the water over something lurking
  Ripple1,
  Splash, // a burst of water
  Poison, // small green drip shown over poisoned creatures
  Zap, // a wisp's spark
  // --- small life ---
  Zzz, // a "z" drifting up from something asleep
  Bird0, // a small bluebird on the ground
  Bird1, // the same, pecking
  BirdFly0, // in flight, wings up
  BirdFly1, // wings down
  // --- in a hero's hand ---
  Fist, // a bare fist, knuckles to the right
  BowHeld, // a bow with its string loosed and no arrow on it, pointing right
  // --- map 3 ---
  Bone, // a thrown bone, tumbling (the Sexton's)
  CurseBolt, // a gravecaller's bolt: a pale violet skull of flame
  Mound0, // heaped grave earth over something lying in wait
  Mound1, // the same earth, shifting
  Hand, // a skeletal hand bursting up out of the ground
  Soul, // a wisp of pale soul-light, rising
  Javelin, // a bone javelin (hero's), pointing right
  // --- on something that is burning ---
  Flame0, // a tongue of flame standing on a body
  Flame1, // the same, leaning the other way
  // --- in a hero's hand ---
  WarBowHeld, // the War Bow, strung and empty, pointing right
  // --- weapon effects ---
  Furrow, // scuff left by the spade
  Slipstream, // two streaks either side of a spear
  // --- small life, only to look at (see critters.ts): each screen has its own, and no rule reads them ---
  Frog0, // a small frog sat on the mud, facing right
  Frog1, // the same with its throat blown out: a croak
  FrogHop, // the same in the middle of a leap
  Flutter0, // a moth or a butterfly with its wings open, drawn pale so it can be tinted
  Flutter1, // the same with its wings shut
  Owl0, // an owl in flight seen from the side, facing right: wings up
  Owl1, // wings down
  Drop, // a drop of water falling from a roof
  // --- map 4 ---
  Lightning, // a bolt of lightning coming straight down: its foot is at the bottom of the frame
  Perch0, // a gargoyle sat as still as carved stone
  Perch1, // the same with its eyes lit
  // --- map 5 ---
  Shard, // a sliver of glass in flight, pointing right
  Disc0, // a spinning disc of mirror glass seen from above, a highlight across it
  Disc1, // the same a quarter turn on
  Glint, // a four-pointed white sparkle: where a shot rebounds from glass
  COUNT,
}

/**
 * The smear a swung blade leaves (sheet 'swing', 48x48): an arc about SWEEP.cx, SWEEP.cy that reaches SWEEP.r
 * pixels, swept clockwise from SWEEP.half radians before straight ahead (to the right) to as far past it.
 */
export enum SW {
  Sweep0 = 0, // the first third of the swing: the blade has just left
  Sweep1, // two thirds
  Sweep2, // the whole arc, its tail already thinning
  Sweep3, // the blade has stopped: what is left of the far end
  Sweep4, // a last wisp
  Silver0, Silver1, Silver2, Silver3, Silver4,
  Heavy0, Heavy1, Heavy2, Heavy3, Heavy4,
  COUNT,
}
export const SWEEP = { cx: 8, cy: 24, r: 23.5, half: 1.3 };

/** Item and HUD icons (sheet 'icons', 16x16). */
export enum IC {
  Fists = 0,
  Club,
  Sword, // short sword: the starter weapon
  Longsword, // larger blade, long grip
  Spear,
  Bow,
  Knives,
  Firebolt, // flame spell
  Frost, // frost nova spell
  Bombs,
  Cleaver, // heavy bandit axe
  Shield,
  DashBoots,
  Armour, // leather armour
  Lantern,
  Magnet, // magnet charm
  Scroll, // reveal scroll
  VigorRing,
  // HUD / shop icons
  HeartUI,
  LifeUI, // party life token (ankh or winged heart)
  GoldUI,
  Renown, // star: meta currency
  KeyRedUI,
  KeyBlueUI,
  CharmHp, // one-run vigor charm
  CharmDmg, // one-run might charm
  Heal, // merchant healing (red flask)
  Lock, // locked / unavailable
  MusicOn, // beamed notes: music toggle, playing
  MusicOff, // the same notes greyed out and struck through
  Prowess, // blue double chevron: the budget for a starter kit
  Ember, // Emberbrand: a sword with a burning blade
  Berserk, // Berserker Charm: a red fang on a cord
  Dawn, // Dawnbreaker: a blade of light with a sunburst guard
  Kingsplitter, // the Chief's double-bitted throwing axe
  // --- map 2 ---
  Antivenom, // Antivenom Charm: a green vial on a cord
  Waders, // Wading Boots: tall oiled boots
  StoneSkin, // Stone Skin: a grey stone fist
  Blowpipe, // a reed pipe with a dart
  Tide, // Tidecaller: a spiral shell horn
  LeechRing, // Leech Ring: a dark ring set with a red stone
  WispLantern, // Wisp Lantern: a lantern with a blue-green wisp inside
  Crown, // the Drowned Crown: a corroded crown dripping water
  PoisonUI, // poison status mark for the HUD
  // --- map 3 ---
  Candle, // Corpse Candle: a stub of pale candle with a blue-white flame
  Ward, // Ward Charm: an iron nail bent into a ring, on a cord
  Locket, // Mourner's Locket: a silver heart-shaped locket
  Spade, // Gravedigger's Spade: a heavy long-handled spade
  Javelins, // Bone Javelins: a bundle of sharpened long bones
  Bell, // Mourner's Bell: a small bronze handbell
  Sickle, // Reaper's Sickle: a curved blade with a pale edge
  PaleLantern, // The Pale Lantern: a silver lantern burning with cold white light
  Scythe, // Harrow, the Sexton's scythe: a long black scythe with a moon-pale blade
  WarBow, // War Bow: a tall recurved bow bound in red, with an arrow on the string
  // --- map 4 ---
  Crampons, // Iron Crampons: a boot sole with spikes
  Ground, // Grounding Charm: a copper spike on a cord
  Cloak, // Tailwind Cloak: a blue cloak streaming sideways
  Halberd, // Watch Halberd: an axe blade and spike on a long shaft
  Maul, // Watch Maul: a square iron hammer head on a long haft
  StormRod, // Storm Rod: a rod with a forked tip and a spark between the tines
  Mantle, // Storm Mantle: a dark shoulder cape edged with sparks
  StormEye, // Eye of the Storm: a blue-white gem in a ring of cloud
  Stormbreaker, // Stormbreaker, the Warden's maul: a great hammer crackling with lightning
  // --- map 5 ---
  SmokedLens, // Smoked Lenses: a pair of round dark glasses in a wire frame
  SkipStone, // Skipping Stone: a flat grey pebble with two rings of ripple under it
  Apron, // Glazier's Apron: a scorched leather apron with a pocket
  ShardFan, // Shard Fan: three slivers of glass held in a fan
  Glasscutter, // Glasscutter: a thin straight blade of clear glass with a gold grip
  SunLens, // Sun Lens: a hand lens in a brass ring with a ray of light through it
  MirrorMail, // Mirror Mail: a coat of small mirror scales
  SecondSelf, // The Second Self: a small hand mirror with a face in it
  SunDisc, // The Regent's Disc: a disc of mirror glass with a gold rim
  COUNT,
}

/**
 * Where one kind of ground meets a lower one, it spills over the edge: grass over a path or a pond, mud over
 * the shallows, flagstones at a channel. A fringe frame is picked by which of the eight neighbours are that
 * fringe's land: bits N=1 E=2 S=4 W=8 NE=16 SE=32 SW=64 NW=128. A corner only counts when neither edge beside
 * it is land, which leaves 46 shapes.
 */
export const FRINGE_BITS = { n: 1, e: 2, s: 4, w: 8, ne: 16, se: 32, sw: 64, nw: 128 } as const;
export function fringeShape(mask: number): number {
  const B = FRINGE_BITS;
  let m = mask & 15;
  if (mask & B.ne && !(mask & (B.n | B.e))) m |= B.ne;
  if (mask & B.se && !(mask & (B.s | B.e))) m |= B.se;
  if (mask & B.sw && !(mask & (B.s | B.w))) m |= B.sw;
  if (mask & B.nw && !(mask & (B.n | B.w))) m |= B.nw;
  return m;
}
/** Every fringe shape, in frame order. */
export const FRINGE_SHAPES: number[] = (() => {
  const out: number[] = [];
  for (let m = 1; m < 256; m++) if (fringeShape(m) === m) out.push(m);
  return out;
})();

/** The fringes, in sheet order: what reaches in (grass, mud, shallow water, flagstones, sand, the sound, a roof's eaves) and what it reaches over. */
export const FRINGES = ['grassDirt', 'grassWater', 'mudDirt', 'mudBog', 'mudMurk', 'bogMurk', 'stoneBog', 'stoneFlood', 'stoneDrained', 'sodDirt', 'sodPuddle', 'rockPool', 'slabPool', 'screeDirt', 'snowScree', 'sandShoal', 'sandSea', 'shoalSea', 'roofSea', 'seaSwell', 'sandSwell', 'gritRoad', 'glazeGrit'] as const;
export type FringeKind = (typeof FRINGES)[number];

/**
 * Scenery drawn straight over the terrain (sheet 'detail', 16x16): the other ways a tree's own tile can look,
 * the edges of walls, then the fringes, one FRINGES kind after another, each in FRINGE_SHAPES order.
 */
export enum D {
  LeafDeep = 0, // leafy tree with more forest in front of it: no lit grass at its foot
  Leaf2, // a second leafy tree, so a row of them is not a row of copies
  Leaf2Deep,
  PineDeep,
  MireDeep, // swamp tree with more swamp in front of it
  DeadDeep,
  YewDeep, // yew with more graveyard trees in front of it
  BareDeep, // bare tree, the same
  // The side of a wall where it stands next to open ground, over the wall's top: open to the west, to the east, to both.
  CaveEdgeW,
  CaveEdgeE,
  CaveEdgeWE,
  // The same for the front face of a wall: where the face ends, its corner catches the light or falls into shade.
  CaveFaceW,
  CaveFaceE,
  CaveFaceWE,
  TempleEdgeW,
  TempleEdgeE,
  TempleEdgeWE,
  TempleFaceW,
  TempleFaceE,
  TempleFaceWE,
  CryptEdgeW,
  CryptEdgeE,
  CryptEdgeWE,
  CryptFaceW,
  CryptFaceE,
  CryptFaceWE,
  HollowDoor,
  FishingNet,
  Wreath,
  Brackets,
  Toadstools,
  Rushes,
  FallenLeaves,
  CaveSeam,
  TempleSeam,
  CryptSeam,
  Crystal,
  Mask,
  Ossuary,
  // map 4
  CragPineDeep, // pine on scree with more rock or pines in front of it
  CragEdgeW,
  CragEdgeE,
  CragEdgeWE,
  CragFaceW,
  CragFaceE,
  CragFaceWE,
  FortEdgeW,
  FortEdgeE,
  FortEdgeWE,
  FortFaceW,
  FortFaceE,
  FortFaceWE,
  ScreeTuft, // a few stones and a dry tuft, scattered over plain scree
  FortSeam,
  Icicles, // icicles under the brow of a crag face
  Slit, // an arrow slit in a fortress wall face
  Flags, // a string of faded pennants tied round the pine at the foot of the pass
  // map 5
  GlassEdgeW,
  GlassEdgeE,
  GlassEdgeWE,
  GlassFaceW,
  GlassFaceE,
  GlassFaceWE,
  MirrorEdgeW,
  MirrorEdgeE,
  MirrorEdgeWE,
  MirrorFaceW,
  MirrorFaceE,
  MirrorFaceWE,
  GritShards, // a few slivers of glass and a pebble, scattered over plain grit
  MirrorSeam, // a broken joint between two slabs of the mausoleum floor
  Facets, // facets and a trapped bubble in the face of a glass dune
  Inlay, // a sun of gold inlay in the frame of a mausoleum wall face
  // What hangs down a wall's face under a roof, and stirs in the draught: hanging still, then blown to the left, then to the right.
  Roots, // tree roots come through the rock of a cave
  RootsL,
  RootsR,
  Web, // a cobweb across the corner of a crypt wall
  WebL,
  WebR,
  Fringe, // first of the fringes
}
/** The frame for something that hangs (D.Roots or D.Web) blown `lean` way: below zero to the left, above to the right. */
export const hangFrame = (hanging: number, lean: number): number => hanging + (lean < 0 ? 1 : lean > 0 ? 2 : 0);
/** Which hanging a detail frame shows, however it is blown, or -1 if it is something else. */
export const hangingOf = (frame: number): number => (frame >= D.Roots && frame < D.Fringe ? frame - ((frame - D.Roots) % 3) : -1);
export const D_COUNT = D.Fringe + FRINGES.length * FRINGE_SHAPES.length;
/** The frame for one kind of fringe in one shape (a value fringeShape returned, not zero). */
export const fringeFrame = (kind: FringeKind, shape: number): number => D.Fringe + FRINGES.indexOf(kind) * FRINGE_SHAPES.length + FRINGE_SHAPES.indexOf(shape);

/**
 * Whatever stands over the tile behind it, above anyone there (sheet 'canopy', 16x16): the tops of trees, and
 * the near edge of the top of a wall. A wall's edge comes plain, ending on the west, ending on the east, or both.
 */
export enum C {
  Leaf = 0,
  Leaf2,
  Pine,
  Mire,
  Dead,
  Yew,
  Bare,
  CaveLip,
  CaveLipW,
  CaveLipE,
  CaveLipWE,
  TempleLip,
  TempleLipW,
  TempleLipE,
  TempleLipWE,
  CryptLip,
  CryptLipW,
  CryptLipE,
  CryptLipWE,
  CragLip,
  CragLipW,
  CragLipE,
  CragLipWE,
  FortLip,
  FortLipW,
  FortLipE,
  FortLipWE,
  GlassLip,
  GlassLipW,
  GlassLipE,
  GlassLipWE,
  MirrorLip,
  MirrorLipW,
  MirrorLipE,
  MirrorLipWE,
  Sway, // first of the treetops leaning in the wind
}
/** The treetops the wind moves, in sheet order. A dead tree and a bare one stand stiff. */
export const SWAY_TOPS = [C.Leaf, C.Leaf2, C.Pine, C.Mire, C.Yew] as const;
/** Each has four more frames, from C.Sway on: leaning left a little and a lot, then right a little and a lot. */
export const C_COUNT = C.Sway + SWAY_TOPS.length * 4;
/** The frame for a treetop (one of the first seven of C) leaning `lean` pixels at its crown: -2 to 2, below zero to the left. */
export function swayTop(top: number, lean: number): number {
  const i = (SWAY_TOPS as readonly number[]).indexOf(top);
  return i < 0 || !lean ? top : C.Sway + i * 4 + (lean > 0 ? 2 : 0) + Math.min(2, Math.abs(lean)) - 1;
}
/** Which treetop a canopy frame shows, however it leans, or -1 if it is not a treetop. */
export function treetopOf(frame: number): number {
  if (frame < 0) return -1;
  if (frame < C.CaveLip) return frame;
  return frame >= C.Sway && frame < C_COUNT ? SWAY_TOPS[Math.floor((frame - C.Sway) / 4)] : -1;
}
/**
 * Boughs (sheet 'boughs', 48x40): the crowns of the tallest trees, seen from just under them. They are nearer the eye
 * than anything else in the world, so they are out of its light: dark shapes with barely a detail. The scene hangs
 * them over the edges of the view.
 */
export enum BO {
  Leaf = 0, // a mass of leaves
  Leaf2,
  Leaf3,
  Yew, // the same, near black
  Yew2,
  Bare, // bare limbs
  Bare2,
  COUNT,
}
/** How many pixels of a tree stand over the tile behind it. */
export const CANOPY_RISE = 10;
/** How many pixels of a wall's top stand over the tile behind it. */
export const WALL_RISE = 4;

/**
 * Shadows that walls throw on the ground beside them (sheet 'shade', 16x16), drawn see-through. The light
 * comes from the top left, so a wall shades the ground below it and to its right.
 */
export enum SH {
  N = 0, // a band under a wall to the north
  NCut, // the same where that wall ends on the left: the band starts at a slant
  W, // a strip beside a wall to the west
  WCut, // the same where that wall ends at the top
  NW, // both
  Corner, // only the corner of a wall, up and to the left
  COUNT,
}

/**
 * What stands at the water's edge, whole and with nothing behind it (sheet 'mirror', 16 wide and MIRROR_H tall), each
 * standing on the bottom row of its frame: the scene draws them upside down on the water. The trees come first, in
 * the order of their treetops in C.
 */
export enum M {
  Leaf = 0,
  Leaf2,
  Pine,
  Mire,
  Dead,
  Yew,
  Bare,
  Reeds,
  Bush,
  Rock,
  COUNT,
}
export const MIRROR_H = 16 + CANOPY_RISE;

export interface SheetDef {
  w: number;
  h: number;
  frames: number;
  cols?: number;
}

/**
 * A hero's sheet: six frames for each way they can face, down, then up, then side. Each six are: standing, breathing
 * out (the head and shoulders a pixel lower), then the four of the walk: one foot down, passing, the other foot down,
 * passing. The body is a pixel lower while passing, so it rises and falls with every step. After those eighteen
 * come the frames of a hero at rest, from REST: sat down (at SIT) and holding their hands out to a fire (at WARM),
 * each facing down, then up, then to the side.
 */
export const HERO = { DOWN: 0, UP: 6, SIDE: 12, STAND: 0, BREATH: 1, WALK: 2, STEPS: 4, REST: 18, SIT: 0, WARM: 3, FRAMES: 24 } as const;

// The same drawings and animation indices are used for both forest and non-forest colours.
const walker = { w: 16, h: 16, frames: 5 } as const;
const flyer = { w: 16, h: 16, frames: 3 } as const;
const objectSheet = { w: 16, h: 16, frames: O.COUNT } as const;
const effectSheet = { w: 16, h: 16, frames: F.COUNT } as const;
const swingSheet = { w: 48, h: 48, frames: SW.COUNT } as const;
const iconSheet = { w: 16, h: 16, frames: IC.COUNT } as const;

/**
 * Sheet layout. Monsters and the boss face RIGHT; code flips them. A sheet with `cols` wraps onto rows of that
 * many frames; the others are a single strip.
 */
export const SHEETS = {
  tiles: { w: 16, h: 16, frames: TILE_FRAMES },
  detail: { w: 16, h: 16, frames: D_COUNT, cols: 64 },
  canopy: { w: 16, h: 16, frames: C_COUNT },
  mirror: { w: 16, h: MIRROR_H, frames: M.COUNT },
  boughs: { w: 48, h: 40, frames: BO.COUNT },
  shade: { w: 16, h: 16, frames: SH.COUNT },
  objects: objectSheet,
  woodsObjects: objectSheet,
  fx: effectSheet,
  woodsFx: effectSheet,
  swing: swingSheet,
  woodsSwing: swingSheet,
  icons: iconSheet,
  woodsIcons: iconSheet,
  // Heroes: see HERO for the frame order. Side faces RIGHT.
  heroRim: { w: 18, h: 18, frames: HERO.FRAMES * 5, cols: HERO.FRAMES }, // one row per look, padded by a pixel
  hero0: { w: 16, h: 16, frames: HERO.FRAMES }, // blue tunic
  hero1: { w: 16, h: 16, frames: HERO.FRAMES }, // red tunic
  hero2: { w: 16, h: 16, frames: HERO.FRAMES }, // green tunic
  hero3: { w: 16, h: 16, frames: HERO.FRAMES }, // gold tunic
  hero4: { w: 16, h: 16, frames: HERO.FRAMES }, // heroine: purple hair, pink dress
  // Monsters: 2 animation frames each. Some have more after those: the same two with eyes shut, and one asleep.
  slime: walker, // [tall, squashed, each of those blinking, asleep]
  bear: walker,
  wolf: walker, // [stand, run, each of those blinking, asleep]
  bandit: { w: 16, h: 16, frames: 2 }, // hooded thug with a club
  archer: { w: 16, h: 16, frames: 2 }, // hooded bandit with a bow
  bat: flyer, // wings up / wings down / at roost, wings wrapped
  spider: { w: 16, h: 16, frames: 2 }, // cave spider seen from above
  // Variants met on the higher difficulty tiers: recoloured from the monster they grow out of
  brood: walker, // Brood Slime: purple slime
  dire: walker, // Dire Wolf: near-black wolf with a red eye
  marksman: { w: 16, h: 16, frames: 2 }, // Bandit Marksman: archer in a red hood
  brute: { w: 16, h: 16, frames: 2 }, // Bandit Brute: bandit in steel plate
  woodsSlime: walker,
  woodsBrood: walker,
  woodsWolf: walker,
  woodsDire: walker,
  woodsBat: flyer,
  // Map 2: the swamp and the sunken temple
  toad: { w: 16, h: 16, frames: 3 }, // bog toad: squat / stretched mid-leap / squat, blinking
  leech: { w: 16, h: 16, frames: 2 }, // a fat black leech, wriggling
  wisp: { w: 16, h: 16, frames: 2 }, // will-o'-wisp: a pale blue-green flame with a face
  lizard: { w: 16, h: 16, frames: 2 }, // lizardfolk spearman
  shaman: { w: 16, h: 16, frames: 2 }, // lizardfolk shaman: feathered mask and staff
  drowned: { w: 16, h: 16, frames: 2 }, // drowned dead: bloated, weed-hung corpse
  bloat: { w: 16, h: 16, frames: 3 }, // Bloat Toad: sickly yellow toad
  gravelight: { w: 16, h: 16, frames: 2 }, // Grave Light: a violet wisp
  stalker: { w: 16, h: 16, frames: 2 }, // Marsh Stalker: lizardfolk in dark scales with a red crest
  witch: { w: 16, h: 16, frames: 2 }, // Mire Witch: shaman in a bone-white mask
  // Map 3: the graveyard and the crypt
  skeleton: { w: 16, h: 16, frames: 6 }, // walk pair, heap, three stages of reassembly
  ghoul: { w: 16, h: 16, frames: 2 }, // ghoul: a hunched grey corpse-eater with long claws, in profile
  wraith: { w: 16, h: 16, frames: 2 }, // wraith: a tattered pale-blue ghost with hollow eyes, trailing off to nothing
  gloom: { w: 16, h: 16, frames: 4 }, // Shade: two dark poses, then the same poses rimmed in ice
  caller: { w: 16, h: 16, frames: 2 }, // gravecaller: a hooded cultist in grey with a bone staff
  boneknight: { w: 16, h: 16, frames: 6 }, // the skeleton poses in rusted mail and helm
  rotghoul: { w: 16, h: 16, frames: 2 }, // Rot Ghoul: a bloated, sickly green ghoul
  banshee: { w: 16, h: 16, frames: 2 }, // Banshee: a bone-white wraith with a red mouth
  prelate: { w: 16, h: 16, frames: 2 }, // Bone Prelate: a gravecaller in black and gold
  // The Chief repeats [walk0, walk1, axe raised] with his helm intact, cracked and gone.
  chief: { w: 32, h: 32, frames: 9 }, // the Bandit Chief: burly, horned helm, big axe
  // Mini-boss of map 2, same frame layout: [drift0, drift1, casting (arms raised), then the three again, enraged]
  priest: { w: 32, h: 32, frames: 9 }, // the Drowned Priest: robed, mitred, weed-hung, holding a censer
  // Mini-boss of map 3, same frame layout: [walk0, walk1, scythe raised, then the three again, enraged]
  sexton: { w: 32, h: 32, frames: 9 }, // the Pale Sexton: a gaunt gravedigger in a long black coat and a wide hat, with a scythe and a lantern
  // Map 4: the pass and the fortress
  ram: { w: 16, h: 16, frames: 2 }, // crag ram: a shaggy grey ram with curled horns, in profile
  harpy: { w: 16, h: 16, frames: 2 }, // harpy: a ragged brown bird-woman, wings up / wings down
  gargoyle: { w: 16, h: 16, frames: 2 }, // gargoyle: a stone-grey winged imp, wings up / wings down
  watchman: { w: 16, h: 16, frames: 2 }, // watchman: an empty suit of plate lit blue from inside, with a tall shield
  stormcaller: { w: 16, h: 16, frames: 2 }, // stormcaller: a hooded figure in storm-blue with a forked rod
  thunderram: { w: 16, h: 16, frames: 2 }, // Thunder Ram: a black ram with sparking horns
  fury: { w: 16, h: 16, frames: 2 }, // Storm Fury: a pale harpy with a red crest
  bulwark: { w: 16, h: 16, frames: 2 }, // Bulwark: a watchman in black and gold plate
  tempest: { w: 16, h: 16, frames: 2 }, // Tempest: a stormcaller in white and gold
  // Boss of map 4: four phases of [walk0, walk1, maul raised]. He carries his tower shield in the first two and has thrown it down in the last two.
  warden: { w: 32, h: 32, frames: 12 }, // the Storm Warden: a huge suit of plate with a horned helm, a tower shield and a maul
  // The Sunken Bell
  hookhand: { w: 16, h: 16, frames: 2 }, // brass diving helmet, rusty hooked winch
  jelly: { w: 16, h: 16, frames: 2 }, // rose cap and trailing tentacles
  gull: { w: 16, h: 16, frames: 2 }, // storm gull: a grey-backed gull, wings up / wings down
  crab: { w: 16, h: 16, frames: 2 }, // wrecker crab: a broad red crab seen from above, claws wide / claws in
  eel: { w: 16, h: 16, frames: 2 }, // harbour eel: a dark back arching out of the water, with its wake
  // What a hero rows on the sound, seen from above and pointing RIGHT: [oars forward, oars back]
  skiff: { w: 32, h: 16, frames: 2 },
  // The boss of the Sunken Bell, same frame layout: [hanging still, swung, tolling, then the three again cracked, and again split and glowing]
  bell: { w: 32, h: 32, frames: 9 },
  // Map 5: the glass waste and the mausoleum
  scarab: { w: 16, h: 16, frames: 2 }, // glass scarab: a small beetle seen from above with a green-gold glass shell, legs out / legs in
  shardling: { w: 16, h: 16, frames: 2 }, // shardling: a walking cluster of pale blue-green glass shards with two bright eyes
  glazier: { w: 16, h: 16, frames: 2 }, // glazier: a figure in sand-coloured robes and a round mirror mask, with a blowpipe tipped with a glowing bead
  bearer: { w: 16, h: 16, frames: 4 }, // pane bearer: a veiled figure carrying a tall pane of glass before it: [walk0, walk1, then the two again with the pane gone and its hands bare]
  reflection: { w: 16, h: 16, frames: 2 }, // a reflection: a hero-sized figure all of silver, featureless, with a bright rim
  mirrorscarab: { w: 16, h: 16, frames: 2 }, // Mirror Scarab: a scarab with a shell of silver mirror
  prism: { w: 16, h: 16, frames: 2 }, // Prism: a shardling of clear glass shot through with rainbow light
  master: { w: 16, h: 16, frames: 2 }, // Master Glazier: a glazier in white and gold
  knight: { w: 16, h: 16, frames: 4 }, // Mirror Knight: a pane bearer in black and gold with a mirror for a pane, same four frames
  inverse: { w: 16, h: 16, frames: 2 }, // an inversion: a reflection in negative, near-black with a pale rim
  // Mini-boss of map 5, same frame layout as the other mini-bosses: [walk0, walk1, arm raised to throw, then the three again cracked, and again cracked through with light pouring out]
  regent: { w: 32, h: 32, frames: 9 }, // the Silvered Regent: a tall crowned figure of silver mirror in a long robe, a disc of glass in one hand
  // NPCs: frames [hermit, merchant, ferryman, penitent, gravedigger, mourner, shepherd, deserter, glass-seller, polisher]
  npc: { w: 16, h: 16, frames: 10 },
  // Damage-number digits 0-9, tiny bold white digits with a dark outline
  digits: { w: 5, h: 7, frames: 10 },
} as const satisfies Record<string, SheetDef>;

export type SheetKey = keyof typeof SHEETS;
export const COMBAT_SHEETS = [
  ['fx', 'woodsFx'], ['swing', 'woodsSwing'], ['icons', 'woodsIcons'],
] as const satisfies readonly [SheetKey, SheetKey][];
export const WOODS_SHEETS: Partial<Record<SheetKey, SheetKey>> = {
  slime: 'woodsSlime', brood: 'woodsBrood', wolf: 'woodsWolf', dire: 'woodsDire', bat: 'woodsBat',
};
/** How many frames a sheet has to a row. */
export const sheetCols = (key: SheetKey): number => (SHEETS[key] as SheetDef).cols ?? SHEETS[key].frames;

/** Raw RGBA pixels for one sheet (width = w * frames, or w * cols for a sheet that wraps). No DOM types, so it also runs in Node. */
export interface SheetPixels {
  width: number;
  height: number;
  data: Uint8ClampedArray;
}

export type ArtPixels = Record<SheetKey, SheetPixels>;
