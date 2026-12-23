// Headless checks of the run rules and puzzle logic. Run with: npx tsx scripts/check-rules.ts
import assert from 'node:assert/strict';
import { buildArtFrames } from '../src/art/art';
import { artWarnings, get } from '../src/art/draw';
import { D, T, WOODS_SHEETS, hangingOf, type SheetKey } from '../src/art/manifest';
import { dressTile } from '../src/world/dress';
import { MAPS, getMap } from '../src/data/maps';
import { TREES as CROSSING_TREES, VERGE_TREES } from '../src/data/crossing';
import { buildChief, buildHero, dressedHero, heroRimFrame } from '../src/art/sprites';
import { CLOTH, GOLD, HAIR, SCARVES, SKIN, heroLook, preset, setLook } from '../src/art/looks';
import { PALETTE } from '../src/art/palette';
import { WOODS_CHART_SCALE, WOODS_HUD, WOODS_PINS } from '../src/art/woods/hud';
import { WOODS_PORTRAITS } from '../src/art/woods/speakers';
import { buildPriest } from '../src/art/mire';
import { buildGraveMonsters, buildSexton } from '../src/art/graves';
import { plant } from '../src/art/hollow/props';
import { BOSS_PHASES, CHIEF_PHASES, GENERATOR_SPAWN, MONSTERS, REGENT_PHASES, flies } from '../src/data/monsters';
import { PARTY_HP, TIERS, scaleBossHp, scaleDmg, scaleHp, spawnOn, tierDef, tierForParty, tierMonster, tierOnMap } from '../src/data/tiers';
import { ERRANDS, visitor, roadEvents, offerOf } from '../src/data/encounters';
import { elitesFor, promote } from '../src/game/elites';
import { MUSIC, variation } from '../src/audio/audio';
import { activeMark, FROST_MS, frost, shatter, soak, type Marked } from '../src/game/combinations';
import { RING, SCAPES, plainHunt } from '../src/audio/scape';
import { midiOf } from '../src/audio/notes';
import { pluckWave } from '../src/audio/voices';
import { CRAG, CRYPT, FORT, MASONRY, PIT_TILES, SOLID_TILES, blocksWalk, wallKind, weatherOf, type MapDef, type Weather } from '../src/world/mapdef';
import { COMBAT_SHEETS, F, SHEETS, SW } from '../src/art/manifest';
import { buildFx, buildSwing } from '../src/art/fx';
import { PATHS, UPGRADE, UPGRADES, upgradeDepth } from '../src/data/upgrades';
import { ITEMS, ITEM_LIST, STARTER_POOL, STARTER_WEAPON, isLastingWeapon, newStack } from '../src/data/items';
import { MELEE_CONE, RANGED_CONE, leadAngle, pickTarget } from '../src/game/aim';
import { controlSign } from '../src/input';
import { GALE, chargePath, drawTraps, galeCalm, galeForce, gustForce, urgency } from '../src/game/warnings';
import { afterStrike, attackCooldown, COMBO_MS, nextBeat, sequenceSwing } from '../src/game/sequence';
import { boneFrame, flameScale } from '../src/game/status';
import { clearing } from '../src/game/practice';
import { FogField } from '../src/game/fog';
import { screenPoint, viewZoom, worldPoint, WIDE_ZOOM } from '../src/game/view';
import { Guard } from '../src/game/guard';
import { edge, throwBody } from '../src/game/impact';
import { BEAM, CRUMBLE, GLASS, GUST, HERO_R, LAMP, REBOUNDS, World, rebound } from '../src/game/world';
import { mirrored, traceBeam } from '../src/world/beam';
import { BOUNCE_TILES, GLASS as GLASS_WALLS, MIRROR as MIRROR_WALLS } from '../src/world/mapdef';
import { CANDLE_LIGHT, PALE_LIGHT, MEAL_HP, mealShared, shareMeal, ARROW_DROP_CHANCE, ARROW_MAX, ARROW_PILE, BASE_IFRAMES, BASE_PULL, FEATS, KIT_OFFER_SIZE, clearFeat, everCleared, featsOpen, pedestalItem, pinSlots, runTier, CHANCE_ODDS, rollChanceChest, tierClears, tierUnlocked, KIT_ROLES, PROWESS_START, campRest, comebackHp, heroFell, rescueFallen, attemptLost, coopRegroup, fallenOf, heroDown, isCoop, livesAtRisk, reviveDown, addArrows, buyUpgrade, discoverItem, kitChoices, kitPrice, kitRole, mergeBits, outfit, pinsOf, prowess, rerollBlock, rerollKit, rerollPrice, setPin, shopPrice, upgradeCost, upgradeLock, advanceTurn, bowEquipped, fillMissingCharges, createRun, finishRun, giveItem, heroStats, kitCost, kitOffer, packBits, rollChest, knowledgeOf, prizeTaken, setFlag, remember, shopStock, takePrize, takeRoadOffer, toggleKitItem, trimKit, unpackBits } from '../src/run';
import { newSave, parseSave } from '../src/save';
import { PLACES, atlasOf, mapOpen, placeOf, placeState } from '../src/atlas';
import { buildBell as buildBellArt, buildSeaMonsters, buildSkiff } from '../src/art/sea';
import { OceanField } from '../src/art/ocean';
import { current, TIDE } from '../src/game/tides';
import { STROKES, TOLL, UNDERTONE, quietBand, ringing, hallOf, pealQuarter, quarterOf, strokesNeeded, tollHalf, undertoneKnock, within } from '../src/game/tollzone';
import { SHEET_H, SHEET_W, paintAtlas } from '../src/art/worldmap';
import { campHero, campPortrait, trophyArt } from '../src/art/camp';
import { PIECES, STORY_FROM, duePiece, hearPiece } from '../src/data/story';
import { CHATS, CHAT_MAPS, CHEST, LINE_MAX, LOSS, NAMES, QUARRELS, VOICE_OF, castOf, chatsFor, wordsOf } from '../src/data/chatter';
import { disposition } from '../src/game/temper';
import { CHAT_HEARING, CHAT_REACH, CHAT_SHARE } from '../src/game/chatter';
import { HERO, IC, O } from '../src/art/manifest';
import { CAT, REMARKS, REMARK_MAX, catAt, pickRemark, sayRemark, type CampFacts } from '../src/data/camp';
import { campOffer, makeRemark, markCamp, spendActivity, takeActivity } from '../src/run';
import { BASE_LIGHT, BASE_SPEED } from '../src/run';
import { audio } from '../src/audio/audio';
import { TILE, controlsOf } from '../src/types';
import { isLocalHost, musicOn, soundHushed } from '../src/ui/sound';

const ledge = { solid: (x: number) => x === 1, pit: (x: number) => x === 2, deep: (x: number) => x === 3 };
assert.equal(edge(ledge, 1, 0, false), 'wall');
assert.equal(edge(ledge, 2, 0, true), 'pit');
assert.equal(edge(ledge, 3, 0, false), 'sink');
assert.equal(edge(ledge, 3, 0, true), 'water');
// The leading corner crosses (2,2), while the right side touches a grave at (2,1).
{
  const monster = { x: 27, y: 27, kx: 100, ky: 100, hp: 3, def: {}, thrownBy: {} };
  const world = { ...ledge, objs: [], solid: () => false, pit: (x: number, y: number) => x === 2 && y === 1 };
  let fell = false;
  const scene = { world, fx() {}, sfxAt() {} } as unknown as Parameters<typeof throwBody>[0];
  throwBody(scene, monster as unknown as Parameters<typeof throwBody>[1], 0.02, 4, (_, __, dmg, _x, _y, _stun, _by, final) => {
    fell = dmg === monster.hp && !!final;
  });
  assert(fell);
}

// Attack cues count down the final 240 ms of the attack timer, including short follow-ups.
assert.deepEqual([900, 240, 210, 120, 30, 1, 0, -10].map(urgency), [0, 0, 1/8, 0.5, 7/8, 1, 1, 1]);

for (const type of ['wolf', 'slime', 'bandit', 'lizard', 'shaman', 'skeleton']) {
  const rolls = Array.from({length: 100}, (_, i) => disposition(i, 'road', type));
  assert(rolls.some(Boolean) && rolls.includes(undefined));
  assert.equal(rolls[17], disposition(17, 'road', type));
}
assert.equal(disposition(42, 'arena', 'chief'), undefined);

// The three grades of arc share animation timings and differ in weight at the peak.
{
  const arcs = buildSwing();
  const ink = (frame: number) => arcs[frame].px.filter((p) => p !== '.').length;
  assert.equal(arcs.length, SHEETS.swing.frames);
  for (let i = 0; i < arcs.length; i++) assert(ink(i) > 0);
  assert(ink(SW.Silver2) < ink(SW.Sweep2) && ink(SW.Sweep2) < ink(SW.Heavy2));
  const effects = buildFx();
  for (const frame of [F.Furrow, F.Slipstream]) assert(effects[frame].px.some((p) => p !== '.'));
}

const save = newSave();
save.created = 1764000000000; // fixed, so the starter kit offers below are the same on every run of this script
save.heroes.push({ name: 'Ada', color: 0, renown: 100, upgrades: { vit: 2, wind: 1 }, kit: [null, null, null, null] });
save.heroes.push({ name: 'Bo', color: 1, renown: 5, upgrades: {}, kit: [null, null, null, null] });

for (const id of ['map1', 'map2', 'map3', 'map4', 'map5']) {
  const spawns = getMap(id, 3).spawns;
  assert.equal(elitesFor(id, spawns, 42, tierDef(1)).size, 0);
  const kinds = new Set();
  for (let seed = 0; seed < 100; seed++) {
    const picks = elitesFor(id, spawns, seed, tierDef(3));
    assert.deepEqual(picks, elitesFor(id, spawns, seed, tierDef(3)));
    assert.equal(new Set(spawns.filter(sp => picks.has(sp.id)).map(sp => sp.section)).size, picks.size);
    for (const kind of picks.values()) kinds.add(kind);
  }
  assert.equal(kinds.size, 3);
}

// Soulbound revival uses the same full-health fraction as Bone Knight,
// without changing the shared definition for ordinary skeletons.
for (const tier of [2, 3]) {
  const def = tierMonster(MONSTERS.skeleton, tierDef(tier));
  const elite = { def } as Parameters<typeof promote>[0];
  promote(elite, 'soul');
  assert.equal(Math.round(elite.maxHp * elite.def.revives!.hp), elite.maxHp);
  assert.equal(def.revives!.hp, 0.5);
}

// starter kit offers: six per hero, two for each role, stable until a run starts
const isWeapon = (id: string) => isLastingWeapon(ITEMS[id]);
assert.equal(KIT_OFFER_SIZE, 6);
for (let n = 0; n < 200; n++) {
  save.runsPlayed = n;
  for (const h of [0, 1]) {
    const o = kitOffer(save, h);
    assert.equal(o.length, KIT_OFFER_SIZE, 'six offers');
    assert.equal(new Set(o).size, KIT_OFFER_SIZE, 'offers are distinct');
    assert.ok(o.every((id) => save.pool.includes(id) && id !== 'fists' && id !== STARTER_WEAPON), 'offers come from the unlocked pool');
    for (const r of KIT_ROLES) assert.equal(o.filter((id) => kitRole(ITEMS[id]) === r.role).length, r.offers, `${r.offers} offers are ${r.name}`);
    assert.deepEqual(o.map((id) => kitRole(ITEMS[id])), ['weapon', 'weapon', 'active', 'active', 'passive', 'passive'], 'listed role by role');
    assert.deepEqual(kitOffer(save, h), o, 'the offer does not change until a run starts');
  }
}
assert.deepEqual([kitRole(ITEMS.bow), kitRole(ITEMS.knives), kitRole(ITEMS.shield), kitRole(ITEMS.lantern)], ['weapon', 'active', 'active', 'passive']);
const seenOffers = new Set<string>();
for (let n = 0; n < 30; n++) {
  save.runsPlayed = n;
  seenOffers.add(kitOffer(save, 0).join());
}
assert.ok(seenOffers.size > 10, 'offers vary from run to run');
save.runsPlayed = 0;

// Prowess pays for the kit: every hero starts with 3, and it is a budget, not a purse
assert.equal(PROWESS_START, 3);
assert.equal(prowess(save.heroes[0]), 3);
assert.equal(prowess({ name: 'Vet', color: 0, renown: 0, upgrades: {}, kit: [], feats: ['half:map1', 'clear:map1:1'] }), 5);
for (const d of ITEM_LIST) assert.ok(d.kit >= [1, 3, 5, 8][d.rarity] && d.kit <= [2, 4, 7, 10][d.rarity], `${d.id} is priced for its rarity`);
assert.ok(STARTER_POOL.some((id) => isWeapon(id) && ITEMS[id].kit <= PROWESS_START), 'a new hero can afford a weapon');

for (const id of ['map1', 'map2', 'map3', 'map4', 'map5', 'bell']) {
  const original = getMap(id);
  const arena = clearing(original);
  assert.notEqual(arena.tiles, original.tiles);
  assert.equal(arena.spawns.length, 0);
  assert.equal(arena.objects.length, 1);
  assert(original.spawns.length > 0);
}

// choosing from the offer
const offer = kitOffer(save, 0);
const weapon = offer.find(isWeapon)!;
const notOffered = save.pool.find((id) => !offer.includes(id))!;
assert.equal(toggleKitItem(save, 0, notOffered), 'none', 'cannot take an item that is not on offer');
assert.equal(toggleKitItem(save, 0, weapon), 'added');
assert.equal(save.heroes[0].kit[0], weapon);
assert.equal(toggleKitItem(save, 0, weapon), 'removed');
assert.equal(toggleKitItem(save, 0, weapon), 'added');
assert.equal(kitCost(save.heroes[0]), ITEMS[weapon].kit);
assert.equal(kitPrice(weapon), ITEMS[weapon].kit);

// pinned item: always available on top of the offer, and pinning does not redraw the rest
assert.deepEqual(pinsOf(save, 1), []);
assert.equal(setPin(save, 1, 'frost'), false, 'only an unlocked item can be pinned');
assert.equal(setPin(save, 1, STARTER_WEAPON), false, 'the starter weapon cannot be pinned');
const unpinned = kitOffer(save, 1);
assert.equal(setPin(save, 1, 'spear'), true);
assert.deepEqual(pinsOf(save, 1), ['spear']);
assert.equal(kitChoices(save, 1)[0], 'spear', 'the pin leads the choices');
assert.ok(!kitOffer(save, 1).includes('spear'), 'and does not take up an offer as well');
assert.equal(kitOffer(save, 1).length, KIT_OFFER_SIZE);
assert.ok(unpinned.filter((id) => id !== 'spear').every((id) => kitOffer(save, 1).includes(id)), 'pinning leaves the other offers as they were');
assert.equal(toggleKitItem(save, 1, 'spear'), 'added', 'the pin can be chosen whatever the offer holds');
assert.equal(kitCost(save.heroes[1]), 3);
assert.equal(toggleKitItem(save, 1, kitOffer(save, 1).find((id) => ITEMS[id].slot === 'active')!), 'cost', 'cannot choose more than the hero has Prowess for');
assert.equal(setPin(save, 1, 'bow'), true, 'the pin can be changed');
assert.ok(save.heroes[1].kit.every((id) => !id || kitChoices(save, 1).includes(id)), 'an item that is neither pinned nor offered leaves the kit');
assert.equal(setPin(save, 1, null), true);
save.heroes[1].kit = [null, null, null, null];
save.heroes[1].kit[1] = save.pool.find((id) => !kitOffer(save, 1).includes(id) && ITEMS[id].slot === 'active')!;
trimKit(save, 1);
assert.deepEqual(save.heroes[1].kit, [null, null, null, null], 'items that are not on offer are removed');

// A held shield never refreshes the perfect block, even through a forced drop or bunched inputs.
{
  const guard = new Guard();
  guard.update(0, true, true);
  assert(guard.take(179));
  assert(!guard.take(179));
  guard.update(200, false, false);
  guard.update(499, true, true);
  assert(!guard.take(499));
  guard.update(900, true, true);
  assert(!guard.take(900));
  guard.update(900, false, false);
  guard.update(900, true, true);
  assert(!guard.take(1080));
  guard.update(1400, false, false);
  guard.update(1400, true, true);
  guard.update(1401, true, false);
  assert(!guard.take(1402));
  guard.update(2000, true, true);
  assert(!guard.take(2000));
  guard.update(2001, false, false);
  guard.update(2001, true, true);
  assert(guard.take(2001));
}

// starting a run
const run = createRun(save, [0, 1], 'map1');
save.run = run;
assert.equal(run.lives, 2 * 2 + 1, 'two lives per hero plus Second Wind');
assert.equal(save.heroes[0].renown, 100, 'a kit costs no renown');
assert.equal(run.heroes[0].slots[0]?.id, weapon);
assert.deepEqual(save.heroes[0].kit, [null, null, null, null], 'the kit is used up');
assert.equal(save.runsPlayed, 1);
// every hero sets out with the starter weapon, in the first active slot the kit left empty
assert.equal(STARTER_WEAPON, 'sword');
assert.deepEqual(run.heroes[0].slots.map((s) => s?.id ?? null), [weapon, STARTER_WEAPON, null]);
assert.deepEqual(run.heroes[1].slots.map((s) => s?.id ?? null), [STARTER_WEAPON, null, null]);
assert.ok(!ITEM_LIST.includes(ITEMS[STARTER_WEAPON]) && !STARTER_POOL.includes(STARTER_WEAPON), 'the starter weapon is never loot');
assert.equal(save.heroes[1].renown, 5);
assert.equal(heroStats(save, run.heroes[0]).maxHp, 20 + 8);
assert.equal(run.heroes[0].hp, 28);
run.heroes[0].slots[0] = { id: 'club' };
run.heroes[0].passive = { id: 'lantern' };
assert.equal(heroStats(save, run.heroes[0]).light, 5 + 3);

// inventory
const bo = run.heroes[1];
assert.equal(giveItem(bo, { id: 'bow' }), 'slot');
assert.equal(giveItem(bo, { id: 'armour' }), 'slot');
assert.equal(giveItem(bo, { id: 'lantern' }), 'pack', 'second passive goes to the pack');
assert.equal(giveItem(bo, { id: 'club' }), 'slot', 'the starter sword and the bow leave one active slot');
for (let i = 0; i < 5; i++) assert.equal(giveItem(bo, { id: 'club' }), 'pack');
assert.equal(giveItem(bo, { id: 'club' }), null, 'full pack refuses');

// loot is fixed per run and chest, and drawn from the pool
const a = rollChest(run, save, 'chest1', 'common');
const b = rollChest(run, save, 'chest1', 'common');
assert.deepEqual(a, b);
for (let i = 0; i < 200; i++) {
  const it = rollChest(run, save, 'c' + i, i % 2 ? 'good' : 'rare').item.id;
  assert.ok(STARTER_POOL.includes(it), `${it} is not in the pool`);
  const w = rollChest(run, save, 'w' + i, 'weapon').item.id;
  assert.ok(isLastingWeapon(ITEMS[w]), `${w} is not a lasting weapon`);
}
const stock = shopStock(run, save, 2);
assert.ok(stock.length >= 5 && stock.some((e) => e.kind === 'heal'));
setFlag(run, `shop:2:${stock[0].key}`);
assert.equal(shopStock(run, save, 2).length, stock.length - 1, 'sold stock disappears');

// turn order
assert.equal(run.active, 0);
advanceTurn(run);
advanceTurn(run);
assert.equal(run.active, 0);

// falling and rescue: a death holds the life at risk where the hero fell, and reaching the spot wins it back
{
  const s = newSave();
  s.heroes.push({ name: 'Ka', color: 0, renown: 0, upgrades: { vit: 1 }, kit: [null, null, null, null] });
  s.heroes.push({ name: 'Lu', color: 1, renown: 0, upgrades: {}, kit: [null, null, null, null] });
  const r = createRun(s, [0, 1], 'map1');
  assert.equal(r.lives, 4);
  r.heroes[0].hp = 3;
  assert.equal(heroFell(s, r, 100.4, 200.6), false);
  assert.equal(r.lives, 3, 'the life leaves the pool');
  assert.deepEqual(r.fallen, [{ hero: 0, x: 100, y: 201 }], 'and waits where the hero fell');
  assert.equal(livesAtRisk(r), 1);
  assert.equal(r.heroes[0].deaths, 1);
  assert.equal(r.heroes[0].hp, 24, 'the fallen hero comes back at full health');
  assert.equal(r.heroes[0].bonusHp, comebackHp(24), 'with comeback health on top');
  assert.equal(comebackHp(24), 6);
  assert.equal(comebackHp(20), 5);
  advanceTurn(r);
  assert.equal(rescueFallen(r), 0, 'the next hero reaches the spot');
  assert.equal(r.lives, 4, 'and the life is back');
  assert.deepEqual(r.fallen, []);
  assert.equal(rescueFallen(r), null, 'nobody left to rescue');
  assert.equal(r.lives, 4);
  // the rescuer falls first: both lives are spent and nobody is left waiting
  assert.equal(heroFell(s, r, 10, 10), false);
  advanceTurn(r);
  assert.equal(heroFell(s, r, 20, 20), false);
  assert.equal(r.lives, 2);
  assert.deepEqual(r.fallen, []);
  // the last life can still be rescued: the party plays on with none in the pool
  assert.equal(heroFell(s, r, 30, 30), false);
  assert.equal(heroFell(s, r, 40, 40), true, 'lives 2: a death and a failed rescue end the run');
  assert.equal(r.lives, 0);
  r.lives = 1;
  r.fallen = [];
  assert.equal(heroFell(s, r, 30, 30), false, 'the last life is held, not lost');
  assert.deepEqual([r.lives, fallenOf(r)[0]?.hero], [0, r.active]);
  assert.equal(rescueFallen(r), r.active);
  assert.equal(r.lives, 1);
  assert.equal(heroFell(s, r, 30, 30), false);
  assert.equal(heroFell(s, r, 30, 30), true, 'falling on the last-chance rescue ends the run');
  assert.equal(r.lives, 0, 'lives never go below zero');
  // a save from before rescues existed has no marker: its next death behaves like any first death
  const olderRun = JSON.parse(JSON.stringify(createRun(s, [0], 'map1')));
  delete olderRun.fallen;
  assert.equal(heroFell(s, olderRun, 5, 5), false);
  assert.equal(olderRun.lives, 1);
  // a save from before co-op holds one fallen hero, or null, where the list now is: both still load
  const single = JSON.parse(JSON.stringify(createRun(s, [0, 1], 'map1')));
  single.fallen = { hero: 1, x: 8, y: 9 };
  assert.deepEqual(fallenOf(single), [{ hero: 1, x: 8, y: 9 }]);
  assert.equal(livesAtRisk(single), 1);
  assert.equal(rescueFallen(single), 1, 'and the hero in it can still be rescued');
  single.fallen = null;
  assert.deepEqual(fallenOf(single), []);
  assert.equal(heroFell(s, single, 5, 5), false);
  assert.equal(isCoop(single), false, 'a run with no mode is played in turns');

  // campfires: everyone rests up to half health, nobody is lowered, and the arriving hero's comeback health ends
  const c = createRun(s, [0, 1], 'map1');
  c.heroes[0].hp = 2;
  c.heroes[0].bonusHp = 4;
  c.heroes[1].hp = 17;
  c.heroes[1].bonusHp = 5; // waiting for their turn after a death
  assert.deepEqual(campRest(s, c), [10, 0], 'the camp is told what each hero got back');
  assert.equal(c.heroes[0].hp, 12, 'half of 24');
  assert.equal(c.heroes[0].bonusHp, 0);
  assert.equal(c.heroes[1].hp, 17, 'a hero above half is left alone');
  assert.equal(c.heroes[1].bonusHp, 5, 'a waiting hero keeps their comeback health');
  c.heroes[1].hp = 1;
  assert.deepEqual(campRest(s, c), [0, 9]);
  assert.equal(c.heroes[1].hp, 10, 'half of 20');

  // a shared meal: once at each campfire, only at the one the party is camped at, and never past full health
  assert.ok(!shareMeal(s, c, 0), 'there is no meal at the start of the map');
  c.checkpoint = 1;
  assert.ok(!shareMeal(s, c, 2), 'nor at a campfire the party has not reached');
  c.heroes[0].hp = 23;
  assert.ok(!mealShared(c, 1));
  assert.ok(shareMeal(s, c, 1));
  assert.equal(c.heroes[0].hp, 24, 'a meal does not fill a hero past full health');
  assert.equal(c.heroes[1].hp, 10 + MEAL_HP);
  assert.ok(mealShared(c, 1) && !shareMeal(s, c, 1), 'one meal to a campfire');
  assert.equal(c.heroes[1].hp, 10 + MEAL_HP);
  c.checkpoint = 2;
  c.heroes[0].hp = 30; // more than their most just now, as after taking off a ring that raised it
  assert.ok(shareMeal(s, c, 2), 'the next campfire has its own');
  assert.equal(c.heroes[0].hp, 30, 'a meal never lowers a hero who holds more than their most');

  // The party shares one optional activity at a fire. Reopening camp and replaying a request cannot stack it.
  const visit = createRun(s, [0, 1], 'map1');
  visit.checkpoint = 1;
  const bow = { id: 'bow', charges: ARROW_MAX - 4 };
  visit.heroes[0].slots[1] = bow;
  const offers = new Set();
  for (let seed = 1; seed <= 200; seed++) {
    visit.seed = seed;
    const offer = campOffer(visit, 1);
    assert.equal(campOffer(visit, 1), offer);
    offers.add(offer);
  }
  assert.deepEqual(offers, new Set([undefined, 'sharpen', 'study', 'arrows', 'tend', 'listen', 'story']));
  const clue = () => 'A wolf to the east.';
  for (const offer of ['arrows', 'sharpen', 'study', 'tend', 'listen', 'story'] as const) {
    visit.campLife = { index: 1, wet: true, offer };
    assert.ok(!takeActivity(visit, 2, offer, clue));
    assert.ok(!takeActivity(visit, 1, offer === 'study' ? 'tend' : 'study', clue));
    assert.ok(takeActivity(visit, 1, offer, clue));
    assert.ok(!takeActivity(visit, 1, offer, clue));
    if (offer === 'arrows') assert.equal(bow.charges, ARROW_MAX);
    if (offer === 'listen') assert.equal(visit.campLife.result, clue());
    const uses = offer === 'sharpen' ? 3 : offer === 'story' || offer === 'tend' ? 1 : 0;
    for (let i = 0; i < uses; i++) assert.ok(spendActivity(visit, offer));
    assert.ok(!spendActivity(visit, offer));
  }
  visit.campLife = { index: 1, wet: true, offer: 'tend', left: 1, result: 'Ward' };
  visit.checkpoint++;
  assert.ok(!spendActivity(visit, 'tend'), 'a ward expires at the next fire');

  // ---- co-op: everyone is in the world at once
  const co = createRun(s, [0, 1], 'map1', 1, 'coop');
  assert.ok(isCoop(co));
  assert.equal(isCoop(createRun(s, [0, 1], 'map1')), false);
  assert.deepEqual([co.lives, co.fallen, co.active], [4, [], 0]);
  // a hero goes down: a life leaves the pool and waits with them, and the attempt goes on
  co.heroes[1].bonusHp = 3;
  assert.equal(heroDown(co, 1, 50.4, 60.6), false, 'one hero is still standing');
  assert.deepEqual([co.lives, livesAtRisk(co), co.heroes[1].hp, co.heroes[1].deaths, co.heroes[1].bonusHp], [3, 1, 0, 1, 0]);
  assert.deepEqual(co.fallen, [{ hero: 1, x: 50, y: 61 }]);
  assert.equal(heroDown(co, 1, 0, 0), false, 'going down twice changes nothing');
  assert.deepEqual([co.lives, co.heroes[1].deaths, fallenOf(co).length], [3, 1, 1]);
  // a partner reaches them: the life comes back and they stand up at half health
  assert.equal(reviveDown(s, co, 0), null, 'a standing hero cannot be helped up');
  assert.deepEqual(reviveDown(s, co, 1), { hero: 1, x: 50, y: 61 });
  assert.deepEqual([co.lives, co.fallen, co.heroes[1].hp], [4, [], 10]);
  // everyone down at once: the attempt is lost, and so is every life that waited
  assert.equal(heroDown(co, 0, 1, 1), false);
  assert.equal(heroDown(co, 1, 2, 2), true, 'nobody is left standing');
  assert.deepEqual([co.lives, livesAtRisk(co)], [2, 2]);
  assert.equal(attemptLost(s, co), false, 'two lives are left in the pool');
  assert.deepEqual([co.lives, co.fallen], [2, []]);
  assert.deepEqual(co.heroes.map((h) => [h.hp, h.bonusHp]), [[24, 6], [20, 5]], 'everyone is back at full health with comeback health');
  // the last lives still buy an attempt: the party starts again with nothing in the pool
  co.heroes[0].hp = 3;
  assert.equal(heroDown(co, 0, 1, 1), false);
  assert.equal(heroDown(co, 1, 2, 2), true);
  assert.equal(attemptLost(s, co), false, 'two lives were waiting to pay for it');
  assert.deepEqual([co.lives, co.fallen], [0, []]);
  assert.deepEqual(co.heroes.map((h) => [h.hp, h.bonusHp]), [[24, 6], [20, 5]]);
  // everyone down with no life waiting anywhere: the run is over
  assert.equal(heroDown(co, 0, 1, 1), false);
  assert.equal(heroDown(co, 1, 2, 2), true);
  assert.equal(livesAtRisk(co), 0);
  assert.equal(attemptLost(s, co), true, 'nothing is left to pay for another attempt');
  assert.deepEqual([co.lives, co.fallen], [0, []]);
  // with the pool empty a hero is down all the same, and can still be helped up: there is just no life to win back
  const dry = createRun(s, [0, 1], 'map1', 1, 'coop');
  dry.lives = 1;
  assert.equal(heroDown(dry, 0, 5, 5), false);
  assert.equal(reviveDown(s, dry, 0)?.hero, 0);
  assert.equal(dry.lives, 1);
  dry.lives = 0;
  assert.equal(heroDown(dry, 0, 5, 5), false);
  assert.deepEqual([dry.lives, livesAtRisk(dry), dry.fallen], [0, 0, [{ hero: 0, x: 5, y: 5, life: false }]]);
  assert.equal(reviveDown(s, dry, 0)?.life, false);
  assert.deepEqual([dry.lives, dry.heroes[0].hp], [0, 12], 'no life comes back from an empty pool');
  // one life left and everyone down: the second hero has no life to leave, and the one life pays for a last attempt
  dry.lives = 1;
  heroDown(dry, 0, 5, 5);
  assert.equal(heroDown(dry, 1, 6, 6), true);
  assert.deepEqual([dry.lives, livesAtRisk(dry)], [0, 1]);
  assert.equal(attemptLost(s, dry), false);
  assert.deepEqual([dry.lives, dry.fallen, dry.heroes[1].hp], [0, [], 20]);
  // on that last attempt a hero who goes down can still be helped up, and only everyone down at once ends the run
  assert.equal(heroDown(dry, 1, 6, 6), false);
  assert.equal(reviveDown(s, dry, 1)?.life, false);
  heroDown(dry, 0, 5, 5);
  assert.equal(heroDown(dry, 1, 6, 6), true);
  assert.equal(attemptLost(s, dry), true);
  // the campfire: whoever is still down gets up there, the life that waited with them is lost, and all comeback health ends
  const cf = createRun(s, [0, 1], 'map1', 1, 'coop');
  cf.heroes[0].hp = 20;
  cf.heroes[0].bonusHp = 6;
  cf.heroes[1].bonusHp = 5;
  heroDown(cf, 1, 9, 9);
  assert.deepEqual(campRest(s, cf), [0, 10], 'a hero who was down gets back all of their half');
  assert.deepEqual([cf.lives, cf.fallen], [3, []]);
  assert.deepEqual(cf.heroes.map((h) => [h.hp, h.bonusHp]), [[20, 0], [10, 0]]);
  // an attempt that was never finished is not charged: the life goes back and the hero stands at half health
  heroDown(cf, 0, 9, 9);
  coopRegroup(s, cf);
  assert.deepEqual([cf.lives, cf.fallen, cf.heroes[0].hp], [3, [], 12]);
  // a clear "without falling" means never having gone down
  assert.deepEqual(cf.heroes.map((h) => h.deaths), [1, 1]);

  // ---- co-op: monsters have more health for a party in the world together, and bosses more again
  const t1 = TIERS[0];
  assert.equal(tierForParty(t1, 1), t1, 'a party of one plays the table as written');
  const two = tierForParty(t1, 2);
  assert.deepEqual(PARTY_HP[1], { hp: 1.5, boss: 1.6 });
  assert.equal(two.dmg, t1.dmg, 'damage is not changed');
  assert.equal(scaleHp(10, two), Math.round(10 * t1.hp * 1.5));
  assert.deepEqual(CHIEF_PHASES.map((h) => scaleBossHp(h, two)), CHIEF_PHASES.map((h) => Math.round(h * t1.hp * 1.6)));
  assert.deepEqual(CHIEF_PHASES.map((h) => scaleBossHp(h, t1)), CHIEF_PHASES.map((h) => scaleHp(h, t1)), 'in turns a boss is scaled as before');
  assert.equal(tierForParty(t1, 9).hp, t1.hp * PARTY_HP[PARTY_HP.length - 1].hp, 'a larger party than the table plays as its last row');
  const twoOnMap = tierForParty(tierOnMap(TIERS[1], { hp: 1.5, dmg: 1.2 }), 2);
  assert.equal(scaleBossHp(100, twoOnMap), Math.round(100 * TIERS[1].hp * 1.5 * 1.6), "the party's multiplier goes on top of the map's");
}

// fog packing
const bits = new Uint8Array(1000).map((_, i) => (i * 7) % 3 === 0 ? 1 : 0);
assert.deepEqual(unpackBits(packBits(bits), 1000), bits);

// world: gates and puzzles
const def = getMap('map1');
let w = new World(def, run, save);
const gate = (p: string) => w.objs.filter((o) => o.def.type === 'gate' && o.def.puzzle === p);
assert.ok(gate('log').every((g) => !g.open) && w.solid(78, 28), 'log gate starts shut');
const plate = w.ofPuzzle('log', 'plate')[0];
w.updatePlates([{ x: plate.x, y: plate.y }]);
w.syncGates();
assert.ok(gate('log')[0].open, 'standing on the plate opens the gate');
w.updatePlates([{ x: 0, y: 0 }]);
w.syncGates();
assert.ok(!gate('log')[0].open, 'stepping off shuts it');
const block = w.ofPuzzle('log', 'block')[0];
block.x = plate.x;
block.y = plate.y;
assert.deepEqual(w.updatePlates([{ x: 0, y: 0 }]), ['log'], 'block on the plate solves it');
setFlag(run, 'pz:log');
w.syncGates();
assert.ok(gate('log')[0].open && !w.solid(78, 28));
w = new World(def, run, save);
assert.ok(gate('log')[0].open, 'solved puzzles survive a reload');
assert.deepEqual([w.ofPuzzle('log', 'block')[0].x, w.ofPuzzle('log', 'block')[0].y], [plate.x, plate.y], 'the block rests on its plate');
// timed gate
w.timers.gauntlet = 3;
w.syncGates();
assert.ok(gate('gauntlet').every((g) => g.open));
w.timers.gauntlet = 0;
w.syncGates((o) => o.y !== 80); // someone stands in the y=80 gate
assert.deepEqual(gate('gauntlet').map((g) => g.open), [true, false], 'a gate will not shut on someone standing in it');
// hidden wall
assert.equal(w.tile(129, 63), T.CaveWall);
setFlag(run, 'pz:torch');
w.syncGates();
assert.ok(w.walkable(129, 63), 'the crooked torch opens the wall');
// boss door and shortcuts kept between runs
w.bossLocked = true;
w.syncGates();
assert.ok(gate('boss').every((g) => !g.open));
save.knowledge.map1 = { secrets: [], shortcuts: ['shortcut'], bestCheckpoint: 0, clears: 0 };
w = new World(def, createRun(save, [0], 'map1'), save);
assert.ok(w.objs.find((o) => o.def.type === 'gate' && o.def.puzzle === 'shortcut')!.open, 'shortcut stays open in later runs');
// sight and pathing
w.computeVisible(10, 50, 7);
assert.ok(w.visible[w.idx(12, 50)] && !w.visible[w.idx(40, 50)]);
w.computeFlow(10, 50);
assert.ok(w.flow[w.idx(14, 50)] === 4);
// The camera and fog render a decision the world has already made. Neither grants sight.
{
  assert.equal(viewZoom(true, 'day', false), WIDE_ZOOM);
  assert.equal(viewZoom(false, 'day', false), 1);
  assert.equal(viewZoom(true, 'day', true), 1);
  for (const grade of ['dusk', 'night'] as const) assert.equal(viewZoom(true, grade, false), 1);
  for (const zoom of [1, WIDE_ZOOM]) {
    const cam = { scrollX: 432, scrollY: 183, zoom };
    for (const [x, y] of [[0, 0], [192, 108], [375, 197]]) {
      const point = worldPoint(cam, x, y);
      const back = screenPoint(cam, point.x, point.y);
      assert(Math.abs(x - back.x) < 1e-6 && Math.abs(y - back.y) < 1e-6);
    }
  }

  const map = new World(def, createRun(save, [0], 'map1'), save);
  const fire = map.objs.find(o => o.def.type === 'campfire')!;
  const f = map.idx(fire.x, fire.y);
  const fog = new FogField(map, new Uint8Array(SHEETS.tiles.frames * 64).fill(100));
  const sample = (now = 0, still = false, checkpoint = 0) => {
    const out = new Uint8ClampedArray(40 * 40 * 4);
    fog.paint(out, 40, fire.x - 2, fire.y - 2, now, still, checkpoint);
    return out;
  };
  const center = (20 * 40 + 20) * 4;
  const ember = (18 * 40 + 20) * 4;
  const lit = fire.def.index!;
  assert.deepEqual(sample(), sample(0, false, lit), 'an undiscovered fire gives nothing away');
  map.explored.fill(1);
  const known = sample();
  assert(known[center + 3] > 100 && known[center + 3] < 225);
  assert(sample(0, false, lit)[ember] > known[ember] + 120, 'a lit fire glows on remembered ground');
  fog.observe(0, 0);
  map.visible.fill(1);
  fog.observe(0, 100);
  assert(sample(100)[center + 3] > 0, 'a wisp trails the reveal');
  assert.equal(sample(700)[center + 3], 0, 'full colour returns');
  assert.equal(sample(100, true)[center + 3], 0, 'reduced motion clears at once');
  fog.observe(1, 120);
  assert.equal(sample(120)[center + 3], 0, 'watching a partner clears old wisps');

  // One tile opens in otherwise clear ground. Check both sides of all four seams.
  const alpha = (pixels: Uint8ClampedArray, x: number, y: number) => pixels[(y * 40 + x) * 4 + 3];
  map.visible[f] = 0;
  fog.observe(1, 200);
  map.visible[f] = 1;
  fog.observe(1, 300);
  const reveal = sample(300);
  assert.notDeepEqual(reveal, sample(440), 'wisps drift during the reveal');
  assert.equal(alpha(sample(780), 15, 20), 0, 'the blended wisp clears with the tile');
  map.visible[f] = map.explored[f] = 0;
  const grids = [map.visible.slice(), map.explored.slice()];
  const frame = sample(900);
  for (let n = 16; n < 24; n++) {
    for (const [x, y] of [[15, n], [24, n], [n, 15], [n, 24]]) {
      assert(alpha(reveal, x, y) > 0, 'wisps cross the tile boundary');
      assert(alpha(frame, x, y) >= 240, 'the fog feathers to opaque on the explored side');
    }
  }
  assert(alpha(frame, 15, 15) >= 230, 'the feather wraps around unexplored corners');
  assert(alpha(frame, 12, 20) < 100, 'the visible tile beside the fog stays readable');
  assert.notDeepEqual(frame, sample(1800), 'the rim moves between steps');
  assert.deepEqual(sample(900, true), sample(1800, true));
  for (let y = 16; y < 24; y++) for (let x = 16; x < 24; x++) assert.equal(frame[(y * 40 + x) * 4 + 3], 255);
  assert.deepEqual([map.visible, map.explored], grids);
}
// two heroes in one world: each has a sight and a flow field of their own, and either can hold a plate down
{
  const n = w.w * w.h;
  const seeA = new Uint8Array(n);
  const seeB = new Uint8Array(n);
  w.computeVisible(10, 50, 7, seeA);
  w.computeVisible(40, 50, 7, seeB);
  assert.ok(seeA[w.idx(12, 50)] && !seeA[w.idx(40, 50)], 'the first hero sees their own surroundings');
  assert.ok(seeB[w.idx(40, 50)] && !seeB[w.idx(12, 50)], 'the second hero sees theirs, and not the first hero\'s');
  assert.ok(w.visible[w.idx(12, 50)] && !w.visible[w.idx(40, 50)], 'and neither wrote into the world\'s own grid');
  const flowA = new Int16Array(n).fill(999);
  const flowB = new Int16Array(n).fill(999);
  w.computeFlow(10, 50, flowA);
  w.computeFlow(14, 50, flowB);
  assert.deepEqual([flowA[w.idx(14, 50)], flowB[w.idx(14, 50)], flowB[w.idx(10, 50)]], [4, 0, 4], 'each flow field counts steps to its own hero');
  assert.equal(w.flow[w.idx(14, 50)], 4, 'and the world\'s own field is left alone');

  const w3 = new World(def, createRun(save, [0, 1], 'map1'), save);
  const p3 = w3.ofPuzzle('log', 'plate')[0];
  const g3 = w3.objs.find((o) => o.def.type === 'gate' && o.def.puzzle === 'log')!;
  w3.updatePlates([{ x: 0, y: 0 }, { x: p3.x, y: p3.y }]);
  w3.syncGates();
  assert.ok(g3.open, 'the second hero on the plate holds the gate open for the first');
  w3.updatePlates([{ x: g3.x, y: g3.y }, { x: 0, y: 0 }]);
  w3.syncGates((o) => !(o.x === g3.x && o.y === g3.y));
  assert.ok(g3.open, 'it does not drop on a hero standing in it when the other steps off');
  w3.updatePlates([{ x: 0, y: 0 }, { x: 0, y: 0 }]);
  w3.syncGates();
  assert.ok(!g3.open, 'and shuts once both are clear');
  assert.deepEqual(w3.updatePlates([{ x: p3.x, y: p3.y }, { x: p3.x, y: p3.y }]), [], 'two heroes on a plate do not solve what needs a block');
}
assert.ok(w.los(10, 50, 14, 50) && !w.los(10, 50, 10, 40));

// arrows: a new bow holds 120, piles refill it up to the cap, and only a hero with a bow can use them
assert.equal(newStack('bow').charges, 120);
assert.ok(isLastingWeapon(ITEMS.bow) && !isLastingWeapon(ITEMS.knives) && !isLastingWeapon(ITEMS.bombs));
const archer = run.heroes[1];
archer.slots = [{ id: 'club' }, null, null];
archer.pack.fill(null);
assert.equal(bowEquipped(archer), false);
assert.equal(addArrows(archer, ARROW_PILE), 0, 'no bow, no use for arrows');
archer.pack[0] = { id: 'bow', charges: 0 };
assert.equal(bowEquipped(archer), false, 'a bow in the pack is not equipped');
assert.equal(addArrows(archer, ARROW_PILE), 10, 'a bow in the pack can still be refilled');
archer.slots[1] = { id: 'bow', charges: ARROW_MAX - 4 };
assert.equal(bowEquipped(archer), true);
assert.equal(addArrows(archer, ARROW_PILE), 4, 'the equipped bow fills first, up to the cap');
assert.equal(addArrows(archer, ARROW_PILE), 10, 'then the spare bow');
assert.equal(archer.pack[0]!.charges, 20);
archer.slots[2] = { id: 'bow' }; // a bow saved before arrows existed
fillMissingCharges(run);
assert.equal(archer.slots[2]!.charges, 120);

// ending a run pays out
run.heroes[0].gold = 40;
run.heroes[0].earned = 15;
run.checkpoint = 3;
const sum = finishRun(save, false, []);
assert.equal(sum.rows[0].total, 55);
assert.equal(save.heroes[0].renown, 100 + 55);
assert.deepEqual(sum.rows[0].feats, [], 'no halfway campfire given, no Prowess earned');
assert.equal(save.run, null);
assert.equal(save.knowledge.map1.bestCheckpoint, 3);

// saves round-trip and reject junk
assert.deepEqual(parseSave(JSON.stringify(save)).heroes, save.heroes);
assert.throws(() => parseSave('{"hello":1}'));
// the sword the hidden grove used to unlock is the starter weapon now: an old save has the longsword instead
const oldPool = newSave();
oldPool.pool.push('sword');
const moved = parseSave(JSON.stringify(oldPool)).pool;
assert.ok(moved.includes('longsword') && !moved.includes('sword'));
assert.equal(getMap('map1').objects.find((o) => o.secret === 's1' && o.type === 'pedestal')!.item, 'longsword');

// secret prizes: the item on a secret's pedestal is won once per save, then the pedestal stands empty
{
  const s = newSave();
  s.heroes.push({ name: 'Sy', color: 0, renown: 0, upgrades: {}, kit: [null, null, null, null] });
  const map = getMap('map1');
  const pedestals = map.objects.filter((o) => o.type === 'pedestal' && o.secret);
  // the marked tree's grove has no pedestal: its chest is rolled on the table of odds, on every run
  assert.deepEqual(pedestals.map((o) => o.secret).sort(), map.secrets.map((x) => x.id).filter((id) => id !== 's4').sort(), 'every secret on map 1 but the marked tree has one prize');
  assert.ok(pedestals.every((o) => !STARTER_POOL.includes(o.item!)), 'and each prize is an item a new save has yet to discover');
  const openOf = (r: ReturnType<typeof createRun>, secret: string) => new World(map, r, s).objs.find((o) => o.def.type === 'pedestal' && o.def.secret === secret)!.open;
  let r = createRun(s, [0], 'map1');
  assert.equal(prizeTaken(s, 'map1', 's1'), false);
  assert.equal(openOf(r, 's1'), false, 'the prize waits on a save that has not won it');
  knowledgeOf(s, 'map1').secrets.push('s1');
  assert.equal(openOf(createRun(s, [0], 'map1'), 's1'), false, 'finding the room is not winning the prize');
  takePrize(s, 'map1', 's1');
  takePrize(s, 'map1', 's1');
  assert.deepEqual(s.knowledge.map1.prizes, ['s1'], 'a prize is won once');
  r = createRun(s, [0], 'map1');
  assert.equal(openOf(r, 's1'), true, 'on the next run the pedestal is empty');
  assert.equal(openOf(r, 's2'), false, 'the other secrets still hold theirs');
  const chest = new World(map, r, s).objs.find((o) => o.def.type === 'chest' && o.x === 68 && o.y === 18)!;
  assert.equal(chest.open, false, 'and the chest in the room is there every run');
  assert.deepEqual(parseSave(JSON.stringify(s)).knowledge.map1.prizes, ['s1'], 'prizes survive a save');
  // a save from before prizes: a found secret whose item reached the pool has been won, any other has not
  const older = JSON.parse(JSON.stringify(s));
  delete older.knowledge.map1.prizes;
  older.knowledge.map1.secrets = ['s1', 's2', 's3'];
  older.pool.push('longsword', 'frost');
  assert.deepEqual(parseSave(JSON.stringify(older)).knowledge.map1.prizes, ['s1', 's3'], 'the dash boots were never taken, so that prize still waits');
  older.knowledge.map9 = { secrets: ['x'], shortcuts: [], bestCheckpoint: 0, clears: 0 };
  assert.deepEqual(parseSave(JSON.stringify(older)).knowledge.map9.prizes, ['x'], 'a map this build does not know is left as found');
}
// a kit of three actives leaves no slot free, so the starter weapon rides in the pack
const kitted = newSave();
kitted.created = 1764000000000;
kitted.heroes.push({ name: 'Jo', color: 0, renown: 0, upgrades: {}, kit: [null, null, null, null], feats: ['a', 'b', 'c', 'd', 'e', 'f', 'g'] });
assert.equal(prowess(kitted.heroes[0]), 10);
const fullOffer = kitOffer(kitted, 0).filter((id) => ITEMS[id].slot === 'active').slice(0, 3);
fullOffer.forEach((id) => assert.equal(toggleKitItem(kitted, 0, id), 'added'));
assert.equal(toggleKitItem(kitted, 0, kitOffer(kitted, 0).find((id) => ITEMS[id].slot === 'active' && !fullOffer.includes(id))!), 'full', 'three active slots at most');
const fullRun = createRun(kitted, [0], 'map1').heroes[0];
assert.deepEqual(fullRun.slots.map((s) => s?.id), fullOffer);
assert.equal(fullRun.pack[0]?.id, STARTER_WEAPON);
assert.equal(kitted.heroes[0].renown, 0, 'with no renown at all');
// a kit that costs more than the hero's Prowess (an edited or older save) is cut back to what it covers
kitted.heroes[0].feats = [];
kitted.heroes[0].kit = kitOffer(kitted, 0).filter((id) => ITEMS[id].slot === 'active').slice(0, 3).concat(kitOffer(kitted, 0).find((id) => ITEMS[id].slot === 'passive')!);
trimKit(kitted, 0);
assert.ok(kitCost(kitted.heroes[0]) <= 3 && kitted.heroes[0].kit[0], 'the first choices are the ones kept');

// newly discovered items are offered to everyone before the next run, then take their chances
{
  const s = newSave();
  s.created = 1764000000000;
  s.heroes.push({ name: 'Mo', color: 0, renown: 0, upgrades: {}, kit: [null, null, null, null] }, { name: 'Ny', color: 1, renown: 0, upgrades: {}, kit: [null, null, null, null] });
  assert.equal(discoverItem(s, 'cleaver'), true);
  assert.equal(discoverItem(s, 'cleaver'), false, 'an item is discovered once');
  assert.equal(discoverItem(s, 'club'), false, 'a known item is not a discovery');
  assert.equal(discoverItem(s, 'vigor'), true);
  assert.deepEqual(s.fresh, ['cleaver', 'vigor']);
  for (let n = 0; n < 40; n++) {
    s.runsPlayed = n;
    for (const h of [0, 1]) assert.ok(['cleaver', 'vigor'].every((id) => kitOffer(s, h).includes(id)), 'both discoveries are on offer');
  }
  assert.equal(toggleKitItem(s, 0, 'cleaver'), 'cost', 'but a rare item is out of a new hero\'s reach');
  createRun(s, [0, 1], 'map1');
  assert.deepEqual(s.fresh, [], 'only until a run has started');
  assert.ok(s.pool.includes('cleaver') && s.pool.includes('vigor'));
}

// achievements raise Prowess by one each, once per hero
{
  const s = newSave();
  s.heroes.push({ name: 'Ox', color: 0, renown: 0, upgrades: {}, kit: [null, null, null, null] }, { name: 'Pi', color: 1, renown: 0, upgrades: {}, kit: [null, null, null, null] });
  const play = (checkpoint: number, won: boolean, deaths = [0, 0]) => {
    s.run = createRun(s, [0, 1], 'map1');
    s.run.checkpoint = checkpoint;
    s.run.heroes.forEach((rh, i) => (rh.deaths = deaths[i]));
    return finishRun(s, won, [], 3).rows.map((r) => r.feats);
  };
  assert.deepEqual(play(2, false), [[], []], 'short of the halfway campfire');
  assert.deepEqual(play(3, false), [[FEATS.half], [FEATS.half]]);
  assert.deepEqual(s.heroes.map(prowess), [4, 4]);
  assert.deepEqual(play(4, false), [[], []], 'the same achievement does not count twice');
  assert.deepEqual(play(5, true, [0, 2]), [[clearFeat(1), FEATS.deathless], [clearFeat(1)]]);
  assert.deepEqual(s.heroes.map(prowess), [6, 5]);
  assert.deepEqual(s.heroes[1].feats, ['half:map1', 'clear:map1:1']);
  assert.deepEqual(play(5, true, [1, 0]), [[], [FEATS.deathless]], 'a later clean clear still counts');
  assert.deepEqual(play(5, true), [[], []]);
  assert.deepEqual(s.heroes.map(prowess), [6, 6]);
  s.heroes.push({ name: 'Qu', color: 2, renown: 0, upgrades: {}, kit: [null, null, null, null] });
  s.run = createRun(s, [2], 'map1');
  const first = finishRun(s, true, [], 3).rows[0];
  assert.deepEqual(first.feats, [FEATS.half, clearFeat(1), FEATS.deathless], 'a clear counts for the halfway campfire too');
  assert.equal(first.prowess, 6);
  assert.deepEqual(parseSave(JSON.stringify(s)).heroes.map(prowess), [6, 6, 6], 'Prowess survives a save');
}
assert.throws(() => parseSave('not json'));

// ---------------------------------------------------------------- difficulty tiers

// the table: three tiers, each tougher than the one before, and no dens or nests on the lowest
assert.deepEqual(TIERS.map((t) => t.tier), [1, 2, 3]);
for (let i = 1; i < TIERS.length; i++) {
  const [a, b] = [TIERS[i - 1], TIERS[i]];
  assert.ok(b.hp > a.hp && b.dmg > a.dmg && b.hearts < a.hearts && b.clearBonus > a.clearBonus && b.trapChance > a.trapChance, `${b.name} is harder than ${a.name} and pays more`);
}
assert.equal(TIERS[0].generators, false, 'no monster generators on the lowest tier');
assert.ok(TIERS[1].generators && TIERS[2].generators);
assert.equal(tierDef(undefined).tier, 1, 'a run saved before tiers plays as tier 1');
assert.equal(tierDef(9).tier, 1);

// monsters: the same creatures with the tier's health and damage
{
  const [t1, t2, t3] = TIERS;
  const stat = (id: string, t: (typeof TIERS)[number]) => [tierMonster(MONSTERS[id], t).hp, tierMonster(MONSTERS[id], t).dmg];
  assert.deepEqual([stat('wolf', t1), stat('wolf', t2), stat('wolf', t3)], [[6, 3], [10, 5], [12, 6]]);
  assert.deepEqual([stat('bandit', t1), stat('bandit', t2), stat('bandit', t3)], [[10, 4], [16, 6], [20, 8]]);
  assert.equal(tierMonster(MONSTERS.wolf, t2).id, 'wolf', 'the bestiary knows it as the same monster');
  assert.equal(tierMonster(MONSTERS.den, t3).dmg, 0, 'a den still does no damage itself');
  assert.equal(MONSTERS.wolf.hp, 8, 'the base table is untouched');
  for (const m of Object.values(MONSTERS)) {
    if (m.dmg > 0) assert.ok(tierMonster(m, t1).dmg >= 1, `${m.id} still hurts on tier 1`);
  }
  // the starter sword hits for 4: on map 1's lowest tier nothing but the boss takes more than three swings.
  // (Map 2 is for heroes who have been to camp a few times: its monsters are not held to this.)
  const onMap1 = new Set(getMap('map1', 1).spawns.filter((sp) => !sp.minTier).flatMap((sp) => sp.options.map((id) => GENERATOR_SPAWN[id] ?? id)));
  for (const id of onMap1) assert.ok(Math.ceil(tierMonster(MONSTERS[id], t1).hp / 4) <= 3, `${id} falls to three sword hits on tier 1`);
  assert.deepEqual(CHIEF_PHASES.map((h) => scaleHp(h, t1)), [40, 44, 52]);
  assert.deepEqual([scaleDmg(6, t1), scaleDmg(6, t2), scaleDmg(6, t3)], [5, 8, 10], "the Chief's cleave");
}

// map 1's monsters on each tier: tier 1 has the shared roster and no generator, higher tiers add to the packs
{
  const map = getMap('map1');
  const shared = map.spawns.filter((sp) => !sp.minTier);
  assert.equal(new Set(map.spawns.map((sp) => sp.id)).size, map.spawns.length, 'spawn ids are unique');
  assert.deepEqual(shared.map((sp) => sp.id), shared.map((_, i) => `m${i}`), 'monsters every tier shares keep their old ids, so a run in progress is not disturbed');
  for (let seed = 1; seed <= 60; seed++) {
    const roster = (tier: number) => map.spawns.map((sp) => spawnOn(sp, seed * 7919, TIERS[tier - 1])).filter((x): x is string => !!x);
    const gens = (tier: number) => roster(tier).filter((id) => MONSTERS[id].ai === 'generator').length;
    assert.equal(roster(1).length, shared.length);
    assert.equal(gens(1), 0, 'tier 1: a wolf and a spider stand where the den and the nest would be');
    assert.equal(gens(2), 2);
    assert.equal(gens(3), 3);
    assert.ok(roster(2).length > roster(1).length && roster(3).length > roster(2).length);
    // apart from the generators, a spawn point holds the same monster on every tier
    for (const sp of shared) {
      const [a, b] = [spawnOn(sp, seed * 7919, TIERS[0])!, spawnOn(sp, seed * 7919, TIERS[1])!];
      assert.ok(a === b || (MONSTERS[b].ai === 'generator' && MONSTERS[a].ai !== 'generator') || TIERS[1].variants[a]?.[0] === b, `${sp.id}: ${a} on tier 1, ${b} on tier 2`);
    }
  }
  // the key chest by the den must be guarded by something on every tier
  const den = map.spawns.find((sp) => sp.options.includes('den'))!;
  assert.equal(spawnOn(den, 1, TIERS[0]), 'wolf');
  assert.equal(spawnOn(den, 1, TIERS[1]), 'den');
}

// unlocking: a tier opens when the tier below it is cleared on that map; rewards grow with the tier
{
  const s = newSave();
  s.created = 1764000000000;
  s.heroes.push({ name: 'Ty', color: 0, renown: 0, upgrades: {}, kit: [null, null, null, null] }, { name: 'Uz', color: 1, renown: 0, upgrades: {}, kit: [null, null, null, null] });
  assert.deepEqual([1, 2, 3, 4].map((t) => tierUnlocked(s, 'map1', t)), [true, false, false, false]);
  assert.equal(featsOpen(s.heroes[0], 'map1', 1), 3, 'halfway, the clear and the clear without falling');
  s.run = createRun(s, [0], 'map1', 2);
  assert.equal(runTier(s.run), 1, 'a tier that is not open yet plays as tier 1');
  const play = (tier: number, won: boolean, party = [0]) => {
    s.run = createRun(s, party, 'map1', tier);
    assert.equal(runTier(s.run), tier);
    return finishRun(s, won, [], 3);
  };
  const lost = play(1, false);
  assert.deepEqual([lost.tier, lost.opened, lost.rows[0].bonus], [1, [], 0]);
  assert.equal(tierUnlocked(s, 'map1', 2), false, 'losing opens nothing');
  const first = play(1, true);
  assert.deepEqual(first.opened, ['The Veteran tier of this map is open.']);
  assert.equal(first.rows[0].bonus, 30);
  assert.deepEqual(s.knowledge.map1.tierClears, [1, 0, 0]);
  assert.deepEqual([1, 2, 3].map((t) => tierUnlocked(s, 'map1', t)), [true, true, false]);
  assert.deepEqual(play(1, true).opened, [], 'a tier opens once');
  assert.equal(pinSlots(s), 1);
  assert.equal(kitOffer(s, 0).length, KIT_OFFER_SIZE);
  assert.equal(featsOpen(s.heroes[0], 'map1', 1), 0);
  assert.equal(featsOpen(s.heroes[0], 'map1', 2), 1, 'the clear on the new tier');
  const second = play(2, true, [0, 1]);
  assert.deepEqual(second.opened, ['The Legend tier of this map is open.', 'Every hero may now pin a second signature item.']);
  assert.deepEqual(second.rows.map((r) => r.bonus), [60, 60]);
  assert.deepEqual(second.rows[0].feats, [clearFeat(2)], 'a first clear of each tier raises Prowess');
  assert.deepEqual(second.rows[1].feats, [FEATS.half, clearFeat(2), FEATS.deathless]);
  assert.ok(s.heroes[0].feats!.includes('clear:map1:1') && s.heroes[0].feats!.includes('clear:map1:2'));
  assert.equal(s.heroes[1].feats!.includes('clear:map1:1'), false, 'a hero who was not there has not cleared tier 1');
  assert.equal(pinSlots(s), 2);
  assert.equal(everCleared(s, 3), false);
  const third = play(3, true);
  assert.deepEqual(third.opened, ['Every starter kit offer now holds one more item.']);
  assert.equal(third.rows[0].bonus, 100);
  assert.deepEqual(s.knowledge.map1.tierClears, [2, 1, 1]);
  assert.equal(s.knowledge.map1.clears, 4);
  assert.equal(kitOffer(s, 0).length, KIT_OFFER_SIZE + 1, 'a first tier 3 clear widens every offer');
  assert.deepEqual([1, 2, 3].map((t) => tierClears(parseSave(JSON.stringify(s)), 'map1', t)), [2, 1, 1], 'tier clears survive a save');

  // two pin slots: a second pin is added, a click on a pinned item unpins it, and a third pushes out the oldest
  assert.equal(setPin(s, 0, 'club'), true);
  assert.equal(setPin(s, 0, 'bow'), true);
  assert.deepEqual(pinsOf(s, 0), ['club', 'bow']);
  assert.ok(!kitOffer(s, 0).includes('club') && !kitOffer(s, 0).includes('bow'), 'pinned items are not offered twice');
  assert.equal(setPin(s, 0, 'spear'), true);
  assert.deepEqual(pinsOf(s, 0), ['bow', 'spear']);
  assert.equal(setPin(s, 0, 'bow'), true);
  assert.deepEqual(pinsOf(s, 0), ['spear']);
  assert.equal(setPin(s, 0, null), true);
  assert.deepEqual(pinsOf(s, 0), []);
}

// a save from before tiers: every clear it has was on tier 1
{
  const s = newSave();
  s.heroes.push({ name: 'Vi', color: 0, renown: 0, upgrades: {}, kit: [null, null, null, null], feats: ['half:map1', 'clear:map1:1'] });
  s.knowledge.map1 = { secrets: [], shortcuts: [], bestCheckpoint: 5, clears: 2 };
  const old = parseSave(JSON.stringify(s));
  assert.deepEqual([1, 2, 3].map((t) => tierClears(old, 'map1', t)), [2, 0, 0]);
  assert.deepEqual([1, 2, 3].map((t) => tierUnlocked(old, 'map1', t)), [true, true, false], 'so its tier 2 is open');
  old.run = createRun(old, [0], 'map1', 2);
  finishRun(old, true, [], 3);
  assert.deepEqual(old.knowledge.map1.tierClears, [2, 1, 0]);
  assert.equal(old.knowledge.map1.clears, 3);
  // a run it had in progress carries no tier and plays on tier 1
  old.run = createRun(old, [0], 'map1');
  delete old.run.tier;
  assert.equal(runTier(parseSave(JSON.stringify(old)).run!), 1);
}

// traps and loot follow the tier
{
  const s = newSave();
  s.heroes.push({ name: 'Wu', color: 0, renown: 0, upgrades: {}, kit: [null, null, null, null] });
  s.pool = ITEM_LIST.map((d) => d.id);
  s.knowledge.map1 = { secrets: [], shortcuts: [], bestCheckpoint: 0, clears: 3, tierClears: [1, 1, 1] };
  const map = getMap('map1');
  const optional = map.objects.filter((o) => o.chance !== undefined);
  assert.ok(optional.length > 0);
  const count = [0, 0, 0];
  const rarity = [0, 0, 0];
  for (let i = 0; i < 80; i++) {
    for (const tier of [1, 2, 3]) {
      const r = createRun(s, [0], 'map1', tier);
      r.seed = (i + 1) * 104729;
      count[tier - 1] += new World(map, r, s).objs.filter((o) => o.def.chance !== undefined && o.exists).length;
      for (const kind of ['weapon', 'common', 'good', 'rare'] as const) rarity[tier - 1] += ITEMS[rollChest(r, s, 'c' + kind, kind).item.id].rarity;
    }
  }
  assert.equal(count[2], optional.length * 80, 'every optional trap is armed on tier 3');
  assert.ok(count[0] < count[1] && count[1] < count[2], 'more traps on each tier');
  assert.ok(rarity[0] < rarity[1] && rarity[1] < rarity[2], 'chests lean rarer on each tier');
}

// ---------------------------------------------------------------- each tier's own secrets and items

// the layout is the same on every tier: tiles differ only around the hiding places
{
  const [m1, m2, m3] = [1, 2, 3].map((t) => getMap('map1', t));
  assert.deepEqual([m1.tier, m2.tier, m3.tier], [1, 2, 3]);
  const boxes = [
    [66, 16, 74, 22], [129, 60, 135, 66], [71, 86, 79, 94], // tier 1: the grove, the crooked torch, across the gap
    [89, 11, 93, 17], // every tier: behind the marked tree (the same grove, but its grass is laid after each tier's own secrets)
    [30, 56, 41, 63], [104, 65, 111, 69], [116, 68, 116, 71], // tier 2: the slab in the rock, the far lever and its room
    [72, 72, 72, 75], [81, 87, 89, 92], [107, 2, 117, 10], // tier 3: the cold brazier and its room, behind the den
  ];
  for (const m of [m2, m3]) {
    let changed = 0;
    for (let i = 0; i < m.tiles.length; i++) {
      if (m.tiles[i] === m1.tiles[i]) continue;
      const [x, y] = [i % m.w, Math.floor(i / m.w)];
      assert.ok(boxes.some(([x0, y0, x1, y1]) => x >= x0 && x <= x1 && y >= y0 && y <= y1), `tier ${m.tier} differs from tier 1 at ${x},${y}, outside any hiding place`);
      changed++;
    }
    assert.ok(changed > 0);
    assert.deepEqual(m.checkpoints, m1.checkpoints);
    assert.deepEqual(m.spawns, m1.spawns, 'monster spawn points are shared');
    // everything that is not part of a secret is in the same place
    const shared = (map: typeof m) => map.objects.filter((o) => !boxes.some(([x0, y0, x1, y1]) => o.x >= x0 && o.x <= x1 && o.y >= y0 && o.y <= y1) && !(o.x === 127 && o.y === 58) && !['slab', 'farlever', 'coldfire'].includes(o.puzzle ?? '')).map((o) => `${o.type}@${o.x},${o.y}`);
    assert.deepEqual(shared(m), shared(m1));
  }
  // tier 1 is built exactly as before tiers, so a run in progress still finds its chests and pedestals
  for (const [id, x, y] of [['pedestal14', 70, 18], ['chest15', 68, 18], ['lever61', 91, 77], ['shrine69', 73, 91], ['pedestal70', 77, 91]] as const) {
    const o = m1.objects.find((q) => q.id === id)!;
    assert.deepEqual([o.x, o.y], [x, y], `${id} keeps its id`);
  }

  // secrets: four on tier 1, three each on the higher tiers. No id is shared: the marked tree, which is on every tier, has one per tier
  assert.deepEqual([m1, m2, m3].map((m) => m.secrets.map((x) => x.id)), [['s1', 's2', 's3', 's4'], ['v1', 'v2', 'v3'], ['l1', 'l2', 'l3']]);
  const markedTree = ['s4', 'v3', 'l3'];
  for (const m of [m1, m2, m3]) {
    for (const sec of m.secrets) {
      assert.equal(m.objects.filter((o) => o.type === 'secret' && o.secret === sec.id).length, 1, `${sec.id} has a hidden area`);
      const ped = m.objects.filter((o) => o.type === 'pedestal' && o.secret === sec.id);
      if (markedTree.includes(sec.id)) {
        assert.equal(ped.length, 0, 'the marked tree hides a chest of chance, not a prize');
        continue;
      }
      assert.equal(ped.length, 1, `${sec.id} has a prize pedestal`);
      assert.ok(ped[0].item ? ITEMS[ped[0].item] : ped[0].prize, `${sec.id}'s pedestal holds something`);
    }
    assert.ok(m.objects.every((o) => !o.secret || m.secrets.some((x) => x.id === o.secret)), 'no object belongs to another tier\'s secret');
    for (const id of m.clearUnlocks) assert.ok(ITEMS[id] && !ITEMS[id].starter, `${id} is unlocked by a clear`);
  }
  assert.deepEqual([m1, m2, m3].map((m) => m.clearUnlocks), [['cleaver', 'vigor'], ['berserk'], ['kingsplitter']]);
  // tier 1's hiding places are sealed on the higher tiers
  for (const m of [m2, m3]) {
    assert.notEqual(m.tiles[22 * m.w + 70], T.Cracked, 'no cracked rock at the grove');
    assert.equal(m.objects.find((o) => o.x === 127 && o.y === 58)!.puzzle, undefined, 'the torch is an ordinary one');
    assert.ok(!m.objects.some((o) => o.type === 'hidden' && o.puzzle === 'torch'));
    assert.equal(m.tiles[87 * m.w + 75], T.CaveWall, 'no gap to cross');
  }
  assert.equal(m1.tiles[22 * m1.w + 70], T.Cracked);
  // the tier-only items: two rare, two legendary, one from a secret and one from the Chief on each tier
  const only = (m: typeof m1) => [...m.objects.filter((o) => o.type === 'pedestal' && o.item).map((o) => o.item!), ...m.clearUnlocks];
  assert.deepEqual(only(m2).map((id) => ITEMS[id].rarity), [2, 2]);
  assert.deepEqual(only(m3).map((id) => ITEMS[id].rarity), [3, 3]);
  assert.deepEqual([...only(m2), ...only(m3)].sort(), ['berserk', 'dawn', 'ember', 'kingsplitter']);
  assert.deepEqual(['ember', 'dawn', 'kingsplitter', 'berserk'].map((id) => kitRole(ITEMS[id])), ['weapon', 'weapon', 'weapon', 'passive']);
  assert.ok(['dawn', 'kingsplitter'].every((id) => ITEMS[id].kit === 8), 'a hero with every feat of map 1 can start with one of its legendaries');
  assert.ok(ITEM_LIST.filter((d) => d.rarity === 3).every((d) => d.kit >= 8 && d.kit <= 10), 'a legendary costs 8 to 10 Prowess');
}

// Landmarks stay visible across the tier-specific maps and leave puzzle art alone.
for (const tier of [1, 2, 3]) {
  for (const [id, x, y, landmark, niche, seam] of [
    ['map1', 7, 46, D.HollowDoor, D.Crystal, D.CaveSeam],
    ['map2', 13, 11, D.FishingNet, D.Mask, D.TempleSeam],
    ['map3', 11, 100, D.Wreath, D.Ossuary, D.CryptSeam],
    ['map4', 19, 104, D.Flags, D.Slit, D.FortSeam],
  ] as const) {
    const m = getMap(id, tier);
    const tile = (x: number, y: number) => x < 0 || x >= m.w ? T.Void : m.tiles[y * m.w + x] ?? T.Void;
    assert.equal(dressTile(tile, x, y, !!m.coast).over, landmark);
    assert.equal(hangingOf(landmark), -1);
    const frames = new Set<number>();
    for (let i = 0; i < m.tiles.length; i++) {
      const frame = dressTile(tile, i % m.w, Math.floor(i / m.w), !!m.coast).over;
      if ([T.Cracked, T.TempleCracked, T.CryptCracked, T.CragCracked, T.FortCracked, T.GlassCracked, T.MirrorCracked].includes(m.tiles[i])) assert.equal(frame, -1);
      frames.add(frame);
    }
    assert(frames.has(niche) && frames.has(seam));
    if (id === 'map1') assert.equal(dressTile(tile, 92, 17, !!m.coast).over, -1);
  }
}

// the marked tree: a wall of two trees until it is felled, then open ground into the grove, for the rest of the run
{
  const s = newSave();
  s.heroes.push({ name: 'Ax', color: 0, renown: 0, upgrades: {}, kit: [null, null, null, null] });
  const m1 = getMap('map1');
  const r = createRun(s, [0], 'map1');
  let w = new World(m1, r, s);
  const tree = w.objs.find((o) => o.def.type === 'tree')!;
  assert.deepEqual([tree.x, tree.y, tree.def.puzzle], [92, 17, 'felled']);
  assert.equal(w.tile(92, 17), T.Tree, 'the marked tree is a leafy one: the mark is drawn for its trunk');
  assert.ok(w.walkable(92, 18) && !w.walkable(92, 17) && !w.walkable(92, 16), 'it stands at the top of the campfire clearing, with a second tree behind it');
  assert.ok(w.opaque(92, 17) && w.opaque(92, 16), 'and nothing shows through');
  assert.ok(!tree.open && w.walkable(92, 15) && w.walkable(91, 12), 'the grove lies behind');
  setFlag(r, 'pz:felled');
  const felled = w.syncGates();
  assert.deepEqual(felled.map((o) => o.def.type).sort(), ['hidden', 'tree'], 'felling it opens both');
  assert.ok(tree.open && w.walkable(92, 17) && w.walkable(92, 16) && !w.opaque(92, 17), 'and leaves a way through');
  assert.ok([T.Grass, T.Grass2].includes(w.tile(92, 17)) && [T.Grass, T.Grass2].includes(w.tile(92, 16)), 'a felled tree leaves grass, not cave floor');
  w = new World(m1, r, s);
  assert.ok(w.walkable(92, 17) && w.objs.find((o) => o.def.type === 'tree')!.open, 'it stays down after a reload');
  assert.ok(!new World(m1, createRun(s, [0], 'map1'), s).walkable(92, 17), 'and stands again on the next run');
  // it is on every tier, in the same place, and found on each tier separately
  for (const t of [2, 3]) {
    const m = getMap('map1', t);
    const at = (map: MapDef, type: string) => map.objects.filter((o) => o.type === type && o.x >= 89 && o.x <= 93 && o.y >= 11 && o.y <= 17).map((o) => `${o.x},${o.y},${o.puzzle ?? o.loot ?? ''}`);
    for (const type of ['tree', 'hidden', 'chest', 'pot', 'decor']) assert.deepEqual(at(m, type), at(m1, type), `tier ${t} has the same ${type} there`);
    assert.deepEqual(at(m, 'tree'), ['92,17,felled']);
    assert.equal(m.tiles[17 * m.w + 92], T.Tree);
    for (let y = 11; y <= 17; y++) for (let x = 89; x <= 93; x++) assert.equal(blocksWalk(m.tiles[y * m.w + x]), blocksWalk(m1.tiles[y * m1.w + x]), `the grove has the same shape on tier ${t}`);
  }
  assert.deepEqual([1, 2, 3].map((t) => getMap('map1', t).objects.find((o) => o.type === 'secret' && o.x === 89 && o.y === 11)!.secret), ['s4', 'v3', 'l3']);
  const chest = m1.objects.find((o) => o.type === 'chest' && o.loot === 'chance')!;
  assert.deepEqual([chest.x, chest.y], [91, 11]);
  assert.ok(m1.objects.filter((o) => o.type === 'pot' && o.x >= 89 && o.x <= 93 && o.y >= 11 && o.y <= 15).length >= 2, 'there are pots in the grove');
}

// the chest of chance: rolled on a table of odds, the same for a given run, and rarely anything very good
{
  assert.ok(Math.abs(CHANCE_ODDS.reduce((n, o) => n + o.chance, 0) - 1) < 1e-9, 'the odds add up');
  const best = CHANCE_ODDS.filter((o) => o.rarity >= 2).reduce((n, o) => n + o.chance, 0);
  assert.ok(best > 0 && best <= 0.15, 'a rare or better item is a small chance');
  assert.ok(CHANCE_ODDS.every((o, i) => i === 0 || o.chance < CHANCE_ODDS[i - 1].chance), 'the better the find, the rarer');
  const s = newSave();
  s.heroes.push({ name: 'Lu', color: 0, renown: 0, upgrades: {}, kit: [null, null, null, null] });
  const full = newSave();
  full.heroes.push({ name: 'Lu', color: 0, renown: 0, upgrades: {}, kit: [null, null, null, null] });
  full.pool = ITEM_LIST.map((d) => d.id);
  const rows = CHANCE_ODDS.map(() => 0);
  const N = 4000;
  for (let i = 0; i < N; i++) {
    const r = createRun(full, [0], 'map1');
    const a = rollChanceChest(r, full, 'chest1');
    assert.deepEqual(a, rollChanceChest(r, full, 'chest1'), 'the same chest holds the same thing however often it is asked');
    rows[a.row]++;
    const odds = CHANCE_ODDS[a.row];
    assert.ok(a.gold >= odds.gold[0] && a.gold <= odds.gold[1]);
    assert.equal(a.heart, !!odds.heart);
    if (odds.rarity < 0) assert.equal(a.item, null, 'the poorest find is coins and a heart');
    else assert.equal(ITEMS[a.item!.id].rarity, odds.rarity, 'with every item unlocked, the item is of the rarity that came up');
    // a new save has nothing rare to find: the best it has below that comes up instead
    const b = rollChanceChest(r, s, 'chest1');
    assert.equal(b.row, a.row);
    if (b.item) assert.ok(s.pool.includes(b.item.id) && ITEMS[b.item.id].rarity <= Math.max(0, odds.rarity));
    else assert.ok(odds.rarity < 0);
  }
  // each row is held to its own sampling error, so the rarest is tested as closely as the commonest. Run seeds are
  // random, so the band is five standard deviations wide: a fair table fails about once in a million runs.
  rows.forEach((n, i) => {
    const p = CHANCE_ODDS[i].chance;
    assert.ok(Math.abs(n / N - p) < 5 * Math.sqrt((p * (1 - p)) / N), `row ${i} comes up about as often as its odds say (${n} of ${N})`);
  });
  assert.ok(rows[3] + rows[4] < N * 0.16, 'something very good is rare');
}

// the Veteran secrets work: the slab answers to the plate, the far lever cannot be walked to
{
  const s = newSave();
  s.heroes.push({ name: 'Xi', color: 0, renown: 0, upgrades: {}, kit: [null, null, null, null] });
  s.pool.push('cleaver', 'vigor'); // what the tier 1 clear that opened Veteran unlocked
  s.knowledge.map1 = { secrets: [], shortcuts: [], bestCheckpoint: 0, clears: 2, tierClears: [1, 1, 0] };
  const map = getMap('map1', 2);
  const r = createRun(s, [0], 'map1', 2);
  const w2 = new World(map, r, s);
  const slab = w2.objs.find((o) => o.def.type === 'hidden' && o.def.puzzle === 'slab')!;
  const plate = w2.objs.find((o) => o.def.type === 'plate' && o.def.puzzle === 'slab')!;
  const stone = w2.objs.find((o) => o.def.type === 'block' && o.def.puzzle === 'slab')!;
  assert.equal(slab.open, false);
  assert.ok(w2.solid(slab.x, slab.y));
  w2.updatePlates([{ x: plate.x, y: plate.y }]);
  w2.syncGates();
  assert.ok(slab.open && w2.walkable(slab.x, slab.y), 'standing on the plate slides the slab away');
  w2.updatePlates([{ x: plate.x, y: plate.y - 1 }]);
  w2.syncGates();
  assert.equal(slab.open, false, 'and stepping off lets it close');
  // the stone can be walked to the plate: east along row 61, then north up column 28
  for (const [x, y] of [[27, 61], [28, 61], [28, 60], [28, 59], [28, 58], [25, 61], [28, 62]]) assert.ok(w2.walkable(x, y) || (x === stone.x && y === stone.y), `${x},${y} is open ground`);
  [stone.x, stone.y] = [plate.x, plate.y];
  assert.deepEqual(w2.updatePlates([]), ['slab'], 'the stone on the plate solves it for the run');
  // the far lever stands behind two pits; the room it opens holds a prize pedestal
  const lever = w2.objs.find((o) => o.def.type === 'lever' && o.def.puzzle === 'farlever')!;
  assert.ok(w2.pit(lever.x, lever.y - 1) && w2.pit(lever.x, lever.y - 2) && w2.walkable(lever.x, lever.y - 3));
  const prize = w2.objs.find((o) => o.def.secret === 'v2' && o.def.type === 'pedestal')!;
  assert.ok(ITEMS[prize.item!].rarity >= 2, 'a rare or better item waits there');
  assert.equal(w2.objs.find((o) => o.def.secret === 'v1' && o.def.type === 'pedestal')!.item, 'ember');
  // prizes are won per secret, so per tier
  takePrize(s, 'map1', 'v1');
  const again = new World(map, createRun(s, [0], 'map1', 2), s);
  assert.equal(again.objs.find((o) => o.def.secret === 'v1' && o.def.type === 'pedestal')!.open, true);
  assert.equal(again.objs.find((o) => o.def.secret === 'v2' && o.def.type === 'pedestal')!.open, false);
  assert.ok(new World(getMap('map1', 1), createRun(s, [0], 'map1', 1), s).objs.filter((o) => o.def.type === 'pedestal').every((o) => !o.open), 'tier 1 prizes still wait');
  // Legend: the brazier is out of reach across the pit, and the den's back wall is cracked
  const w3 = new World(getMap('map1', 3), createRun({ ...s, knowledge: { map1: { ...s.knowledge.map1, tierClears: [1, 1, 1] } } }, [0], 'map1', 3), s);
  const cold = w3.objs.find((o) => o.def.type === 'brazier' && o.def.puzzle === 'coldfire')!;
  assert.ok(w3.pit(cold.x, cold.y + 1) && w3.pit(cold.x, cold.y + 2) && w3.walkable(cold.x, cold.y + 3));
  assert.equal(w3.tile(112, 8), T.Cracked);
  assert.ok(w3.walkable(112, 9) && w3.walkable(112, 7));
  assert.equal(w3.objs.find((o) => o.def.secret === 'l1' && o.def.type === 'pedestal')!.item, 'dawn');
}

// prize pedestals and legendary loot
{
  const s = newSave();
  s.heroes.push({ name: 'Yo', color: 0, renown: 0, upgrades: {}, kit: [null, null, null, null] });
  s.knowledge.map1 = { secrets: [], shortcuts: [], bestCheckpoint: 0, clears: 3, tierClears: [1, 1, 1] };
  const ped = getMap('map1', 2).objects.find((o) => o.secret === 'v2' && o.type === 'pedestal')!;
  const r = createRun(s, [0], 'map1', 2);
  assert.equal(pedestalItem(r, s, getMap('map1', 2).objects.find((o) => o.secret === 'v1' && o.type === 'pedestal')!), 'ember', 'a named item is what it is');
  assert.equal(ITEMS[pedestalItem(r, s, ped)].rarity, 1, 'a pool without rares pays its best');
  s.pool.push('cleaver', 'vigor', 'frost');
  const seen = new Set<string>();
  for (let i = 1; i <= 60; i++) {
    r.seed = i * 7919;
    const id = pedestalItem(r, s, ped);
    assert.equal(id, pedestalItem(r, s, ped), 'the same prize for the whole run');
    assert.ok(ITEMS[id].rarity >= 2, 'rare or better');
    seen.add(id);
  }
  assert.ok(seen.size > 1, 'and not always the same one');
  // legendaries turn up only in the best chests, more often on higher tiers
  s.pool = ITEM_LIST.map((d) => d.id);
  const legends = [0, 0, 0];
  for (let i = 1; i <= 300; i++)
    for (const tier of [1, 2, 3]) {
      const run = createRun(s, [0], 'map1', tier);
      run.seed = i * 104729;
      for (const kind of ['weapon', 'common'] as const) assert.ok(ITEMS[rollChest(run, s, 'c', kind).item.id].rarity < 3, 'never in an ordinary chest');
      if (ITEMS[rollChest(run, s, 'c', 'rare').item.id].rarity === 3) legends[tier - 1]++;
    }
  assert.ok(legends[0] > 0 && legends[0] < legends[1] && legends[1] < legends[2], `legendaries by tier: ${legends}`);
}

// ---------------------------------------------------------------- monster variants and the boss's added attacks

// a variant is the same kind of monster as the one it replaces, with one thing of its own and its own look
{
  for (const m of Object.values(MONSTERS)) if (m.sheet !== 'objects') assert.ok(SHEETS[m.sheet], `${m.id} has a sprite sheet`);
  assert.deepEqual(TIERS.map((t) => Object.keys(t.variants).length), [0, 10, 20], 'none on tier 1; on tier 2 two kinds for each map built, on tier 3 four');
  for (const t of TIERS)
    for (const [base, [id, chance]] of Object.entries(t.variants)) {
      const [b, v] = [MONSTERS[base], MONSTERS[id]];
      assert.ok(b && v && v.ai === b.ai, `${id} behaves like ${base}`);
      assert.ok(v.sheet !== b.sheet && v.hp > b.hp && v.dmg >= b.dmg, `${id} looks different and is tougher`);
      assert.ok(v.split || v.lunges || v.volley || v.heavy || v.cloud || v.sparks || v.thrust?.combo || v.relentless || v.glances || v.wake?.keeps || (v.spot && v.spot.n > (b.spot?.n ?? 0)) || v.swaps || (v.revives && v.revives.hp > (b.revives?.hp ?? 0)), `${id} has a trick of its own`);
      assert.ok(chance > 0 && chance < 1);
      assert.ok(!TIERS[t.tier - 2] || (TIERS[t.tier - 2].variants[base]?.[1] ?? 0) <= chance, 'more common on the higher tier');
    }
  assert.equal(MONSTERS[MONSTERS.brood.split!].split, undefined, 'the young of a brood slime do not split again');
  // how many of them a run meets on map 1
  const map = getMap('map1');
  const seen = [new Map<string, number>(), new Map<string, number>(), new Map<string, number>()];
  const SEEDS = 200;
  for (let seed = 1; seed <= SEEDS; seed++)
    for (const t of TIERS)
      for (const sp of map.spawns) {
        const id = spawnOn(sp, seed * 7919, t);
        if (id && Object.values(TIERS[2].variants).some(([v]) => v === id)) seen[t.tier - 1].set(id, (seen[t.tier - 1].get(id) ?? 0) + 1);
        assert.equal(id, spawnOn(sp, seed * 7919, t), 'the same monster after a reload');
      }
  const per = (tier: number) => [...seen[tier - 1].values()].reduce((a, b) => a + b, 0) / SEEDS;
  assert.equal(per(1), 0, 'tier 1 has no variants');
  assert.deepEqual([...seen[1].keys()].sort(), ['brood', 'dire']);
  assert.deepEqual([...seen[2].keys()].sort(), ['brood', 'dire', 'brute', 'marksman'].sort());
  assert.ok(per(2) > 3 && per(2) < 9, `about a handful on tier 2: ${per(2)}`);
  assert.ok(per(3) > 2 * per(2) && per(3) < 30, `and many more on tier 3: ${per(3)}`);
  // the boss: no added attack on tier 1, a slam on tier 2, a slam and a leap on tier 3
  assert.deepEqual(TIERS.map((t) => t.bossMoves.chief), [[], ['slam'], ['slam', 'leap']]);
  assert.deepEqual(TIERS.map((t) => t.bossMoves.priest), [[], ['pool'], ['pool', 'wave']]);
  assert.deepEqual(TIERS.map((t) => t.bossMoves.warden), [[], ['veer'], ['veer', 'live']]);
  for (const t of TIERS) for (const id of Object.values(t.bossHelp).flat(2)) assert.ok(MONSTERS[id], `${id} can be called in`);
}

// ---------------------------------------------------------------- upgrade tree

// shape: every upgrade is on a path, grows from an upgrade on the same path, and the list is in tree order
assert.equal(UPGRADES.length, 23);
assert.equal(new Set(UPGRADES.map((u) => u.id)).size, 23, 'upgrade ids are unique');
for (const u of UPGRADES) {
  assert.ok(PATHS.some((p) => p.id === u.path), `${u.id} has a path`);
  assert.ok(u.costs.length >= 1 && u.costs.every((c, i) => c > 0 && (i === 0 || c > u.costs[i - 1])), `${u.id} costs rise`);
  if (!u.needs) continue;
  const parent = UPGRADE[u.needs.id];
  assert.ok(parent, `${u.id} grows from a real upgrade`);
  assert.equal(parent.path, u.path, `${u.id} grows from its own path`);
  assert.ok(u.needs.level >= 1 && u.needs.level <= parent.costs.length, `${u.id} needs a level its parent can reach`);
  assert.ok(UPGRADES.indexOf(parent) < UPGRADES.indexOf(u), `${u.id} is listed after its parent`);
  assert.ok(u.costs[0] >= parent.costs[0], `${u.id} costs at least as much as the upgrade above it`);
  assert.ok(upgradeDepth(u.id) <= 3, `${u.id} is no more than three steps down, which is all the screen indents`);
}
assert.deepEqual(UPGRADES.filter((u) => !u.needs).map((u) => u.id), ['vit', 'might', 'swift', 'eyes', 'fortune'], 'the five starting upgrades');
for (const id of ['bigpack', 'laststand', 'campfire', 'story']) assert.equal(UPGRADE[id], undefined);

// unlocking and buying
const t = newSave();
t.created = 1764000000000;
t.heroes.push({ name: 'Cy', color: 2, renown: 10000, upgrades: {}, kit: [null, null, null, null] });
const cy = t.heroes[0];
assert.deepEqual(upgradeLock(cy, 'thick'), { id: 'vit', level: 2 });
assert.equal(buyUpgrade(cy, 'thick'), false, 'a locked upgrade cannot be bought');
assert.equal(buyUpgrade(cy, 'vit'), true);
assert.equal(upgradeLock(cy, 'hearty'), null, 'Vitality 1 opens Hearty');
assert.ok(upgradeLock(cy, 'thick'), 'but not Thick Skin');
assert.equal(buyUpgrade(cy, 'vit'), true);
assert.equal(buyUpgrade(cy, 'thick'), true);
assert.equal(upgradeLock(cy, 'trap'), null);
assert.equal(cy.renown, 10000 - 25 - 45 - 40);
const poor = { name: 'Di', color: 3, renown: 24, upgrades: {}, kit: [null, null, null, null] };
assert.equal(buyUpgrade(poor, 'vit'), false, 'cannot buy without the renown');
// a chosen kit holds no renown back: kits are paid with Prowess, so every coin can go on upgrades
const keen = { name: 'Fi', color: 1, renown: 25, upgrades: {}, kit: ['bow', null, null, null] };
assert.equal(buyUpgrade(keen, 'vit'), true);
assert.equal(keen.renown, 0);
assert.deepEqual(keen.kit, ['bow', null, null, null], 'and the kit stays chosen');
const old = { name: 'Ed', color: 0, renown: 500, upgrades: { wind: 1 }, kit: [null, null, null, null] };
assert.equal(upgradeLock(old, 'wind'), null, 'an upgrade owned before the tree existed stays open');
assert.equal(buyUpgrade(old, 'wind'), true);
assert.equal(upgradeCost(old, 'wind'), null, 'and tops out as before');

// buy the whole tree in listed order: always possible, never locked
for (const u of UPGRADES) while (upgradeCost(cy, u.id) !== null) assert.equal(buyUpgrade(cy, u.id), true, `${u.id} can be bought in tree order`);
assert.ok(UPGRADES.every((u) => cy.upgrades[u.id] === u.costs.length));

// effects of a full tree against a bare hero
const rhOf = (profile: number) => ({ profile, hp: 1, slots: [null, null, null], passive: null, pack: Array(6).fill(null), gold: 0, charmHp: 0, charmDmg: 0, deaths: 0, earned: 0 });
t.heroes.push({ name: 'Bare', color: 1, renown: 0, upgrades: {}, kit: [null, null, null, null] });
const full = heroStats(t, rhOf(0));
const bare = heroStats(t, rhOf(1));
assert.deepEqual(
  [bare.iframes, bare.heartBonus, bare.trapDmg, bare.cdMult, bare.knockMult, bare.bigMult, bare.ambushMult, bare.pull, bare.arrowDrop, bare.nose],
  [BASE_IFRAMES, 0, 3, 1, 1, 1, 1, BASE_PULL, ARROW_DROP_CHANCE, false],
  'a hero with no upgrades plays exactly as before',
);
assert.equal(full.iframes, BASE_IFRAMES + 450);
assert.equal(full.heartBonus, 3);
assert.equal(full.trapDmg, 1);
assert.ok(Math.abs(full.cdMult - 0.82) < 1e-9);
assert.equal(full.knockMult, 1.5);
assert.ok(Math.abs(full.bigMult - 1.3) < 1e-9);
assert.equal(full.ambushMult, 1.5);
assert.equal(full.pull, BASE_PULL + 28);
assert.ok(Math.abs(full.arrowDrop - (ARROW_DROP_CHANCE + 0.09)) < 1e-9);
assert.equal(full.nose, true);

// Packrat and Deep Quiver change what a fresh stack holds
assert.equal(outfit(cy, newStack('knives')).charges, Math.round(14 * 1.6));
assert.equal(outfit(cy, newStack('bombs')).charges, 8);
assert.equal(outfit(cy, newStack('bow')).charges, 156);
assert.ok(156 <= ARROW_MAX);
assert.equal(outfit(t.heroes[1], newStack('bow')).charges, 120);
assert.equal(outfit(cy, newStack('club')).charges, undefined);

// Wider Offer: a seventh offer, of any role
assert.equal(kitOffer(t, 0).length, KIT_OFFER_SIZE + 1, 'Wider Offer adds a seventh choice');
assert.equal(kitOffer(t, 1).length, KIT_OFFER_SIZE);
assert.ok(KIT_ROLES.every((r) => kitOffer(t, 0).filter((id) => kitRole(ITEMS[id]) === r.role).length >= r.offers));

// re-rolls cost renown: 10, 20, 40. Second Look makes the first free and Quartermaster takes 15% off a level
const plain = t.heroes[1];
assert.equal(rerollPrice(t, 1), 10);
assert.equal(rerollBlock(t, 1), 'cost', 'no renown, no re-roll');
assert.equal(rerollKit(t, 1), false);
plain.renown = 35;
const bareOffer = kitOffer(t, 1);
assert.equal(rerollKit(t, 1), true);
assert.notDeepEqual(kitOffer(t, 1), bareOffer, 'the re-roll draws a different offer');
assert.deepEqual(kitOffer(t, 1), kitOffer(t, 1));
assert.deepEqual([plain.renown, rerollPrice(t, 1)], [25, 20]);
assert.equal(rerollKit(t, 1), true);
assert.deepEqual([plain.renown, rerollPrice(t, 1)], [5, 40]);
assert.equal(rerollBlock(t, 1), 'cost');
plain.renown = 0;
assert.equal(rerollPrice(t, 0), 0, 'Second Look: the first re-roll is free');
setPin(t, 0, 'bow');
assert.equal(toggleKitItem(t, 0, 'bow'), 'added');
const cyRenown = cy.renown;
assert.equal(rerollKit(t, 0), true);
assert.equal(cy.renown, cyRenown);
assert.equal(cy.kit[0], 'bow', 'a pinned item stays in the kit through a re-roll');
assert.ok(cy.kit.every((id) => !id || kitChoices(t, 0).includes(id)));
assert.equal(rerollPrice(t, 0), 6, '10 less three levels of Quartermaster, rounded up');
cy.renown = 100;
assert.equal(rerollKit(t, 0), true);
assert.deepEqual([cy.renown, rerollPrice(t, 0)], [94, 11]);
setPin(t, 0, null);
cy.kit = [null, null, null, null];
// with everything unlocked already on offer there is nothing to re-roll into
const small = newSave();
small.pool = ['club', 'bow', 'knives', 'bombs', 'armour', 'lantern'];
small.heroes.push({ name: 'Ro', color: 0, renown: 500, upgrades: {}, kit: [null, null, null, null] });
assert.equal(kitOffer(small, 0).length, 6);
assert.equal(rerollBlock(small, 0), 'same');
small.pool.push('spear');
assert.equal(rerollBlock(small, 0), null);
// a pool short of one role fills the place from the others
small.pool = ['club', 'bow', 'spear', 'knives', 'bombs', 'shield', 'scroll', 'armour'];
for (let n = 0; n < 50; n++) {
  small.runsPlayed = n;
  const roles = kitOffer(small, 0).map((id) => kitRole(ITEMS[id]));
  assert.equal(roles.length, KIT_OFFER_SIZE, 'still six offers');
  assert.equal(roles.filter((r) => r === 'passive').length, 1, 'the one passive there is');
  assert.ok(roles.filter((r) => r === 'weapon').length >= 2 && roles.filter((r) => r === 'active').length >= 2, 'and the spare place goes to a weapon or a tool');
}

// Pocket Change, Haggler, Cartographer
t.knowledge.map1 = { secrets: [], shortcuts: [], bestCheckpoint: 2, clears: 0, explored: packBits(Uint8Array.from([1, 0, 1, 1, 0, 0, 0, 0, 1])) };
cy.renown = 1000;
const picked = kitOffer(t, 0)[0];
assert.equal(toggleKitItem(t, 0, picked), 'added');
const r2 = createRun(t, [0, 1], 'map1');
t.run = r2;
assert.equal(cy.renown, 1000, 'the kit costs no renown');
assert.equal(r2.heroes[0].slots[0]?.id, picked);
assert.equal(rerollPrice(t, 0), 0, 'the free re-roll comes back for the next run');
assert.equal(rerollPrice(t, 1), 10, 'and the price starts again at 10');
assert.equal(r2.heroes[0].gold, 45);
assert.equal(r2.heroes[1].gold, 0);
assert.equal(r2.explored, t.knowledge.map1.explored, 'a party with a Cartographer starts with the old map');
assert.equal(createRun(t, [1], 'map1').explored, '', 'a party without one starts blind');
t.runsPlayed--;
const entry = shopStock(r2, t, 2)[0];
assert.equal(toggleKitItem(t, 1, kitOffer(t, 1)[0]), 'running', 'no kit can be chosen while a run is in progress');
assert.deepEqual(t.heroes[1].kit, [null, null, null, null]);
assert.equal(shopPrice(t, r2.heroes[0], entry), Math.ceil(entry.price * 0.76));
assert.equal(shopPrice(t, r2.heroes[1], entry), entry.price);
r2.heroes[0].gold = 45 + 20; // found 20, never spent the starting 45
r2.heroes[1].gold = 7;
r2.explored = packBits(Uint8Array.from([0, 1, 0, 0, 0, 0, 0, 0, 0, 1]));
const before = [cy.renown, t.heroes[1].renown];
const sum2 = finishRun(t, false, []);
assert.equal(sum2.rows[0].gold, 20, 'starting gold does not turn into renown');
assert.equal(cy.renown, before[0] + 20);
assert.equal(t.heroes[1].renown, before[1] + 7);
assert.deepEqual(Array.from(unpackBits(t.knowledge.map1.explored!, 10)), [1, 1, 1, 1, 0, 0, 0, 0, 1, 1], 'explored tiles accumulate across runs');
assert.equal(mergeBits('', ''), '');

// control styles: a hero without the setting aims with the mouse, and the setting survives a save
assert.equal(controlsOf({ name: 'Gi', color: 0, renown: 0, upgrades: {}, kit: [] }), 'mouse');
assert.equal(controlsOf({ name: 'Gi', color: 0, renown: 0, upgrades: {}, kit: [], controls: 'facing' }), 'facing');
assert.equal(controlsOf({ name: 'Gi', color: 0, renown: 0, upgrades: {}, kit: [], controls: 'junk' as never }), 'mouse', 'an unknown style in an imported save falls back to the mouse');
const styled = newSave();
styled.heroes.push({ name: 'Hu', color: 2, renown: 0, upgrades: {}, kit: [null, null, null, null], controls: 'facing' });
assert.equal(controlsOf(parseSave(JSON.stringify(styled)).heroes[0]), 'facing');

// aim assist, hero at the origin facing right (+x); y grows downward
const mon = (x: number, y: number, r = 5) => ({ x, y, r });
const ahead = mon(30, 4);
const closeButWide = mon(12, 14);
const behind = mon(-10, 0);
assert.equal(pickTarget([behind, closeButWide, ahead], 0, 0, 0, 60, MELEE_CONE), ahead, 'in line with the facing beats closer but off to the side');
assert.equal(pickTarget([behind], 0, 0, 0, 60, MELEE_CONE), null, 'nothing behind the hero is picked');
assert.equal(pickTarget([mon(70, 0)], 0, 0, 0, 60, MELEE_CONE), null, 'out of reach');
assert.ok(pickTarget([mon(69, 0, 10)], 0, 0, 0, 60, MELEE_CONE), 'reach is measured to the edge of the body');
const diag = mon(40, 30); // 0.64 rad off the facing
assert.equal(pickTarget([diag], 0, 0, 0, 100, MELEE_CONE), diag);
assert.equal(pickTarget([diag], 0, 0, 0, 100, RANGED_CONE), diag, 'just inside the narrower cone for shots');
assert.equal(pickTarget([mon(40, 34)], 0, 0, 0, 100, RANGED_CONE), null, 'and just outside it');
for (let a = 0; a < Math.PI * 2; a += 0.05) {
  // whatever the bearing, one of the eight facings puts a monster inside the cone for shots
  const m = mon(Math.cos(a) * 80, Math.sin(a) * 80);
  assert.ok([0, 1, 2, 3, 4, 5, 6, 7].some((k) => pickTarget([m], 0, 0, (k * Math.PI) / 4, 100, RANGED_CONE)), `a monster at bearing ${a.toFixed(2)} can be shot`);
}
assert.equal(pickTarget([ahead, diag], 0, 0, 0, 100, MELEE_CONE, (m) => m !== ahead), diag, 'a blocked target is passed over for the next best');
assert.equal(leadAngle(100, 0, 0, 0, 200), 0, 'a still target is shot at directly');
assert.ok(Math.abs(leadAngle(100, 0, 0, 40, 200) - Math.atan2(20, 100)) < 1e-9, 'a moving one is led by its travel during the flight');
assert.ok(Math.abs(leadAngle(1000, 0, 0, 40, 200) - Math.atan2(20, 1000)) < 1e-9, 'the lead never looks more than half a second ahead');

// Map 1 is laid out from a fixed seed, and a save holds what a party has explored of it tile by tile.
// Its layout must never change by accident: adding to the map builder has shifted the seeded stream before.
{
  const fnv = (bytes: Uint8Array) => {
    let h = 2166136261 >>> 0;
    for (const b of bytes) h = Math.imul(h ^ b, 16777619) >>> 0;
    return h;
  };
  assert.deepEqual([1, 2, 3].map((t) => fnv(getMap('map1', t).tiles)), [4172605225, 3113445312, 3363615695], "map 1's tiles after the stream crossing on each tier");
}

// Every freestanding tree can be circled. The stream can be crossed only on the bridge.
for (const tier of [1, 2, 3]) {
  const woods = new World(getMap('map1', tier), { ...run, mapId: 'map1', tier, flags: [] }, save);
  for (const { x, y } of VERGE_TREES) {
    assert.ok([T.Tree, T.Tree2].includes(woods.tile(x, y)) && !woods.objAt(x, y), `solid root at ${x},${y}`);
    assert.ok(woods.walkable(x, y - 1), `walkable under the crown at ${x},${y}`);
  }
  for (const { x, y } of CROSSING_TREES) {
    assert.ok(!woods.walkable(x, y) && woods.opaque(x, y));
    for (let dx = -1; dx <= 1; dx++) for (let dy = -1; dy <= 1; dy++) {
      if (dx || dy) assert.ok(woods.walkable(x + dx, y + dy), `room around the trunk at ${x},${y}`);
    }
    assert.ok(woods.los(x - 1, y - 1, x + 1, y - 1) && !woods.los(x - 1, y, x + 1, y));
  }
  for (let y = 54; y < 58; y++) for (let x = 2; x < 32; x++) {
    const bridge = x === 26 || x === 27;
    assert.equal(woods.walkable(x, y), bridge);
    if (bridge) assert.equal(woods.tile(x, y), T.Planks);
  }
  assert.ok(woods.walkable(25, 58) && woods.walkable(28, 58), 'walkable landing beside the bridge');
}

// The first sign belongs to the reader, including the hero on the second set of keys.
assert.match(controlSign('mouse', false), /L-click.*R-click/);
assert.match(controlSign('facing', false), /Face.*J.*K.*Space/);
assert.match(controlSign('mouse', true), /Arrow keys.*Right Shift/);
assert(getMap('map1').objects.some(o => o.type === 'sign' && o.controls));

// Locking a timed gate open removes the shared countdown immediately.
for (const id of ['map1', 'map3', 'map4']) {
  const world = new World(getMap(id), { ...run, mapId: id, flags: [] }, save);
  const lever = world.objs.find(o => o.def.timed)!.def;
  const puzzle = lever.puzzle!;
  world.timers[puzzle] = lever.timed!;
  assert(world.gateOpen(puzzle));
  world.solve(puzzle);
  assert.equal(world.timers[puzzle], undefined);
  assert(world.gateOpen(puzzle));
  world.resetPuzzlePieces();
  assert(world.gateOpen(puzzle));
}

// A charge into the western pillar stops short by the Chief's half-width.
// Occluding the pillar removes its impact mark from that player's warning.
{
  const world = new World(getMap('map1'), { ...run, flags: [] }, save);
  const hits = (x: number, y: number, r: number) =>
    [x - r, x + r].some(px => [y - r, y + r].some(py => !world.walkable(Math.floor(px / 16), Math.floor(py / 16))));
  const path = (y: number) => chargePath({ world, hits }, world.visible, 14 * 16 + 8, y, Math.PI, 100);
  world.visible.fill(1);
  assert.equal(path(76 * 16).length, 48);
  assert(path(77 * 16 + 7).hit, 'a glancing blow clips the corner');
  assert.equal(path(77 * 16 + 9).length, 100, 'clear of the corner');
  world.visible[world.idx(10, 76)] = world.visible[world.idx(10, 75)] = 0;
  assert(!path(76 * 16).hit);
}

// Each traveller is stable for a run and stays clear of authored content, even on a different tier.
for (const id of ['map1', 'map2', 'map3', 'map4', 'map5']) {
  const seen = new Set<string>();
  for (let seed = 0; seed < 100; seed++) {
    const v = visitor(id, seed)!;
    assert.deepEqual(visitor(id, seed), v);
    const [request, memory] = ERRANDS[id][v.encounter!];
    assert.deepEqual(v.lines, [request]);
    assert(memory.length <= REMARK_MAX);
    const key = v.encounter + '/' + v.section;
    if (seen.has(key)) continue;
    seen.add(key);
    for (const tier of [1, 2, 3]) {
      const m = getMap(id, tier);
      const dist = (o: { x: number; y: number }) => Math.hypot(o.x - v.x, o.y - v.y);
      assert(m.objects.every(o => dist(o) >= 3 && o.id !== v.id));
      assert(m.checkpoints.every(o => dist(o) >= 6));
      assert(m.spawns.every(o => dist(o) >= 2.5));
      const world = new World(m, { ...run, mapId: id, seed, tier, flags: [] }, save);
      assert.deepEqual(world.objs[m.objects.length].def, v);
      for (let y = v.y - 1; y <= v.y + 1; y++) for (let x = v.x - 1; x <= v.x + 1; x++) assert(world.walkable(x, y));
    }
  }
  assert.equal(seen.size, 6);
}

// Run-specific extras must never change the authored routes, even if an encounter is ignored.
for (const id of ['map1', 'map2', 'map3', 'map4', 'map5']) {
  const seen = new Set<string>();
  let secondStops = 0;
  const samples = 300;
  for (let seed = 0; seed < samples; seed++) {
    const road = roadEvents(id, seed);
    assert.deepEqual(roadEvents(id, seed), road);
    assert([1, 2].includes(road.objects.length));
    const [early, late] = road.objects;
    assert.deepEqual(early, visitor(id, seed));
    assert.equal(road.spawns.some(sp => sp.role === 'rescue'), early.encounter === 'rescue');
    if (late) {
      secondStops++;
      assert(early.section < late.section);
    }
    assert.equal(road.spawns.filter(sp => sp.role === 'quarrel').length, late?.encounter === 'quarrel' ? 2 : 0);
    assert.equal(road.spawns.some(sp => sp.role === 'sleep'), late?.encounter === 'hoard');
    for (const tier of [1, 2, 3]) {
      const m = getMap(id, tier);
      const r = { ...run, mapId: id, seed, tier, flags: [] };
      const world = new World(m, r, save);
      assert.deepEqual(world.objs.filter(o => o.def.encounter).map(o => o.def), road.objects);
      assert.deepEqual(world.spawns.slice(m.spawns.length), road.spawns);
      assert.equal(new Set(world.spawns.map(s => s.id)).size, world.spawns.length);
      for (const p of [...road.objects, ...road.spawns]) {
        const dist = (o: { x: number; y: number }) => Math.hypot(o.x - p.x, o.y - p.y);
        assert(world.walkable(p.x, p.y) && !world.bog(p.x, p.y));
        assert(m.checkpoints.every(o => dist(o) >= 6));
        assert(m.spawns.every(o => dist(o) >= 2));
        assert(m.objects.every(o => dist(o) >= (o.puzzle || o.type === 'door' || o.type === 'campfire' ? 3 : 2)));
        for (const ch of Object.values(m.water)) {
          const i = world.idx(p.x, p.y);
          assert(!ch.flood.includes(i) && !ch.float.includes(i));
        }
      }
      if (late) {
        for (let y = late.y - 1; y <= late.y + 1; y++) for (let x = late.x - 1; x <= late.x + 1; x++) assert(world.walkable(x, y));
      }
      assert.deepEqual(world.blocked, new World(m, { ...r, seed: seed + 1 }, save).blocked);
    }
    const key = late ? late.encounter + '/' + late.section : 'solo';
    if (seen.has(key)) continue;
    seen.add(key);
    if (!late) continue;
    const offer = offerOf(late);
    if (!offer) continue;
    assert(offer.memory.length <= REMARK_MAX);
    const r = createRun(save, [0, 1], id, 1, 'coop');
    r.seed = seed;
    const [a, b] = r.heroes;
    a.hp = offer.hp || 20;
    a.gold = 14;
    assert(!takeRoadOffer(r, a, late));
    assert.equal(a.gold, 14);
    const lives = r.lives;
    a.hp = 20;
    a.gold = 15;
    assert(takeRoadOffer(r, a, late));
    assert.equal(a.hp, late.encounter === 'wounded' ? 15 : late.encounter === 'bargain' ? 12 : 20);
    assert.equal(a.gold, late.encounter === 'smith' ? 0 : late.encounter === 'wounded' ? 27 : 15);
    assert.equal(a.charmDmg, Number(late.encounter === 'smith'));
    assert.equal(r.lives, lives + Number(late.encounter === 'bargain'));
    b.gold = 50;
    assert(!takeRoadOffer(r, b, late));
    assert.equal(b.gold, 50);
    const restored = parseSave(JSON.stringify({ ...save, run: r }));
    const loaded = restored.run!;
    assert.equal(loaded.seed, seed);
    const route = roadEvents(loaded.mapId, loaded.seed);
    assert.deepEqual(route, road);
    const stop = route.objects[1];
    assert.deepEqual(loaded.heroes.map(({ hp, gold, charmDmg }) => [hp, gold, charmDmg]),
      r.heroes.map(({ hp, gold, charmDmg }) => [hp, gold, charmDmg]));
    assert.equal(loaded.lives, r.lives);
    const world = new World(getMap(loaded.mapId, loaded.tier), loaded, restored);
    assert(world.objs.find(o => o.def.id === stop.id)?.open);
    assert(!takeRoadOffer(loaded, loaded.heroes[1], stop));
    assert.equal(loaded.memory?.text, offer.memory);
  }
  assert(Math.abs(secondStops / samples - 0.75) < 0.07, `${id} had ${secondStops} second stops in ${samples} runs`);
  assert.equal(seen.size, 11); // one stop only, or each of five surprises at each of two sites
}

// A favour is remembered once at the next camp, even across a save and reload.
{
  const r = { ...run, said: [] };
  remember(r, 'visitor', ERRANDS.map2.herbs[1]);
  remember(r, 'rescue', 'This can wait.');
  const resumed = parseSave(JSON.stringify({ ...save, run: r })).run!;
  makeRemark(save, resumed, 1, 6, { wet: true, heard: 0 });
  assert.equal(resumed.remark?.text, ERRANDS.map2.herbs[1]);
  assert.equal(resumed.memory, undefined);
  remember(resumed, 'rescue', 'Ash waited for Bo.');
  makeRemark(save, resumed, 2, 6, { wet: false, heard: 0 });
  assert.equal(resumed.remark?.id, 'rescue');
}

// Floor cues follow the actual collapse clock, including Wading Boots and guest visibility.
for (const duration of [600, 960]) {
  const world = new World(getMap('map2'), { ...run, mapId: 'map2', flags: [] }, save);
  const i = world.idx(82, 20);
  assert(world.stepCrumble(82, 20, duration));
  let ink = 0;
  const pen = { fillStyle() { return this; }, fillRect() { ink++; return this; } };
  const count = () => {
    ink = 0;
    drawTraps(pen as unknown as Parameters<typeof drawTraps>[0], world, world.visible);
    return ink;
  };
  assert.equal(count(), 0);
  world.visible[i] = 1;
  const first = count();
  world.updateCrumble(duration / 2);
  const second = count();
  world.updateCrumble(duration / 2 - 1);
  assert(first > 0 && first < second && second < count());
  world.updateCrumble(1);
  assert.equal(count(), 0);
  world.updateCrumble(CRUMBLE.gone);
  assert.equal(count(), 0);
}

for (const tier of [1, 2, 3]) {
  const hall = getMap('map2', tier).objects.filter(o => o.section === 4);
  assert.deepEqual(hall.filter(o => o.type === 'valve').map(o => o.channel).sort(), ['moat', 'moat', 'weir']);
  assert(hall.some(o => o.text?.includes('THREE WHEELS')));
  const graves = getMap('map3', tier);
  assert.equal(graves.objects.filter(o => o.epilogue && o.type === 'lamp').length, 1);
  for (const sp of graves.spawns.filter(sp => sp.section === 2 && (sp.minTier ?? 1) <= tier)) {
    for (const type of sp.options) {
      const variant = tierDef(tier).variants[type]?.[0];
      const reach = Math.max(MONSTERS[type].aggro, variant ? MONSTERS[variant].aggro : 0);
      assert(Math.hypot(sp.x - 122, sp.y - 24) >= reach, 'no patrol starts within hearing of the Yew Walk fork');
    }
  }
}

// ---------------------------------------------------------------- map 2: the Drowned Mire

{
  const maps = [1, 2, 3].map((t) => getMap('map2', t));
  const [d1, d2, d3] = maps;
  // seven sections and six campfires on every tier, the halfway campfire at the temple gate
  for (const m of maps) {
    assert.equal(m.sectionNames.length, 7);
    assert.equal(m.checkpoints.length, 7, 'the start and six campfires');
    assert.equal(Math.ceil((m.checkpoints.length - 1) / 2), 3);
    assert.equal(m.boss.type, 'priest');
    assert.ok(MUSIC[m.music.outdoor] && MUSIC[m.music.indoor], 'its music exists');
    assert.equal(new Set(m.spawns.map((sp) => sp.id)).size, m.spawns.length, 'spawn ids are unique');
    assert.equal(new Set(m.secrets.map((x) => x.id)).size, m.secrets.length);
    assert.ok(m.objects.every((o) => !o.secret || m.secrets.some((x) => x.id === o.secret)), "no object belongs to another tier's secret");
    for (const x of m.secrets) assert.ok(m.objects.some((o) => o.type === 'pedestal' && o.secret === x.id), `${x.id} has a prize`);
    for (const sp of m.spawns) for (const id of sp.options) assert.ok(MONSTERS[id], `${id} is a monster`);
    // the layout is the same on every tier, away from the secrets
    assert.deepEqual(m.checkpoints, d1.checkpoints);
    assert.equal(m.indoor[58 * m.w + 140], 1, 'the temple is indoors');
    assert.equal(m.indoor[16 * m.w + 10], 0, 'the swamp is not');
  }
  assert.deepEqual(maps.map((m) => m.secrets.length), [3, 2, 2]);
  assert.deepEqual(maps.map((m) => m.clearUnlocks), [['blowpipe', 'firebolt'], ['leechring'], ['crown']]);
  assert.deepEqual([d2, d3].map((m) => m.objects.filter((o) => o.type === 'pedestal' && o.item).map((o) => ITEMS[o.item!].rarity)), [[2], [3]], 'a rare on Veteran, a legendary on Legend');
  // every item that is not in a new save's pool can be found somewhere
  const findable = new Set(['map1', 'map2', 'map3', 'map4', 'map5'].flatMap((id) => [1, 2, 3].flatMap((t) => [...getMap(id, t).clearUnlocks, ...getMap(id, t).objects.filter((o) => o.item).map((o) => o.item!)])));
  for (const d of ITEM_LIST) assert.ok(d.starter || findable.has(d.id), `${d.name} can be found on some map`);
  // monsters: the shared roster keeps its ids, tier 1 has no generator, the higher tiers add to the packs
  const shared = d1.spawns.filter((sp) => !sp.minTier);
  assert.deepEqual(shared.map((sp) => sp.id), shared.map((_, i) => `m${i}`));
  for (let seed = 1; seed <= 40; seed++) {
    const roster = (tier: number) => d1.spawns.map((sp) => spawnOn(sp, seed * 104729, TIERS[tier - 1])).filter((x): x is string => !!x);
    assert.equal(roster(1).length, shared.length);
    assert.equal(roster(1).filter((id) => MONSTERS[id].ai === 'generator').length, 0, 'no clutch or coffin on tier 1');
    assert.ok(roster(2).some((id) => id === 'clutch') && roster(2).some((id) => id === 'coffin'));
    assert.ok(roster(2).length > roster(1).length + 8 && roster(3).length > roster(2).length + 8);
    assert.ok(roster(1).every((id) => !['bloat', 'gravelight', 'stalker', 'witch'].includes(id)), 'no variants on tier 1');
  }
  // its monsters are tougher than the table says: tier 1 here sits about halfway between map 1's tiers 1 and 2
  const here = tierOnMap(TIERS[0], d1.scale);
  assert.ok(here.hp > TIERS[0].hp && here.hp < TIERS[1].hp && here.dmg > TIERS[0].dmg && here.dmg < TIERS[1].dmg);
  assert.equal(tierOnMap(TIERS[0], getMap('map1').scale), TIERS[0], 'map 1 is the table as written');
  assert.deepEqual([tierMonster(MONSTERS.toad, here).hp, tierMonster(MONSTERS.toad, TIERS[0]).hp], [11, 9], 'and the two are not mixed up');
  assert.equal(BOSS_PHASES.priest.length, 3);
  for (const id of Object.values(GENERATOR_SPAWN)) assert.ok(MONSTERS[id]);

  // the water: a wheel takes its channel from high to low and back, and every turn starts it where it began
  const s = newSave();
  s.heroes.push({ name: 'Wade', color: 0, renown: 0, upgrades: {}, kit: [null, null, null, null] });
  s.mapsUnlocked = 2;
  const r = createRun(s, [0], 'map2');
  const w2 = new World(d1, r, s);
  const at = (x: number, y: number) => w2.tiles[w2.idx(x, y)];
  assert.ok(at(140, 73) === T.Flood && !w2.walkable(140, 73) && w2.deep(140, 73), 'the court is flooded');
  assert.ok(at(157, 72) === T.Raft && w2.walkable(157, 72), 'and the rafts ride');
  const changed = w2.setWater('court', true);
  assert.ok(changed.length > 60 && at(140, 73) === T.Drained && w2.walkable(140, 73), 'low water: the channel is floor');
  assert.ok(w2.pit(157, 72) && !w2.walkable(157, 72), 'and the rafts lie at the bottom of their shaft');
  assert.ok(w2.objs.filter((o) => o.def.type === 'valve' && o.def.channel === 'court').every((o) => o.on), 'both wheels show it');
  assert.equal(w2.setWater('court', true).length, 0, 'nothing changes twice');
  assert.ok(w2.resetWater().length > 60 && at(140, 73) === T.Flood && at(157, 72) === T.Raft, 'a new turn puts the water back');
  // the sluice hall can only be crossed in the right order: the moat down, the weir down, then the moat up again from the far side
  assert.ok(!w2.walkable(84, 78) && !w2.walkable(65, 80) && w2.walkable(74, 80) && w2.walkable(89, 72));
  w2.setWater('moat', true);
  assert.ok(w2.walkable(84, 78) && !w2.walkable(74, 80), 'the moat down opens the middle and drops the far rafts');
  w2.setWater('weir', true);
  assert.ok(w2.walkable(65, 80) && !w2.walkable(89, 72), 'the weir down opens the way out and drops the rafts to the first wheel');
  w2.setWater('moat', false);
  assert.ok(w2.walkable(74, 80) && w2.walkable(65, 80), 'the moat up again: the far rafts ride and the way out is still open');
  w2.resetWater();

  // floors that give way: a rotten raft sinks a moment after it is stepped on, and comes back
  assert.equal(at(84, 20), T.Sinking);
  assert.ok(w2.stepCrumble(84, 20) && !w2.stepCrumble(84, 20), 'stepping on it starts it going, once');
  assert.equal(w2.updateCrumble(CRUMBLE.shake - 10).length, 0, 'it holds for a moment');
  assert.deepEqual(w2.updateCrumble(20).map((c) => c.t), [T.Murk]);
  assert.ok(!w2.walkable(84, 20) && w2.deep(84, 20));
  assert.deepEqual(w2.updateCrumble(CRUMBLE.gone + 10).map((c) => c.t), [T.Sinking], 'and bobs back up');
  assert.ok(w2.stepCrumble(52, 80) && w2.updateCrumble(CRUMBLE.shake + 10).every((c) => PIT_TILES.has(c.t)), 'a cracked slab leaves a drop');
  assert.ok(w2.resetCrumble().length === 1 && at(52, 80) === T.Crumble);
  assert.ok(!w2.stepCrumble(60, 80), 'sound floor does not give way');

  // the sanctum floods as the Priest's guard breaks, and drains when he falls
  const flood = d1.boss.flood!;
  assert.equal(flood.length, BOSS_PHASES.priest.length - 1, 'one flood for each break');
  const ring = w2.floodArena(1);
  assert.equal(ring.length, flood[0].length);
  assert.ok(w2.bog(5, 94) && !w2.bog(13, 104), 'the outer ring is under water; the middle is dry');
  w2.floodArena(2);
  assert.ok(w2.bog(13, 99) && !w2.bog(13, 104) && !w2.bog(10, 100), 'then all of it but the middle and the stone round each pillar');
  assert.ok(flood.flat().every((i) => d1.tiles[i] !== T.TempleWall && d1.tiles[i] !== T.TempleWallFace), 'the pillars stay stone');
  assert.ok(d1.boss.anchors!.every((a) => w2.walkable(a.x, a.y)), 'he can rise on every one of his places, flooded or not');
  assert.ok(w2.floodArena(0).length > 0 && !w2.bog(5, 94));

  // a hidden wall in the temple opens to flagstones, and one in the swamp's rock to cave floor
  s.knowledge.map2 = { secrets: [], prizes: [], shortcuts: [], bestCheckpoint: 0, clears: 1, tierClears: [1, 0, 0] }; // tier 2 is open
  const r2 = createRun(s, [0], 'map2', 2);
  assert.equal(r2.tier, 2);
  const w3 = new World(d2, r2, s);
  const idol = w3.objs.find((o) => o.def.type === 'hidden' && o.def.puzzle === 'idol')!;
  assert.ok(wallKind(w3.hiddenTile(idol, false)) === MASONRY && w3.hiddenTile(idol, true) === T.TempleFloor);
  const shore = w3.objs.find((o) => o.def.type === 'hidden' && o.def.puzzle === 'farshore')!;
  assert.equal(w3.hiddenTile(shore, true), T.CaveFloor);
  assert.ok(!w3.walkable(72, 26) && w3.objAt(72, 27, 'lever'), 'the far lever stands in deep water');

  // the passives found here
  const rh = r.heroes[0];
  const flags = (id: string) => {
    rh.passive = { id };
    const st = heroStats(s, rh);
    return [st.antivenom, st.waders, st.leech, st.wisp].map(Number).join('');
  };
  assert.deepEqual(['antivenom', 'waders', 'leechring', 'wisplantern', 'lantern'].map(flags), ['1000', '0100', '0010', '0001', '0000']);
  assert.equal(heroStats(s, rh).light, heroStats(s, { ...rh, passive: { id: 'wisplantern' } }).light, 'the wisp lights as far as a lantern');
  assert.deepEqual(['blowpipe', 'tide', 'crown', 'stoneskin'].map((id) => kitRole(ITEMS[id])), ['weapon', 'weapon', 'weapon', 'active']);

  // clearing map 2 on a tier earns its own feats
  s.run = r;
  r.checkpoint = 3;
  const half = finishRun(s, false, [], 3);
  assert.deepEqual(s.heroes[0].feats, ['half:map2'], 'the temple gate is the halfway campfire');
  assert.deepEqual(half.rows[0].feats, [FEATS.half]);
}

// ---------------------------------------------------------------- map 3: Hollow Graves

{
  const maps = [1, 2, 3].map((t) => getMap('map3', t));
  const [g1, g2, g3] = maps;
  // seven sections and six campfires on every tier, the halfway campfire just inside the crypt door
  for (const m of maps) {
    assert.equal(m.sectionNames.length, 7);
    assert.equal(m.checkpoints.length, 7, 'the start and six campfires');
    assert.equal(m.boss.type, 'sexton');
    assert.ok(MUSIC[m.music.outdoor] && MUSIC[m.music.indoor], 'its music exists');
    assert.equal(new Set(m.spawns.map((sp) => sp.id)).size, m.spawns.length, 'spawn ids are unique');
    assert.equal(new Set(m.secrets.map((x) => x.id)).size, m.secrets.length);
    assert.ok(m.objects.every((o) => !o.secret || m.secrets.some((x) => x.id === o.secret)), "no object belongs to another tier's secret");
    for (const x of m.secrets) assert.ok(m.objects.some((o) => o.type === 'pedestal' && o.secret === x.id), `${x.id} has a prize`);
    for (const sp of m.spawns) for (const id of sp.options) assert.ok(MONSTERS[id], `${id} is a monster`);
    for (const o of m.objects) for (const id of o.ambush ?? []) assert.ok(MONSTERS[id], `${id} can be called up`);
    assert.deepEqual(m.checkpoints, g1.checkpoints);
    assert.equal(m.indoor[53 * m.w + 136], 1, 'the crypt is indoors');
    assert.equal(m.indoor[104 * m.w + 14], 0, 'the graveyard is not');
    assert.equal(Object.keys(m.water).length, 0, 'no water here');
  }
  assert.deepEqual(maps.map((m) => m.secrets.length), [3, 2, 2]);
  assert.deepEqual(maps.map((m) => m.clearUnlocks), [['spade', 'javelin'], ['sickle'], ['scythe']]);
  assert.deepEqual([g2, g3].map((m) => m.objects.filter((o) => o.type === 'pedestal' && o.item).map((o) => ITEMS[o.item!].rarity)), [[2], [3]], 'a rare on Veteran, a legendary on Legend');
  // monsters: the shared roster keeps its ids, tier 1 has no generator, the higher tiers add to the packs
  const shared = g1.spawns.filter((sp) => !sp.minTier);
  assert.deepEqual(shared.map((sp) => sp.id), shared.map((_, i) => `m${i}`));
  for (let seed = 1; seed <= 40; seed++) {
    const roster = (tier: number) => g1.spawns.map((sp) => spawnOn(sp, seed * 104729, TIERS[tier - 1])).filter((x): x is string => !!x);
    assert.equal(roster(1).length, shared.length);
    assert.equal(roster(1).filter((id) => MONSTERS[id].ai === 'generator').length, 0, 'no restless grave or spirit urn on tier 1');
    assert.ok(roster(2).some((id) => id === 'grave') && roster(2).some((id) => id === 'urn'));
    assert.ok(roster(2).length > roster(1).length + 8 && roster(3).length > roster(2).length + 8);
    assert.ok(roster(1).every((id) => !['boneknight', 'rotghoul', 'banshee', 'prelate'].includes(id)), 'no variants on tier 1');
  }
  // a shade can only be fought in soul light, so every one of them stands within a short walk of a lamp
  for (const m of maps)
    for (const sp of m.spawns.filter((x) => x.options.includes('shade')))
      assert.ok(m.objects.some((o) => o.type === 'lamp' && Math.hypot(o.x - sp.x, o.y - sp.y) < 12), `the shade at ${sp.x},${sp.y} has a lamp near it`);
  // its monsters are tougher than the table says: tier 1 here is tier 2 of map 1, as tier 1 of every map is of the map two before it
  const here = tierOnMap(TIERS[0], g1.scale);
  assert.ok(Math.abs(here.hp - TIERS[1].hp) < 0.02 && Math.abs(here.dmg - TIERS[1].dmg) < 0.02, `map 3 on tier 1 is map 1 on tier 2: ${here.hp}, ${here.dmg}`);
  assert.ok(g1.scale.hp > getMap('map2').scale.hp && g1.scale.dmg > getMap('map2').scale.dmg);
  assert.equal(BOSS_PHASES.sexton.length, 3);
  assert.deepEqual(TIERS.map((t) => t.bossMoves.sexton), [[], ['reap'], ['reap', 'storm']]);
  assert.ok(MONSTERS.skeleton.revives && MONSTERS.boneknight.revives!.hp === 1 && MONSTERS.boneknight.revives!.after < MONSTERS.skeleton.revives.after, 'a bone knight gets up sooner, and whole');
  assert.ok(MONSTERS.shade.shade && MONSTERS.wraith.phases && MONSTERS.banshee.phases && MONSTERS.caller.raises && MONSTERS.prelate.raises && MONSTERS.ghoul.lurks);

  const s = newSave();
  s.heroes.push({ name: 'Wick', color: 0, renown: 0, upgrades: {}, kit: [null, null, null, null] });
  s.mapsUnlocked = 3;
  const r = createRun(s, [0], 'map3');

  // Every foreground silhouette stands on an existing obstacle. The one
  // exception is the roof over the three-tile opening in the Lych Gate.
  for (const map of maps) {
    const yard = new World(map, { ...r, tier: map.tier }, s);
    const props = plant(yard);
    const gates = props.filter(p => p.kind === 'gate');
    assert.equal(gates.length, 1);
    const { x, y } = gates[0];
    assert.deepEqual([-2, -1, 0, 1, 2].map(dx => yard.walkable(x + dx, y)), [false, true, true, true, false]);
    for (const p of props) {
      if (p.kind === 'gate') continue;
      const where = `${p.kind} at ${p.x},${p.y} on tier ${map.tier}`;
      assert.ok(yard.solid(p.x, p.y) && !yard.pit(p.x, p.y), where);
      const obj = yard.objAt(p.x, p.y);
      assert.ok(!obj || obj.def.type === 'decor', where);
      if (p.width > TILE && yard.tile(p.x, p.y) === T.CryptWallFace) {
        for (const dx of [-1, 1]) {
          const neighbour = yard.objAt(p.x + dx, p.y);
          assert.ok(!neighbour || !['sconce', 'arrowtrap', 'hidden'].includes(neighbour.def.type), where);
        }
      }
    }
  }

  // soul lamps: one burns for a while and goes out; a puzzle's lamps open it only when they all burn at once
  const w = new World(g1, r, s);
  const px = (t: number) => (t + 0.5) * 16;
  const [la, lb] = w.ofPuzzle('vigil', 'lamp');
  const gate = w.objs.find((o) => o.def.type === 'gate' && o.def.puzzle === 'vigil')!;
  assert.ok(la && lb && !la.lit && !lb.lit && !gate.open && !w.walkable(gate.x, gate.y));
  assert.ok(!w.walkable(la.x, la.y), 'a lamp stands in the way like any other thing of stone');
  assert.equal(w.lightLamp(la), null, 'one lamp alone opens nothing');
  assert.ok(w.lampLight(px(la.x) + LAMP.r - 4, px(la.y)) && !w.lampLight(px(la.x) + LAMP.r + 4, px(la.y)), 'its light reaches so far and no further');
  assert.equal(w.updateLamps(la.def.burn! * 1000 - 500).length, 0, 'it burns for its time');
  assert.deepEqual(w.updateLamps(600), [la], 'and then goes out');
  assert.ok(!la.lit && !w.lampLight(px(la.x), px(la.y) + 10));
  w.lightLamp(la);
  w.updateLamps(la.def.burn! * 1000 + 100);
  assert.equal(w.lightLamp(lb), null, 'the second, lit after the first has gone out, opens nothing either');
  assert.equal(w.lightLamp(la), 'vigil', 'both burning at once: solved');
  setFlag(r, 'pz:vigil');
  w.syncGates();
  assert.ok(gate.open && w.walkable(gate.x, gate.y), 'and the gate is open');
  assert.equal(w.updateLamps(600000).length, 0, "a solved puzzle's lamps burn for good");
  const free = w.objs.find((o) => o.def.type === 'lamp' && !o.def.puzzle)!;
  assert.equal(w.lightLamp(free), null);
  assert.deepEqual(w.updateLamps(LAMP.burn * 1000 + 10), [free], 'a lamp of no puzzle burns its time and goes out');
  w.lightLamp(free);
  w.resetPuzzlePieces();
  assert.ok(la.lit && lb.lit && !free.lit, 'a new turn: the solved lamps still burn, the others are cold');
  assert.deepEqual(w.ofPuzzle('fourlamps', 'lamp').length, 4);
  assert.equal(g1.objects.filter((o) => o.type === 'lamp' && !o.puzzle && o.x >= g1.boss.arena.x0 && o.x <= g1.boss.arena.x1 && o.y >= g1.boss.arena.y0 && o.y <= g1.boss.arena.y1).length, 4, "four lamps stand in the Sexton's hall");

  // the three brothers: one lever opens the vault, and it is the one their epitaphs single out
  const levers = g1.objects.filter((o) => o.type === 'lever' && o.puzzle === 'riddle');
  assert.deepEqual(levers.map((o) => !!o.ambush), [true, true, false]);
  {
    // each brother's claim, as a test of which lever (0 Corwin, 1 Bran, 2 Aldous) is the way: only one of them tells the truth
    const says = [(way: number) => way !== 2, (way: number) => way !== 1, (way: number) => way === 1];
    const fits = [0, 1, 2].filter((way) => says.filter((f) => f(way)).length === 1);
    assert.deepEqual(fits, [2], 'exactly one lever fits "only one of them tells the truth"');
    assert.ok(!levers[fits[0]].ambush, 'and it is the one that opens the way');
    const signs = levers.map((l) => g1.objects.find((o) => o.type === 'sign' && o.x === l.x - 1 && o.y === l.y)!.text!);
    assert.ok(signs[0].includes('CORWIN') && signs[1].includes('BRAN') && signs[2].includes('ALDOUS'));
  }

  // a hidden wall in the crypt opens to its flagstones, and the mausoleum in the graveyard is the same stone
  s.knowledge.map3 = { secrets: [], prizes: [], shortcuts: [], bestCheckpoint: 0, clears: 1, tierClears: [1, 1, 0] }; // tiers 2 and 3 are open
  const w2 = new World(g2, createRun(s, [0], 'map3', 2), s);
  for (const p of ['patient', 'plague']) {
    const slab = w2.objs.find((o) => o.def.type === 'hidden' && o.def.puzzle === p)!;
    assert.ok(wallKind(w2.hiddenTile(slab, false)) === CRYPT && w2.hiddenTile(slab, true) === T.CryptFloor);
  }
  assert.ok(w2.pit(48, 37) && w2.objAt(48, 38, 'lever'), 'the plague pit lever stands out in the drop');
  assert.equal(wallKind(g1.tiles[63 * g1.w + 31]), CRYPT, 'tier 1: the mausoleum wall is cracked');
  assert.equal(g1.tiles[63 * g1.w + 31], T.CryptCracked);
  assert.notEqual(g2.tiles[63 * g2.w + 31], T.CryptCracked, 'and whole on the higher tiers');
  const w3 = new World(g3, createRun(s, [0], 'map3', 3), s);
  const pyre = w3.ofPuzzle('pyre', 'lamp')[0];
  assert.ok([1, 2, 3, 4].every((d) => w3.pit(pyre.x - 1 - d, pyre.y)) && !w3.pit(pyre.x - 6, pyre.y), 'the ledge lamp is four tiles of drop away: too far to dash');
  assert.equal(w3.lightLamp(pyre), 'pyre', 'lighting it is all it asks');

  // the passives found here
  const rh = r.heroes[0];
  const stats = (id: string) => heroStats(s, { ...rh, passive: { id } });
  assert.deepEqual(['ward', 'candle', 'palelantern', 'lantern'].map((id) => [stats(id).ward, stats(id).soul, stats(id).pale]), [[true, 0, false], [false, CANDLE_LIGHT, false], [false, PALE_LIGHT, true], [false, 0, false]]);
  assert.ok(PALE_LIGHT > CANDLE_LIGHT && CANDLE_LIGHT < LAMP.r, 'a candle is a small light, a lamp a bigger one');
  assert.equal(stats('palelantern').light, stats('lantern').light, 'the Pale Lantern lights as far as a lantern');
  assert.equal(stats('locket').heartBonus, stats('lantern').heartBonus + 2);
  assert.deepEqual(['spade', 'sickle', 'scythe', 'javelin', 'bell'].map((id) => kitRole(ITEMS[id])), ['weapon', 'weapon', 'weapon', 'active', 'active']);

  // reaching the crypt door's campfire is the halfway feat
  s.run = r;
  r.checkpoint = 3;
  const half = finishRun(s, false, [], 3);
  assert.deepEqual(s.heroes[0].feats, ['half:map3'], 'the crypt door is the halfway campfire');
  assert.deepEqual(half.rows[0].feats, [FEATS.half]);
}

// ---------------------------------------------------------------- map 4: Stormwatch Pass

{
  const maps = [1, 2, 3].map((t) => getMap('map4', t));
  const [p1, p2, p3] = maps;
  // eight sections and seven campfires on every tier, the halfway campfire below the gatehouse, and the first full boss
  for (const m of maps) {
    assert.equal(m.sectionNames.length, 8);
    assert.equal(m.checkpoints.length, 8, 'the start and seven campfires');
    assert.equal(Math.ceil((m.checkpoints.length - 1) / 2), 4);
    assert.equal(m.boss.type, 'warden');
    assert.ok(MUSIC[m.music.outdoor] && MUSIC[m.music.indoor], 'its music exists');
    assert.equal(new Set(m.spawns.map((sp) => sp.id)).size, m.spawns.length, 'spawn ids are unique');
    assert.equal(new Set(m.secrets.map((x) => x.id)).size, m.secrets.length);
    assert.ok(m.objects.every((o) => !o.secret || m.secrets.some((x) => x.id === o.secret)), "no object belongs to another tier's secret");
    for (const x of m.secrets) assert.ok(m.objects.some((o) => o.type === 'pedestal' && o.secret === x.id), `${x.id} has a prize`);
    for (const sp of m.spawns) for (const id of sp.options) assert.ok(MONSTERS[id], `${id} is a monster`);
    assert.deepEqual(m.checkpoints, p1.checkpoints);
    assert.equal(m.indoor[110 * m.w + 119], 1, 'the fortress is indoors');
    assert.equal(m.indoor[108 * m.w + 12], 0, 'the pass is not');
    assert.equal(m.indoor[64 * m.w + 146], 0, 'and the wall-walk is open to the sky');
    assert.equal(Object.keys(m.water).length, 0, 'no water here');
    assert.deepEqual(m.objects.filter((o) => o.type === 'campfire' && o.merchant).map((o) => o.index), [2, 4, 6], 'a merchant at every other fire');
    // the Warden's hall is bigger than any before it, with pillars to shelter behind and a drop down each long side
    const a = m.boss.arena;
    for (const id of ['map1', 'map2', 'map3']) {
      const b = getMap(id, m.tier).boss.arena;
      assert.ok((a.x1 - a.x0) * (a.y1 - a.y0) > (b.x1 - b.x0) * (b.y1 - b.y0), `a bigger hall than ${id}'s`);
    }
    let pillars = 0;
    for (let y = a.y0 + 2; y < a.y1 - 1; y++) for (let x = a.x0 + 2; x < a.x1 - 1; x++) if (wallKind(m.tiles[y * m.w + x]) === FORT) pillars++;
    assert.equal(pillars, 16, 'four pillars, two tiles square');
    const mid = Math.floor((a.y0 + a.y1) / 2);
    for (const x of [a.x0, a.x0 + 1, a.x1 - 1, a.x1]) assert.ok(PIT_TILES.has(m.tiles[mid * m.w + x]), `the hall's long sides are drops: ${x}`);
    for (const [x, y] of [[a.x0 + 2, a.y0 + 2], [a.x0 + 2, a.y1 - 2], [a.x1 - 2, a.y0 + 2], [a.x1 - 2, a.y1 - 2]]) assert.ok(!blocksWalk(m.tiles[y * m.w + x]) && !PIT_TILES.has(m.tiles[y * m.w + x]), 'his helpers arrive on floor');
    // his gale: the lee of a pillar is calm for a few tiles downwind and nowhere else, and so is his own while he stands braced
    {
      const solid = { solid: (x: number, y: number) => SOLID_TILES.has(m.tiles[y * m.w + x]) };
      const px = (t: number) => t * TILE + 8;
      // the north-west pillar, two tiles square, from (a.x0 + 6, a.y0 + 4)
      const edge = a.x0 + 7;
      for (const y of [a.y0 + 4, a.y0 + 5]) {
        for (let i = 1; i <= GALE.lee; i++) assert.ok(galeCalm(solid, a, 1, px(edge + i), px(y), null), `calm ${i} tiles downwind of a pillar`);
        assert.ok(!galeCalm(solid, a, 1, px(edge + GALE.lee + 1), px(y), null), 'and no further');
      }
      assert.ok(!galeCalm(solid, a, 1, px(edge + 2), px(a.y0 + 3), null) && !galeCalm(solid, a, 1, px(edge + 2), px(a.y0 + 6), null), 'nor in the rows beside it');
      assert.ok(!galeCalm(solid, a, 1, px(a.x0 + 3), px(mid), null) && !galeCalm(solid, a, -1, px(a.x1 - 3), px(mid), null), 'the drops at the sides shelter nobody');
      const west = galeCalm(solid, a, -1, px(a.x0 + 4), px(a.y0 + 5), null);
      const east = galeCalm(solid, a, 1, px(a.x0 + 4), px(a.y0 + 5), null);
      assert.ok(west && !east, 'a lee lies downwind of its pillar, not upwind');
      const him = { x: px(m.boss.x), y: px(m.boss.y) };
      assert.ok(!galeCalm(solid, a, 1, him.x + 20, him.y, null) && galeCalm(solid, a, 1, him.x + 20, him.y, him) && !galeCalm(solid, a, 1, him.x - 20, him.y, him), 'behind him is calm only while he is braced');
    }
    assert.ok(!blocksWalk(m.tiles[m.boss.y * m.w + m.boss.x]));
  }
  assert.deepEqual(maps.map((m) => m.secrets.length), [3, 2, 2]);
  assert.deepEqual(maps.map((m) => m.clearUnlocks), [['halberd', 'maul'], ['mantle'], ['stormbreaker']]);
  assert.deepEqual([p2, p3].map((m) => m.objects.filter((o) => o.type === 'pedestal' && o.item).map((o) => ITEMS[o.item!].rarity)), [[2], [3]], 'a rare on Veteran, a legendary on Legend');
  assert.deepEqual([p2, p3].flatMap((m) => m.clearUnlocks.map((id) => ITEMS[id].rarity)), [2, 3]);
  // monsters: the shared roster keeps its ids, tier 1 has no generator, the higher tiers add to the packs
  const shared = p1.spawns.filter((sp) => !sp.minTier);
  assert.deepEqual(shared.map((sp) => sp.id), shared.map((_, i) => `m${i}`));
  for (let seed = 1; seed <= 40; seed++) {
    const roster = (tier: number) => p1.spawns.map((sp) => spawnOn(sp, seed * 104729, TIERS[tier - 1])).filter((x): x is string => !!x);
    assert.equal(roster(1).length, shared.length);
    assert.equal(roster(1).filter((id) => MONSTERS[id].ai === 'generator').length, 0, 'no roost or arms rack on tier 1');
    assert.ok(roster(2).some((id) => id === 'roost') && roster(2).some((id) => id === 'rack'));
    assert.ok(roster(2).length > roster(1).length + 8 && roster(3).length > roster(2).length + 8);
    assert.ok(roster(1).every((id) => !['thunderram', 'fury', 'bulwark', 'tempest'].includes(id)), 'no variants on tier 1');
  }
  assert.deepEqual(GENERATOR_SPAWN.roost, 'harpy');
  assert.deepEqual(GENERATOR_SPAWN.rack, 'watchman');
  // its monsters are tougher than the table says: tier 1 here is tier 2 of map 2, as tier 1 of every map is of the map two before it
  const here = tierOnMap(TIERS[0], p1.scale);
  const two = tierOnMap(TIERS[1], getMap('map2').scale);
  assert.ok(Math.abs(here.hp - two.hp) < 0.02 && Math.abs(here.dmg - two.dmg) < 0.02, `map 4 on tier 1 is map 2 on tier 2: ${here.hp}, ${here.dmg}`);
  assert.ok(p1.scale.hp > getMap('map3').scale.hp && p1.scale.dmg > getMap('map3').scale.dmg);
  // a full boss: one phase more than any mini-boss, each longer than the last
  assert.equal(BOSS_PHASES.warden.length, 4);
  for (const id of ['chief', 'priest', 'sexton']) assert.ok(BOSS_PHASES[id].length < BOSS_PHASES.warden.length, `${id} is a mini-boss`);
  assert.ok(BOSS_PHASES.warden.every((hp, i, all) => i === 0 || hp > all[i - 1]));
  assert.equal(MONSTERS.warden.hp, BOSS_PHASES.warden[0]);
  // his gale rises, holds and falls like a gust
  assert.equal(galeForce(0, GALE.ms), 0);
  assert.equal(galeForce(GALE.ms / 2, GALE.ms), 1);
  assert.equal(galeForce(GALE.ms, GALE.ms), 0);
  {
    const a = p1.boss.arena;
    // how far a whole blow carries a hero who does nothing, against how far the middle of the hall's floor is from a drop
    const carried = (GUST.push * (GALE.ms - GALE.ramp)) / 1000;
    const mid = Math.floor((a.y0 + a.y1) / 2);
    let floor = 0;
    for (let x = a.x0; x <= a.x1; x++) if (!PIT_TILES.has(p1.tiles[mid * p1.w + x]) && !blocksWalk(p1.tiles[mid * p1.w + x])) floor++;
    const half = (floor / 2) * TILE;
    assert.ok(carried < half, `sent the long way, as behind the shield, an idle hero is never carried all of it: ${Math.round(carried)} of ${half} px`);
    assert.ok(carried > half * 0.75, `but with the wind an idle hero goes over from most of the downwind half: ${Math.round(carried)} of ${half} px`);
    assert.ok(GUST.push < BASE_SPEED, 'and it can be walked against');
  }
  // what its monsters do
  assert.ok(MONSTERS.watchman.guard && MONSTERS.bulwark.guard && MONSTERS.bulwark.heavy, 'the watch carries shields');
  assert.ok(MONSTERS.stormcaller.strike && MONSTERS.tempest.strike && MONSTERS.tempest.volley === 3, 'storm-callers call lightning, a tempest three bolts of it');
  assert.ok(MONSTERS.gargoyle.lurks && MONSTERS.gargoyle.relentless && MONSTERS.fury.relentless);
  assert.ok(MONSTERS.ram.shove! > 300 && MONSTERS.thunderram.shove! > MONSTERS.ram.shove! && MONSTERS.thunderram.lunges === 2, 'a ram throws whoever it hits a long way');
  for (const id of ['ram', 'harpy', 'gargoyle', 'watchman', 'stormcaller', 'thunderram', 'fury', 'bulwark', 'tempest', 'warden']) assert.ok(SHEETS[MONSTERS[id].sheet as keyof typeof SHEETS], `${id} has a sheet`);

  // the wind: it gathers where it can be seen, rises, holds and falls away, and is quiet the rest of its time
  assert.ok(GUST.warn >= 600 && GUST.blow + GUST.warn < GUST.period, 'a gust is seen coming, and there is quiet between two of them');
  assert.equal(gustForce(0), 0);
  assert.equal(gustForce(GUST.ramp), 1);
  assert.equal(gustForce(GUST.blow / 2), 1);
  assert.ok(gustForce(GUST.blow - GUST.ramp / 2) > 0.4 && gustForce(GUST.blow - GUST.ramp / 2) < 0.6);
  assert.equal(gustForce(GUST.blow), 0);
  assert.equal(gustForce(GUST.period - 1), 0);
  assert.ok(GUST.push < BASE_SPEED, 'a hero who walks into the wind holds their ground');
  assert.ok(GUST.push * (GUST.blow - GUST.ramp) / 1000 > 48, 'and one who stands idle is carried off any ledge on the map');
  for (const m of maps) {
    const gusts = m.objects.filter((o) => o.type === 'gust');
    assert.ok(gusts.length >= 10, 'the ledges, the bridge and the wall-walk all have their wind');
    for (const o of gusts) {
      assert.ok(o.w && o.h && o.dir !== undefined && o.dir >= 0 && o.dir <= 3 && o.phase !== undefined && o.phase >= 0 && o.phase < 1, `${o.id} has a size, a way to blow and a time`);
      // every tile of it is ground, so the only way out of a gust is through it; and it blows across its ledge at a drop
      for (let y = o.y; y < o.y + o.h; y++) for (let x = o.x; x < o.x + o.w; x++) assert.ok(!SOLID_TILES.has(m.tiles[y * m.w + x]), `${o.id} lies over ground or a bridge`);
      const [dx, dy] = [[0, 1], [-1, 0], [0, -1], [1, 0]][o.dir];
      const ex = dx > 0 ? o.x + o.w : dx < 0 ? o.x - 1 : o.x;
      const ey = dy > 0 ? o.y + o.h : dy < 0 ? o.y - 1 : o.y;
      assert.ok(PIT_TILES.has(m.tiles[ey * m.w + ex]), `${o.id} blows toward a drop`);
    }
    // no two gusts that share a ledge blow at the same time, so there is always a way to cross in the calm
    for (const a of gusts) for (const b of gusts) {
      if (a === b || Math.abs(a.x - b.x) + Math.abs(a.y - b.y) > 6) continue;
      const gap = Math.abs(a.phase! - b.phase!);
      assert.ok(Math.min(gap, 1 - gap) * GUST.period >= GUST.blow, `${a.id} and ${b.id} take turns`);
    }
  }

  // the drawbridge: a drop until its winch is turned, planks for good after
  const s = newSave();
  s.heroes.push({ name: 'Gale', color: 0, renown: 0, upgrades: {}, kit: [null, null, null, null] });
  s.mapsUnlocked = 4;
  const r = createRun(s, [0], 'map4');
  let w = new World(p1, r, s);
  const planks = w.ofPuzzle('winch', 'bridge');
  assert.equal(planks.length, 12, 'two tiles wide, six long');
  assert.ok(new Set(planks.map((o) => o.x)).size === 2, 'it runs north and south, so the moat keeps its lip either side');
  assert.ok(planks.every((o) => !o.open && w.pit(o.x, o.y) && !w.walkable(o.x, o.y)), 'up: a drop');
  assert.ok(w.ofPuzzle('winch', 'lever').length === 1 && !w.gateOpen('winch'));
  w.solve('winch');
  w.syncGates();
  assert.ok(planks.every((o) => o.open && w.tile(o.x, o.y) === T.Planks && w.walkable(o.x, o.y)), 'down: planks to walk on');
  w.resetPuzzlePieces();
  w.syncGates();
  assert.ok(planks.every((o) => w.walkable(o.x, o.y)), 'and it stays down');
  w = new World(p1, r, s);
  assert.ok(w.ofPuzzle('winch', 'bridge').every((o) => o.open && w.walkable(o.x, o.y)), 'after a reload too');
  // the gusts of a new world start where their phase says
  const wind = w.objs.filter((o) => o.def.type === 'gust');
  assert.ok(wind.length && wind.every((o) => Math.abs(o.timer - o.def.phase! * GUST.period) < 1e-6));
  // Read each chevron's tip relative to its two tails. Check the rendered
  // direction against the actual push on all four orientations of ledge.
  for (const [dir, [dx, dy]] of [[0, 1], [-1, 0], [0, -1], [1, 0]].entries()) {
    const gust = wind.find(o => o.def.dir === dir)!;
    const seen = new Uint8Array(w.tiles.length);
    let strokes = 0;
    const points: number[][] = [];
    const pen = {
      lineStyle() { return this; }, fillStyle() { return this; }, fillRect() { return this; },
      beginPath() { points.length = 0; return this; },
      moveTo(x: number, y: number) { points.push([x, y]); return this; },
      lineTo(x: number, y: number) { points.push([x, y]); return this; },
      strokePath() {
        const [a, tip, b] = points;
        assert.deepEqual(tip.map((v, i) => Math.sign(2 * v - a[i] - b[i])), [dx, dy]);
        strokes++;
        return this;
      },
    };
    const count = (timer: number) => {
      strokes = 0;
      gust.timer = timer;
      drawTraps(pen as unknown as Parameters<typeof drawTraps>[0], w, seen);
      return strokes;
    };
    assert.equal(count(GUST.ramp), 0, 'wind outside sight is hidden');
    for (let x = 0; x < gust.def.w!; x++) for (let y = 0; y < gust.def.h!; y++) seen[w.idx(gust.x + x, gust.y + y)] = 1;
    assert.equal(count(GUST.blow), 0, 'no arrows in the calm');
    const gathering = count(GUST.period - GUST.warn);
    assert.ok(gathering > 0);
    assert.equal(count(GUST.ramp), 2 * gathering, 'the push doubles the chevrons');
  }

  // the walls: crag and fortress each open to their own floor, and tier 1's hiding places are whole on the others
  assert.equal(p1.tiles[72 * p1.w + 41], T.CragCracked, "tier 1: the shepherds' cache is behind a cracked wall");
  assert.equal(wallKind(p2.tiles[72 * p2.w + 41]), CRAG);
  assert.notEqual(p2.tiles[72 * p2.w + 41], T.CragCracked, 'and whole on the higher tiers');
  const slab = w.objs.find((o) => o.def.type === 'hidden' && o.def.puzzle === 'crook')!;
  assert.ok(wallKind(w.hiddenTile(slab, false)) === FORT && w.hiddenTile(slab, true) === T.FortFloor);
  assert.ok(PIT_TILES.has(p2.tiles[14 * p2.w + 83]) && !PIT_TILES.has(p1.tiles[14 * p1.w + 83]), 'the ledge across the gap is only there on tier 1');
  s.knowledge.map4 = { secrets: [], prizes: [], shortcuts: [], bestCheckpoint: 0, clears: 1, tierClears: [1, 1, 0] }; // tiers 2 and 3 are open
  const w2 = new World(p2, createRun(s, [0], 'map4', 2), s);
  const winch = w2.ofPuzzle('turret', 'lever')[0];
  assert.ok(winch && [[1, 0], [-1, 0], [0, 1], [0, -1]].every(([dx, dy]) => w2.pit(winch.x + dx, winch.y + dy)), "the turret's winch stands out in the drop: only something thrown or shot reaches it");
  assert.ok(w2.ofPuzzle('turret', 'bridge').length === 6 && w2.ofPuzzle('turret', 'bridge').every((o) => w2.pit(o.x, o.y)));
  assert.equal(p2.tiles[114 * p2.w + 96], T.FortCracked, 'tier 2: a cell bricked up in the gatehouse');
  const w3 = new World(p3, createRun(s, [0], 'map4', 3), s);
  const bent = w3.objs.find((o) => o.def.type === 'hidden' && o.def.puzzle === 'bent')!;
  assert.ok(bent && w3.objs.some((o) => o.def.type === 'sconce' && o.def.puzzle === 'bent' && o.def.frame === O.FSconceOdd));
  assert.ok(w3.pit(83, 41) && w3.pit(83, 42) && w3.walkable(83, 43) && w3.walkable(83, 40), "the goat's leap is two tiles of drop: a dash");

  // what is found here
  const rh = r.heroes[0];
  const stats = (id: string) => heroStats(s, { ...rh, passive: { id } });
  assert.deepEqual(['crampons', 'ground', 'mantle', 'stormeye', 'lantern'].map((id) => [stats(id).surefoot, stats(id).grounded, stats(id).mantle, stats(id).stormeye]),
    [[true, false, false, false], [false, true, false, false], [false, false, true, false], [false, false, false, true], [false, false, false, false]]);
  assert.ok(Math.abs(stats('cloak').speed - stats('lantern').speed * 1.1) < 1e-9, 'the cloak is a tenth faster');
  assert.deepEqual(['halberd', 'maul', 'stormbreaker', 'stormrod', 'crampons', 'ground', 'cloak', 'mantle', 'stormeye'].map((id) => kitRole(ITEMS[id])),
    ['weapon', 'weapon', 'weapon', 'weapon', 'passive', 'passive', 'passive', 'passive', 'passive']);
  assert.deepEqual(['stormeye', 'stormbreaker'].map((id) => ITEMS[id].rarity), [3, 3]);

  // reaching the fire below the gatehouse is the halfway feat
  s.run = r;
  r.checkpoint = 4;
  const half = finishRun(s, false, [], 4);
  assert.deepEqual(s.heroes[0].feats, ['half:map4'], 'the fire below the gatehouse is the halfway campfire');
  assert.deepEqual(half.rows[0].feats, [FEATS.half]);
}

// Elemental combinations belong to the target. They expire and are consumed exactly once.
{
  const foe: Marked & { slowT: number } = { slowT: 0 };
  assert(!shatter(foe, 0));
  assert.equal(activeMark(foe, 0), undefined);
  assert(!frost(foe, 0));
  assert.equal(activeMark(foe, 1), 'ice');
  assert.equal(foe.slowT, FROST_MS);
  assert(shatter(foe, FROST_MS - 1));
  assert.equal(activeMark(foe, FROST_MS - 1), undefined);
  assert.equal(foe.slowT, FROST_MS);
  assert(!shatter(foe, FROST_MS - 1));
  soak(foe, 4000, 2600);
  assert(!shatter(foe, 4010));
  assert(frost(foe, 6599));
  assert(!frost(foe, 6600));
  assert(!shatter(foe, 6600 + FROST_MS));
  soak(foe, 10000, 2600);
  assert.equal(activeMark(foe, 12599), 'water');
  assert.equal(activeMark(foe, 12600), undefined);
  assert(!frost(foe, 12600));
}

// sound is hushed only where the game is tested: this computer, by any of its names
for (const h of ['localhost', 'LOCALHOST', '127.0.0.1', '[::1]', 'game.localhost']) assert.ok(isLocalHost(h), `${h} is a local host`);
for (const h of ['', 'jaaydenh.github.io', 'localhost.example.com', 'notlocalhost', '192.168.1.20', '127.0.0.1.example.com', '.localhost']) assert.ok(!isLocalHost(h), `${h} is not a local host`);
assert.ok(!soundHushed() && musicOn(), 'nothing is hushed where there is no address at all');

// every piece of music is written in whole bars, and all its parts come round together
for (const [name, track] of Object.entries(MUSIC)) {
  for (const ch of track.channels) {
    ch.parts.forEach((steps, bar) => assert.equal(steps, track.stepsPerBar, `${name}, ${ch.name}, bar ${bar + 1} is a whole bar`));
    assert.equal(track.steps % ch.steps, 0, `${name}, ${ch.name} fits the loop`);
  }
  // a piece that changes with the mood has something left to play when the fight is over, and a tune for the music box
  if (track.moods) {
    assert.ok(track.channels.some((ch) => !ch.when), `${name} has parts that always play`);
    assert.ok(track.channels.some((ch) => ch.name === 'lead' && !ch.when), `${name} has a tune`);
  }
}
for (const name of ['forest', 'cave', 'swamp', 'temple', 'graveyard', 'crypt', 'pass', 'fortress', 'harbour', 'belfry', 'waste', 'mausoleum'] as const) assert.ok(MUSIC[name].moods, `${name} changes with the mood`);
for (const name of ['hub', 'boss'] as const) assert.ok(!MUSIC[name].moods, `${name} is always played whole`);

// every place has a scape, it keeps to one mood exactly where its loop was played whole, and every note of it is one of its own seven
assert.deepEqual(Object.keys(SCAPES).sort(), Object.keys(MUSIC).sort(), 'every piece of music has a scape');
assert.equal(SCAPES.hub?.fixed, 'calm', 'the camp is never a fight');
assert.equal(SCAPES.boss?.fixed, 'fight', 'a boss is never anything else');
for (const [name, sc] of Object.entries(SCAPES)) {
  assert.equal(MUSIC[name as keyof typeof MUSIC].moods, sc.fixed === undefined, `${name} changes with the mood, or never does`);
  // a fight's drums and low string are written a sixteenth at a time, two to a unit, in whole bars
  for (const bar of sc.drums) assert.ok(bar.length === sc.bar * 2 && /^[Bks.]+$/.test(bar), `${name}'s drums fill a bar`);
  assert.ok(sc.strokes.every(([at]) => at >= 0 && at < sc.bar * 2), `${name}'s low string keeps inside the bar`);
  assert.ok(Object.values(sc.hands).some((w) => w > 0), `${name} has somebody to play its tune`);
  assert.ok(sc.bars[0] >= 1 && sc.bars[0] <= sc.bars[1] && sc.rest[0] <= sc.rest[1] && sc.fightRest[0] <= sc.fightRest[1] && sc.open[0] <= sc.open[1], `${name}'s ranges are the right way round`);
  assert.equal(new Set(sc.scale).size, 7, `${name} is in a seven-note scale`);
  const inScale = (m: number): boolean => sc.scale.includes(m % 12);
  // a phrase is not heard again until five others have been: there have to be enough of them
  assert.ok(sc.tune.length >= 8, `${name} has enough phrases`);
  sc.tune.forEach((ph, i) => {
    assert.ok(ph.events.length >= 3, `${name}, phrase ${i + 1} is a phrase`);
    assert.ok(ph.events.every((ev) => ev.midis.every(inScale)), `${name}, phrase ${i + 1} keeps to the scale`);
    const last = ph.events[ph.events.length - 1];
    assert.ok(last.len >= 6 && last.step + last.len === ph.steps, `${name}, phrase ${i + 1} ends on a long note`);
  });
  // the next chord is never this one or the one before it
  assert.ok(sc.colours.length >= 3, `${name} has chords to move between`);
  for (const col of sc.colours) {
    assert.ok([...col.deep, ...col.pad, ...col.glints].every(inScale), `${name}, ${col.name} keeps to the scale`);
    assert.equal(col.deep.length, 2, `${name}, ${col.name} has a root and a fifth for a fight's low string`);
    assert.ok(col.pad.length >= 2 && col.glints.length >= 2, `${name}, ${col.name} has notes to hold and to glint`);
  }
}

// the Sunken Bell has music of its own, and its belfry's is change ringing: every row is the same six bells in a new
// order, no bell moves more than one place between rows, the treble hunts to the back and home, and after twice as
// many rows as bells they come round
{
  const bell = getMap('bell');
  assert.deepEqual(bell.music, { outdoor: 'harbour', indoor: 'belfry' }, 'the harbour outside and the belfry within');
  const others = MAPS.filter((m) => m.build && m.id !== 'bell').flatMap((m) => Object.values(getMap(m.id).music));
  assert.ok(!others.includes('harbour') && !others.includes('belfry'), 'and no other map plays them');
  for (const bells of [RING, ['1', '2', '3', '4', '5', '6', '7', '8']]) {
    const rows = plainHunt(bells);
    assert.equal(rows.length, bells.length * 2);
    assert.deepEqual(rows[0], bells, 'it starts in rounds');
    assert.deepEqual(rows[bells.length], [...bells].reverse(), 'half way, the bells are in reverse');
    assert.equal(new Set(rows.map((r) => r.join(' '))).size, rows.length, 'no row is rung twice');
    rows.forEach((row, i) => {
      assert.deepEqual([...row].sort(), [...bells].sort(), 'every bell rings once in a row');
      const next = rows[(i + 1) % rows.length]; // the row after the last is rounds again
      for (const b of bells) assert.ok(Math.abs(row.indexOf(b) - next.indexOf(b)) <= 1, 'a bell moves one place at most');
    });
  }
  // the scape's phrases are those rows, each with its last bell left to ring, and the loop is the whole course
  const rows = plainHunt(RING);
  assert.equal(SCAPES.belfry!.tune.length, rows.length);
  SCAPES.belfry!.tune.forEach((ph, i) => assert.deepEqual(ph.events.map((ev) => ev.midis[0]), rows[i].map(midiOf), `phrase ${i + 1} is row ${i + 1}`));
  const lead = MUSIC.belfry.channels.find((ch) => ch.name === 'lead')!;
  assert.equal(MUSIC.belfry.steps / MUSIC.belfry.stepsPerBar, rows.length, 'a row to a bar');
  assert.equal(RING[RING.length - 1][0], SCAPES.belfry!.key[0], 'the tenor is the note the piece is built on');
  assert.ok(lead.kind === 'tone' && lead.events.length === rows.length * RING.length);
  // the Bell's own strokes are notes of both pieces, so a blow in the hall below is in tune with what is playing
  for (const name of ['harbour', 'belfry'] as const) for (const n of ['D3', 'F3', 'A3', 'D4']) assert.ok(SCAPES[name]!.scale.includes(midiOf(n) % 12), `${n} is in ${name}'s key`);
  // the harbour rocks: two pulls to a bar, in the loop and in the scape
  assert.equal(MUSIC.harbour.stepsPerBar, 12);
  assert.equal(SCAPES.harbour!.bar, 6);
  SCAPES.harbour!.tune.forEach((ph, i) => assert.equal(ph.steps % 6, 0, `the harbour's phrase ${i + 1} is whole bars`));
}

// a plucked string never clips, has died away by its end, and is played at very nearly the speed it was written
for (const midi of [43, 60, 79, 93]) {
  const { data, rate } = pluckWave(midi);
  assert.ok(data.every((v) => Math.abs(v) <= 1), `string ${midi} stays in range`);
  assert.ok(Math.abs(data[data.length - 1]) < 1e-3, `string ${midi} ends in silence`);
  assert.ok(Math.abs(rate - 1) < 0.04, `string ${midi} is near its written speed`);
}

// a greeting is never the one before it, nor the one before that, and every one of them comes up
{
  const picks = Array.from({ length: 300 }, () => variation('talk'));
  for (let i = 1; i < picks.length; i++) assert.ok(picks[i] !== picks[i - 1] && (i < 2 || picks[i] !== picks[i - 2]), 'a greeting does not come round again at once');
  assert.equal(new Set(picks).size, 7, 'all seven greetings are used');
  assert.equal(variation('coin'), 0, 'a sound with one form has only that');
}

// weather: every map has its own, a run's is settled by its seed alone, and each of a map's weathers comes up about
// as often as its weight says
{
  const expected: Record<string, [Weather, number][]> = {
    map1: [['breeze', 5], ['clear', 3], ['shower', 2]],
    map2: [['mist', 5], ['drizzle', 2], ['storm', 1], ['clear', 2]],
    map3: [['fog', 5], ['storm', 3], ['clear', 2]],
    map4: [['storm', 5], ['breeze', 3], ['clear', 2]],
    map5: [['clear', 7], ['breeze', 3]],
  };
  for (const [id, table] of Object.entries(expected)) {
    for (const tier of [1, 2, 3]) {
      // the design document gives these as runs in ten: a change here is a change there
      assert.deepEqual(getMap(id, tier).weather.map((w) => [w.kind, w.weight]), table, `${id} has its weathers, as often as the design says, on tier ${tier}`);
    }
    const def = getMap(id, 1);
    const total = def.weather.reduce((sum, w) => sum + w.weight, 0);
    const seen = new Map<Weather, number>();
    const runs = 4000;
    for (let n = 0; n < runs; n++) {
      const seed = Math.imul(n + 1, 2654435761) >>> 0;
      const kind = weatherOf(def, seed);
      assert.equal(weatherOf(def, seed), kind, 'the same run has the same weather every time it is asked');
      assert.equal(weatherOf(getMap(id, 3), seed), kind, 'and on every tier');
      seen.set(kind, (seen.get(kind) ?? 0) + 1);
    }
    for (const w of def.weather) assert.ok(Math.abs((seen.get(w.kind) ?? 0) / runs - w.weight / total) < 0.04, `${id}: ${w.kind} comes up about ${w.weight} times in ${total}`);
    assert.equal(seen.size, def.weather.length, `${id} has no weather but its own`);
    assert.ok(def.indoor.some((v) => v === 1) && def.indoor.some((v) => v === 0), `${id} has open sky for its weather and a roof to end it`);
  }
  assert.equal(weatherOf({ weather: [] }, 7), 'clear', 'a map with no weather of its own is clear');
}

for (const id of ['map1', 'map2', 'map3', 'map4', 'map5', 'bell']) {
  const def = getMap(id);
  const scratch = newSave();
  scratch.heroes = [{ name: 'Ash', color: 0, kit: [], renown: 0, upgrades: {} }];
  const r = createRun(scratch, [0], id);
  for (const {kind} of def.weather) {
    let seed = 0;
    while (weatherOf(def, seed) !== kind && seed < 10000) seed++;
    r.seed = seed;
    r.flags = [];
    const w = new World(def, r, scratch);
    const ids = w.objs.map(o => o.def.id);
    assert.equal(ids.includes('rain-cap-25'), kind === 'shower');
    assert.equal(ids.includes('fog-offering'), kind === 'fog');
    if (id === 'map4') assert.equal(ids.includes('split-pine'), kind === 'storm', 'a storm brings the pine down, and nothing else does');
    assert.equal(ids.includes('likeness'), id === 'map5', 'the glass figure stands by the road into the waste, whatever the sky does');
    if (id === 'map1') assert.equal(w.spawns.some(sp => sp.options.includes('bear')), kind !== 'clear');
    if (id === 'map2') {
      assert.equal(ids.includes('storm-cache'), kind === 'storm');
      if (kind === 'storm') for (const tier of [1, 2, 3]) {
        const storm = new World(getMap(id, tier), { ...r, tier }, scratch);
        for (let x = 73; x <= 78; x++) assert(storm.walkable(x, 12));
        for (let y = 12; y <= 17; y++) assert(storm.walkable(78, y));
        for (let y = 17; y <= 20; y++) assert(storm.walkable(79, y));
        assert(storm.solid(78, 18));
      }
      assert(w.deep(72, 14));
      setFlag(r, 'o:ferry');
      const reloaded = new World(def, r, scratch);
      for (let y = 12; y <= 17; y++) assert(reloaded.walkable(72, y));
      assert.equal(reloaded.objAt(72, 14)?.def.id, 'ferry');
    }
  }
}

// Each phase has its own idle, walk and attack poses, even when resuming after a lost turn.
for (const [id, frames] of [['chief', buildChief()], ['priest', buildPriest()], ['sexton', buildSexton()], ['bell', buildBellArt()]] as const) {
  assert.equal(frames.length, BOSS_PHASES[id].length * 3);
  assert.equal(frames.length, SHEETS[id].frames);
  for (let pose = 0; pose < 3; pose++) {
    const looks = new Set([0, 1, 2].map((phase) => frames[phase * 3 + pose].px.join('')));
    assert.equal(looks.size, 3, id + ' changes at both phase breaks');
  }
}

// ---------------------------------------------------------------- map 5: The Scoured Waste

{
  const maps = [1, 2, 3].map((t) => getMap('map5', t));
  const [g1, g2, g3] = maps;
  const s = newSave();
  s.heroes.push({ name: 'Gil', color: 0, renown: 0, upgrades: {}, kit: [null, null, null, null] });
  // eight sections and seven campfires on every tier, the halfway campfire inside the mausoleum door, and a mini-boss
  for (const m of maps) {
    assert.equal(m.sectionNames.length, 8);
    assert.equal(m.checkpoints.length, 8, 'the start and seven campfires');
    assert.equal(m.boss.type, 'regent');
    assert.ok(m.boss.lit, 'his hall is lit: he is seen across the whole of it');
    assert.ok(MUSIC[m.music.outdoor] && MUSIC[m.music.indoor], 'its music exists');
    assert.equal(new Set(m.spawns.map((sp) => sp.id)).size, m.spawns.length, 'spawn ids are unique');
    assert.equal(new Set(m.secrets.map((x) => x.id)).size, m.secrets.length);
    assert.ok(m.objects.every((o) => !o.secret || m.secrets.some((x) => x.id === o.secret)), "no object belongs to another tier's secret");
    for (const x of m.secrets) assert.ok(m.objects.some((o) => o.type === 'pedestal' && o.secret === x.id), `${x.id} has a prize`);
    for (const sp of m.spawns) for (const id of sp.options) assert.ok(MONSTERS[id], `${id} is a monster`);
    assert.deepEqual(m.checkpoints, g1.checkpoints);
    assert.equal(m.indoor[99 * m.w + 116], 1, 'the mausoleum is indoors');
    assert.equal(m.indoor[17 * m.w + 12], 0, 'the waste is not');
    assert.equal(m.grade, undefined, 'the waste is played at full day: its sun is the point of it');
    assert.equal(Object.keys(m.water).length, 0, 'no water here');
    assert.deepEqual(m.objects.filter((o) => o.type === 'campfire' && o.merchant).map((o) => o.index), [2, 4, 6], 'a merchant at every other fire');
    assert.ok(!m.spawns.some((sp) => sp.options.some((id) => ['skeleton', 'boneknight', 'wraith', 'ghoul', 'caller', 'drowned'].includes(id))), 'nothing here is dead');
    // his hall: the seam runs between two rows of tiles both ways, and the hall is the same whichever way it is mirrored
    const a = m.boss.arena;
    assert.ok((a.x1 - a.x0 + 1) % 2 === 0 && (a.y1 - a.y0 + 1) % 2 === 0);
    const flipX = (x: number) => a.x0 + a.x1 - x;
    const flipY = (y: number) => a.y0 + a.y1 - y;
    let pillars = 0;
    for (let y = a.y0; y <= a.y1; y++)
      for (let x = a.x0; x <= a.x1; x++) {
        const t = m.tiles[y * m.w + x];
        if (wallKind(t) === MIRROR_WALLS) pillars++;
        assert.equal(blocksWalk(t), blocksWalk(m.tiles[y * m.w + flipX(x)]), `the hall is the same mirrored left to right: ${x},${y}`);
        assert.equal(blocksWalk(t), blocksWalk(m.tiles[flipY(y) * m.w + x]), `and top to bottom: ${x},${y}`);
        assert.ok(!PIT_TILES.has(t), 'no drop in it: what he sends back must have a floor to cross');
      }
    assert.equal(pillars, 16, 'four pillars, two tiles square, for a disc to come back off');
    assert.ok(!blocksWalk(m.tiles[m.boss.y * m.w + m.boss.x]));
    // the door is the middle of a side, so whoever comes in stands on a seam and he stands across the hall from them
    const gates = m.objects.filter((o) => o.type === 'gate' && o.puzzle === m.boss.gate);
    assert.deepEqual(gates.map((o) => o.y).sort(), [flipY(gates[0].y), gates[0].y].sort(), 'the door lies across the seam');
  }
  assert.deepEqual(maps.map((m) => m.secrets.length), [3, 2, 2]);
  assert.deepEqual(maps.map((m) => m.clearUnlocks), [['shardfan', 'glasscutter'], ['mirrormail'], ['sundisc']]);
  assert.deepEqual([g2, g3].map((m) => m.objects.filter((o) => o.type === 'pedestal' && o.item).map((o) => ITEMS[o.item!].rarity)), [[2], [3]], 'a rare on Veteran, a legendary on Legend');
  assert.deepEqual([g2, g3].flatMap((m) => m.clearUnlocks.map((id) => ITEMS[id].rarity)), [2, 3]);
  for (const id of ['smokedlens', 'skipstone', 'apron', 'shardfan', 'glasscutter', 'sunlens', 'mirrormail', 'secondself', 'sundisc']) assert.ok(ITEMS[id] && !ITEMS[id].starter, `${id} is won here`);
  // monsters: the shared roster keeps its ids, tier 1 has no generator, the higher tiers add to the packs
  const shared = g1.spawns.filter((sp) => !sp.minTier);
  assert.deepEqual(shared.map((sp) => sp.id), shared.map((_, i) => `m${i}`));
  for (let seed = 1; seed <= 40; seed++) {
    const roster = (tier: number) => g1.spawns.map((sp) => spawnOn(sp, seed * 104729, TIERS[tier - 1])).filter((x): x is string => !!x);
    assert.equal(roster(1).length, shared.length);
    assert.equal(roster(1).filter((id) => MONSTERS[id].ai === 'generator').length, 0, 'no burrow or kiln on tier 1');
    assert.ok(roster(2).some((id) => id === 'burrow') && roster(2).some((id) => id === 'kiln'));
    assert.ok(roster(2).length > roster(1).length + 8 && roster(3).length > roster(2).length + 8);
    assert.ok(roster(1).every((id) => !['mirrorscarab', 'prism', 'master', 'knight', 'inverse'].includes(id)), 'no variants on tier 1');
  }
  assert.deepEqual([GENERATOR_SPAWN.burrow, GENERATOR_SPAWN.kiln], ['scarab', 'shardling']);
  // tier 1 here is tier 2 of map 3, as tier 1 of every map is of the map two before it
  const here = tierOnMap(TIERS[0], g1.scale);
  const two = tierOnMap(TIERS[1], getMap('map3').scale);
  assert.ok(Math.abs(here.hp - two.hp) < 0.02 && Math.abs(here.dmg - two.dmg) < 0.02, `map 5 on tier 1 is map 3 on tier 2: ${here.hp}, ${here.dmg}`);
  assert.ok(g1.scale.hp > getMap('map4').scale.hp && g1.scale.dmg > getMap('map4').scale.dmg);
  // a mini-boss: three phases, each longer than the last, and a move of his own added on each higher tier
  assert.deepEqual(BOSS_PHASES.regent, REGENT_PHASES);
  assert.equal(REGENT_PHASES.length, 3);
  assert.ok(REGENT_PHASES.every((hp, i, all) => i === 0 || hp > all[i - 1]));
  assert.equal(MONSTERS.regent.hp, REGENT_PHASES[0]);
  assert.deepEqual(TIERS.map((t) => t.bossMoves.regent), [[], ['split'], ['split', 'turn']]);
  for (const t of TIERS) for (const wave of t.bossHelp.regent) for (const id of wave) assert.ok(MONSTERS[id] && MONSTERS[id].ai !== 'generator', `${id} can stand beside him`);
  // what its monsters do
  assert.ok(MONSTERS.shardling.wake && !MONSTERS.shardling.wake.keeps && MONSTERS.prism.wake?.keeps, "a shardling's wake wears away, a prism's lies while it stands");
  assert.ok(MONSTERS.glazier.spot?.n === 1 && MONSTERS.master.spot?.n === 2, 'a glazier walks one burning spot, a master two');
  assert.ok(MONSTERS.glazier.spot!.speed < BASE_SPEED && MONSTERS.master.spot!.speed < BASE_SPEED, 'a spot is slower than a hero walks: it is kept ahead of, not outrun for good');
  assert.ok(MONSTERS.bearer.pane === 1 && MONSTERS.knight.pane === 2 && MONSTERS.knight.swaps && !MONSTERS.bearer.swaps, 'a pane is carried, a knight carries two, and changes places with whoever it dazzles');
  assert.ok(MONSTERS.scarab.speed > BASE_SPEED, 'a rolling scarab is faster than a hero walks: it is sidestepped, not outrun');
  assert.ok(MONSTERS.mirrorscarab.glances && !MONSTERS.scarab.glances);
  assert.ok(MONSTERS.reflection.ai === 'reflection' && MONSTERS.inverse.ai === 'reflection');
  for (const id of ['scarab', 'shardling', 'glazier', 'bearer', 'reflection', 'mirrorscarab', 'prism', 'master', 'knight', 'inverse', 'regent']) assert.ok(SHEETS[MONSTERS[id].sheet as keyof typeof SHEETS], `${id} has a sheet`);
  for (const id of ['glazier', 'master', 'bearer', 'knight']) assert.equal(VOICE_OF[id].voice, 'veiled');

  // Nothing that walks the waste is met on another map, and nothing there fights as anything on another map does.
  // A map's monsters are everything it can put down on any tier: its spawns, what its generators turn out, the
  // variants a tier swaps in, its boss and his helpers.
  {
    const everyone = (id: string): Set<string> => {
      const out = new Set<string>();
      for (const t of TIERS) {
        const d = getMap(id, t.tier);
        for (const sp of d.spawns) for (const o of sp.options) out.add(o);
        // and whoever a run may meet by the road: the trader's trouble, the quarrel, the sleeper on the hoard
        for (let seed = 1; seed <= 64; seed++) for (const sp of roadEvents(id, seed).spawns) for (const o of sp.options) out.add(o);
        if (d.boss) {
          out.add(d.boss.type);
          for (const u of TIERS) for (const wave of u.bossHelp[d.boss.type as keyof typeof u.bossHelp] ?? []) for (const o of wave) out.add(o);
        }
      }
      for (const o of [...out]) if (GENERATOR_SPAWN[o]) out.add(GENERATOR_SPAWN[o]);
      for (const t of TIERS) for (const o of [...out]) if (t.variants[o]) out.add(t.variants[o][0]);
      return out;
    };
    const here = everyone('map5');
    // its reflections are put down by no spawn: they step out of its looking-glasses
    here.add('reflection').add('inverse');
    const elsewhere = new Set<string>();
    for (const info of MAPS) if (info.build && info.id !== 'map5') for (const o of everyone(info.id)) elsewhere.add(o);
    for (const o of here) assert.ok(!elsewhere.has(o), `${o} is met on another map: the waste has only its own`);
    assert.deepEqual([...here].sort(), ['bearer', 'burrow', 'glazier', 'inverse', 'kiln', 'knight', 'master', 'mirrorscarab', 'prism', 'reflection', 'regent', 'scarab', 'shardling'].sort());
    // how a monster fights is its `ai`. A generator fights nobody and a boss is checked against the other bosses
    // by hand (see "Bosses" in GAME_DESIGN.md), so the rule is for everything else
    const fights = (o: string): boolean => MONSTERS[o].ai !== 'generator' && MONSTERS[o].ai !== 'boss';
    const theirs = new Set([...elsewhere].filter(fights).map((o) => MONSTERS[o].ai));
    for (const o of [...here].filter(fights)) assert.ok(!theirs.has(MONSTERS[o].ai), `${o} fights as a monster of another map does (${MONSTERS[o].ai})`);
    assert.deepEqual([...new Set([...here].filter(fights).map((o) => MONSTERS[o].ai))].sort(), ['burner', 'carom', 'dazzler', 'reflection', 'wake']);
    // and none of them borrows a trick that makes another map's monster what it is
    const BORROWED = ['split', 'lunges', 'volley', 'heavy', 'thrust', 'lurks', 'bolt', 'heals', 'cloud', 'sparks', 'revives', 'phases', 'chill', 'relentless', 'shade', 'raises', 'shove', 'guard', 'strike', 'poison', 'slows', 'swims'] as const;
    for (const o of [...here].filter(fights)) for (const k of BORROWED) assert.ok(MONSTERS[o][k] === undefined, `${o} has ${k}, which belongs to a monster of another map`);
    for (const o of elsewhere) for (const k of ['wake', 'spot', 'pane', 'swaps', 'glances'] as const) assert.ok(MONSTERS[o][k] === undefined, `${o} has ${k}, which belongs to the waste`);
  }

  // glass throws a shot back: off the face it met, as often as the shot has it in it, and never off an object
  {
    assert.ok(REBOUNDS.hero > REBOUNDS.monster && REBOUNDS.monster >= 1, "a hero's shot rebounds more often than a monster's");
    for (const k of [GLASS_WALLS, MIRROR_WALLS]) for (const t of [k.wall, k.face, k.cracked]) assert.ok(BOUNCE_TILES.has(t) && SOLID_TILES.has(t), `${T[t]} throws a shot back`);
    assert.ok(BOUNCE_TILES.has(T.Spire) && SOLID_TILES.has(T.Spire));
    for (const k of [CRAG, CRYPT, FORT, MASONRY]) assert.ok(!BOUNCE_TILES.has(k.wall) && !BOUNCE_TILES.has(k.face), 'no other wall does');
    const w = new World(g1, createRun(s, [0], 'map5'), s);
    // the sun court: floor from 54 to 68 across, 50 to 58 down, glass all round it
    const shot = (x: number, y: number, vx: number, vy: number, bounces = 1, skips = 0) => ({ x, y, vx, vy, bounces, skips });
    const px = (t: number) => t * TILE + 8;
    let p = shot(px(69), px(56), 100, 30);
    assert.ok(w.glass(69, 56) && rebound(w, p, px(68), px(56) - 3));
    assert.deepEqual([p.vx, p.vy, p.bounces, p.x], [-100, 30, 0, px(68)], 'off an upright face it goes back the way it came across, and keeps its drift along');
    assert.ok(!rebound(w, { ...p, x: px(69), y: px(56), vx: 100 }, px(68), px(56)), 'and with no rebound left in it, it ends there');
    p = shot(px(60), px(59), 20, 100);
    assert.ok(rebound(w, p, px(60), px(58)));
    assert.deepEqual([p.vx, p.vy], [20, -100], 'off a face that lies across it goes back up or down');
    p = shot(px(69), px(59), 100, 100);
    assert.ok(rebound(w, p, px(68), px(58)));
    assert.deepEqual([p.vx, p.vy], [-100, -100], 'into a corner, it comes straight back out');
    assert.ok(!rebound(w, shot(px(69), px(56), 100, 0), px(69), px(56)), 'a shot that began inside the glass is not thrown anywhere');
    const seal = w.objs.find((o) => o.def.type === 'seal')!;
    assert.ok(w.solid(seal.x, seal.y) && !rebound(w, shot(px(seal.x), px(seal.y), 100, 0, 3), px(seal.x - 1), px(seal.y)), 'an object stops a shot dead: only glass throws it back');
    // a wall that is not glass: only a shot with a skip in it comes back off it
    const pass = new World(getMap('map4'), createRun(s, [0], 'map4'), s);
    const wall = (() => {
      for (let y = 100; y < 115; y++) for (let x = 3; x < 30; x++) if (pass.walkable(x, y) && SOLID_TILES.has(pass.tile(x + 1, y))) return { x, y };
      throw new Error('no wall found');
    })();
    assert.ok(!pass.glass(wall.x + 1, wall.y));
    assert.ok(!rebound(pass, shot(px(wall.x + 1), px(wall.y), 100, 0, 3, 0), px(wall.x), px(wall.y)), 'rock is not glass');
    p = shot(px(wall.x + 1), px(wall.y), 100, 0, 0, 1);
    assert.ok(rebound(pass, p, px(wall.x), px(wall.y)) && p.skips === 0 && p.vx === -100, 'the Skipping Stone sends a shot back off any wall, once');
  }

  // sunbeams: straight from the lens, a quarter turn at each mirror, ended by anything solid, and resting on a seal
  {
    const cell = (grid: string[]) => (x: number, y: number) => ({ '.': 'open', '#': 'stop', L: 'stop', '/': 'slash', '\\': 'back', Q: 'seal' } as const)[grid[y][x] as '.'];
    const grid = ['#######', '#L../.#', '#...\\Q#', '#######'];
    let b = traceBeam(7, 4, 1, 1, 3, cell(grid));
    assert.equal(b.seal, -1, 'a forward slash sends a beam running east up into the wall');
    assert.deepEqual(b.tiles, [1 * 7 + 2, 1 * 7 + 3]);
    grid[1] = '#L..\\.#';
    b = traceBeam(7, 4, 1, 1, 3, cell(grid));
    assert.equal(b.seal, 2 * 7 + 5, 'a backslash turns it down onto the second mirror, which turns it east onto the seal');
    assert.deepEqual(b.tiles, [1 * 7 + 2, 1 * 7 + 3], 'only open floor is in the light: not the mirrors, and not the seal');
    assert.ok(traceBeam(4, 4, 0, 1, 3, cell(['....', '....', '....', '....'])).tiles.length === 3, 'a beam ends at the edge of the map');
    assert.ok(traceBeam(4, 4, 1, 0, 0, cell(['....', '.\\\\.', '.\\\\.', '....'])).segs.length < 200, 'and a ring of mirrors cannot hold one for ever');
    assert.deepEqual([mirrored('x', 3, 2), mirrored('y', 3, 2), mirrored('both', 3, 2), mirrored(undefined, 3, 2)], [[-3, 2], [3, -2], [-3, -2], [-3, 2]], 'a reflection steps the mirror image of its hero');

    for (const m of maps) {
      const r = createRun(s, [0], 'map5', m.tier);
      const w = new World(m, r, s);
      const seals = w.objs.filter((o) => o.def.type === 'seal');
      const mirrors = w.objs.filter((o) => o.def.type === 'mirror');
      assert.ok(w.objs.filter((o) => o.def.type === 'lens').length >= 7 && mirrors.length >= 8, 'the court, the chapel, the long room and the well all have their light');
      assert.ok(seals.every((o) => !o.lit) && w.beams.length > 0, 'no seal is lit as the map starts, and the beams are already running');
      for (const o of [...seals, ...mirrors]) assert.ok(w.solid(o.x, o.y), 'a mirror and a seal stand in the way like any other object');
      // the sun court: one turn of its mirror, and the gate is open for good
      const court = mirrors.find((o) => o.def.section === 1)!;
      const dawn = seals.find((o) => o.def.puzzle === 'dawn')!;
      assert.ok(w.mirrorBack(court) && !w.gateOpen('dawn'));
      assert.ok(!w.beamTiles.has(w.idx(court.x, court.y - 1)), 'as it stands, the beam goes into the wall');
      court.on = true;
      let out = w.updateBeams();
      assert.deepEqual([out.changed, out.solved], [[dawn], ['dawn']], 'turned, its beam rests on the seal');
      assert.ok(dawn.lit && w.beamTiles.has(w.idx(court.x, court.y - 1)) && !w.beamTiles.has(w.idx(dawn.x, dawn.y)), 'and lies along the floor between them, where it burns');
      w.solve('dawn');
      assert.ok(w.gateOpen('dawn'));
      // a turn ends: the mirror swings back, and the seal keeps its light and the gate stays open
      w.resetPuzzlePieces();
      assert.ok(!court.on && w.mirrorBack(court));
      out = w.updateBeams();
      assert.ok(dawn.lit && out.solved.length === 0 && w.gateOpen('dawn'), 'a seal that has held the light once holds it for good');
      // the chapel: its two seals must be lit at one time, and one of its three mirrors already stands right
      const chapel = mirrors.filter((o) => o.def.section === 4);
      const faces = seals.filter((o) => o.def.puzzle === 'faces');
      assert.deepEqual([chapel.length, faces.length], [3, 2]);
      const ways: number[] = [];
      for (let n = 0; n < 8; n++) {
        chapel.forEach((o, i) => (o.on = !!(n & (1 << i))));
        if (w.updateBeams().solved.includes('faces')) ways.push(n);
      }
      assert.equal(ways.length, 1, 'one way of standing the chapel mirrors lights both seals, and only one');
      assert.equal(ways[0].toString(2).replace(/0/g, '').length, 2, 'it is two turns: the third mirror is left alone');
      // the light well: each mirror has its own seal, and a beam off its seal lies across a pier
      const well = mirrors.filter((o) => o.def.section === 6);
      chapel.forEach((o) => (o.on = false));
      assert.equal(well.length, 3);
      w.updateBeams();
      const pierE = [144, 145, 146];
      assert.ok(pierE.some((x) => w.beamTiles.has(w.idx(x, 40))) && pierE.some((x) => w.beamTiles.has(w.idx(x, 44))), 'the east pier is crossed twice by light until the other two mirrors are turned');
      well.forEach((o) => (o.on = true));
      assert.deepEqual(w.updateBeams().solved, ['well']);
      for (let y = 30; y <= 51; y++) for (const x of pierE) assert.ok(!w.beamTiles.has(w.idx(x, y)), 'with all three on their seals, no light lies on the way to his door');
      assert.ok(BEAM.dmg >= 1 && BEAM.tick >= 300);
    }
  }

  // looking-glasses and twin plates
  {
    assert.ok(GLASS.near < GLASS.leash && GLASS.leash < GLASS.far, 'a reflection steps out near its glass, strays a little further, and fades when its hero has gone further still');
    for (const m of maps) {
      const glasses = m.objects.filter((o) => o.type === 'glass');
      assert.ok(glasses.length >= 7, 'the flat, the gallery and the well all have their glasses');
      const both = glasses.filter((o) => o.flip === 'both').length;
      assert.ok(m.tier === 3 ? both >= 3 : both === 0, 'only on Legend does a glass turn a hero right round');
      const twins = m.objects.filter((o) => o.type === 'plate' && o.twin);
      assert.deepEqual(twins.map((o) => o.puzzle), m.tier === 3 ? ['selves', 'gallery', 'inverse'] : ['selves', 'gallery']);
      for (const t of twins) assert.ok(glasses.some((g) => Math.hypot(g.x - t.x, g.y - t.y) * TILE <= GLASS.leash), `${t.puzzle}: a glass stands near enough for its reflection to reach the plate`);
      const w = new World(m, createRun(s, [0], 'map5', m.tier), s);
      const plate = w.objs.find((o) => o.def.puzzle === 'selves' && o.def.type === 'plate')!;
      assert.deepEqual(w.updatePlates([{ x: plate.x, y: plate.y }]), [], "a hero's own weight does not press a twin plate");
      assert.ok(!plate.pressed && w.twinAt(plate.x, plate.y) === plate && !w.gateOpen('selves'));
      // No scene runs here, so no reflection can be walked. What one does on arriving is look the plate up with
      // `twinAt` (above) and have the scene solve its puzzle, as below; that a hero can walk one there on every
      // tier is proved by `twinSteps` in validate-map.ts.
      assert.equal(w.twinAt(plate.x + 1, plate.y), undefined, 'and only on the plate itself');
      w.solve('selves');
      assert.deepEqual(w.updatePlates([]), []);
      assert.ok(plate.pressed && w.twinAt(plate.x, plate.y) === undefined && w.gateOpen('selves'), 'pressed once by a reflection, it stays down for good');
      w.resetPuzzlePieces();
      w.updatePlates([]);
      assert.ok(plate.pressed && w.gateOpen('selves'));
    }
  }

  // "Round the corner" (Veteran): no straight shot from anywhere a hero can stand finds the winch, and a rebound does
  {
    const w = new World(g2, createRun(s, [0], 'map5', 2), s);
    const lever = w.objs.find((o) => o.def.puzzle === 'corner' && o.def.type === 'lever')!;
    const bridge = w.objs.filter((o) => o.def.puzzle === 'corner' && o.def.type === 'bridge');
    assert.ok(bridge.length === 5 && bridge.every((o) => w.pit(o.x, o.y)), 'the way to the ledge is a drop until the winch is turned');
    /** Flies a shot from a point at an angle, and says whether it ends on the winch. */
    const finds = (x: number, y: number, a: number, bounces: number): boolean => {
      const p = { x, y, vx: Math.cos(a) * 2, vy: Math.sin(a) * 2, bounces, skips: 0 };
      for (let n = 0; n < 400; n++) {
        const [ox, oy] = [p.x, p.y];
        p.x += p.vx;
        p.y += p.vy;
        const [cx, cy] = [Math.floor(p.x / TILE), Math.floor(p.y / TILE)];
        if (cx === lever.x && cy === lever.y) return true;
        if (w.solid(cx, cy) && !rebound(w, p, ox, oy)) return false;
      }
      return false;
    };
    let straight = 0;
    let round = 0;
    for (let ty = 86; ty <= 92; ty++)
      for (let tx = 74; tx <= 80; tx++) {
        if (!w.walkable(tx, ty)) continue;
        for (const [ox, oy] of [[3, 3], [8, 8], [13, 3], [3, 13], [13, 13]])
          for (let d = 0; d < 720; d++) {
            const a = (d / 720) * Math.PI * 2;
            if (finds(tx * TILE + ox, ty * TILE + oy, a, 0)) straight++;
            else if (finds(tx * TILE + ox, ty * TILE + oy, a, REBOUNDS.hero)) round++;
          }
      }
    assert.equal(straight, 0, 'the winch is round a corner from everywhere in the room');
    assert.ok(round > 40, `and a shot that rebounds finds it from plenty of places: ${round}`);
  }
}

// the camp's world map: what a save knows of each place, and what is painted for it
{
  assert.ok(PLACES.length - 1 >= 10, 'the sheet has room for at least ten areas besides the camp');
  assert.equal(new Set(PLACES.map((p) => p.id)).size, PLACES.length, 'every place has its own id');
  for (const m of MAPS) assert.ok(placeOf(m.id), `${m.name} has a place on the sheet`);
  for (const p of PLACES) {
    assert.ok(p.x > 30 && p.x < SHEET_W - 30 && p.y > 30 && p.y < SHEET_H - 30, `${p.id} stands inside the border`);
    for (const q of PLACES) assert.ok(p === q || Math.hypot(p.x - q.x, p.y - q.y) > 60, `${p.id} and ${q.id} do not crowd each other`);
  }
  const s = newSave();
  const states = () => Object.fromEntries(PLACES.map((p) => [p.id, placeState(s, p.id)]));
  assert.deepEqual(states(), { camp: 'camp', map1: 'play', map2: 'next', map3: 'hidden', map4: 'hidden', map5: 'hidden', map6: 'hidden', map7: 'hidden', map8: 'hidden', cove: 'hidden', bell: 'hidden', barrow: 'hidden' }, 'a new save knows the first map, and the next as a sketch');
  const fresh = atlasOf(s);

  // clearing a map opens the next one along, and starts a rumour
  s.mapsUnlocked = 2;
  knowledgeOf(s, 'map1').clears = 1;
  knowledgeOf(s, 'map1').tierClears = [1, 0, 0];
  assert.equal(placeState(s, 'map2'), 'play');
  assert.equal(placeState(s, 'map3'), 'next');
  assert.equal(placeState(s, 'cove'), 'rumour', 'the cove is heard of once the Woods are cleared');
  assert.notEqual(atlasOf(s).key, fresh.key, 'and the sheet is painted again');
  // the cove is found with every secret of one tier: not some of them, and not a mix of tiers
  const secrets = [1, 2, 3].map((t) => getMap('map1', t).secrets.map((x) => x.id));
  knowledgeOf(s, 'map1').secrets = secrets[0].slice(1);
  assert.equal(placeState(s, 'cove'), 'rumour');
  knowledgeOf(s, 'map1').secrets = [...secrets[0].slice(1), ...secrets[1].filter((id) => !secrets[0].includes(id)).slice(1)];
  assert.equal(placeState(s, 'cove'), 'rumour');
  const road = (to: string) => atlasOf(s).art.routes.find((r) => PLACES[r.to].id === to);
  assert.equal(road('cove')?.walked, false, 'the road to a rumour is dotted');
  knowledgeOf(s, 'map1').secrets = [...secrets[1]];
  assert.equal(placeState(s, 'cove'), 'found', 'every secret of the Woods on one tier finds the cove');
  assert.equal(road('cove')?.walked, true, 'the road to a found place is inked like any other');
  assert.equal(road('bell'), undefined, 'there is no road to a place nobody has heard of');
  // the bell and the barrow each want a clear on a higher tier
  s.mapsUnlocked = 4;
  for (const id of ['map2', 'map3']) Object.assign(knowledgeOf(s, id), { clears: 1, tierClears: [1, 0, 0] });
  assert.deepEqual([placeState(s, 'bell'), placeState(s, 'barrow')], ['rumour', 'rumour']);
  assert.equal(mapOpen(s, 'bell'), false, 'a place that is only a rumour cannot be set out for');
  knowledgeOf(s, 'map2').tierClears = [1, 1, 0];
  knowledgeOf(s, 'map3').tierClears = [1, 1, 0];
  // the bell has a map: found, it is somewhere to go. The barrow has none yet
  assert.deepEqual([placeState(s, 'bell'), placeState(s, 'barrow')], ['play', 'rumour'], 'Veteran finds the bell, and is not enough for the barrow');
  assert.ok(mapOpen(s, 'bell') && mapOpen(s, 'map2') && mapOpen(s, 'map4') && !mapOpen(s, 'map5') && !mapOpen(s, 'barrow'));
  knowledgeOf(s, 'map3').tierClears = [1, 1, 1];
  assert.equal(placeState(s, 'barrow'), 'found');
  assert.deepEqual([placeState(s, 'map4'), placeState(s, 'map5'), placeState(s, 'map6')], ['play', 'next', 'hidden'], 'the pass is open, and the waste beyond it is next');
  s.mapsUnlocked = 5;
  assert.deepEqual([placeState(s, 'map5'), placeState(s, 'map6'), placeState(s, 'map7')], ['play', 'next', 'hidden'], 'the waste is built: open, it is somewhere to go');
  assert.ok(mapOpen(s, 'map5'));
  s.mapsUnlocked = 6;
  assert.deepEqual([placeState(s, 'map6'), placeState(s, 'map7'), placeState(s, 'map8')], ['unbuilt', 'next', 'hidden'], 'an open map with nothing built is shown, and says so');
  s.mapsUnlocked = 4;

  // the painting: a full sheet, with ink only where the save has been
  const at = (img: { data: Uint8ClampedArray }, id: string) => {
    const p = placeOf(id)!;
    return [...img.data.subarray((p.y * SHEET_W + p.x) * 4, (p.y * SHEET_W + p.x) * 4 + 4)].join();
  };
  const first = paintAtlas(fresh.art);
  const later = paintAtlas(atlasOf(s).art);
  assert.equal(first.data.length, SHEET_W * SHEET_H * 4);
  assert.equal(at(first, 'map1'), at(later, 'map1'), 'a place already known is drawn the same');
  for (const id of ['map3', 'map4', 'cove', 'bell', 'barrow']) assert.notEqual(at(first, id), at(later, id), `${id} is drawn once the save knows it`);
  for (const id of ['map6', 'map7', 'map8']) assert.equal(at(first, id), at(later, id), `${id} is not drawn yet`);
  assert.equal(first.data[3], 0, 'the sheet has a ragged edge: its very corner is not paper');

  // Reuse the browser's frame buffer. Water moves even on a new save, while distant places stay concealed.
  const pixels = new Uint32Array(SHEET_W * SHEET_H);
  const still = new Uint32Array(first.data.buffer);
  first.frame(pixels, 7);
  const changed = (x: number, y: number, w: number, h: number) => {
    for (let row = y; row < y + h; row++) for (let i = row * SHEET_W + x; i < row * SHEET_W + x + w; i++) {
      if (pixels[i] !== still[i]) return true;
    }
    return false;
  };
  assert(changed(206, 310, 7, 16), 'water falls from the ridge above the Woods');
  const next = placeOf('map2')!;
  assert(changed(next.x - 12, next.y - 40, 24, 40), 'there is movement in the mist at the next place');
  for (const id of ['map6', 'map7', 'map8']) {
    const p = placeOf(id)!;
    assert(!changed(p.x - 12, p.y - 12, 24, 24), 'no beacons above hidden places');
  }
  first.frame(pixels, 0);
  assert.deepEqual(pixels, still, 'the resting frame is repeatable without trails from the previous frame');
}

// Include wandering encounters, reinforcements, variants and hatchlings in each map's roster.
{
  const native = new Map<string, string>();
  for (const { id, build } of MAPS) if (build) {
    const visitors = new Set<string>();
    for (let seed = 1; seed <= 64; seed++)
      for (const sp of roadEvents(id, seed).spawns) for (const opt of sp.options) visitors.add(opt);
    for (const tier of TIERS) {
      const map = getMap(id, tier.tier);
      const roster = new Set([map.boss.type, ...visitors, ...map.spawns.flatMap(sp => sp.options), ...tier.bossHelp[map.boss.type].flat()]);
      for (const type of roster) {
        for (const child of [tier.variants[type]?.[0], GENERATOR_SPAWN[type], MONSTERS[type].split]) if (child) roster.add(child);
        assert.equal(native.get(type) ?? id, id, `${type} found in both ${native.get(type)} and ${id}`);
        native.set(type, id);
      }
    }
  }
  const sea = [...native.keys()].filter(id => native.get(id) === 'bell' && id !== 'bell');
  const attacks = new Set(sea.map(id => MONSTERS[id].ai));
  assert.ok(sea.length >= 5 && attacks.size === sea.length);
  for (const [id, map] of native) if (map !== 'bell') assert.ok(!attacks.has(MONSTERS[id].ai), `${id} borrows a harbour attack`);
}

// The Sunken Bell: a hidden place with a map of its own. The sound is rowed, from a jetty and to one; what lives
// in it stays in it; and the bell answers the blows it takes.
{
  const info = MAPS.find((m) => m.id === 'bell')!;
  assert.ok(info.build && info.place === 'bell' && info.number === 0, 'the bell is a hidden place, on no road');
  assert.ok(placeOf('bell')?.hidden, 'and stands where the sheet has always shown it');
  assert.deepEqual(MAPS.filter((m) => !m.place).map((m) => m.number), [1, 2, 3, 4, 5, 6, 7, 8], 'the road is numbered as before');
  const def = getMap('bell', 1);
  assert.equal(def.boss.type, 'bell');
  assert.equal(def.checkpoints.length, def.sectionNames.length);
  assert.deepEqual([1, 2, 3].map((t) => getMap('bell', t).secrets.length), [2, 1, 1]);
  assert.equal(new Set([1, 2, 3].flatMap((t) => getMap('bell', t).secrets.map((x) => x.id))).size, 4, 'each tier has secrets of its own');
  for (const t of [1, 2, 3]) {
    const m = getMap('bell', t);
    assert.deepEqual(m.tiles.length, def.tiles.length);
    assert.equal(m.coast!.pools.length, m.secrets.length);
    assert.ok(!m.objects.some(o => o.puzzle || o.loot?.startsWith('key:') || ['lever', 'gate', 'valve', 'plate', 'door', 'block', 'bridge'].includes(o.type)));
    assert.ok(!m.tiles.includes(T.TempleCracked) && !m.tiles.includes(T.Cracked));
    for (const sp of m.spawns) {
      const sea = sp.options.every((id) => MONSTERS[id].sea);
      assert.equal(m.tiles[sp.y * m.w + sp.x] === T.Sea, sea, `${sp.id} on tier ${t}: what swims the sound is put in it, and nothing else is`);
    }
  }
  // the border of the map is open sea: nothing stands on it, and nothing rows it
  for (let x = 0; x < def.w; x++) for (const y of [0, def.h - 1]) assert.equal(def.tiles[y * def.w + x], T.Swell);
  for (let y = 0; y < def.h; y++) for (const x of [0, def.w - 1]) assert.equal(def.tiles[y * def.w + x], T.Swell);

  const s = newSave();
  s.heroes = [{ name: 'Ash', color: 0, kit: [], renown: 0, upgrades: {} }];
  const w = new World(def, createRun(s, [0], 'bell'), s);
  const mid = (t: number) => t * TILE + TILE / 2;
  // the strand's jetty runs east from the sand at (20,13) to its end at (27,13), with the sound on either side
  assert.ok(w.walkable(20, 13) && w.jetty(24, 13) && w.walkable(24, 13) && w.sea(24, 12) && w.sea(28, 13));
  assert.ok(w.deep(24, 12) && !w.walkable(24, 12), 'to anything on foot the sound is deep water');
  assert.ok(w.deep(2, 2) && !w.sea(2, 2), 'the open sea is deep, and not for rowing');
  const R = HERO_R;
  assert.ok(!w.heroBlocked(mid(24), mid(13), R), 'a hero stands on a jetty');
  assert.ok(!w.heroBlocked(mid(24), 13 * TILE - 1, R), 'steps off its side, half over the water');
  assert.ok(!w.heroBlocked(mid(24), mid(12), R), 'and is afloat');
  assert.ok(!w.heroBlocked(mid(28) + 40, mid(13), R), 'out on the sound');
  // the beach south of the jetty's root: sand at (20,14), the sound at (22,14)
  assert.ok(w.walkable(20, 15) && !w.sea(20, 15));
  const shore = [...Array(def.w * def.h).keys()].find((i) => {
    const x = i % def.w;
    const y = Math.floor(i / def.w);
    return w.sea(x, y) && w.walkable(x - 1, y) && !w.byJetty(x - 1, y) && !w.byJetty(x, y) && !w.bog(x - 1, y);
  })!;
  const sx = shore % def.w;
  const sy = Math.floor(shore / def.w);
  assert.ok(!w.heroBlocked(mid(sx), mid(sy), R) && !w.heroBlocked(mid(sx - 1), mid(sy), R), 'a skiff can lie off a beach, and a hero stand on it');
  assert.ok(w.heroBlocked(sx * TILE, mid(sy), R), 'but sand takes no keel: nobody crosses from one to the other');
  // at a jetty's foot the rule is easy: a hero who has walked the planks along their edge, body half over the water,
  // still steps onto the sand, and one who was knocked off beside the foot can step out there
  assert.ok(w.jetty(22, 13) && w.sea(22, 14) && w.walkable(21, 14) && !w.jetty(21, 14) && w.byJetty(21, 14) && w.byJetty(22, 14) && !w.byJetty(19, 15));
  assert.ok(!w.heroBlocked(22 * TILE - 1, 14 * TILE - 2, R), 'along the planks\' edge, over the corner where sand and water meet');
  assert.ok(!w.heroBlocked(22 * TILE + 2, 14 * TILE + 2, R) && !w.heroBlocked(22 * TILE - 2, 14 * TILE + 2, R), 'and out of the water beside the foot, onto the sand');
  // the open sea turns a skiff back, and so does a reef
  const edge = [...Array(def.w * def.h).keys()].find((i) => w.sea(i % def.w, Math.floor(i / def.w)) && def.tiles[i - def.w] === T.Swell)!;
  assert.ok(w.heroBlocked(mid(edge % def.w), Math.floor(edge / def.w) * TILE + 2, R));
  const rock = def.tiles.indexOf(T.Reef);
  assert.ok(w.solid(rock % def.w, Math.floor(rock / def.w)) && !w.opaque(rock % def.w, Math.floor(rock / def.w)), 'a reef stops a skiff and hides nothing');
  // nothing on foot finds a way over the water: the flow field of a hero afloat reaches only the shore beside them
  w.computeFlow(30, 13);
  assert.equal(w.flow[w.idx(11, 13)], 999, 'a hero out on the roads is out of reach of the strand');
  w.computeFlow(24, 12);
  assert.ok(w.flow[w.idx(24, 13)] === 1 && w.flow[w.idx(11, 13)] < 999, 'one lying alongside the jetty can be come at along it');

  // The tide waits until every footprint is clear, including an incoming dash.
  const { bar, race, steps } = def.coast!;
  const at = (i: number) => ({ x: mid(i % w.w), y: mid(Math.floor(i / w.w)) });
  const foot = at(bar[0]);
  const dash = (x0: number, y0: number, x1: number, y1: number) => ({
    x: foot.x + x0, y: foot.y + y0,
    dash: { x0: foot.x + x0, y0: foot.y + y0, x1: foot.x + x1, y1: foot.y + y1 },
  });
  assert.deepEqual(w.tide(TIDE.low, [{ x: 0, y: 0 }, { ...foot, y: foot.y - TILE / 2 - 3 }]), []);
  assert.deepEqual(w.tide(TIDE.low, [dash(0, -TILE, 0, 0)]), []);
  assert.deepEqual(w.tide(TIDE.low, [dash(0, -TILE, 0, TILE)]), [], 'both ends clear but the dash crosses the bar');
  const corner = 2 * (TILE / 2 + HERO_R);
  assert.deepEqual(w.tide(TIDE.low, [dash(-corner, 0, 0, -corner)]), [], 'a dash grazes the corner');
  assert.equal(w.tide(TIDE.low, [dash(-corner, -1, -1, -corner)]).length, bar.length, 'a diagonal misses by a pixel');
  assert.ok(bar.every(i => w.tiles[i] === T.Swell && def.tiles[i] === T.Shoal));
  assert.deepEqual(w.tide(TIDE.low + 1, []), []);
  w.bossLocked = true;
  w.tide(TIDE.period, []);
  assert.ok(bar.every(i => w.tiles[i] === T.Shoal) && steps.every(i => w.tiles[i] === T.Swell));
  w.bossLocked = false;
  w.tide(TIDE.period + 1, []);
  assert.ok(steps.every(i => w.tiles[i] === def.tiles[i]));
  for (let i = 0; i < race.ys.length - 1; i++) {
    const x = mid(race.x + i), y = mid(race.ys[i]);
    assert.ok(!w.heroBlocked(x, y, R) && current(race, x, y)!.vx > 0);
    for (const side of [-1, 1]) {
      assert.ok(current(race, x, y + side * TILE * 2)!.vx < -BASE_SPEED);
      const edge = y + side * (race.halfWidth + 0.5) * TILE;
      assert.ok(current(race, x, edge - side)!.vx < 0);
      assert.equal(current(race, x, edge + side), undefined);
    }
  }
  assert.equal(current(race, mid(35), mid(12)), undefined);
  // Fish Street shares the harbour's columns. A skiff must be able to row east to the chapel.
  for (let x = 68; x <= 70; x++) {
    assert.ok(w.sea(x, 38));
    assert.equal(current(race, mid(x), mid(38)), undefined);
  }
  assert.ok(w.jetty(71, 38));

  // Adjacent tiles differ, while panning a camera across the same water keeps the same pixels.
  const field = new OceanField(w.tiles, w.w);
  const sea = (x: number, frame: number) => {
    const out = new Uint32Array(2 * TILE * TILE);
    field.paint(out, 2 * TILE, x, 13, frame);
    return out;
  };
  const a = sea(34, 0), b = sea(35, 0);
  for (let y = 0; y < TILE; y++) {
    const off = y * 2 * TILE;
    assert.deepEqual(a.slice(off + TILE, off + 2 * TILE), b.slice(off, off + TILE));
  }
  assert.notDeepEqual(a, b);
  assert.notDeepEqual(a, sea(34, 23));
  assert.deepEqual(a, sea(34, 0));

  // Retiling a live bar gives exactly the same coast as loading a new screen at that tide.
  const crossing = (f: OceanField) => {
    const pixels = new Uint32Array(10 * TILE * 10 * TILE);
    f.paint(pixels, 10 * TILE, 57, 59, 5);
    return pixels;
  };
  const ebb = crossing(field);
  for (const time of [TIDE.low, TIDE.period]) {
    for (const { i } of w.tide(time, [])) field.dirty(i % w.w, Math.floor(i / w.w));
    const pixels = crossing(field);
    assert.deepEqual(pixels, crossing(new OceanField(w.tiles, w.w)));
    if (time === TIDE.low) assert.notDeepEqual(pixels, ebb);
    else assert.deepEqual(pixels, ebb);
  }

  // the monsters of the sound, and the skiff
  assert.ok(MONSTERS.eel.sea && MONSTERS.eel.swims && !MONSTERS.crab.sea && flies(MONSTERS.gull) && flies(MONSTERS.jelly));
  for (const [id, frames] of Object.entries(buildSeaMonsters())) assert.equal(frames.length, SHEETS[id as 'gull'].frames);
  const skiff = buildSkiff();
  assert.equal(skiff.length, SHEETS.skiff.frames);
  assert.ok(skiff.every((f) => f.w === SHEETS.skiff.w && f.h === SHEETS.skiff.h));
  assert.equal(get(skiff[1], 11, 13), 'D', 'the wake stays behind the pulled-back oar');

  for (const water of [T.Sea, T.Swell, T.Shoal]) {
    const tile = (_x: number, y: number) => y === 0 ? water : T.TempleWall;
    const coast = dressTile(tile, 0, 0, true);
    assert.equal(coast.under, -1);
    assert.equal(coast.over, -1);
    assert.ok(coast.shade >= 0 && coast.canopy >= 0, 'coastal water keeps wall shadows and lips');
  }

  // the bell: it goes nowhere, answers every fourth blow (every third in its last phase), and each tier adds to it
  assert.ok(MONSTERS.bell.rooted && MONSTERS.bell.speed === 0);
  assert.deepEqual(TIERS.map((t) => t.bossMoves.bell), [[], ['echo'], ['echo', 'peal']]);
  assert.deepEqual([0, 1, 2].map(strokesNeeded), [STROKES.need, STROKES.need, STROKES.enraged]);
  const ar = def.boss.arena;
  const bell = { x: mid(def.boss.x), y: mid(def.boss.y) };
  for (const mode of ['tollWind', 'undertone', 'pealWind', 'echoWind']) assert.ok(ringing(mode));
  for (const mode of ['walk', 'stun', 'break']) assert.ok(!ringing(mode));
  const band = quietBand(false), back = quietBand(true);
  const hall = hallOf(ar);
  const knockAt = (x: number) => undertoneKnock(hall, bell, { x, y: bell.y }, band);
  assert.equal(knockAt(bell.x + band.inner - 1), UNDERTONE.knock);
  assert.equal(knockAt(bell.x + band.outer + 1), -UNDERTONE.knock);
  assert.equal(knockAt(bell.x + band.inner), 0);
  assert.equal(knockAt(bell.x + band.outer), 0);
  assert.ok(knockAt(hall.x1 - 1) < 0);
  assert.equal(knockAt(hall.x1), 0, 'the undertone spares a partner outside the belfry');
  assert.equal(undertoneKnock(hall, bell, { x: bell.x, y: hall.y0 - 1 }, back), 0);
  assert.ok(back.outer < band.inner && band.inner < band.outer && back.outer > MONSTERS.bell.radius);
  assert.ok((band.outer - back.outer) / BASE_SPEED < UNDERTONE.second * 0.82 / 1000, 'even the far edge can reach the return note');
  assert.ok(!within(tollHalf(ar, bell, 2), bell.x, bell.y + 40) && !within(tollHalf(ar, bell, 3), bell.x, bell.y - 40));
  const west = tollHalf(ar, bell, 0);
  const east = tollHalf(ar, bell, 1);
  assert.ok(within(west, bell.x - 40, bell.y) && !within(east, bell.x - 40, bell.y), 'a toll fills one half of the belfry and spares the other');
  assert.ok(within(west, bell.x + TOLL.band - 1, bell.y + 20) && within(east, bell.x - TOLL.band, bell.y + 20), 'and reaches past the bell: beside it is not behind it');
  assert.ok(!within(west, bell.x + TOLL.band, bell.y) && !within(west, bell.x, ar.y0 * TILE - 1), 'it stops at its line, and at the walls');
  for (let q = 0; q < 4; q++) {
    const box = pealQuarter(ar, bell, q);
    const at = { x: (box.x0 + box.x1) / 2, y: (box.y0 + box.y1) / 2 };
    assert.equal(quarterOf(bell, at), q);
    assert.equal([0, 1, 2, 3].filter((k) => within(pealQuarter(ar, bell, k), at.x, at.y)).length, 1, 'the quarters of a peal share nothing');
  }
  // far enough to walk: from beside the bell on the wrong side to behind it, inside the warning
  assert.ok((2 * TOLL.band + 2 * MONSTERS.bell.radius) / BASE_SPEED < TOLL.wind / 1000);
  assert.ok((2 * TOLL.band) / BASE_SPEED < (TOLL.second * 0.82) / 1000, 'and back across between the two tolls of a cracked bell, at its fastest');
}

// story pieces (design document, section 13): the music box gives the next unheard piece at a campfire, once a run,
// and one that is not heard out is still waiting
{
  const s = newSave();
  s.heroes.push({ name: 'Ada', color: 0, renown: 0, upgrades: {}, kit: [null, null, null, null] });
  assert.deepEqual(s.story, { heard: [] }, 'a new save has heard nothing');
  const first = PIECES.find((p) => p.map === 'map1')!;
  assert.ok(first && first.layer === 1, 'map 1 has a piece on its first layer');
  assert.equal(new Set(PIECES.map((p) => p.id)).size, PIECES.length, 'every piece has its own id');
  for (const p of PIECES) {
    assert.ok(p.lines.length >= 1 && p.lines.length <= 4 && p.lines.every((l) => l.length <= 70), `${p.id} is short enough to read aloud`);
    assert.ok(!/trauma|psyche|subconscious|childhood|memory|mind|soul/i.test(p.lines.join(' ')), `${p.id} does not say what anything means`);
    const t = audio.vision(p.phrase);
    assert.ok(t.notes.length >= p.lines.length && t.notes.every((at, i) => at > 0 && at < t.end && (i === 0 || at > t.notes[i - 1])), `${p.id} has a phrase with a note for each line`);
    assert.ok(t.end - t.notes[t.notes.length - 1] > 3, `${p.id}: the last note is left to ring out before anything can be pressed`);
    const began = t.now();
    assert.ok(began >= 0 && began < 0.25 && t.now() >= began && t.now() < t.end, `${p.id}: the phrase has a clock of its own, which starts with it`);
  }
  const r = createRun(s, [0], 'map1', 1);
  assert.equal(STORY_FROM, 2);
  assert.equal(duePiece(s, r, 1), null, 'the first campfire of a run is left as it was');
  assert.equal(duePiece(s, r, 2), first, 'the second brings the first piece');
  assert.equal(duePiece(s, r, 3), first, 'a piece not heard out is still waiting at the next campfire');
  assert.equal(duePiece(s, createRun(s, [0], 'map2', 1), 2), null, 'a map has only its own pieces');
  hearPiece(s, r, first);
  hearPiece(s, r, first);
  assert.deepEqual(s.story!.heard, [first.id], 'the save keeps a piece once');
  assert.equal(duePiece(s, r, 3), null, 'a piece is never given twice');
  // a second piece, were there one, would wait for the next run
  PIECES.push({ id: 'test:next', map: 'map1', layer: 1, phrase: 0, lines: ['x'] }, { id: 'test:deep', map: 'map1', layer: 2, phrase: 0, lines: ['x'] });
  assert.equal(duePiece(s, r, 4), null, 'one piece to a run');
  const again = createRun(s, [0], 'map1', 1);
  assert.equal(duePiece(s, again, 2)!.id, 'test:next', 'the next run brings the next piece');
  hearPiece(s, again, PIECES.find((p) => p.id === 'test:next')!);
  assert.equal(duePiece(s, createRun(s, [0], 'map1', 1), 2), null, 'a deeper layer is not told on a shallower tier');
  assert.equal(duePiece(s, { ...createRun(s, [0], 'map1', 1), tier: 2 }, 2)!.id, 'test:deep', 'and is on its own');
  PIECES.length -= 2;
  // a save from before the story has heard nothing, and the first piece is waiting for it
  const old = JSON.parse(JSON.stringify(newSave()));
  delete old.story;
  const loaded = parseSave(JSON.stringify(old));
  loaded.heroes.push({ name: 'Bo', color: 1, renown: 0, upgrades: {}, kit: [null, null, null, null] });
  assert.equal(duePiece(loaded, createRun(loaded, [0], 'map1', 1), 2), first, 'an older save hears the story from its start');
}

// what monsters say to each other: every conversation can be held, and fits its bubble
{
  const conversations = [...CHATS, ...Object.values(QUARRELS)];
  assert.equal(new Set(conversations.map(c => c.id)).size, conversations.length, 'every conversation has its own id');
  for (const id of CHAT_MAPS) assert.equal(castOf(QUARRELS[id]), 2, id + ': two guards argue over the chest');
  const voices = new Set(Object.values(VOICE_OF).map((v) => v.voice));
  for (const id of Object.keys(VOICE_OF)) assert.ok(MONSTERS[id] && !['boss', 'generator'].includes(MONSTERS[id].ai) && !MONSTERS[id].lurks, `${id} can stand and talk`);
  for (const c of conversations) {
    const cast = castOf(c);
    assert.ok(voices.has(c.voice), `${c.id}: somebody has its voice`);
    assert.ok(cast >= 2 && cast <= 3, `${c.id}: two or three speak`);
    assert.ok(c.lines.length >= 2 && c.lines.length <= 4, `${c.id}: two to four lines`);
    assert.ok(c.lines.every(([w]) => Number.isInteger(w) && w >= 0 && w < cast), `${c.id}: every speaker is in the cast`);
    for (let who = 0; who < cast; who++) assert.ok(c.lines.some(([w]) => w === who), `${c.id}: speaker ${who} has a line`);
    assert.ok(c.back === undefined || (Number.isInteger(c.back) && c.back >= 0 && c.back < cast), `${c.id}: the one who came back is one of the speakers`);
    assert.ok((c.layer ?? 1) >= 1 && (c.layer ?? 1) <= TIERS.length, `${c.id}: its layer is a tier`);
    c.lines.forEach(([, said], i) => {
      const raw = typeof said === 'string' ? said : (said.text ?? '');
      assert.ok([...raw.matchAll(/\{(\d+)\}/g)].every(([, n]) => Number(n) < cast), `${c.id} line ${i}: every name belongs to a speaker`);
      const w = wordsOf(said, NAMES.slice().sort((x, y) => y.length - x.length)); // with the longest names there are
      assert.ok(w.text || w.pic !== undefined, `${c.id} line ${i}: something is said`);
      assert.ok((w.text ?? '').length <= LINE_MAX, `${c.id} line ${i}: fits a bubble`);
      assert.ok(!/\{\d\}/.test(w.text ?? ''), `${c.id} line ${i}: every name is filled in`);
      assert.ok(w.pic === undefined || (w.pic >= 0 && w.pic < IC.COUNT), `${c.id} line ${i}: its picture is on the icon sheet`);
      assert.ok(c.voice !== 'slime' || !/[a-z]/i.test(w.text ?? ''), `${c.id} line ${i}: slimes have no words`);
    });
  }
  // any two of a voice have something to say on every tier, and going through it all never repeats until it has to
  for (const voice of voices) {
    for (const t of TIERS) assert.ok(chatsFor(voice, 2, t.tier, false).length >= 3, `two ${voice}s have things to say on tier ${t.tier}`);
    assert.ok(chatsFor(voice, 2, 1, false).every((c) => (c.layer ?? 1) === 1 && c.back === undefined && castOf(c) === 2), 'the first tier hears only the first layer');
    assert.ok(chatsFor(voice, 3, TIERS.length, true).length >= chatsFor(voice, 2, 1, false).length, 'more is said with three, deeper, and once somebody has come back');
  }
  assert.ok(chatsFor('outlaw', 3, 1, true).some((c) => c.back !== undefined) && !chatsFor('outlaw', 3, 3, false).some((c) => c.back !== undefined), 'coming back is talked about only once somebody has');
  assert.ok(new Set(NAMES).size === NAMES.length && NAMES.length >= 3, 'three in a huddle can each have a name');
  assert.ok(Object.keys(LOSS).length === voices.size, 'every voice has something to say over one who falls');
  // a huddle is seen before it hears: indoors a hero sees BASE_LIGHT tiles with nothing in their hands
  assert.equal(CHAT_HEARING, 3.5);
  assert.ok(CHAT_HEARING < BASE_LIGHT - 1, 'a huddle is in sight, and overheard, before it notices anyone');
  assert.equal(CHAT_SHARE, 0.8);
  assert.equal(CHAT_REACH, 5);
  assert.deepEqual(CHAT_MAPS, ['map1', 'map2', 'map3', 'map4', 'map5']);
  for (const voice of voices) {
    assert.ok(CHEST[voice].text && CHEST[voice].text!.length <= LINE_MAX);
    assert.ok(LOSS[voice].text && LOSS[voice].text!.length <= LINE_MAX);
  }
}

// Each dye should still read in the field and at camp, including when a beard overlaps the scarf.
for (const style of [0, 1]) {
  const base = buildHero(style ? 4 : 0);
  for (const hair of HAIR.keys()) {
    const color = hair % CLOTH.length, skin = hair % SKIN.length, scarf = hair % SCARVES.length;
    const look = { style, color, hair, skin, beard: hair % 2, scarf };
    const frames = dressedHero(look);
    for (const img of [frames[HERO.DOWN], campPortrait(look), campHero(look, 'front'), campHero(look, 'quarter')]) {
      for (const key of HAIR[hair] + SKIN[skin] + CLOTH[color] + SCARVES[scarf]) {
        assert.ok(img.px.includes(key), `missing dye ${key} for ${JSON.stringify(look)}`);
      }
    }
    frames.forEach((img, i) => {
      assert.ok(img.px.every(c => PALETTE[c]));
      const ink = (c: string) => c === '.' || c === '0' ? c : '+';
      assert.deepEqual(img.px.map(ink), base[i].px.map(ink), 'customization preserves eyes and outlines in every pose');
    });
  }
}

// A new look belongs to its profile, including after a reload.
{
  for (let color = 0; color < 5; color++) {
    assert.deepEqual(dressedHero(preset(color)), buildHero(color));
    assert.deepEqual(campPortrait(preset(color)), campPortrait(color));
  }
  const file = newSave();
  file.heroes = ['Ada', 'Bo'].map(name => ({ name, color: 2, renown: 7, upgrades: {}, kit: [null, null, null, null] }));
  const [ada, bo] = file.heroes;
  for (const [color, expected] of [['4', 4], [2.5, 0], ['length', 0], [5, 0]] as const) {
    const imported = parseSave(JSON.stringify({ ...file, heroes: [{ ...ada, color }] }));
    assert.deepEqual(heroLook(imported.heroes[0]), preset(expected));
  }
  const custom = { ...preset(4), hair: 1, scarf: 2 };
  const gold = { ...custom, scarf: GOLD };
  assert.deepEqual(campPortrait(custom, 'neutral', true), campPortrait(gold));
  assert.deepEqual(campHero(custom, 'quarter', 'neutral', false, true), campHero(gold, 'quarter'));
  assert.equal(custom.scarf, 2);
  const original = buildHero(4);
  dressedHero(custom).forEach((img, i) => {
    const base = original[i];
    const buckle = base.px.indexOf('O');
    if (buckle < 0) return;
    const row = Math.floor(buckle / base.w) * base.w;
    assert.deepEqual(img.px.slice(row, row + img.w), base.px.slice(row, row + base.w), 'the sash keeps its colour');
  });
  for (const [feats, scarf] of [[42, 0], [[null, 7], 0], [[false, 'deathless:map1'], GOLD]] as const) {
    const imported = parseSave(JSON.stringify({ ...file, heroes: [{ ...ada, feats }] }));
    assert.equal(heroLook(imported.heroes[0]).scarf, scarf);
  }
  const before = heroLook(ada);
  assert.deepEqual(before, heroLook(bo));
  for (const bad of [{ skin: -1 }, { style: 2 }, { beard: 0.1 }, { color: 5 }, { hair: 99 }, { scarf: GOLD }]) {
    assert.equal(setLook(ada, { ...before, ...bad }), false);
    assert.deepEqual(ada, { ...bo, name: 'Ada' });
  }
  const next = { ...before, style: 1, hair: 5, beard: 1, skin: 4, scarf: 2 };
  assert(setLook(ada, next));
  const [after, other] = parseSave(JSON.stringify(file)).heroes;
  assert.deepEqual(heroLook(after), next);
  assert.deepEqual(heroLook(other), before);
  for (const change of [{ style: 1 }, { hair: 5 }, { beard: 1 }, { skin: 4 }, { scarf: 2 }, { color: 1 }]) {
    const look = { ...before, ...change };
    assert.notDeepEqual(campPortrait(look).px, campPortrait(before).px);
    for (const view of ['front', 'quarter'] as const) assert.notDeepEqual(campHero(look, view).px, campHero(before, view).px);
    assert.notDeepEqual(dressedHero(look)[0].px, dressedHero(before)[0].px);
  }
  assert(setLook(bo, before));
  bo.feats = ['deathless:map1'];
  assert.equal(heroLook(bo).scarf, GOLD);
  assert(setLook(bo, before));
  assert.equal(heroLook(bo).scarf, 0);
  assert(setLook(bo, { ...before, scarf: GOLD }));
  const prizes = { ...before, style: 2, head: 1, pin: 2, pose: 1, cape: 2 };
  assert(!setLook(bo, prizes));
  Object.assign(bo, { honours: { halfway: ['half:map1'] } });
  assert(setLook(bo, { ...before, style: 2 }));
  assert(!setLook(bo, { ...before, style: 3 }));
  bo.feats.push('half:map1', 'half:map2', 'clear:map3:3');
  Object.assign(bo, { honours: { flawless: true, rescues: 10 } });
  assert(setLook(bo, prizes));
  assert.deepEqual(heroLook(bo), prizes);
  assert(!setLook(bo, { ...prizes, head: 2 }));
  for (const img of [...dressedHero(prizes), campHero(prizes, 'front')]) assert(img.px.every(c => PALETTE[c]));
}

// Camp rewards keep the same seat sizes and can distinguish two heroes with the same look.
{
  const trophies = (['helm', 'bell', 'lamp', 'shield'] as const).map(trophyArt);
  assert.equal(new Set(trophies.map(t => t.px.join(''))).size, 4);
  for (const t of trophies) assert.deepEqual([t.w, t.h], [16, 16]);
  for (let i = 0; i < 5; i++) {
    for (const view of ['front', 'quarter'] as const) {
      const plain = campHero(i, view);
      const scarf = campHero(i, view, 'neutral', false, true);
      assert.deepEqual([scarf.w, scarf.h], [plain.w, plain.h]);
      assert.notDeepEqual(plain.px, scarf.px);
    }
    assert.notDeepEqual(campPortrait(i).px, campPortrait(i, 'neutral', true).px);
  }
}

// the camp's remark: there is always one to make, it fits its line, and it is about what happened since the last fire
{
  assert.equal(new Set(REMARKS.map((r) => r.id)).size, REMARKS.length, 'every remark has its own id');
  const facts = (over: Partial<CampFacts> = {}): CampFacts => ({ names: ['Wilhelmina', 'Bartholome'], falls: [0, 0], hp: [0.6, 0.6], gold: [0, 0], kills: 5, secrets: 0, lives: 3, index: 2, fires: 5, wet: false, heard: 0, cat: 0, ...over });
  const cases: CampFacts[] = [
    facts(), facts({ names: ['Wilhelmina'], falls: [0], hp: [1], gold: [0] }), facts({ falls: [2, 1] }), facts({ falls: [4, 1] }), facts({ falls: [1, 0] }), facts({ hp: [0.1, 1] }), facts({ kills: 0 }), facts({ kills: 123 }),
    facts({ gold: [40, 0] }), facts({ secrets: 1 }), facts({ heard: 2 }), facts({ wet: true }), facts({ lives: 1 }), facts({ lives: 0 }), facts({ index: 5 }),
    ...[1, 2, 3, 4].map((cat) => facts({ cat })),
  ];
  const fitting = new Set<string>();
  for (const f of cases) {
    for (const r of REMARKS) {
      const who = r.who(f);
      if (who === null || who === false) continue;
      fitting.add(r.id);
      assert.ok(who === true || (Number.isInteger(who) && who >= 0 && who < f.names.length), `${r.id}: it is about one of the party`);
      const text = sayRemark(r, f, who);
      assert.ok(text.length <= REMARK_MAX, `${r.id}: fits the camp's bar with the longest names there are (${text.length})`);
      assert.ok(!/[{}]/.test(text) && !/undefined|NaN/.test(text), `${r.id}: every name and number is filled in`);
      assert.ok(!r.text.includes('{B}') || f.names.length > 1, `${r.id}: somebody else is named only when there is somebody else`);
      assert.ok(!/\b(he|she|his|her|him)\b/i.test(r.text), `${r.id}: a hero is their name, never he or she`);
    }
    // however many of them have been said already, the camp is never lost for words
    assert.ok(pickRemark(f).text && pickRemark(f, REMARKS.map((r) => r.id)).text);
  }
  assert.deepEqual([...fitting].sort(), REMARKS.map((r) => r.id).sort(), 'every remark has a camp it fits');
  // nothing is said twice in a run while something else fits
  const said: string[] = [];
  for (let n = 0; n < 6; n++) said.push(pickRemark(facts({ falls: [2, 1], wet: true, secrets: 1, heard: 1 }), said).id);
  assert.equal(new Set(said).size, said.length);
  // a hero who fell twice since the last fire is the one it may be about, and a fall before that fire is forgotten
  const s = newSave();
  s.heroes.push({ name: 'Ada', color: 0, renown: 0, upgrades: {}, kit: [null, null, null, null] }, { name: 'Bo', color: 1, renown: 0, upgrades: {}, kit: [null, null, null, null] });
  const r = createRun(s, [0, 1], 'map1');
  r.heroes[1].deaths = 2;
  const texts = new Set<string>();
  for (let n = 0; n < 300; n++) {
    r.said = [];
    makeRemark(s, r, 1, 5, { wet: false, heard: 0 });
    assert.equal(r.remark!.index, 1);
    texts.add(r.remark!.text);
  }
  assert.ok(texts.has('Bo fell twice. Bo is not talking about it.'));
  assert.ok(![...texts].some((t) => t.startsWith('Ada fell') || t.startsWith('Ada went down')));
  markCamp(r);
  assert.deepEqual(r.mark, { deaths: [0, 2], kills: 0, secrets: 0, gold: r.heroes.map((rh) => rh.gold) });
  for (let n = 0; n < 300; n++) {
    r.said = [];
    makeRemark(s, r, 2, 5, { wet: false, heard: 0 });
    assert.ok(!/fell|went down/.test(r.remark!.text), 'a fall before the last fire is not brought up again');
  }
  assert.equal(parseSave(JSON.stringify({ ...s, run: r }))?.run?.remark?.index, 2, 'the remark is kept with the run');
  // twice is said of two falls and no more: of more, the number is
  r.heroes[0].deaths = 3;
  texts.clear();
  for (let n = 0; n < 300; n++) {
    r.said = [];
    makeRemark(s, r, 3, 5, { wet: false, heard: 0 });
    texts.add(r.remark!.text);
  }
  assert.ok(texts.has('Ada fell 3 times. Nobody is counting. Ada is.') && ![...texts].some((t) => t.includes('twice')));

  // the cat: its eyes at the first fire, never further off at a later one, and asleep by the last
  for (const def of Object.values(MAPS).filter((m) => m.build).map((m) => getMap(m.id, 1))) {
    const fires = def.checkpoints.length - 1;
    const stages = Array.from({ length: fires }, (_, i) => catAt(i + 1, fires));
    assert.equal(stages[0], CAT.eyes, `${def.id}: the cat is only eyes at the first fire`);
    assert.equal(stages[fires - 1], CAT.home, `${def.id}: the cat is asleep by the last fire`);
    assert.ok(stages.every((v, i) => i === 0 || v >= stages[i - 1]), `${def.id}: the cat never goes further off`);
    assert.ok(stages.some((v) => v >= CAT.reach), `${def.id}: the cat can be stroked before the run is over`);
  }
  assert.equal(catAt(0, 5), 0);
}

// Attacks advance on release. Looking up reach for aim assist cannot spend a beat.
{
  for (const id of ['fists', 'sword', 'longsword', 'spear', 'club']) {
    const first = afterStrike(id, 0, nextBeat(undefined, id, 0));
    assert(first);
    assert.equal(first.left, COMBO_MS);
    assert.equal(nextBeat({ ...first, left: first.left - 899 }, id, 0), 2);
    assert.equal(nextBeat({ ...first, left: first.left - 900 }, id, 0), 1);
    assert.equal(nextBeat(first, id, 0), 2);
    assert.equal(nextBeat(first, id, 1), 1);
    const second = afterStrike(id, 0, nextBeat(first, id, 0));
    assert.equal(nextBeat(second, id, 0), 3);
    const base = Object.freeze({ range: 36, half: 1.3, knock: 100, dmg: 4, heft: 0.5 });
    const final = sequenceSwing(base, id, nextBeat(second, id, 0));
    assert.equal(final.dmg, 4.4);
    assert.ok(final.knock > base.knock);
    if (id === 'longsword') assert.ok(final.half > Math.PI / 2);
    if (id === 'sword') assert.equal(final.knock, 170);
    if (id === 'spear') {
      assert.equal(final.range, 49);
      assert.equal(nextBeat(second, id, 0, 0.1), 3);
      assert.equal(nextBeat(second, id, 0, 1), 0);
      const jab = attackCooldown(ITEMS.spear.cooldown, id, 1);
      assert.ok(90 + jab * 0.82 > 400, 'a fully upgraded jab leaves time to act');
      assert.ok(jab < attackCooldown(ITEMS.spear.cooldown, id, 3));
    }
    assert.equal(nextBeat(afterStrike(id, 0, 3), id, 0), 1);
  }
  const sword = afterStrike('sword', 0, 1);
  assert.equal(nextBeat(sword, 'club', 0), 1);
  assert.equal(nextBeat(sword, 'cleaver', 0), 0);
  const ready = afterStrike('sword', 1, 2);
  const bomb = afterStrike('bombs', 0, nextBeat(ready, 'bombs', 0));
  assert.equal(nextBeat(bomb, 'sword', 1), 1, 'a bomb before the sword cancels its pending finisher');
}

// The expiry cues use the same remaining time as the combat rules.
{
  assert.deepEqual([3000, 600, 300, 60, 0].map(flameScale), [1, 1, 0.5, 0.1, 0]);
  const graves = buildGraveMonsters();
  const poses = [1000, 540, 360, 180].map(boneFrame);
  assert.deepEqual(poses, [2, 3, 4, 5]);
  for (const sheet of ['skeleton', 'boneknight'] as const) {
    const frames = graves[sheet];
    assert.equal(frames.length, SHEETS[sheet].frames);
    const height = [...poses, 0].map(i => Math.floor(frames[i].px.findIndex(c => c !== '.') / 16));
    assert.ok(height.slice(1).every((top, i) => top <= height[i]), sheet + ' assembles upwards');
    assert.equal(new Set(frames.map(f => f.px.join(''))).size, frames.length);
  }
  for (const i of [0, 1]) {
    const dark = graves.gloom[i];
    const lit = graves.gloom[i + 2];
    assert.ok(dark.px.includes('p') && !dark.px.includes('c'));
    dark.px.forEach((c, j) => {
      if (c !== '.') assert.equal(lit.px[j], c === 'p' ? 'c' : c, 'the icy rim follows the shade without covering it');
    });
  }
}

// A region's colours must follow every original pose, including blinks and sleep.
{
  const art = buildArtFrames();
  for (const base of Object.keys(WOODS_SHEETS) as SheetKey[]) {
    const woods = WOODS_SHEETS[base]!;
    assert.deepEqual(SHEETS[woods], SHEETS[base]);
    assert.equal(art[woods].length, art[base].length);
    art[woods].forEach((frame, i) => {
      const original = art[base][i].px;
      assert.deepEqual(frame.px.map(c => c !== '.'), original.map(c => c !== '.'), woods + ' silhouette ' + i);
      assert.notDeepEqual(frame.px, original);
    });
  }
  // A broad patch of bright cyan has to survive the squash pose and closed eyes.
  for (const frame of art.woodsSlime) {
    const highlights = frame.px.filter(c => {
      const [r, g, b, a] = PALETTE[c];
      return a && b > 180 && g > 180 && b > r + 60;
    });
    assert.ok(highlights.length >= 24, 'the slime stays distinct from the green grass');
  }
}

// The painted trim must leave the map, portrait and charge meters unobstructed.
{
  const before = artWarnings.length;
  for (const [name, paint] of Object.entries(WOODS_HUD)) {
    const img = paint();
    assert(img.px.every(key => PALETTE[key]), name);
    if (!name.endsWith('-frame')) continue;
    for (let y = 4; y < img.h - 4; y++) for (let x = 4; x < img.w - 4; x++) {
      assert.equal(get(img, x, y), '.', name + ' clear centre');
    }
  }
  for (const [frame, paint] of Object.entries(WOODS_PORTRAITS)) {
    const img = paint!();
    assert.deepEqual([img.w, img.h], [24, 24], 'dialogue portrait ' + frame);
    assert(img.px.every(key => PALETTE[key]), frame);
  }
  assert.deepEqual(artWarnings.slice(before), [], 'HUD icons and speaker portraits fit their pixel grids');
  // Leave neighbouring tile centres visible when landmarks sit side by side.
  for (const [name, img] of Object.entries(WOODS_PINS)) {
    assert(img.px.every(key => PALETTE[key]), name);
    assert.equal(img.w, img.h, name);
    assert(img.w % 2 === 1 && img.w < 2 * WOODS_CHART_SCALE, name);
    assert.notEqual(get(img, img.w >> 1, img.h >> 1), '.', name);
  }
}

// Combat art keeps the anchors, coverage and frame order used by held weapons, loot and co-op.
{
  const art = buildArtFrames();
  for (const [base, woods] of COMBAT_SHEETS) {
    assert.deepEqual(SHEETS[woods], SHEETS[base]);
    assert.equal(art[woods].length, SHEETS[base].frames);
    art[woods].forEach(({ px }, i) => {
      assert.deepEqual(px.map(c => c !== '.'), art[base][i].px.map(c => c !== '.'), woods + ' silhouette ' + i);
    });
  }
  for (const item of ITEM_LIST) {
    assert.notDeepEqual(art.woodsIcons[item.icon].px, art.icons[item.icon].px, item.name);
  }
  for (const id of [F.Heart, F.Coin0, F.Coin1, F.KeyRed, F.KeyBlue, F.ArrowPile, F.Arrow, F.EnemyArrow, F.Knife, F.Axe, F.Web]) {
    const px = art.woodsFx[id].px;
    assert(px.includes('0') && px.includes('w'), F[id] + ' needs both dark ink and a glint');
  }
  // Both arrows have the same outline. Distinguish them along the shaft, even at full speed.
  for (const id of [F.Arrow, F.EnemyArrow]) {
    const shaft = art.woodsFx[id].px.slice(7 * 16 + 2, 7 * 16 + 13);
    assert(shaft.filter(c => {
      const [r, , b] = PALETTE[c];
      return id === F.Arrow ? b > r : r > b;
    }).length >= 8, F[id] + ' shaft colour');
  }
  for (const id of [F.Bird0, F.FrogHop, F.Flutter1, F.Owl1, F.Drop]) {
    assert.deepEqual(art.woodsFx[id], art.fx[id]);
  }
}

// Woods props must fit the original interactions and leave the map's secret cues in place.
{
  const { objects, woodsObjects, tiles } = buildArtFrames();
  assert.deepEqual(SHEETS.woodsObjects, SHEETS.objects);
  assert.equal(woodsObjects.length, O.COUNT);
  assert.deepEqual(woodsObjects[O.TreeMark], objects[O.TreeMark]);
  woodsObjects.forEach(({ px }, frame) => {
    const original = objects[frame].px;
    if (frame === O.Sconce || frame === O.SconceOdd) {
      // Only the backing wall can disappear under a bracket.
      px.forEach((c, i) => {
        if (c === '.') assert.equal(original[i], tiles[T.CaveWallFace].px[i]);
      });
    } else {
      assert.deepEqual(px.map(c => c === '.'), original.map(c => c === '.'), O[frame] + ' silhouette');
    }
  });
  const highlights = (frame: O) => woodsObjects[frame].px.filter(key => {
    const [r, g, b] = PALETTE[key];
    return 0.2126 * r + 0.7152 * g + 0.0722 * b > 182;
  }).length;
  for (const [active, spent] of [[O.ChestClosed, O.ChestOpen], [O.Pot, O.PotBroken], [O.Shrine, O.ShrineUsed],
    [O.Sconce, O.SconceOdd], [O.SpikesUp, O.SpikesDown]]) {
    assert.ok(highlights(active) > highlights(spent), O[active] + ' should catch more light than ' + O[spent]);
  }
}

// Each rim must follow the outside of its pose without painting over the hero or clipping the edges.
{
  const art = buildArtFrames();
  const looks = [art.hero0, art.hero1, art.hero2, art.hero3, art.hero4];
  assert.equal(art.heroRim.length, SHEETS.heroRim.frames);
  // The Waste also outlines the finished outfit, including the cape on the back-facing poses.
  const dressed = dressedHero({ ...preset(0), cape: 1, head: 1 });
  const rims = [...art.heroRim, ...dressed.map(heroRimFrame)];
  [...looks.flat(), ...dressed].forEach((hero, frame) => {
    const rim = rims[frame];
    for (let y = -1; y <= hero.h; y++) for (let x = -1; x <= hero.w; x++) {
      const edge = get(hero, x, y) === '.' && [get(hero, x-1, y), get(hero, x+1, y), get(hero, x, y-1), get(hero, x, y+1)].some(c => c !== '.');
      assert.equal(get(rim, x + 1, y + 1), edge ? 'w' : '.', `hero rim ${frame} at ${x},${y}`);
    }
  });
}

// a hero at rest: the sheet has the frames, and the signs of home are on every tier without renumbering anything
{
  assert.equal(HERO.REST, HERO.SIDE + HERO.WALK + HERO.STEPS, 'the resting frames come after the three ways of walking');
  assert.equal(HERO.FRAMES, HERO.REST + 6);
  for (const k of ['hero0', 'hero1', 'hero2', 'hero3', 'hero4'] as const) assert.equal(SHEETS[k].frames, HERO.FRAMES);
  for (const tier of [1, 2, 3]) {
    const m = getMap('map1', tier);
    const home = m.objects.filter((o) => o.type === 'decor' && [O.Bedroll, O.CookPot, O.Washing].includes(o.frame!));
    assert.ok(home.length >= 8 && home.some((o) => o.frame === O.Washing), `tier ${tier}: somebody lives in the bandits' camps`);
    assert.ok(home.every((o) => (o.frame === O.Bedroll) === !o.solid), 'a bed is walked over, a pot and a washing line are walked round');
    // each is beside somebody: no bed is further than a few tiles from where a bandit stands
    for (const o of home) assert.ok(m.spawns.some((sp) => Math.hypot(sp.x - o.x, sp.y - o.y) <= 6), `tier ${tier}: ${o.id} is near somebody`);
  }
}

console.log('All rule checks passed');
