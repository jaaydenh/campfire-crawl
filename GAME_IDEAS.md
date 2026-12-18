# Campfire Crawl ideas

The fire should feel like coming home. Outside its light, even a familiar path should have something to discover.

This is a backlog of proposals. [Game design](GAME_DESIGN.md) describes the current rules and which systems are built. Some ideas extend existing effects such as reflections, hit-stop, monster chatter and the cat at camp. Numbers here are starting points for playtesting.

## Priority order

Each feature gets its own pull request. The first places to try changes are the opening of Whispering Woods and the Bandit Chief's arena. Check dark scenes, overlapping enemies, co-op, keyboard aim, reduced motion and browser performance as appropriate. Keep the 16×16 artwork sharp. Visual changes should preserve combat timing, collision, visibility rules and saved progress.

| Order | Feature | Visual impact | Play impact | Effort |
| --- | --- | --- | --- | --- |
| 1 | Hero visibility and damage feedback | High | High | Low |
| 2 | Enemy attack warnings | High | Very high | Medium |
| 3 | Dynamic lighting and shadows | Very high | Medium | Medium–high |
| 4 | Terrain variety and landmarks | Very high | Medium | Medium |
| 5 | Weapon-specific effects | Very high | High | Medium |
| 6 | Perfect blocking | Medium | Very high | Medium |
| 7 | Environmental reactions | High | High | Medium |
| 8 | Weapon combinations | High | Very high | Medium–high |
| 9 | Monster activities and reactions | High | High | Medium |
| 10 | Boss transformations and introductions | Very high | High | Medium |
| 11 | Random encounters | Medium | Very high | Medium–high |
| 12 | Evolving camp and cosmetics | High | High | High |

The broader themes are visual polish, combat feel, discovery across runs and the emotional life of the party. The numbered order above sets implementation priority. Further ideas follow the twelve features.

## 1. Hero visibility and damage feedback

During a crowded slime fight, the damage blink can make a hero disappear behind the attackers. Leeches and reflections in the Mire make tracking the hero harder still.

- Give the local hero a subtle one-pixel rim and a small ground mark in their chosen colour. Strengthen the rim when enemies crowd in or the background is very dark.
- Keep the silhouette readable through damage flashes. Make the moment of impact distinct from the rest of the invulnerability period. Preserve poison, slow, stone and rage cues.
- Consider an optional facing indicator and distinctive scarves, capes or headbands readable from all four directions in co-op.

## 2. Enemy attack warnings

Show anticipation, the moment aim locks and the instant of impact. Keep the actual danger area visible throughout. Use shape and motion as well as colour. Only show a locked target once the attack actually stops tracking.

- Wolves dig their claws into the dirt. Archers draw back and their arrowheads glint. A bandit's raised blade catches the light just before it falls.
- The landing circle under a toad fills inward. Increasingly bright parallel lines frame the Chief's charge.
- Geysers begin as bubbles and a swelling patch of water. The Sexton's fingers break through the floor before the hands emerge.
- Test overlapping warnings and attacks interrupted by stun. Ensure a player can learn timing without relying on sound.

## 3. Dynamic lighting and shadows

Use stepped gradients and dithering. A fire should cast amber light on nearby faces, trees and rocks. Let shadows fall away from the source. A hero carries gentle warmth. Fireballs and burning monsters light nearby surfaces as they move. Opening a chest briefly gilds the hero's face. Let light spill through doorways and lightning silhouette distant trees without leaking unexplored terrain or actors.

| Place | Direction |
| --- | --- |
| Whispering Woods | Sunbeams, canopy shadows and pollen suspended in golden light |
| Bandit Cave | Purple shadows, orange torchlight, luminous mushrooms and dust |
| Drowned Mire | Green haze, glowing insects and reflected silhouettes in low fog |
| Sunken Temple | Turquoise reflections and moving patterns of refracted light on submerged stone |
| Hollow Graves | Silver moonlight, deep blue shadows and pale supernatural lights |
| Crypt | Dark recesses broken up by pools of icy light washing over walls |

## 4. Terrain variety and landmarks

Keep the collision grid. Break up repeated tree rows, floor patterns and walls with irregular art.

- Forests could have ancient trees spanning tiles, overlapping asymmetric crowns, roots, mossy stumps, fallen logs and branches, flowers, mushroom clusters and shelf fungi on trunks.
- Add protruding rock, cracks crossing floor tiles, collapsed masonry, chains, hanging roots, cobwebs, banners, murals, reliefs, damp corners and alcoves holding candles, bones or personal belongings.
- Give each route a memorable landmark such as a tiny door in a hollow tree or a half-submerged headless statue. Keep the walkable edges obvious.

## 5. Weapon-specific effects

Make the weapon recognizable in motion. Keep the brightest effects short so enemy warnings stay legible.

| Weapon | Signature |
| --- | --- |
| Short Sword | Tight silver crescent and a glint on the cutting edge |
| Longsword | Longer, broader arc with a bright leading edge |
| Club | Ground dust and a heavy compression of the target |
| Spear | Straight speed lines with a pinpoint flash at full reach |
| War Bow | Vibrating string, air pressure and a piercing trail |
| Gravedigger's Spade | Dirt thrown outward and temporary ground cracks |
| Chief's Cleaver | Thick arc lifting small chunks of ground |
| Emberbrand | Fire trailing into lingering embers |
| Dawnbreaker | A golden wave that lights the floor, occasional motes while equipped |
| Kingsplitter | Spinning orange trail and a burst on the catch |
| Harrow | Spectral afterimages and wisps drawn in from defeated foes |

## 6. Perfect blocking

Keep the ordinary held block. Raising a shield just before contact could produce a gold spark, a metallic ring and a short opening for a counterattack. Try a 150–200 ms window. Test staggering melee attackers and reflecting arrows toward the shooter. Check repeated taps, facing controls and guest latency before balancing around precision.

## 7. Environmental reactions

Grass parts and springs back. Bushes and branches shed leaves when hit. Arrows lodge in wood. Mud holds footprints, and wet boots leave prints that fade after leaving water. Ripples bend reflections. Chains swing when brushed. A heavy slam pushes grass and dust outward. Bombs shake nearby objects and scatter birds and leaves. Fighting near flames disturbs the sparks. Let pottery fragments, arrows, scorch marks and monster remains tell the story of a battle for a while.

## 8. Weapon combinations

Start with three or four readable combinations across the three active slots. Let different heroes supply the two halves in co-op. Some tactics can already emerge from existing abilities.

| Pair | Possible result |
| --- | --- |
| Tidecaller and Frost Nova | Soaked monsters freeze solid |
| Frost and a heavy blow | Shattering ice deals extra damage |
| Poison cloud and Fire Bolt | A local explosion consumes the cloud |
| Burning enemy and water | Steam briefly disorients nearby monsters |
| Drowned Crown and bombs | Pull a group into the blast |
| Deflection and an empowered Emberbrand | Return flaming arrows |
| Mourner's Bell and Gravedigger's Spade | Breaking bones releases soul-light shockwaves |

## 9. Monster activities and reactions

Give monsters routines before they notice heroes. Bandits cook, play dice, sharpen swords, practise archery or leave a shield by a tree and scramble to retrieve it. Wolves drink or sleep in groups. Slimes play with coins. Bats hang from ceilings. Skeletons assemble themselves incorrectly. Lizardfolk fish. A Gravecaller arranges flowers. A ghost walks through the same wall over and over.

Extend conversations beyond the Woods. A bandit hearing a chest open asks “Did you hear that?” One who spots the Chief's Cleaver asks “Where did you get that?” A returning hero gets “Again?” A wounded one gets “You look terrible.” A near miss wakes a sleeper. The last bandit looks from the fallen to the player. A rising skeleton asks for a minute.

Try rare personalities such as a timid bandit, a circling wolf, a gold-loving slime, a flower-carrying skeleton, a sleepy lookout or a pair of friends who react when one falls. Some foes might surrender, retreat or seek help. Avoid making players chase stragglers to finish a section.

## 10. Boss transformations and introductions

Try skippable introductions of two to four seconds. Signal vulnerability consistently across bosses. Keep the fight fair when someone skips or rejoins.

- **Bandit Chief.** Slam the door, drop dust and let a silhouette rise from a throne of stolen furniture. The Chief drags his blade across stone, speaks and the music starts. Dress the hall with banners, treasure, weapon racks, cages and torches that go out when hit. A wall crash throws stone, cracks the wall and jars his helmet. Start confident and armoured, crack his armour in phase two and lose the helmet in a furious final phase.
- **Drowned Priest.** Still the water, extinguish candles in sequence and ring a submerged bell. Water spirals as he rises. His robes grow translucent, the flood churns, statues open their eyes and spectral hands reach from below.
- **Pale Sexton.** Flare four lamps, drag a scythe over stone and send a procession of spirits into darkness. He walks into the light in silence. His cloak comes apart, the scythe turns spectral, the shadows move independently and something appears beneath his hood.

## 11. Random encounters

Aim for one or two surprises per run in predefined places clear of puzzle solutions, gates and checkpoints. Keep the familiar geography.

- Bandits argue over a chest, a merchant needs saving from wolves or a wounded traveller asks for a heart.
- A treasure creature flees, a monster sleeps among valuables or rival groups fight each other.
- A shrine offers a dangerous bargain, a travelling smith modifies gear or a door appears only in rain.

## 12. Evolving camp and cosmetics

Build a visible history at the hub. Add the Chief's dented helmet, the Priest's bell or fountain, the Sexton's permanent soul lamp, a rare gear rack, souvenirs from maps and secrets, and eventually a bed for the cat.

Keep heroes classless. Offer hairstyles, skin tones, beards, scarves, capes, hats, accessories and idle poses. Possible achievement rewards include the Chief's helmet for a flawless victory, a golden scarf for ten rescues, a reed crown for every Mire secret and a spectral cloak for beating the Sexton on Legend.

## Further ideas

### Fog of war

Keep visible terrain vivid, explored ground softly desaturated with recognizable landmarks and unexplored ground dark with irregular edges. Wisps peel back as the hero rounds a corner. Let the boundary breathe and discovered fires glow in the distance. Try a wider outdoor view in daylight separately from any changes to sight rules.

### Finishing blows and status effects

- Celebrate a charged triple kill, wall kill, heavy strike on a burning foe, last enemy, phase break or legendary elite kill with a directional burst, shockwave, distinctive sound, stronger death pose or slightly longer impact pause. Reserve camera emphasis for exceptional boss defeats. Keep it local in co-op.
- Use green droplets, bubbles and vapour for poison. Let flames shrink as burning expires, frost crystals break off feet, stun stars wink out and slowed foes drag particles behind them. A sword pulls wisps through an invulnerable shade. A vulnerable shade gains a solid icy rim. Bones shake and assemble before standing.

### Attack sequences and knockback

Try a three-hit Short Sword sequence with a horizontal cut, reverse diagonal and forward step with extra shove. Reset after a pause. Fists finish in an uppercut, the Longsword sweeps wide, the Spear follows two quick jabs with a long thrust and the Club slams downward. Keep extra damage modest.

Reward positioning. Stagger a bandit against a wall, send slimes into each other, push wolves into spikes, tumble skeletons into graves, knock enemies off bridges or through pots and wash them onto collapsing floors. Respect swimming, weight and boss resistances.

### Discoveries by place

Some interactions can be purely atmospheric. Preserve the pleasure of finding the marked tree without a prompt.

- **Woods.** A stash in a log, a ring of mushrooms that reacts to footsteps, notes in bedrolls, a bird leading to a clearing, a sword in a stump and a sleeping bear guarding treasure.
- **Mire.** A symbol visible only in reflection, a chest exposed by draining the water, a frog guiding players between islands, a movable boat bridge and a submerged bell struck by a projectile.
- **Graves.** A grave bearing the hero's name, a statue that turns while unseen, a ghost retracing old footsteps, an inscription revealed by soul light and a procession visible only with all lamps out.

### Elite monsters

On Veteran and Legend, occasionally replace a group with one distinctive opponent. Show its power before combat and reward the risk.

| Variant | Visual cue and behaviour |
| --- | --- |
| Molten | Orange cracks and lingering fire patches |
| Spectral | Translucent blue body that phases through obstacles |
| Armoured | Visible plating that resists frontal blows |
| Stormbound | Arcs of electricity followed by a pulse |
| Vampiric | Red wisps as it heals on a hit |
| Broodmother | Smaller creatures cling to it and detach as it loses health |
| Treasure bearer | Crown or gold pouch, flees when wounded |

### Life around the fire

- Prop swords and shields by logs, hang bows and quivers from branches, let legendary gear glow and dry wet clothing. Heroes can examine finds or wrap a bandage.
- Give the free meal a brief animation with steaming bowls, bites, healing hearts and an interested cat. Keep the controls available.
- Occasionally offer one optional activity for the next section. Sharpen a blade for stronger opening hits, study the map, recover arrows, tend the fire for temporary protection, listen for encounter clues or tell a story to unlock an interaction.
- On rescue, flare the lost ember, connect the heroes with gold light and briefly show the fallen silhouette. Send the recovered life toward the counter with a recurring musical phrase. A camp remark might read “Ash kept looking back until Rowan caught up.” Alone, “For a moment, there were two shadows beside the fire.”

### Title screen

Frame a little fire and four silhouettes with tall trees, fireflies and a misty distant castle. Eyes occasionally appear in the dark. Light the title from below. Reflect the selected save's accomplishments in the scene.

### Experiments

- A ghost retraces the previous run and vanishes just before the place of death.
- A recurring bandit remembers the party and eventually offers information.
- Rain fills a pond, reveals tracks or grows mushrooms. A storm exposes a carving. Fog brings out unusual creatures. Keep weather opportunities optional so a roll cannot ruin a build.
- On higher tiers a familiar fire appears through a wall, in a reflection or in an impossible room, then vanishes on approach.
- A waiting hot-seat player can leave a limited message or helpful indication as a ghost.
- A practice clearing at camp lets players try weapons, charges and combinations on a wooden dummy.
