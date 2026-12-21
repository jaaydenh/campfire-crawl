# Game Design Document

Title: **Campfire Crawl** (project folder: `reflow`).
Status: design approved 2026-11-24. Built so far: the hub, all of map 1 (section 12), all of map 2 (section 6, "Map 2"), all of map 3 (section 6, "Map 3") all of map 4 with the first full boss (section 6, "Map 4") and all of map 5 (section 6, "Map 5"). Maps 6-8 and the final boss are not built.
Revised 2026-11-25: difficulty tiers per map, starter kits paid with Prowess, a fourth rarity, and
first-time secret prizes. Built from that revision: the starter kit rework (Prowess, offers by
role, pinned items, renown re-rolls), first-time secret prizes, and the three difficulty tiers on
map 1 with their unlocks and rewards, each higher tier's own secrets, the legendary rarity and
four tier-only items, four monster variants and two added boss attacks (2026-11-26).
Map 2, the Drowned Mire, was built on 2026-11-27 on all three tiers: see "Map 2" in section 6.
Co-op for two players on two browsers was built on 2026-11-30: see "Co-op" in section 3.
Co-op for three and four players, each on their own browser, was built on 2026-12-10: see "Co-op" in section 3.
Map 3, Hollow Graves, was built on 2026-12-06 on all three tiers: see "Map 3" in section 6.
Map 4, Stormwatch Pass, was built on 2026-12-20 on all three tiers: see "Map 4" in section 6.
Map 5, the Scoured Waste, was built on 2026-12-21 on all three tiers, on the theme of glass and mirrors: see "Map 5" in section 6.
The story's direction was set on 2026-12-10: see section 13. One story piece is built, at a campfire
on map 1, to try out how a piece is told. The rest of section 13 is not built.
Monsters talk to each other on all five maps. See "Overheard" in section 10.
More small life was built on 2026-12-15: frogs, moths, an owl and drips, a beaten section that settles, heroes who sit down when left alone, bandits' bedrolls on map 1, and at the campfire a remark and a cat. See "Small life", "A beaten section settles", "A hero left alone" and "Signs of home" in section 10, and "The campfire screen" in section 6.

A top-down, pixel-art, classic-fantasy dungeon crawler for 1-4 players who take
turns at one keyboard and mouse. Two to four players can instead play at the same time, each
in their own browser. Real-time dexterity combat, hand-designed maps
split into checkpointed sections, and roguelite meta-progression between runs.

Items marked **(default)** were not explicitly decided in the design interview;
they are my proposals and the first things to change if they feel wrong.

---

## 1. Decisions at a glance

| Area | Decision |
|---|---|
| Players | 1-4, hot-seat: pass the keyboard and mouse between turns. Or co-op: two to four players in the world at once, each on their own browser |
| Turn model | Each player has their own hero; the party advances through one shared map |
| Movement / aim | WASD in 8 directions. Each hero picks a control style: abilities fire toward the mouse cursor, or the way the hero faces with aim assist |
| Slots | 3 active slots + 1 passive slot; every hero starts a run with a short sword; empty active slots punch with fists |
| Resources | Cooldowns only; limited-use items have charges. No mana or stamina |
| Defence | No built-in dodge. Shields, dashes and blinks are equipment |
| Classes | None. Gear makes the build; players pick a name and colour |
| Run | One map per run (about 30-45 minutes). Beating a map unlocks the next |
| Difficulty | Three tiers per map, chosen with the map at the hub. Clearing a tier unlocks that map's next tier |
| Maps | Fixed layouts, puzzles and secrets; monsters, loot and some traps re-rolled per run |
| Death | Monsters in the unfinished section respawn; everything else persists |
| Rescue | A fallen hero's life waits where they fell; the next hero to reach the spot wins it back |
| Run failure | Shared pool of lives: 2 per player, more earned during the run |
| Bosses | On a death, the boss heals only to the start of its current phase |
| Healing | Heart drops, merchant healing for gold, full HP plus comeback health on respawn, at least half HP at every campfire, and a shared meal there for 3 HP more |
| Loot | Finder keeps; trade between heroes at checkpoint camps |
| In-run growth | Gear and gold shops. No XP or levels |
| Inventory | 6-space backpack; re-equip only when no monster is alerted |
| Item gates | The main path never needs a specific item; gear opens secrets and shortcuts |
| Fog of war | Explored areas stay drawn but dim; monsters visible only in light radius and line of sight |
| Meta-progression | Permanent upgrades bought with renown, item-pool unlocks, map knowledge, and Prowess: a budget for each run's starter kit that grows with achievements |
| Profiles | Per-player hero profiles inside a save file; map unlocks belong to the save |
| Saving | 3 save files, autosave at every checkpoint and at the hub, export/import to a file |
| Endgame | Tier 3 of every map, and completing the item collection |
| Art / audio | Original 16x16 pixel art authored in code; synthesised music and effects. A map's music plays its quiet parts while nothing is wrong, adds bass and drums while a monster near the hero has noticed the party, and becomes a music box beside a burning campfire |
| Story | Classic fantasy on the surface. Underneath, each map is an area of the psyche and each tier a layer of it, told in small pieces over many runs and never explained (section 13). One piece is built, as a trial |
| Platform | Browser, TypeScript |
| First delivery | Hub + all of map 1, with every core system working |

---

## 2. Game loop

1. **Hub.** Pick a save file, choose which heroes (1-4) join, spend renown on
   permanent upgrades, choose an unlocked map on the world map and its tier, and
   pick each hero's starter kit with their Prowess.
2. **Run.** The party plays that map section by section, one hero at a time.
3. **Camp** at each checkpoint: autosave, everyone rests up to at least half
   health, trade items, visit the merchant if one is there, then hand the
   controls to the next player.
4. **End.** The run ends when the map's boss dies (next map unlocks) or a death
   leaves the party with no lives (see Lives). In-run gear is lost; gold becomes
   meta currency; back to the hub.

## 3. Turn rules

- Turn order is fixed for the run (P1, P2, ...). Only the active hero is in the
  world; the others wait at the last checkpoint.
- **Reach the next checkpoint alive:** camp opens, then control passes to the next
  player, who starts from that checkpoint.
- **Die:** one life leaves the party pool and waits where the hero fell (see
  Rescue), the hero will respawn at full HP with comeback health on their next
  turn, and control passes to the next player, who starts from the previous
  checkpoint.
- **Solo:** the same player simply continues.
- A "Player N, get ready" screen sits between turns so nobody is ambushed mid-swap.
- On death, in the unfinished section: monsters respawn; solved puzzles, opened
  doors, looted chests and explored fog all stay.
- Earlier, completed sections stay cleared and can be walked back into to hunt
  secrets. **(default)**
- A dead hero keeps their gear and gold; the life is the whole penalty. **(default)**

### Rescue

- A hero who dies leaves their body where they fell, with a life token floating
  over it. That life is held at risk, not spent. The spot shows green on the
  minimap and the full map.
- The next hero to come within about a tile of the body wins the life back for
  the party. Solo, the same player runs back to their own body.
- A hero who dies while another is still waiting loses both lives, and leaves
  nobody to rescue. So the two deaths together cost two lives, the same as
  before rescues: a rescue can save a life but never costs an extra one.
- The body stays until a hero reaches it or another hero dies, even after the
  party moves on to later campfires.
- The party's last life can be rescued too: with no lives in the pool and a hero
  waiting, the next player gets one attempt. Dying on it loses the waiting life
  and ends the run.

### Comeback health and campfire rest

- **Comeback health:** on the turn after a death, the hero has extra health
  worth 25% of their max HP (rounded up) on top of a full bar. It soaks damage
  first, cannot be healed back, and ends when the turn does.
- **Campfire rest:** reaching a campfire raises every hero who is below half
  health to half their max HP (rounded up). Nobody is lowered.
- **A shared meal:** once at each campfire, from the camp screen, the party can eat
  together. Every hero gets 3 HP back, on top of the rest and never past full health.
  It costs nothing: the fire is a place to be glad to reach. Like trades and purchases made
  at the camp, a meal is saved when the party breaks camp: close the game before that and
  the save is from the moment of arrival, so the meal and its health are both still to come.

- A shared meal takes about three seconds on screen. Heroes take two bites from steaming
  bowls, hearts rise and the cat sits up. Players can still trade or break camp during the meal.
  The party sets out gear from its packs and dries clothing after rain or wading.
- **Optional camp activity.** Each fire has a seeded 70% chance to offer one activity.
  Anyone can accept for the party or leave it alone. Sharpening gives the first three blade
  hits one extra damage each. Tending the fire blocks the next hit. Studying the map sketches
  nearby terrain ahead, listening identifies an enemy and its direction, and recovering arrows
  refills up to ten. Telling a story lets a hero hear the fire’s reply for three gold after
  breaking camp. Unused hits, protection and the reply expire at the next fire.

### Lives

- Start: 2 per participating hero, pooled (solo 2, four players 8), plus any
  bought through meta upgrades.
- Earned in a run: +1 for each boss phase broken, +1 for each life shrine found
  (1-2 hidden per map). **(default amounts)**
- A life waiting for rescue is not in the pool. Every death takes one life from
  the pool if it has one, and also loses the waiting life if there is one.
- The run ends when a death leaves the party with no lives at all: none in the
  pool and none waiting for rescue.

### Co-op

A run is started as turns or as co-op at the camp, and stays that way. Co-op puts
every hero of the party in the world at once. It takes a party of two to four
heroes. The host plays the first, and each other player plays one of the rest on their own browser; a hero can also
wait without a player until one joins (see "Browsers" below). Everything above about turns still holds unless it is changed
here. The numbers are first guesses and have not been tuned by play.

**Falling and getting up**

- A hero at 0 HP is down: they lie where they fell and cannot act. One life leaves
  the pool and waits with them, shown by the life token and a green mark on the map.
- A partner who comes within about a tile gets them up where they lie, at half
  their max HP, with two seconds in which nothing can hurt them. The life goes back
  to the pool. A hero who could not stand where they lay (a gate shut over them,
  the floor gone) gets up beside their rescuer.
- With no life in the pool a hero is down all the same and can still be helped up;
  there is just no life to win back.
- **Everyone down at once: the attempt is lost.** Every life that was waiting pays
  for it. The party starts again at the last campfire, at full health with comeback
  health, even if that leaves the pool at nothing. The run ends only when everyone
  is down and no life was waiting with anyone. With the starting four lives, two
  players get three attempts: 4, then 2, then 0.
- Comeback health is given only after a lost attempt, to everyone, and lasts until
  the next campfire.
- A clear "without falling" means never having gone down.

**The campfire**

- The camp opens when one hero reaches the fire and everyone else still standing is
  within about three tiles of it. Until then the fire says who it is waiting for.
- A hero already at the fire when their partner goes down does not open the camp.
  They have to step away and come back, so making camp without the partner is a
  choice and never an accident.
- A hero still down when the camp opens gets up at the fire at half health, and the
  life that waited with them is lost.
- Every player uses the camp screen at once: trading and the merchant. The
  host breaks camp for the party. Before every attempt every player says they are
  ready.

**What resets, and when**

- Monsters, water levels, puzzle pieces and fallen floors return when an attempt is
  lost and when the party leaves a camp, not when one hero goes down.
- A boss heals to the start of its phase only when the attempt is lost.

**In the world**

- The inventory, the map and talking to someone do not stop the world. The hero of
  the player with a menu open stands still. Gear can be changed only while no
  alerted monster is near that hero, as in turns. The pause menu pauses for every
  player and says who paused. Any player can resume for everyone.
- A monster goes for the hero who woke it and turns on whoever hits it. When its
  target is down or far away it turns to the nearest hero still standing. Bursts
  and landings hurt every hero they reach, and a monster's body hurts any hero it
  runs into. Swings, thrusts and shots are aimed at its target.
- Monsters have 1.5 times the health for two heroes, and bosses 1.6 times; 2 and 2.2
  times for three heroes; 2.5 and 2.8 times for four. What a monster heals a friend
  for grows by the same share. Damage does not change.
- Loot is finder keeps: a pickup flies to the nearest hero close enough to draw it
  in, and a chest's item goes to whoever opened it. Keys stay on the party's ring.
- A hero standing on a plate holds its gate for their partner, and a gate does not
  drop on a hero standing in it.
- The boss hall seals behind the first hero in. A partner left outside is brought in
  beside them; one who is down is set a few steps away inside, so they still have
  to be reached.
- Each player sees every other hero's name and health over their head, an arrow at
  the edge of the screen when they are out of view, and their dot on the minimap. When a
  player's hero is down, their screen follows the first hero of the party still standing.

**Browsers**

- One player hosts. The run is in the host's save, and everything it earns is kept
  there. At the camp the host chooses co-op and opens a room, which gives a
  five-character code; each other player chooses "Join a co-op game" on the title
  screen and types it. The room sits in the camp's side panel and lists the party and
  who has joined.
- Everyone in the room is at the host's camp and sees its world map, and the map and
  tier the party will set out for. Only the host chooses them, and every screen
  follows, with a note saying who chose it. When another player chooses a map or a
  tier, it is their vote: every screen shows it, as their hero beside the place on the
  map and on the tier, and under their name in the room panel, with a note when it
  changes. The host can take up a vote with one click, or keep their own choice. A
  vote is cleared when its player leaves the room, and every vote is cleared when a
  run starts. The host starts the run.
  **(default)** The host can change the party, but a hero whose player is in the
  room keeps their place in it.
- The host plays the party's first hero, and each player who joins plays the next
  hero nobody is playing, in the order they arrive. **(default)** At the camp they set
  that hero up themselves: starter kit, pinned items, upgrades and controls. The
  host's game checks and pays for each change, and everyone's camp shows it. Only that
  player sets their hero up while they are in the room.
- When a run ends the room stays open. Every player sees the summary, then goes back
  to the camp, still in the room, to choose the next run together. When the host quits
  to camp in the middle of a run, every player goes back to the camp with them, and
  the host can resume from there. Closing the room, or leaving the camp for the title
  screen, sends every other player back to their title screen.
- The host can start without everyone. **(default)** The first hero left without a
  player shares the host's keyboard on the arrow keys. Any further hero without a
  player stands still where they set out until their player joins: monsters can still
  hurt them, they get nobody up and make no camp, the camp does not wait for them,
  and with everyone else down the attempt is lost.
- The host's game decides everything. The joined player's own hero moves and turns
  on their screen at once. With mouse controls a melee swing or a shot (bow, knives,
  firebolt, blowpipe) also shows, sounds and starts its cooldown there the moment it
  is made. A wind-up and a charge are theirs too: the weapon is drawn back, fills and is let
  go on their own screen, and the host is told when the button goes down and when it comes up.
  A shot flies on their screen and stops at a wall, at a monster as they
  see it, or when the host says the real one has ended. What was hit comes back from
  the host a moment later. Dashes, bombs and other abilities wait for the host, and
  so does every attack with facing controls, where the host's aim assist picks the
  direction.
- If a joined player drops out, the host is told, their hero goes to the host's
  arrow keys (or stands still, if another hero already has them), and they can join
  again with the same code, in the middle of an attempt if need be. Coming back from
  the same browser tab, they get their own hero back if nobody has taken it. A hero on
  the arrow keys keeps them while nobody else plays them, so the keys never move to a
  different hero because someone else left. If the host
  closes the room or their game, every joined player returns to the title screen and
  the run waits in the host's save at its last campfire.
- If any player's window is hidden, the game pauses for everyone.

### Bosses

- Every map's final section ends in a mini-boss. Maps 4 and 8 have a full boss:
  more phases and a larger arena.
- Every boss is its own fight. No boss has an attack another boss has: not the same shape of
  warning under another name, and not the same way of being opened up. A new boss is checked
  against every boss already built before it is designed. Helpers arriving when a phase breaks
  are the one thing they share.
- Bosses have 3 phases (full bosses 4-5). When the active hero dies, the boss
  resets to the start of the phase it was in, not to full.
- When the hall seals the boss speaks during the existing 1.4 seconds of protection.
  Dust rises at the Chief's door, splashes spiral towards the Priest, souls circle the Sexton,
  lightning strikes round the Warden and every mirror in the Regent's hall catches the light.
  The party can move throughout. With each phase the Chief's helm cracks then comes off,
  the Priest's robes dissolve, the Sexton's scythe turns spectral and the Regent's silver cracks. Returning heroes see
  the appearance of the phase they reached.
- The Sunken Bell's boss does not move or aim at all: it is fought by counting. It says nothing
  when the hall seals, and sounds once.

## 4. Hero and controls

| Input | Action |
|---|---|
| W A S D | Move in 8 directions |
| Mouse | Aim |
| Left click / Right click / Space | Active slots 1, 2, 3 |
| Tab or I | Inventory (pauses the game) |
| M | Full map of explored areas **(default)** |
| E | Interact: levers, chests, NPCs **(default)** |
| Esc | Pause menu |

**Control styles.** Each hero has their own, set in the hero's settings at the hub
or from the pause menu, so players passing the keyboard never have to change it back.

- **Mouse aim (default):** the table above. Abilities go toward the cursor.
- **Facing aim:** abilities go the way the hero faces, which is the way they last
  moved. Slots 1, 2, 3 are on J, K and Space (the mouse buttons still work). A
  small tick in front of the hero shows the facing, and a raised shield keeps its
  facing while the hero moves.
  - **Aim assist:** a swing turns toward the best monster within its reach and
    about 80 degrees either side of the facing; a shot or a thrown bomb turns
    toward one within its range and about 37 degrees either side, as long as
    nothing solid is in the way, and leads a monster that is walking. Being in
    line with the facing counts for more than being close. The monster the next
    attack would turn to is marked with brackets.
  - With no monster to turn to, a swing turns toward a pot in reach, a shot turns
    toward a lever it could trip (a fire bolt also toward an unlit brazier) and
    otherwise goes straight ahead, and a bomb lands 3.5 tiles ahead.

- **Active slots (3):** weapons, spells, tools. An empty slot is a fist punch.
- **Passive slot (1):** always-on gear such as a lantern, armour or a charm.
- **Backpack:** 6 spaces. Slots can be changed only while no monster nearby is
  alerted. Items that do not fit stay on the ground or are traded at camp.
- **Stats:** max HP, damage bonus, move speed, light radius. Raised by meta
  upgrades and by passive gear.

## 5. Combat

- Real-time, with contact and projectile damage and a brief invulnerability
  window after being hit **(default)**.
- **Shield.** Hold to block within 1.15 radians either side of your aim at half walking speed.
  A fresh press in the last 180 ms before an ordinary melee strike or archer's arrow
  hits from the front earns a perfect block. Gold sparks and a high ring signal the counter.
  It avoids the usual shove,
  staggers an ordinary melee attacker for 450 ms (180 ms for heavy foes), interrupts follow-up
  thrusts or sends an arrow back towards its archer. The returned shot can hit another foe first.
  Each attempt opens one window, with at least 500 ms between windows. Holding or tapping early
  still blocks normally. Bosses, contact damage, traps and spells retain their usual block rules.
  The host times the raise when it plays the input, including in co-op.
- Every ability has its own cooldown: fast for melee swings, longer for big spells.
- Every melee hit stuns the monster it lands on: it cannot walk, attack or wind
  up, though the hit's knockback still shoves it back. A wind-up already begun
  waits rather than resets, and so does its attack cooldown. A wolf hit in the
  middle of a lunge is knocked out of it and goes straight to its recovery
  instead of finishing the lunge. The stun grows with the weapon's weight: fists
  0.2 s, short sword and longsword 0.3 s, spear 0.4 s, club 0.45 s, Gravedigger's
  Spade 0.5 s, cleaver 0.65 s. Those are the stuns of an ordinary blow, and no
  weapon can hold a monster still with them: each is shorter than that weapon's
  wind-up and cooldown together, even with every cooldown upgrade bought, so a
  monster struck again and again by one hero has a moment between blows (about
  0.17 s for the club and spade, 0.22 s for the cleaver) in which it walks and its
  attack comes on. A full charge stuns for longer than that (see Charged attacks),
  but the next cannot be started until the weapon's cooldown is over and then
  takes its 0.8 s hold, so it cannot land before the stun is over. The margin is
  thin with every cooldown upgrade bought (about 0.03 s for the spade and 0.06 s
  for the cleaver), so a longer stun or a shorter hold or cooldown would let a
  hero stun-lock a monster. The Bandit Chief and monster generators cannot be stunned.
- **Three-attack sequences** advance on each release, including a miss. Keep using the same
  weapon in the same slot within 0.9 seconds of the last release. A different attack, a
  longer gap or a completed sequence resets the count. Each hero has their own rhythm.
  The third strike adds 10% damage and more knockback. Stun durations stay the same.
  - The Short Sword cuts across, slashes back diagonally, then steps 5 pixels forward
    with 70% more shove. Walls, pits and deep water stop the step.
  - Fists alternate hands and finish with an uppercut. The Longsword sweeps wider on
    its third swing. The Club finishes with an overhead slam.
  - Two quick Spear jabs have 440 ms cooldowns. The third reaches 49 pixels and
    recovers for 640 ms. Holding beyond 15% charge breaks the sequence and uses
    the normal charged thrust instead. A full lunge still reaches 60 pixels.
- **Combinations.** Heroes can share these attacks, with either hero setting up the other.
  - Tidecaller soaks a foe for 2.6 s. Frost Nova freezes soaked foes for 1.1 s,
    including heavy foes. A toad in midair takes the ice mark but skips the stun.
  - Frost Nova slows and marks even dry foes for 3 s. The first Club, Cleaver or
    Spade hit, including the Spade's outer shockwave, shatters the ice for 3 extra
    base damage. The slow continues. Bosses and generators take the spell's damage
    but are immune to its slow, freeze and shatter effects.
  - A Fire Bolt passing through poison gas consumes the cloud and deals 80% of the shot's
    damage to monsters in the cloud with a clear line to its centre, even those hidden
    from the hero. The bolt flies on.
    The flash leaves heroes and puzzles alone. It does not cure existing poison.
- **Wind-up:** a heavy weapon is not let go the moment the button goes down. It is
  drawn back first, for long enough to see and to be hit in: club 0.14 s,
  Gravedigger's Spade 0.15 s, Chief's Cleaver 0.19 s. The spear (0.09 s) and the War
  Bow (0.11 s) are drawn back too. That is the price of a long stun: the blow
  lands late, its cooldown starts only when it lands, and a hero winding up walks
  at 55% speed and cannot raise a shield. Every other weapon still lands the
  moment its button is pressed.
- **Charged attacks:** four weapons can be held on after the wind-up: the spear,
  the Gravedigger's Spade, the Chief's Cleaver and the War Bow. A tap is the
  ordinary blow. Held, the weapon stays back and the charge fills over 0.8 s,
  counted from the press; it flashes and chimes when it is full, and the slot on
  the HUD fills with it. Let go early and the blow only hits harder, up to x1.4
  (x1.5 for the War Bow) just short of full. Let go at full and it is a different
  blow:

  | Weapon | Full charge |
  |---|---|
  | Spear | A lunge of 11.5 damage that reaches 60 px instead of 36, with twice the stun |
  | Gravedigger's Spade | A ground slam of 11 damage and a 1.2 s stun; the ground shakes for 30 px round where it lands, for 60% of both, on whatever the swing itself missed |
  | Chief's Cleaver | 14 damage all the way round the hero, with a 1.3 s stun |
  | War Bow | One arrow, 10.5 damage, that flies faster, goes through every monster in its path, shoves them back and stuns them for 0.3 s |

  A charge can be held for as long as the player likes. It is lost if the hero
  falls or the weapon leaves its slot. Holding the button on these four no longer
  repeats the attack: it charges it. The club has a wind-up and no charge, and
  still repeats while held.
- **Hints:** the first time a hero has a chargeable weapon in a slot, a gold-edged
  note says how to use it, naming that hero's own button for the slot. Each hero
  is told once per weapon, and it is kept in the save.
- **Hit-stop:** a blow that lands holds for a moment, longer for a heavier weapon
  (about 35 ms for fists, up to 120 ms for a full charge): the monster freezes white and
  squashed, the hero's blade stops in its arc, and the knockback starts when the
  hold ends. Bosses and generators flash but are never held. It is drawn per
  monster and per hero, so nothing else in the world waits.
- Limited-use items (bombs, scrolls, throwing knives) carry charges and are gone
  when spent.
- A bow uses arrows: a new bow holds 120 (199 at most) and stays equipped when
  empty. While a bow is equipped, each monster killed has a 15% chance to drop a
  pile of 10 arrows. There are two: the plain Bow, and the War Bow (uncommon, 4
  Prowess), whose arrow leaves the string a beat later and which can be drawn full (see
  Charged attacks). Each keeps its own arrows, and a pile fills whichever is equipped.
- Enemies are finite per section. Rarely, a **monster generator** keeps spawning
  until it is destroyed.
- **Sleepers:** about half of all slimes, two wolves in five and every bat are found
  asleep. A sleeper stays where it is instead of wandering, and notices a hero only at
  60% of its usual distance, so it can be seen sleeping, walked round, or struck first.
  Once it has noticed anyone it behaves as any other of its kind.
- **Huddles:** two or three monsters of one voice starting within 5 tiles of each other may walk
  together and stand talking (see "Overheard" in section 10). Four such groups in five do in a
  run, and half as many of the groups with a sleeper in them, who is then awake **(default)**.
  A huddle is busy: it notices a hero only within 3.5 tiles **(default)**, however far its
  monsters see alone, so it can be watched, walked round or struck first. What one of them
  notices they all notice at once, and from then on each behaves as any other of its kind.
- **Traps:** spikes, arrow slits, flame jets, pits, collapsing floors. Some trap
  placements are re-rolled per run.

- **Road encounters.** One traveller waits in a clearing in the first or second section.
  Drive a wolf and nearby monsters away from a trader for eight gold, receive up to six
  health from the herbalist or get up to ten arrows from the fletcher. A visitor waits
  if the hero cannot use their help. The errand ends in a remark at the next fire.

  Three runs in four have a second encounter in section three or four. Two bandits,
  lizards or skeletons might argue over a chest. A sleeping guard can be slipped past
  by opening the chest from the far side. A wounded traveller offers 12 gold for 5 HP,
  a smith fits a might charm for 15 gold, and a blood shrine trades 8 HP for one party life.
  Interact once to hear the terms and again to accept. Walking away cancels the offer.
  The hero who agrees pays, and an offer always leaves at least 1 HP.

  The run seed fixes the encounters and their locations. Each is optional, leaves the
  path open, and pays out once for the party. Defeated encounter guards stay dead.

- **Route clues.** Torn red cord leads to the stolen key in the Woods. In the Mire,
  chalk marks trace the high ground and single or double waves pair wheels with waterways.
  On the Yew Walk a procession reveals the effect of soul light. A jay in the Woods
  and a pale frog in the Mire appear on some runs. Following them is optional.

### Equipment

| Category | Examples |
|---|---|
| Offensive | Fists, short sword (every hero starts each run with one), club, longsword, spear, bow, war bow, throwing knives, fire bolt, frost nova, chain lightning, bombs |
| Defensive | Shield (block toward cursor), dash boots, blink, stone skin, armour (passive) |
| Utility | Lantern and torch (light radius, passive), keys, magnet charm (pulls gold), reveal scroll |

- Rarities: common, uncommon, rare, legendary. A
  rarer item is not the same item with bigger numbers: each step up adds a power
  and a better look.
- Built so far are 58 items: 23 from map 1, 8 new ones found in the Drowned Mire, 9 found in
  Hollow Graves, 9 found in Stormwatch Pass and 9 found in the Scoured Waste (listed under "Map 2",
  "Map 3", "Map 4" and "Map 5" in section 6). Map 2's list has a ninth row, Fire
  Bolt: it is one of the 22, but until map 2 it could not be found anywhere. Four are found only on
  map 1's higher tiers:

  | Item | Rarity | Power | Found |
  |---|---|---|---|
  | Emberbrand | Rare | A sword whose slashes set monsters burning for 3 seconds; it also lights braziers | Veteran secret |
  | Berserker Charm | Rare, passive | +50% damage while at half health or less; the hero glows red | The Chief's first defeat on Veteran |
  | Dawnbreaker | Legendary | A sword whose every slash sends a wave of light on through all monsters in its path | Legend secret |
  | Kingsplitter | Legendary | A thrown axe that cuts through everything out and back; catching it readies the next throw | The Chief's first defeat on Legend |

| Rarity | What it does | How it looks |
|---|---|---|
| Common | One plain action | A plain sprite |
| Uncommon | One twist on that action: pierce, burst, knockback, a pull, a charge held for a stronger blow | An accent colour and its own swing or shot effect |
| Rare | A second power: an effect on hit, or a bonus while a condition holds | An animated glint on the icon, a coloured trail, its own sound |
| Legendary | A named, one-of-a-kind item whose signature power changes how the hero plays | A unique silhouette, an animated icon, particles in the world, a fanfare when found |

- Rarer gear turns up in ordinary chests and shops at a low rate, more often on
  higher tiers, and reliably from boss phases. Secrets are not the main source:
  a secret pays its prize only the first time it is found (section 6).
- What can drop is limited to the save file's **unlocked item pool**, which grows
  as bosses are beaten, secrets are first found and higher tiers are cleared.
  The target is more than 50 item types across the eight maps.

## 6. World

Eight maps, each starting outdoors and ending inside its dungeon.

| # | Outdoors → Indoors | Sections | End of map |
|---|---|---|---|
| 1 | Forest → Bandit cave | 6 | Mini-boss |
| 2 | Swamp → Sunken temple | 7 | Mini-boss |
| 3 | Graveyard → Crypt | 7 | Mini-boss |
| 4 | Mountain pass → Fortress | 8 | **Boss** |
| 5 | Glass desert → Mausoleum of mirrors | 8 | Mini-boss |
| 6 | Snowfield → Ice cavern | 9 | Mini-boss |
| 7 | Volcano → Forge | 9 | Mini-boss |
| 8 | Cursed city → Dark lord's castle | 10 | **Final boss** |

64 sections in total; section counts are **(default)** within your 6-10 range.
Each section targets 3-5 minutes; boss sections run longer.

**A map's monsters are its own.** From map 5 on, a map repeats no monster from another map, and
none of its monsters attacks the way a monster of another map does: a new name on an old attack
does not count. A new map's monsters are checked against every map already built before they are
designed, and `scripts/check-rules.ts` fails if map 5 shares a monster, a way of fighting or an
attack trait with another map. Two things are shared on purpose: the dens and nests of tiers 2
and 3 (see "Difficulty tiers"), which make monsters and do not attack (decided for map 5's burrow
and kiln on 2026-12-21), and the helpers a boss calls. Maps 1 to 4 were built before this rule and are left as they are (bats fly on maps 1 and 4).

### The world map

At the camp the maps are not a list: they are places on one parchment sheet that lies on the
table and fills the window. The party's next map is chosen by clicking its place.

- **The sheet** is pixel art made in code, like the rest: 768 by 480 game pixels, with a coast,
  rivers, a different kind of country round each place (trees, reeds, graves, peaks, dunes, snow,
  crags, ruins), a drawing of the place itself, the roads between places, a compass rose and a
  border. One corner is torn away. The first view fits the fire, the Woods and the road
  across the bridge to the next place. A pair of gold diamonds and a ribbon mark the selection.
- **Movement on the sheet.** Water spills from the ridge into the river and over the cliffs to
  the sea. Fireflies drift between the trees, lanterns flicker at the cave and a dragon sometimes
  crosses the pass. Rain, lightning and wandering lights gather over the next place. With reduced
  motion the sheet holds still. None of this changes what happens on a run.
- **Moving it:** drag to scroll in any direction, or use the arrow keys or W A S D. The mouse
  wheel zooms about the cursor, as do + and -, and there are buttons for both. The zoom rests on
  steps that put each sheet pixel on a whole number of screen pixels, from half the game's pixel
  size to twice it. Zoomed right out, most of the sheet is in view; at the game's own pixel size
  it is about two windows wide and two high. A button turns the map back to the chosen place.
- **What is drawn** is what the save has earned. A map that is open is drawn in full with its
  country round it, and so is the road to it: red where the party has cleared the map it leaves
  from, dotted where they have not. The road to a hidden place stays dotted until the place is
  found. The next map along is a faint sketch marked `???`.
  Everything past that lies under banks of dark cloud, with a sea serpent in water nobody has
  charted. A cleared map shows a red diamond for each tier cleared.
- **Hidden places** are not on the sheet at all until the save has heard of them. Each then
  appears as a question mark with a rumour that says how it is found, and a road leading off
  toward it. Once found it is drawn and named. The Sunken Bell has a map and can be played from
  the moment it is found (see "The Sunken Bell"); the other two have none yet, and a found place
  without one reads "uncharted". A hidden place is off the road: clearing it opens no map and it
  is never the camp's default choice. Each newly heard rumour and each newly found place is announced once, when
  the camp is next opened.

  | Hidden place | Where | Heard of once | Found once |
  |---|---|---|---|
  | Smugglers' Cove | The coast north-west of the Woods | Whispering Woods is cleared | Every secret of Whispering Woods has been found on any one tier |
  | The Sunken Bell | A rock in the sea south of the Mire | The Drowned Mire is cleared | The Drowned Mire is cleared on Veteran |
  | The Nameless Barrow | The moor north-west of Stormwatch Pass | Hollow Graves is cleared | Hollow Graves is cleared on Legend |

- **Room for more:** the sheet holds twelve places now (the camp, the eight maps and the three
  hidden ones) and has empty sea to the north-west and the east, and whatever lay on the torn-off
  corner.

### The camp screen

The camp fills the whole window, with the world map under everything else.

- **The chosen place** has a panel at the right: what it is, its tiers, what a run there can
  still win, turns or co-op, and the button that starts the run. In co-op across browsers
  that button first opens a room, which then shows in this panel (see "Browsers"). For a place that cannot be
  played it says why: not built yet, the map before it not cleared, a rumour, or uncharted.
- **The heroes** sit round the fire in a strip along the bottom. Each card shows the hero's
  renown and Prowess, the starter kit chosen for the next run (or, during a run, what they are
  carrying), whether they are playing, and a **Set up** button.
- **Set up** opens a window over the map with everything that used to fill the middle of the
  screen: the starter kit and its re-roll, pinned items, the upgrade tree, hero settings and
  retiring the hero. Adding a hero opens a small window the same way.
- The party's heroes stand on the map at the place they are headed for.

### The campfire screen

The screen of a campfire reached in a run is the fire itself, with the party round it.

- **The scene** fills the screen: the fire in a ring of stones, seen from above and in front
  like the rest of the world, and the heroes sat in a horseshoe round the far side of it so
  every face can be seen. Two sit behind the fire facing us and one at each side, turned
  to it; a smaller party sits in the middle of the arc. They are drawn for this screen at
  about twice the detail of their sprites in the world, and each face is its own layer, so
  an expression can be given to one without redrawing them.
- **The fire is the only light.** The ground falls away into the dark, each hero is bright on
  the side turned to the flames, and everything throws its shadow away from them. What
  stands round the clearing is the place the campfire is in: tree trunks in the woods, the
  swamp and the graveyard, a wall in the cave, the temple and the crypt.
- **Each hero has a plate** beside them: their face, name, health, gold, renown this run, and
  the four things they have in hand (three active, one passive). The pack is not on it.
- **What can be done here is in the scene**, and on a bar along the bottom: the party's packs
  open a window to trade in, the merchant and his camel (at a campfire that has one, by his
  own lantern at the edge of the firelight) open his stock, the cook pot at the fire's edge
  is the shared meal, and the bar has Break camp. The thing under the pointer is ringed in gold.
- **The two windows** open over the scene, which stays lit behind them, and shut with
  Close, Escape or a click on the dark round them.
  - *The party's packs* has every hero side by side: face, name, health, gold, the four
    spaces in hand and the pack. An item is dragged from any space to any other, on the
    same hero or another, or clicked and then its new space clicked. The spaces it can go
    to are marked as soon as it is picked up; dropping it on another item swaps the two.
    The pack in the world (`Tab` or `I`) moves items the same two ways.
  - *The merchant* has his stock down one side, each thing with its price, and down the
    other side who is buying: a row for each hero with the gold they carry, and under it that
    hero's own spaces, so what was just bought can be put in hand without leaving the
    window. What the buyer cannot pay for is greyed.
- **The camp says one thing.** Above "Next:" on the bar is a single remark about how the party
  got here since the fire before: who fell and how often, who walked in nearly dead or without
  a scratch, how many lives are left, how many were beaten or that nobody was, gold picked up,
  a secret found, a conversation overheard, coming in out of the rain, the last fire of the
  map, or the cat. "Bo fell twice. Bo is not talking about it." If nothing much happened it is
  something ordinary ("Cy tells the one about the goat again."). Like the story it explains
  nothing, a hero is their name and never "he" or "she", and no remark is longer than 80
  letters. The heavier a remark the likelier it is the one said, and a run does not hear the
  same one twice while another fits. It is picked once as the camp is reached and saved with
  the run, so opening the save again shows the same words. First-draft words **(default)**.
- **A cat** comes a little nearer at each campfire of a run. At the first it is two eyes in the
  dark beyond the light. At the second it sits at the edge of the light, at the third nearer,
  and at the map's last campfire it is curled up asleep by the fire. From the third stage it
  can be stroked: it is ringed in gold under the pointer like anything else in the scene, a
  heart rises from it and it purrs. Stroking it does nothing else. It is nobody's cat, and it
  starts again from the dark on the next run. Sat up, it blinks.
- A story piece at a campfire is told over the same scene, with nothing to press in it. The cat
  is there for it too.

### Difficulty tiers

Every map has three tiers, chosen with the map at the hub: Tier 1 Adventurer,
Tier 2 Veteran, Tier 3 Legend **(default names)**.

- Clearing a map on one tier unlocks that map's next tier. Tier 1 of the next
  map still unlocks as before.
- The layout and puzzles are the same on every tier. Secrets are not: each tier
  hides its own secrets in different places (see Secrets below; map 1's marked
  tree is the one exception). Higher tiers have
  tougher monsters in larger packs, new monster variants, more traps, fewer
  heart drops, and a boss with an added attack in each phase **(default)**.
- **Tier 1 has no monster generators.** Where a den or nest would stand, one of
  the monsters it hatches stands instead. Generators appear from tier 2.
- Tier 1 of map 1 is tuned so that a brand-new party can just barely clear it
  on its first run. Tier 2 of map N is tuned about level with tier 1 of map
  N+2, and tier 3 with map N+4 **(default)**, so a party moves back and forth
  between new maps and higher tiers of old ones.
- For each tier the map screen shows what is still to be won there:
  undiscovered items as silhouettes, unclaimed secret prizes, and Prowess not
  yet earned.
- What higher tiers pay is in section 8.

The numbers as built **(default, to be tuned by playing)**. They are multipliers
on the monster table, kept in one place (`src/data/tiers.ts`):

| | Tier 1 Adventurer | Tier 2 Veteran | Tier 3 Legend |
|---|---|---|---|
| Monster and boss health | x0.8 | x1.2 | x1.5 |
| Monster and boss damage | x0.75 | x1.25 | x1.6 |
| Heart drops from monsters | x1.5 | x1 | x0.75 |
| Monster generators | none | yes | yes, hatching faster and up to 4 at once |
| Extra monsters on map 1 | none | +10 | +20, one of them a third generator |
| Optional traps | as authored | 20 points more likely | always there, and all traps hit 1 harder |
| Monster variants | none | Brood Slime, Dire Wolf (about 5 a run) | those, Bandit Marksman and Bandit Brute (about 16 a run) |
| Boss's helpers | 2 bandits at the first break | and an archer | and a brute and a marksman at the second break |
| Boss's added attacks | none | Slam | Slam and Leap |
| Clear bonus, renown per hero | 30 | 60 | 100 |
| Chests and shops | as before | lean rarer | lean rarer still |

The game as it was before tiers sat between tier 1 and tier 2: every multiplier
at 1, with generators and no extra monsters.

Built on map 1: all of the above, tier unlocks, and the camp's "to win" line
(Prowess not yet earned, unclaimed secret prizes, undiscovered items as
silhouettes, the next tier, the second pin and the extra offer).

Variants take the place of some of a tier's ordinary monsters, picked per run.
Each is the monster it grows out of in its own colours, tougher, with one trick:

| Variant | Replaces | Trick | Tiers |
|---|---|---|---|
| Brood Slime (purple, larger) | Slime | Bursts into two slimes when it dies | 2: 30% of slimes, 3: 45% |
| Dire Wolf (black, red eye) | Wolf | Lunges twice in a row before it rests | 2: 30% of wolves, 3: 45% |
| Bandit Marksman (red hood) | Archer | Looses three arrows in a fan | 3: 40% of archers |
| Bandit Brute (steel plate, larger) | Bandit | A slower, wider, longer swing; barely knocked back or stunned | 3: 30% of bandits |

The Chief's added attacks, each shown as a red circle before it lands:

- **Slam** (tiers 2 and 3): with the hero close, he winds up and a shockwave
  bursts around him. Step out of the circle.
- **Leap** (tier 3): with the hero at a distance, he jumps to where the hero
  stands and lands with a smaller shockwave. The circle follows the hero until
  just before he jumps.

Map 1's secrets by tier. A tier's secrets are sealed rock on the other tiers, all but
the marked tree, which is on every tier:

| Tier | Secret | How it opens | Prize |
|---|---|---|---|
| 1 | The hidden grove | Bomb the cracked rock | Longsword |
| 1 | Behind the crooked torch | Turn the odd torch | Dash Boots |
| 1 | Across the gap | Dash over the pit | Frost Nova, and a life shrine |
| 2 | The slab in the rock | Park the grove's stone on the plate in the trail | Emberbrand |
| 2 | Past the far lever | Hit a lever across a pit with something thrown or shot | A rare or better item |
| 3 | Beyond the cold brazier | Light a brazier across a pit with a fire bolt or a bomb | Dawnbreaker |
| 3 | Behind the wolf den | Bomb the cracked rock at the back of the den's clearing | A rare or better item, and a life shrine |
| 1, 2, 3 | Behind the marked tree | Cut the marked tree three times with a blade | None: a chest of chance |

A "rare or better item" prize is picked from the unlocked pool for the run. Like
every prize it is given once per save.

**The marked tree.** The one secret every tier has, in the same place. It is found
on each tier separately, so it counts toward each tier's secrets. One tree at the
top of the second campfire's clearing has a mark on its trunk: two pixels, and nothing else points it out (no sign, no line
from the Hermit, no aim assist, no prompt). Three cuts fell it; each cut throws a
few chips. A blade cuts: the Short Sword, Longsword, Chief's Cleaver, Emberbrand,
Dawnbreaker and the thrown Kingsplitter. Fists, the Club and the Spear do not.
The tree stands again on the next run. The grove behind it has no prize pedestal.
It holds a few pots and a chest of chance, rolled on every run:

| Chance | The chest holds |
|---|---|
| 40% | No item: 3-8 gold and a heart, a little better than a pot |
| 30% | A common item and 5-10 gold |
| 18% | An uncommon item and 8-14 gold |
| 10% | A rare item and 14-22 gold |
| 2% | A legendary item and 25-40 gold |

The item comes from the unlocked pool. A pool with nothing of the rarity that came
up gives the best it has below that. The odds are the same on every tier.
**(default odds)**

### Map 2: the Drowned Mire

Swamp into the sunken temple: seven sections, six campfires (the third, at the temple gate, is the
halfway one), a 3-phase mini-boss. Built on all three tiers. Everything marked **(default)** here
was my call and is the first thing to change if it plays wrong.

**How hard.** A map's monsters can be tougher than the monster table says: the map carries its own
multipliers, applied on top of the tier's. Map 2's are x1.22 health and x1.29 damage **(default)**,
which puts its tier 1 about halfway between map 1's tiers 1 and 2, as section "Difficulty tiers"
asks. Map 1's are x1.

**What is new underfoot.**

| Thing | Rule |
|---|---|
| Mire (shallow green water) | Walkable, at 55% speed. Monsters that cannot swim wade at 60% |
| Deep water (black in the swamp, blue in the temple) | Nothing walks or dashes across it. Shots, bombs and flyers cross |
| Rotten planks, cracked slabs | Hold for 0.6 s after the hero steps on them, then fall away for 4.5 s and come back. A hero caught on one takes trap damage and is put back on the last sound footing. Cross without stopping |
| Sluice wheels | Each turn of a wheel takes its water channel from high to low or back. At high water a channel is deep and its stone rafts can be walked on; at low water the channel is wet floor and the rafts lie at the bottom of their shafts. The water starts every turn where the map sets it, so a party can never be stranded |
| Gas vents | Breathe out a cloud for about a third of their cycle. Standing in it poisons |
| Poison | 1 damage a second for a few seconds, through armour and the moment of safety after a hit. More poison makes it last longer, not hurt more. A heart clears it; so does the end of the turn. The HP bar shows a poison mark and turns purple (it stays red when health is low) |
| Anything on foot standing where a floor falls or the water rises | Is lost. What swims (leeches, lizardfolk, the drowned, toads) is not swept away by rising water, but cannot move through deep water either: it waits there until the water drops |

**Sections.**

| # | Section | What it asks |
|---|---|---|
| 1 | The Sodden Road | Mire, toads and leeches for the first time |
| 2 | Leechwater | A lake crossed on boardwalks and rotten planks. The lever for the reed gate is on an islet reached by wading through leech water |
| 3 | The Lizard Village | Gas vents on the way in. The blue key is in the witch-doctor's hut; the temple door needs it |
| 4 | The Sunken Gate | The first wheel: drain the court to cross it. Drowned dead lie under the puddles. A lever at the far end opens a shortcut back to the temple gate for good |
| 5 | The Sluice Halls | Two waters, two moat wheels and one weir wheel. Match the carved waves to the channels and find the order. The rafts to the first wheel ride the water that bars the way out. Then a gallery of cracked slabs over a drop |
| 6 | The Ossuary | A corridor of vents, then four fires to light in the order the Penitent gives as a riddle (east, then against the sun) |
| 7 | The Drowned Sanctum | A guard room, then the Priest |

**Monsters.** Slimes and bats return as filler. Base numbers, before the map and the tier:

| Monster | HP / hit | What it does |
|---|---|---|
| Bog Toad | 11 / 4 | Sits, then leaps onto where the hero stands; a red circle shows where. Its hit poisons |
| Mire Leech | 4 / 2 | Fast in the mire, at 40% speed out of it. Comes in swarms. Its bite poisons |
| Will-o'-wisp | 6 / 4 | Flies. Drifts close, flares (a red circle), bursts, and blinks away |
| Lizardfolk Spearman | 15 / 5 | A long, narrow thrust: sidestep it. Not slowed by mire |
| Lizardfolk Shaman | 9 / 3 | Throws hexes that poison, and heals a wounded ally near it instead when there is one |
| Drowned Dead | 19 / 5 | Lies under the water until the hero is within about three tiles; only ripples show. Slow and tough; its hit slows |
| Leech Clutch, Sunken Coffin | 30, 34 | Generators (tier 2 and up) for leeches and the drowned |

Variants on the higher tiers, in the same table as map 1's (`src/data/tiers.ts`):

| Variant | Replaces | Trick | Tiers |
|---|---|---|---|
| Bloat Toad (yellow, larger) | Bog Toad | Leaves a poison cloud where it dies | 2: 30% of toads, 3: 45% |
| Grave Light (violet) | Will-o'-wisp | Its burst throws six sparks | 2: 30% of wisps, 3: 45% |
| Marsh Stalker (dark scales) | Spearman | Thrusts twice, turning between them | 3: 35% of spearmen |
| Mire Witch (white robe) | Shaman | Three hexes in a fan, and heals more | 3: 40% of shamans |

The shared roster is 64 monsters. Tier 2 adds 14 and tier 3 adds 30 (map 1 adds 10 and 20 to its 61).

**The Drowned Priest.** Where the Chief runs the hero down, the Priest keeps a spell's length away
and fights with the water. 48, 56 and 66 HP in his three phases, before the map and the tier. The
sanctum is lit for the fight: the hero sees all of it.

- **Bolts:** a fan of three (five in the last phase).
- **Geysers:** red circles, one under the hero and the rest around them, that burst after a moment.
- **The flood:** when his guard first breaks the outer ring of the sanctum goes under; at the second
  break everything does but the middle and the stone round each pillar. Flooded floor is mire.
- **Surge** (once there is a flood): every flooded tile flashes, then strikes whoever stands in it.
  Dry stone is safe. Afterwards he is spent for 1.5 s and takes half as much again.
- **Sinks:** crowded for about a second, he sinks into the floor and rises at whichever of his seven
  places is furthest away, with a splash that hurts anyone on it. He cannot be hurt while under.
- **Helpers:** two drowned at the first break; on tier 2 a shaman as well; on tier 3 a Marsh Stalker
  and a Mire Witch at the second.
- **Whirlpool** (tiers 2 and 3): opens under the hero and drags them toward its eye, which hurts.
- **Wave** (tier 3): a wall of bolts crosses the sanctum from one side with one gap three tiles
  wide, shown in green. The pillars stop it too.

**Secrets and items.** As on map 1, a tier's secrets are sealed on the other tiers.

| Tier | Secret | How it opens | Prize |
|---|---|---|---|
| 1 | The hollow in the rock | Bomb the cracked rock north of the first clearing | Wading Boots |
| 1 | Where the rafts ride | Drain the court to get through a side door, then raise the water again from inside | Antivenom Charm |
| 1 | Across the broken floor | Dash over the gap north of the gallery | Stone Skin, and a life shrine |
| 2 | Behind the tilted flame | Turn the odd torch in the wisp gallery | Tidecaller |
| 2 | The far shore | Hit a lever out on the lake with something thrown or shot | A rare or better item |
| 3 | The cold altar | Light a brazier out in the gallery's drop with a fire bolt or a bomb | Wisp Lantern |
| 3 | The witch-doctor's cache | Park the village's stone on its plate | A rare or better item, and a life shrine |

| Item | Rarity | Power | Found |
|---|---|---|---|
| Wading Boots | Uncommon, passive | Mire does not slow; floors that give way hold longer | Adventurer secret |
| Antivenom Charm | Uncommon, passive | Immune to poison | Adventurer secret |
| Stone Skin | Uncommon | 2.6 s of taking no damage and no shove, at half speed | Adventurer secret |
| Blowpipe | Uncommon | Quick darts that poison monsters | The Priest's first defeat on Adventurer |
| Fire Bolt | Uncommon | Was in the game but could not be found anywhere | The Priest's first defeat on Adventurer |
| Tidecaller | Rare | A wave that hurls back everything in front of the hero and leaves it slowed | Veteran secret |
| Leech Ring | Rare, passive | Every kill heals 1 HP | The Priest's first defeat on Veteran |
| Wisp Lantern | Legendary, passive | A caught wisp lights like a lantern and strikes the nearest monster every 1.5 s | Legend secret |
| The Drowned Crown | Legendary | Opens a whirlpool at the cursor that drags monsters in, holds them and grinds them down | The Priest's first defeat on Legend |

The Wisp Lantern costs 9 Prowess, more than one map's feats can reach: it needs feats from both maps.

**Also built with it:** the camp's map list now picks the map (the furthest open one is suggested),
two music tracks (swamp, temple), five sound effects, and two NPCs (the Old Ferryman, the Penitent).

### Map 3: Hollow Graves

Graveyard into the crypt under it: seven sections, six campfires (the third, just inside the crypt
door, is the halfway one), a 3-phase mini-boss. Built on all three tiers. Everything marked
**(default)** here was my call and is the first thing to change if it plays wrong.

**How hard.** The map's multipliers are x1.5 health and x1.67 damage **(default)**, which makes its
tier 1 the same as map 1's tier 2, as section "Difficulty tiers" asks of a map two further on.

**What is new.** Where map 2 was about footing, this map is about what will not stay dead and what
cannot be hit.

| Thing | Rule |
|---|---|
| Bones | A skeleton at 0 HP falls into a heap and gets up 4.2 s later at half health. Any hit on the heap kills it for good. It gets up only once: the second fall is final. Bones that fall while burning or to a burning blade, or to the Gravedigger's Spade, or in the Pale Lantern's light, stay down. A Gravecaller stands a heap near it back up at once, as often as it likes |
| Fresh graves | A ghoul lies under a mound of earth until a hero is within about three tiles, then bursts out and lunges |
| Wraiths | Fly through walls. A wall is no shelter from one, and a corridor is no choke point. Their touch slows |
| Shades | Nothing hurts a shade outside soul light: blows pass through it. In soul light it is an ordinary, slow monster. Its touch slows |
| Soul lamps | Lit with the interact key, or by anything that carries fire. A lamp lights about three tiles round it for 14 s (some less), gutters for the last 3 s, and can be tended to start its time again. A puzzle's lamps open it only when they all burn at once; once solved they burn for good. Every other lamp is cold again next turn |
| Open graves | Pits. Shots and flyers cross them |
| A wrong lever | Opens nothing, and the first pull of a turn brings up the dead round it |

**Sections.**

| # | Section | What it asks |
|---|---|---|
| 1 | The Lych Gate | Skeletons for the first time, wolves, and the first grave that is not asleep |
| 2 | The Paupers' Field | A timed lever on the far side of a field of open graves and sleeping ghouls lifts the gate in the hedge for 9 s |
| 3 | The Yew Walk | Gravecallers with skeletons to raise. The red key is at the Sexton's lodge to the north-east; the crypt door needs it |
| 4 | The Undercroft | The first lamps and the first shades: the hall's two lamps must burn at once to lift the west gate. A side hall of shades with a chest. Past the gate, wraiths, and a lever that opens a shortcut back to the crypt door for good |
| 5 | The Bone Galleries | Three lanes between two drops, with darts and spikes. Then four lamps round a block of tombs, 13 s each, with shades walking between them |
| 6 | The Charnel Vault | A catacomb of narrow ways that wraiths ignore. Then three brothers' tombs, each with a lever and an epitaph, and the Mourner's word that only one brother tells the truth: one lever opens the vault, the other two wake the dead |
| 7 | The Sexton's Hall | A guard room, then the Sexton |

The three epitaphs: Corwin, "The way is not through my brother Aldous's lever"; Bran, "The way is
not through my lever"; Aldous, "The way is through my brother Bran's lever". With exactly one of
them true the way can only be Aldous's lever. The rule checks work the riddle out and fail if it
stops having exactly one answer.

**Monsters.** Wolves and bats return as filler. Base numbers, before the map and the tier:

| Monster | HP / hit | What it does |
|---|---|---|
| Skeleton | 12 / 5 | Walks up and swings. Falls into a heap and gets up once |
| Ghoul | 13 / 5 | Lies in a grave until the hero is close, then lunges |
| Wraith | 6 / 4 | Flies through walls. Its touch slows |
| Shade | 14 / 5 | Slow. Cannot be hurt outside soul light. Its touch slows |
| Gravecaller | 9 / 3 | Throws curses that slow, and raises a fallen skeleton near it instead when there is one |
| Restless Grave, Spirit Urn | 32, 34 | Generators (tier 2 and up) for skeletons and wraiths |

| Variant | Replaces | Trick | Tiers |
|---|---|---|---|
| Rot Ghoul (bloated, green) | Ghoul | Its bite poisons, and it leaves a cloud where it dies | 2: 30% of ghouls, 3: 45% |
| Banshee (white, red mouth) | Wraith | Does not back off after it strikes | 2: 30% of wraiths, 3: 45% |
| Bone Knight (rusted mail) | Skeleton | Gets up after 3 s, at full health | 3: 30% of skeletons |
| Bone Prelate (black and gold) | Gravecaller | Three curses in a fan | 3: 40% of gravecallers |

The shared roster is 85 monsters. Tier 2 adds 20 and tier 3 adds 41. Every shade stands within a
short walk of a lamp; the rule checks hold the map to that.

**The Pale Sexton.** The Chief runs the hero down and the Priest keeps away; the Sexton walks,
steadily, and has to be led. 54, 62 and 74 HP in his three phases, before the map and the tier. The
hall is lit for the fight, and four soul lamps stand in it.

- **Scythe:** when the hero is close, a wide arc that cuts everyone in it.
- **Bones:** a fan of three (five in the last phase).
- **Hands:** red circles, one under each hero and the rest around the one he is after; hands come
  up through them. A hit slows.
- **The dark** (from the second phase): he draws the dark round himself for 9 s (12 s in the last
  phase) and puts out every lamp in the hall. Nothing hurts him in it and he walks a third faster.
  A lamp's light strips it: light one and lead him into it, and he reels for 2.2 s, taking half as
  much again. The light a hero carries is not enough; the Mourner's Bell is.
- **Helpers:** two skeletons at the first break; on tier 2 a gravecaller as well; on tier 3 a Bone
  Knight and a Bone Prelate at the second.
- **Reap** (tiers 2 and 3): he fades, steps out of the dark behind the hero and cuts all the way
  round. A red circle follows the hero until just before he goes.
- **Storm** (tier 3): he stands and throws bones in a turning spiral, two arms (three in the last
  phase).

**Secrets and items.** As on the other maps, a tier's secrets are sealed on the other tiers.

| Tier | Secret | How it opens | Prize |
|---|---|---|---|
| 1 | The cracked mausoleum | Bomb the cracked wall of the mausoleum north of the wolves' field | Corpse Candle |
| 1 | The sealed sepulchre | Park the chapel yard's stone on its plate | Ward Charm |
| 1 | Across the long drop | Dash over the gap south of the first gallery | Mourner's Locket, and a life shrine |
| 2 | Two flames at once | A lamp at each end of the first gallery, 8 s each: run the darts and spikes between them | Mourner's Bell |
| 2 | The plague pit | Hit the lever on the stump in the pit south of the Paupers' Field with something thrown or shot | A rare or better item |
| 3 | The lamp on the ledge | A lamp across a drop too wide to dash, in the hall of shades: light it with a fire bolt or a bomb | The Pale Lantern |
| 3 | Behind the crooked candle | Turn the odd candle on the catacomb's north wall | A rare or better item, and a life shrine |

| Item | Rarity | Power | Found |
|---|---|---|---|
| Corpse Candle | Uncommon, passive | A little soul light round the hero: shades close by can be hurt. Sees a little further | Adventurer secret |
| Ward Charm | Uncommon, passive | Nothing slows the hero, and a pane's flash on map 5 does not turn them about | Adventurer secret |
| Mourner's Locket | Uncommon, passive | Every heart heals 2 more | Adventurer secret |
| Gravedigger's Spade | Uncommon | A heavy swing with a long stun. Bones it breaks do not get up | The Sexton's first defeat on Adventurer |
| Bone Javelins | Uncommon, 10 | A throw that goes on through every monster in its path | The Sexton's first defeat on Adventurer |
| Mourner's Bell | Rare | Stuns everything near, shatters waiting bones, strips the dark from shades for 3.5 s and from the Sexton | Veteran secret |
| Reaper's Sickle | Rare | A quick, wide cut. What it kills bursts and hurts what stands near | The Sexton's first defeat on Veteran |
| The Pale Lantern | Legendary, passive | Lights like a lantern, and a wide soul light: monsters in it walk at 60%, shades can be hurt, bones that fall stay down | Legend secret |
| Harrow | Legendary | The Sexton's scythe. Cuts all the way round, and a kill readies the next sweep at once | The Sexton's first defeat on Legend |

**Also built with it:** two music tracks (graveyard, crypt), six sound effects, two NPCs (the
Gravedigger, the Mourner), and the soul lamp as a new kind of puzzle piece (`lamp` in
`src/world/mapdef.ts`), with levers that can be wrong (`ambush`).

### Map 4: Stormwatch Pass

Mountain pass into the fortress that shuts it: eight sections, seven campfires (the fourth, under
the fortress's outwork, is the halfway one), and the first full boss: four phases, in a hall 30
tiles by 26 with four pillars and a drop down each long side. Built on all three tiers. Everything marked **(default)** here was my
call and is the first thing to change if it plays wrong. The registry gave the map its name, its
country, its eight sections and its full boss; everything else in this section is **(default)**.

**How hard.** The map's multipliers are x1.83 health and x2.15 damage **(default)**, which makes its
tier 1 the same as map 2's tier 2, as section "Difficulty tiers" asks of a map two further on.

**What is new.** Map 2 was about footing and map 3 about what cannot be hit. This map is about
being moved: the wind, a ram and the Warden all put the hero somewhere they did not choose, and
most of the map has a drop beside it.

| Thing | Rule |
|---|---|
| Wind gusts | Each windy stretch blows one way, for 1.9 s in every 5.2 s, and shows pale streaks for 0.8 s before it starts. It pushes a hero at 58 px/s, against a walking speed of 72: a hero can walk into it and lose ground slowly, and one who stands still or fights is carried. It carries heroes over the edge of a drop, but not one in the middle of a dash. After a fall the wind leaves that hero alone for 1.6 s. Gusts on one ledge are out of step with the next. Monsters are not moved |
| Drops | Pits, as before: a fall costs health and puts the hero back on the lip. Shots and flyers cross them |
| Shields | A Watchman keeps its shield toward the hero it is after, and a blow from that side that would push it is turned. A blow from behind gets in, so a second hero can. It is open while it winds up a swing, recovers from one or reels. A heavy weapon (club, cleaver, the Gravedigger's Spade, either maul) is turned too but staggers it, and the next blow gets in. Frost, a wave, lightning and anything that does not push go through |
| Rams | A ram's butt throws the hero nearly twice as hard as an ordinary blow: over an edge, if there is one behind |
| Lightning | A Stormcaller does not shoot. A red ring appears where the hero stands and a bolt lands in it 0.9 s later |
| Gargoyles | Sit as statues until a hero is about three tiles off. Their eyes light a moment before they move |
| The drawbridge | Stands up over the moat until its winch is turned, then is down for good: on later turns and after a death too |

**Sections.**

| # | Section | What it asks |
|---|---|---|
| 1 | The Foothills | Rams for the first time, on a pasture with no drops, and wolves. The Shepherd warns about the wind |
| 2 | The Goat Track | Harpies and the first roost. At the outer picket, the first Watchmen, and a stone to park on a plate to lift the gate |
| 3 | The Windy Ledges | A chasm crossed on ledges, each with its own gust, and rams waiting on the wider ones |
| 4 | The Eyrie | A bowl of roosts. The postern in the fortress's outwork is locked: the red key is on a spur to the north-west, kept by a Stormcaller. The Deserter waits by the halfway fire |
| 5 | The Gatehouse | The winch in the watchtower lowers the drawbridge. A gust crosses the bridge. Inside, a hall of statues, some of which are not |
| 6 | The Barracks | A timed lever in the armoury lifts the north gate for 12 s. Past it, a passage of arrow traps and spikes |
| 7 | The Wall-Walk | Open walkways over the drop with the wind across them, Stormcallers at range and gargoyles and harpies that do not need the walkway |
| 8 | The Warden's Keep | A hall of banners with a last guard, then the Warden |

**Monsters.** Wolves and bats return as filler. Base numbers, before the map and the tier:

| Monster | HP / hit | What it does |
|---|---|---|
| Crag Ram | 11 / 4 | Lowers its head and charges. Its butt throws the hero a long way |
| Harpy | 6 / 4 | Flies over drop and crag alike and swoops to claw. Frail |
| Gargoyle | 15 / 5 | A statue until the hero is close. Flies, and does not back off after it strikes |
| Watchman | 14 / 5 | An empty suit of plate behind a tall shield. Slow |
| Stormcaller | 9 / 5 | Calls lightning down on where the hero stands |
| Harpy Roost, Armour Rack | 32, 36 | Generators (tier 2 and up) for harpies and watchmen |

| Variant | Replaces | Trick | Tiers |
|---|---|---|---|
| Thunder Ram (black, sparks on its horns) | Crag Ram | Charges twice before it rests | 2: 30% of rams, 3: 45% |
| Storm Fury (pale, a red crest) | Harpy | Does not back off after it strikes, and its claws throw the hero | 2: 30% of harpies, 3: 45% |
| Bulwark (black plate, a gilded shield) | Watchman | Slow, hard to stagger, and its swing is wide and long | 3: 30% of watchmen |
| Tempest (white robes, a golden rod) | Stormcaller | Three bolts at once: one on the hero and two beside | 3: 40% of stormcallers |

The shared roster is 85 monsters. Tier 2 adds 20 and tier 3 adds 37.

**The Storm Warden.** The first full boss: four phases, of 52, 58, 66 and 78 HP before the map and
the tier, where a mini-boss has three. The Chief is made to run into walls, the Priest is caught
spent on dry stone and the Sexton is led into the light. The Warden is fought with the pass's own
wind, and shares no attack with any of them. His hall is lit for the fight, has four pillars, and
has a drop down each of its long sides.

- **The tower shield** (first two phases): every pushed blow from the side he holds it to is turned.
  He brings it round toward the hero he is after only slowly, so a second hero can get behind him,
  and one hero can while he is busy. He is open while he swings it and while he recovers. What does
  not push goes through, as with a Watchman.
- **Shield bash:** when a hero is close he swings the shield at them. It does half his harm and
  throws the hero further than a ram does: toward a drop, if one is behind. It is narrow, and he is
  open for about a second after it.
- **The gale:** he plants his feet and calls the wind across the hall, east or west. Streaks show
  for 1.1 s, then it blows for 3.4 s and pushes as a gust on the ledges does: it can be walked
  against, and a whole blow carries an idle hero about eleven tiles, which is over the edge from
  most of the downwind half of the hall and never from the upwind half. The six tiles downwind of
  a pillar are calm. While he has the shield he must set it to the wind and cannot turn until it
  drops: his back is open, and the three tiles behind him are calm too. This is the opening the
  fight is built round. In the first two phases the wind sends the hero the long way across the
  hall, so it takes a throw or a walk downwind to go over; later it blows either way.
- **Floor lightning:** a line from him through the hero to the first wall or pillar, marked for
  0.9 s and fixed for the last 0.3 s. Once in the first phase, twice running from the second, three
  times in the last. A pillar stops it.
- **The shield goes** at the second break. From then on nothing is turned, he keeps his feet in his
  own gale and goes on fighting through it, and two things are added. **The maul:** his close attack
  is now a narrow overhead blow, and lightning runs on from where it lands to the wall. **The
  cross:** lightning along a whole row and a whole column through where the hero stands.
- **The storm comes in** at the third break: every 3.6 s it strikes the pillar nearest a hero, with
  1.2 s of warning, and for 4.2 s that pillar shocks whoever stands within about two tiles of it.
  The nearest shelter from the gale is now the one that bites.
- **Helpers:** two Watchmen at the first break; on tier 2 a Stormcaller as well, and two Harpies at
  the third; on tier 3 a Bulwark and a Tempest at the second and two Storm Furies at the third.
- **The wind veers** (tiers 2 and 3): halfway through, the gale drops for 0.6 s and comes back the
  other way. Behind the shield he turns about with it.
- **Live lines** (tier 3): a line his lightning has run along stays live for 2.4 s, a fence across
  the hall that hurts whoever crosses it.

When the hall seals he says "None pass. None ever have." The party's trophy at camp is his riven
shield.

**Secrets and items.** As on the other maps, a tier's secrets are sealed on the other tiers.

| Tier | Secret | How it opens | Prize |
|---|---|---|---|
| 1 | The shepherds' cache | Bomb the cracked rock east of the track, on the climb out of the pasture | Iron Crampons |
| 1 | Behind the crooked torch | Turn the odd torch on the barracks hall's north wall | Grounding Charm |
| 1 | Across the gap | Dash over the gap north of the first landing on the Windy Ledges | Tailwind Cloak |
| 2 | The far turret | A turret north of the wall-walk with a drawbridge of its own. Its winch stands on a stump of wall out in the drop: hit it with something thrown or shot | Storm Rod |
| 2 | The bricked-up cell | Bomb the cracked wall on the south side of the gatehouse hall | A rare or better item |
| 3 | Behind the bent torch | Turn the bent torch on the north wall of the hall of banners | Eye of the Storm |
| 3 | The goat's leap | Dash over the gap south of the rams' landing on the Windy Ledges | A rare or better item, and a life shrine |

| Item | Rarity | Power | Found |
|---|---|---|---|
| Iron Crampons | Uncommon, passive | The wind cannot move the hero, and a blow throws them half as far | Adventurer secret |
| Grounding Charm | Uncommon, passive | Lightning does half its harm | Adventurer secret |
| Tailwind Cloak | Uncommon, passive | Walks a tenth faster | Adventurer secret |
| Watch Halberd | Uncommon | A long cut that reaches a fifth further than a longsword, in a narrower arc | The Warden's first defeat on Adventurer |
| Watch Maul | Uncommon | A crushing blow that staggers what it hits, shield or no shield. Held to full charge it shakes the ground | The Warden's first defeat on Adventurer |
| Storm Rod | Rare | Calls a bolt down at the cursor. It strikes through any guard and stuns | Veteran secret |
| Storm Mantle | Rare, passive | Whatever hurts the hero, lightning answers: everything standing near is struck | The Warden's first defeat on Veteran |
| Eye of the Storm | Legendary, passive | Every fourth blow landed calls lightning on what was struck, and it leaps on to two more monsters | Legend secret |
| Stormbreaker | Legendary | The Warden's maul. Every blow shakes the ground where it lands. Held to full charge, a thunderclap all the way round | The Warden's first defeat on Legend |

**Also built with it:** two music tracks (pass, fortress) and a gust sound, two NPCs (the Shepherd,
the Deserter), three elites (Thunderhorn, the Gale Matriarch, the Watch Captain), eight overheard
garrison conversations, a cairn and a storm-only split pine to discover, the pennants on the pine at
the trailhead as the map's landmark, and two new kinds of map piece (`gust` and `bridge` in
`src/world/mapdef.ts`). The map takes part in everything the first three do: errands, practice,
monster tempers, small life, the camp screen and the atlas.

### Map 5: The Scoured Waste

A desert scoured to glass, into the mausoleum of mirrors at the end of it: eight sections, seven
campfires (the fourth, inside the mausoleum's door, is the halfway one), and a mini-boss in a hall
24 tiles by 22 with four pillars. Built on all three tiers. The registry gave the map its name, its
country and its eight sections. The theme, glass and mirrors, was chosen on 2026-12-21 from three
that were offered; everything else in this section is **(default)**.

**What it is not.** The theme was picked to be unlike the four maps before it, so the map leaves
out what a desert tomb usually has. There are no undead: no mummies and no skeleton king. No
sandstorm pushes anyone (map 4 has the wind), no quicksand slows anyone (map 2 has the bog), nothing
rises and sinks (the Sunken Bell has the tide), no statue wakes (map 4 has gargoyles) and nothing
waits buried until a hero is close (map 3 has rising hands). It is played in full daylight, where
maps 2 to 4 are at dusk or at night.

**How hard.** The map's multipliers are x2.25 health and x2.78 damage **(default)**, which makes its
tier 1 the same as map 3's tier 2, as section "Difficulty tiers" asks of a map two further on.

**What is new.** Map 2 was about footing, map 3 about what cannot be hit and map 4 about being
moved. This map is about angles: where a shot goes after it lands, where the light goes after a
mirror, and where the other one of you goes when you take a step.

**Nothing here fights like anything elsewhere.** No monster of maps 1 to 4 or of the Sunken Bell
is on this map, and none of this map's monsters swings, lunges, shoots, leaps, swims or flies at a
hero. Each has one way of fighting that no other map has (see "Monsters" below). The first
version of the map had bats as filler and four monsters that attacked like older ones under new
art; all five were taken out or rebuilt on 2026-12-21.

| Thing | Rule |
|---|---|
| Rebounds | A shot that meets glass is thrown back off it like a ball off a cushion and flies on: glass dunes and spires in the waste, every wall of the mausoleum. A hero's shot rebounds up to three times, and a rebounded shot still hurts whatever it reaches. No monster of this map shoots: the only other things that rebound are the Regent's sliver and his discs. Rock and dressed stone stop a shot as they always have |
| Sunbeams | A lens in a wall throws a beam of sunlight in a straight line until it meets a wall or an object. A beam burns a hero standing in it (1 every 0.45 s before the map and the tier) and a monster three times as hard |
| Mirrors | A mirror on a pivot turns a beam a quarter turn. A hero beside one turns it by hand to lie the other way. Nothing ranged is needed. Mirrors turn back at the start of each turn |
| Seals | A sun seal in the floor lights while a beam lies on it. When all of a door's seals are lit at once the door opens for good: on later turns and after a death too |
| Looking-glasses | The first hero to come within 4.5 tiles of a standing glass, and in sight of it, has their reflection step out of it. It takes every step they take, mirrored the way that glass mirrors: left for right, up for down, or both. No blow touches it and its touch hurts. Walls stop it; a drop does not: it walks off the edge and is gone, and so do raised spikes and a sunbeam end it. It also goes if it is led 9 tiles from its glass or its hero goes 13 tiles away. A glass lets another out 2.6 s later |
| Twin plates | A plate with two footprints answers only to a reflection's weight. Its door then stays open for good. The reflection has to be walked there by walking somewhere else |

The main way through never needs a ranged item, a bomb or a dash. Each beam puzzle can be solved by
turning mirrors by hand, and each twin plate by walking: the map validator proves both for every
tier (it tries every way the mirrors can lie, and walks hero and reflection together).

**Sections.**

| # | Section | What it asks |
|---|---|---|
| 1 | The Glass Road | Scarabs rolling in swarms, and the first glass to shoot at. The Glass-seller explains rebounds, and that a scarab is read off the walls |
| 2 | The Singing Dunes | Glaziers among glass dunes: a dune between hero and glazier puts its spot out, and a hero's own miss comes back off one. The Sun Court: one lens, one mirror, one seal |
| 3 | The Shattered Flat | Shardlings ringing heroes in on a flat full of holes, and the first looking-glasses. The twin court: one glass, one plate |
| 4 | The Sun Gate | The mausoleum's door is locked: the red key is down a canyon to the south-west, kept by Pane Bearers. The Polisher waits by the halfway fire inside |
| 5 | The Hall of Faces | A hall of kilns. In its chapel two lenses, three mirrors and two seals, lit together |
| 6 | The Gallery of Selves | A long room crossed by a beam with a glass at each end, then a room where the reflection must be walked round a pit to its plate |
| 7 | The Light Well | A pit lit from above. Three beams fall down it and three mirrors on piers turn them onto three seals. Scarabs roll along the piers |
| 8 | The Regent's Chamber | A guard room with a last kiln, then the Regent |

**Monsters.** Every one is new to this map, and so is the way each fights. Base numbers, before
the map and the tier:

| Monster | HP / hit | How it fights | How it is beaten |
|---|---|---|---|
| Glass Scarab | 5 / 3 | Rolls itself into a ball and goes in a straight line, faster than a hero walks (96 px/s against 72). It is thrown back off every wall and pit edge like a shot off glass, and only there does it bend toward its quarry. Its touch cuts. Never alone | Watch the walls, not the scarab. After three walls, or a long roll, it lies unrolled for 0.7 s |
| Shardling | 12 / 4 | Never comes at a hero and never strikes one. It walks round its quarry a little over two tiles out, drawing the ring in, and sheds a shard every 9 px. A shard cuts whoever steps on it, once, and lies 3.4 s | Break it before the ring closes, or walk out where the ring is oldest. Its body does no harm |
| Glazier | 9 / 4 | Stands off, up to 7.5 tiles, and gathers a spot of light beside its quarry for 0.65 s. The spot then walks after them, slower than a hero (56 px/s), and burns whoever stands in it for half a hit every 0.6 s, for 3.2 s | Keep moving. The spot goes out if the glazier is staggered or killed, or loses sight of it: a dune or a pillar will do |
| Pane Bearer | 14 / 3 | Its pane sends back every shot, from any side, at whoever loosed it. Within 3.6 tiles the pane glints for 0.72 s and then flashes: every hero within 4.5 tiles, in sight and looking at it, is hurt and has left for right for 2.4 s | Look away from the glint (turn the hero's back, or put the cursor behind them). One blow breaks the pane and does no more. Without it the bearer has no attack at all, and keeps away |
| Reflection | - / 4 | Steps out of a looking-glass (see above). Cannot be hit | Walk it into a pit, spikes or a beam |
| Scarab Burrow, Annealing Kiln | 34, 38 | Generators (tier 2 and up) for scarabs and shardlings. They do not attack | As on every map |

What each of these is not: a scarab does not weave toward a hero, hop or lunge; a shardling has
no swing and leaves nothing when it dies; a glazier throws nothing; a bearer's pane has no front
or back and it has no blow of its own. A hero with left for right still aims and strikes where
they mean to: only their walking is turned about. A Ward Charm keeps a hero from being turned.

| Variant | Replaces | Trick | Tiers |
|---|---|---|---|
| Mirror Scarab (a shell of mirror) | Glass Scarab | Shots glance off it and fly on: it takes a blow | 2: 30% of scarabs, 3: 45% |
| Prism (clear glass) | Shardling | What it sheds does not fade while it stands (up to 64 shards). Break the prism and its whole wake goes with it | 2: 30% of shardlings, 3: 45% |
| Master Glazier | Glazier | Two spots at once, one from either side of its quarry | 3: 40% of glaziers |
| Mirror Knight | Pane Bearer | Its pane takes two blows. Whoever its flash catches it changes places with | 3: 30% of bearers |
| Inversion | Reflection | Mirrors both ways at once. Stands in the Legend secret's glass and in two of the gallery's on Legend | 3 |

The three elites change these rules and nothing else: the Royal Scarab rolls 30% faster and cuts
1 deeper, the Annealed Shardling walks 15% faster and its shards lie twice as long, and the
Gaffer's spot walks 20% faster and lasts a quarter longer.

The shared roster is 93 monsters. Tier 2 adds 22 and tier 3 adds 20.

**The Silvered Regent.** A mini-boss: three phases, of 56, 66 and 78 HP before the map and the
tier. The Chief is made to run into walls, the Priest is caught spent on dry stone, the Sexton is
led into the light, the Warden is fought with his own wind and the Bell is fought by counting. The
Regent is fought with the hero's own reflection, and shares no attack with any of them. His hall
is lit for the fight and has four pillars, each two tiles square and faced with mirror.

- **Where he stands:** he never comes for the party. A line of studs on the floor marks the seam
  of his hall, and he stands where the hero he is after would be seen in a mirror laid along it,
  and walks to keep there, a little slower than a hero walks (46, 54 and 62 px/s by phase against
  72). A small ring on the floor shows the place. Moving the hero is how he is moved.
- **He never strikes first.** Every blow that lands on him he gives back about half a second later
  (0.48, 0.42 and 0.36 s by phase): a cut toward where a close blow came from, or a sliver back
  along the line of a shot. Strike, then be somewhere else. Blows landed while he is already
  answering, or just after, are not answered again.
- **Discs:** what he does of his own accord. Every 4.2 s (3.6, then 3.0) he throws one disc of
  mirror glass (two, then three), never straight at the hero. They fly slowly, rebound off every
  wall and pillar four times (five, then six) and hurt whoever they cross.
- **The opening:** a disc that has rebounded at least once breaks on him if it reaches him, and he
  reels for 2.6 s, taking half as much again from every blow and answering none. So the way to
  open him is to read a disc off the walls and stand where the mirror puts him in its way.
- **The seam turns** at each break. First it runs down the hall and he is left where the hero is
  right. Then it runs across, and he is below where the hero is above. Last it is a ring about the
  middle of the hall, and he stands opposite the hero through it, both ways at once.
- **No lines, no arcs, no circles on the floor.** His two wind-ups show only on him: a ring closing
  on his raised hand, silver for a disc and red for a blow given back. Where a cut lands is where
  the blow came from, and where a disc goes is read once it is in the air.
- **Helpers:** two Shardlings at the first break; on tiers 2 and 3 a Glazier as well; on tier 3 a
  Mirror Knight and a Master Glazier at the second.
- **Split discs** (tiers 2 and 3): a disc breaks in two at its first rebound and the halves part.
- **The turning seam** (tier 3): every 9 s the seam swings round to the next way it can lie. The
  new seam blinks in gold over the old for 1.3 s first, and he walks to his new place.

When the hall seals he says "There you are. And here am I." and every mirror in it catches the
light. The party's trophy at camp is his hand mirror.

**Secrets and items.** As on the other maps, a tier's secrets are sealed on the other tiers.

| Tier | Secret | How it opens | Prize |
|---|---|---|---|
| 1 | The hollow dune | Bomb the cracked glass on the north side of the first glass field | Smoked Lenses |
| 1 | Behind the tilted lamp | Turn the odd lamp on the guard room's north wall, before the Regent | Skipping Stone |
| 1 | The seal nobody lit | A third seal lies under the chapel's south wall. Three turns of its mirrors bring a beam to it | Glazier's Apron |
| 2 | Round the corner | A ledge across a sinkhole north of the road to the Sun Gate. The winch for its bridge stands up a chimney in the glass, where no straight shot reaches: rebound one | Sun Lens |
| 2 | The blind mirror | Bomb the cracked mirror on the south wall of the gallery's long room | A rare or better item |
| 3 | Where only the other stands | A chamber east of the gallery with a glass that mirrors both ways. Walk the Inversion round a pit to its plate | The Second Self |
| 3 | The islet in the well | Dash over the gap to the islet between two piers of the Light Well | A rare or better item, and a life shrine |

| Item | Rarity | Power | Found |
|---|---|---|---|
| Smoked Lenses | Uncommon, passive | A sunbeam does half its harm, and so does a glazier's burning spot | Adventurer secret |
| Skipping Stone | Uncommon, passive | The hero's shots rebound once off any wall, not only off glass | Adventurer secret |
| Glazier's Apron | Uncommon, passive | Glass cuts half as deep: shards underfoot, a rolling scarab, a pane's flash, slivers, discs and a reflection's touch | Adventurer secret |
| Shard Fan | Uncommon | Throws three slivers in a fan. Each rebounds off glass, and once off any other wall | The Regent's first defeat on Adventurer |
| Glasscutter | Uncommon | A thin, quick blade that cuts through a shield or a pane as if neither were there | The Regent's first defeat on Adventurer |
| Sun Lens | Rare | Throws a beam of light toward the cursor. It burns everything along it, turns at a mirror and is thrown back once off glass | Veteran secret |
| Mirror Mail | Rare, passive | Every few seconds, the first shot to reach the hero is thrown straight back the way it came | The Regent's first defeat on Veteran |
| The Second Self | Legendary, passive | Every blow the hero lands, their reflection lands again a beat later for half as much. Nothing answers the second blow: not the Regent either | Legend secret |
| The Regent's Disc | Legendary | A disc of mirror glass that cuts through every monster in its path and rebounds off any wall six times | The Regent's first defeat on Legend |

**Also built with it:** two music tracks (waste, mausoleum: the second is the first one's tune
turned upside down and played against itself) with the air under each, and three sounds (a chime,
a mirror turning, a seal lighting); two NPCs (the Glass-seller, the Polisher); three elites (the
Royal Scarab, the Annealed Shardling, the Gaffer); eight overheard conversations in a new voice
(`veiled`: the mausoleum's glassworkers, who speak of smudges and of who looked back); a figure of
blown glass by the road to discover; and five new kinds of map piece (`lens`, `mirror`, `seal`,
`glass` and the twin `plate` in `src/world/mapdef.ts`, traced by `src/world/beam.ts`). How the
map's monsters fight is in `src/game/glassfolk.ts`. The map
takes part in everything the first four do: errands, practice, monster tempers, small life, the
camp screen and the atlas.

### The Sunken Bell

The first hidden place with a map: the drowned harbour town the Mire's temple once served. The sea
took the streets and left the roofs, and the bell in the harbour tower still rings. Four sections,
three campfires (the second, on the fish quay, is the halfway one and has the merchant), a 3-phase
mini-boss. Built on all three tiers. It is found by clearing the Drowned Mire on Veteran, and it is
off the road: clearing it opens nothing further. Everything marked **(default)** here was my call.

**How hard.** x1.3 health and x1.36 damage **(default)**, between map 2 and map 3, since the party
that finds it has just cleared map 2's second tier.

**What is new.** The party goes by boat. Most of the map is water, and the land is sandbars, one
market island, a wreck and the bell rock.

| Thing | Rule |
|---|---|
| The skiff | A hero who steps off the end of a jetty onto the sea is in a small wooden boat and rows; stepping back onto a jetty lands them. There is no key for it. Rowing is at 90% of walking pace. A hero afloat fights as on land |
| Jetties | Planks. The only place where sea and land meet: a skiff cannot be run up a beach, a roof or a rock, and a hero cannot wade out from the sand. Ground within a tile of the planks counts as the jetty's foot, so a hero walking the edge of the planks, or knocked off beside them, still steps ashore |
| The sound | Deep water close in to land and between the roofs. The skiff goes anywhere on it |
| The open sea | The swell past the sound. Nothing crosses it; it is the edge of the map |
| Shoals | Ankle-deep water over sand. Walked through slowly, like the Mire's bog. A skiff grounds on it: shoals are land |
| Roofs | The drowned town's roofs stand out of the water as walls, with the streets between them as channels. Some have a loft or a chapel roof to land on, reached by an alley |
| Reefs | Rocks awash. Walls to the skiff and to anything in the water; shots and flyers cross them |

**Sections.**

| # | Section | What it asks |
|---|---|---|
| 1 | The Strand | A beach with the Old Ferryman and the first jetty. Crabs on the sand (and, from tier 2, drowned in the shoal), then the roads: open water with eels, gulls off a rock, and a bar to land on |
| 2 | The Drowned Street | Fish Street, rowed between two blocks of roofs, with gulls on the ridges. The cooper's loft and the chapel roof are side landings; the lever on the chapel roof lifts the boom across the harbour wall. Then the market island and the fish quay |
| 3 | The Old Harbour | The widest water and the most eels. The red key is in the wreck to the west; the belfry door on the bell rock, to the east, needs it |
| 4 | The Belfry | A hall of drowned, the stair, then the bell |

**Monsters.** Drowned, wisps and bats return from the Mire. Base numbers, before the map and the tier:

| Monster | HP / hit | What it does |
|---|---|---|
| Gull | 5 / 3 | Flies. Fast, weak, and crosses roofs and reefs |
| Crab | 12 / 5 | Scuttles and lunges. At home on sand, shoal and sea alike |
| Eel | 7 / 4 | Lives in the sea and never leaves it. A hero on a jetty or the sand is out of its reach; a hero in a skiff is not |

The validator holds every eel to the sea and every other spawn off it, and walks the map as a
hero with a skiff would: each campfire must be reachable from the last, and no secret without
its trick.

**The Bell.** The Chief runs the hero down, the Priest keeps away and the Sexton walks. The Bell
hangs in its frame in the middle of the belfry and never moves or aims. 50, 58
and 68 HP in its three phases, before the map and the tier. The belfry is lit for the fight.

- **Strokes:** every blow that lands rings it, a note higher each time, and a pip lights over the
  frame. Blows closer together than a fifth of a second count as one.
- **The toll:** on the fourth stroke (the third, in the last phase) the Bell answers. The half of
  the belfry the hero stands in, west or east of the Bell, turns red, with a chalk line a little
  past the Bell, and 1.1 s later the toll fills it. It hurts and throws the hero back. The answer
  is to count, strike the fourth blow and get round to the other side. Left alone for 6 s it
  tolls anyway, so standing off is no rest.
- **Twice** (from the second phase): having tolled one half it tolls the other just under a second
  later. The second half is outlined while the first is red, so the hero crosses and crosses back.
- **Gulls** (from the second phase): each toll startles a gull down from the rafters, up to a few
  at a time.
- **Helpers:** a drowned and a crab climb the stair at the first break; tiers 2 and 3 send a second
  drowned with them, and tier 3 a crab and a drowned more at the second break.
- **Echo** (tiers 2 and 3): the half that tolled last sounds once more, a little softer, so the
  side that was just crossed into is wrong once.
- **Peal** (tier 3): the four quarters of the belfry one after another, clockwise, starting with
  the quarter after the hero's and ending on the hero's own. It is walked round ahead of.

Nothing else in the game is fought by counting, nothing else is rooted, and no other warning is a
half or a quarter of the room. The Warden's cross is two strips through where the hero stands; the
peal's quarters are whole areas of floor, fixed on the Bell.

**Secrets.** As on the other maps, a tier's secrets are sealed on the other tiers. Each holds a
rare or better item, once per save.

| Tier | Secret | How it opens |
|---|---|---|
| 1 | The custom house strongroom | Bomb the cracked wall on the south side of the custom house, on the market island |
| 1 | The lee of the far rock | A lever on a rock in the south-east of the harbour, behind the reef: pull it from the skiff, and the cellar at the far south-west opens |
| 2 | The cold beacon | Light the beacon on its rock in the roads, from the skiff; the vault north of the crossing opens |
| 3 | The ringers' cupboard | Bomb the cracked wall on the belfry stair |

**Also built with it:** the skiff and the rule that carries it (`heroBlocked` in
`src/game/world.ts`), a `shore` zone for the map builder, the camp's beach when a run rests here,
and the bell's own notes. Two music tracks, each with the air of its place under it: `harbour`
outside, a slow boat song that rocks two pulls to the bar, over swell, lapping, far gulls and
creaking timber; and `belfry` in the tower, which is change ringing: six bells rung in rounds, then
plain hunt, each bell moving one place a row until after twelve rows they come round, over the hum
of the Bell below. Both are in keys that hold the Bell's four stroke notes, so a blow in the hall
is in tune with what is playing. It has no item of its own, and the road's visitors, events and
veterans do not come here yet.

### Inside a section

- **Scrolling:** the area is larger than the screen and the camera follows the hero.
- **Fog of war.** Visible ground keeps its colours. Explored ground fades to a cool,
  muted picture with warm embers at discovered, burning fires. Unexplored ground
  stays dark. The edge drifts and wisps clear as new ground comes into view.
  Reduced motion holds the edge still and clears it immediately. Monsters still
  require sight and light gear still widens the radius.
- **Wide daylight view.** The pause menu offers each player a camera that shows
  12.5% more width and height under the open sky by day. It starts off. Interiors,
  dusk and night keep the usual framing. The setting never changes sight or exploration.
- **Puzzles on the main path:** switches and pressure plates (pushed blocks,
  timed doors, ranged switches), coloured keys and locked doors, pattern and
  riddle rooms (torch order, floor patterns, NPC riddles). Solved puzzles stay
  solved for the rest of the run.
- **Secrets, off the main path:** cracked walls for bombs, gaps for a dash, dark
  rooms for a light, hidden switches. The first time a secret is found on a save
  it pays a prize: a guaranteed rare or better item or an item-pool discovery,
  shown on a pedestal. Found again in later runs, the pedestal is empty and
  whatever else is in the room (a chest, pots) is ordinary loot. Finding a
  secret pays a little renown on every run. Each
  tier has its own secrets: about as many as tier 1, hidden in different places
  and opened in different ways, so knowing where tier 1's secrets are does not
  give away tier 2's. Each pays its own first-time prize, and found secrets are
  recorded per tier. Life shrines work on every run. Nothing required is ever locked behind a
  specific item.
- **NPCs:** rare, a few lines of dialogue each: hints, riddles, a merchant.

## 7. Economy

- **Gold** drops from monsters, pots and chests and belongs to the hero who
  picks it up.
- **Merchants** stand at some checkpoints and sell gear, limited-use items,
  one-run stat charms and healing.
- **Hearts** drop occasionally from monsters and breakables.
- At the end of a run each hero's remaining gold converts to that hero's meta
  currency, renown, with bonuses for secrets found and boss phases broken, and a
  clear bonus that grows with the tier. **(default)**
- Renown buys permanent upgrades and starter kit re-rolls. It does not buy kit
  items: those are paid with Prowess (section 8).

## 8. Meta-progression

| What | Owned by | How |
|---|---|---|
| Upgrade tree: 23 permanent upgrades in four paths (see below) | Each hero | Bought at the hub with renown |
| Prowess | Each hero | Earned by first-time achievements, never bought. Full again before every run |
| Starter kit | Each hero, per run | Chosen from six offered items plus the hero's pinned item and paid with Prowess (see below); not kept |
| Item pool | Save file | Grows from boss kills, first-time secret prizes and tier discoveries |
| Map knowledge: found secrets (per tier), open shortcuts, bestiary | Save file | Recorded on discovery; shortcuts stay open in later runs on every tier |
| Map and tier unlocks | Save file | Beat a map to unlock the next map and that map's next tier |

### Prowess and the starter kit

Prowess measures what a hero has achieved. It is a budget, not a purse: it is
full before every run, it pays for that run's starter kit, and whatever is not
used is simply left over. Renown is for the upgrade tree, so a kit never
competes with a permanent upgrade.

- **Starting Prowess:** 3 **(default)**, enough for one uncommon item or two
  cheap commons.
- **Earning more:** +1 each, once per hero, for the heroes in the party when it
  happens. That is 43 at most. Achievements are the only source.
  - Reaching the halfway campfire of a map for the first time (8 in all).
  - Clearing a map on a tier for the first time (24).
  - Finishing a map without that hero dying (8).
- **Item prices** go by rarity **(default)**: common 1-2, uncommon 3-4, rare
  5-7, legendary 8-10. A hero who discovers a strong item early can still find
  it in chests and shops, but cannot start a run with it until their Prowess
  reaches its price.

**The offer.** Before each run every hero is offered six items from the unlocked
pool, drawn by role so that every slot can be filled:

| Offers | Role |
|---|---|
| 2 | Reusable weapons |
| 2 | Other active items: defence, tools, limited-use |
| 2 | Passives |

- The hero takes up to three active items and one passive, within their Prowess.
- **Pinned item:** each hero pins one item from the pool as their signature. It
  is always available on top of the six offers, at its normal price. The pin can
  be changed at the hub between runs.
- **New discoveries:** an item discovered in the last run is guaranteed a place
  in every hero's next offer and is marked as new.
- **Re-rolls:** any hero may redraw their six offers for renown: 10, then 20,
  then 40, doubling each time and starting again at 10 after the run
  **(default prices)**. The pinned item is not redrawn.
- The offer depends only on the save, the run number, the hero and the number
  of re-rolls, so reloading cannot change it.
- The short sword every hero starts with is free and separate: it takes the
  first active slot the kit leaves empty, or the pack.

### Tier rewards

The reward for a harder tier is a larger pool of better items to start runs
with, and the Prowess to afford them.

| Reward | Detail |
|---|---|
| Item discoveries | Tiers 2 and 3 of each map each hold 1-2 items found nowhere else, mostly rare and legendary **(default)**. They come from the boss's first defeat on that tier and from that tier's first-time secret prizes. Once discovered, an item joins the save's pool for kits, chests and shops on every map and tier |
| Prowess | +1 for each first clear, as above |
| Kit power | The first tier 2 clear of any map gives every hero on the save a second pinned item; the first tier 3 clear adds one more offer **(default)** |
| In-run loot | Chests and shops lean toward rarer items on higher tiers, and the clear bonus is larger |

Built: all of it. On map 1 each higher tier holds two items found nowhere
else, one on a secret's pedestal and one from the Chief's first defeat there.
Legendary items cost 8 Prowess, the most a hero can reach with one map built.

### Upgrade tree

Each hero has their own tree. An upgrade opens once the upgrade it grows from
reaches the level shown; five are open from the start. Nothing is exclusive and
nothing is refunded. An upgrade a hero already owns stays open whatever the tree
says.

| Path | Upgrade | Levels | Each level | Opens at |
|---|---|---|---|---|
| Body | Vitality | 5 | +4 max HP | start |
| | Hearty | 3 | Hearts heal +1 HP | Vitality 1 |
| | Thick Skin | 3 | +0.15s invulnerability after a hit | Vitality 2 |
| | Trap Sense | 2 | -1 damage from spikes and arrow traps (never below 1) | Thick Skin 1 |
| | Second Wind | 2 | +1 party life each run | Vitality 3 |
| Arms | Might | 5 | +15% damage | start |
| | Heavy Blows | 2 | +25% melee knockback | Might 1 |
| | Giant Slayer | 3 | +10% damage to bosses and monster generators | Heavy Blows 2 |
| | Quick Hands | 3 | -6% cooldowns | Might 2 |
| | Packrat | 3 | +20% uses on knives, bombs and scrolls | Might 1 |
| | Deep Quiver | 3 | +12 arrows on a new bow, +3% arrow pile chance | Packrat 1 |
| Scout | Swiftness | 3 | +5% move speed | start |
| | Long Reach | 2 | Pickups fly to the hero from further away | Swiftness 1 |
| | Opening Strike | 2 | +25% damage to monsters that have not noticed the hero | Swiftness 2 |
| | Keen Eyes | 3 | +1 light radius | start |
| | Treasure Nose | 1 | A chime within 7 tiles of an undiscovered secret | Keen Eyes 2 |
| | Cartographer | 1 | The party starts with everything explored on this map in earlier runs | Keen Eyes 3 |
| Trade | Fortune | 3 | +15% gold found | start |
| | Pocket Change | 3 | Start each run with +15 gold (never converts to renown) | Fortune 1 |
| | Haggler | 3 | -8% merchant prices | Fortune 2 |
| | Quartermaster | 3 | -15% starter kit re-roll cost **(default)** | Fortune 1 |
| | Wider Offer | 1 | A seventh starter kit offer, of any role | Quartermaster 2 |
| | Second Look | 1 | The first starter kit re-roll before each run is free | Wider Offer 1 |

Deliberately left out of the tree: more healing at campfires than the rest every
party gets, bonus renown, a death-saving upgrade, a bigger backpack, and
Prowess, which is earned and never bought.

Difficulty target: a brand-new party, each hero with a short sword and a
3-Prowess starter kit, should just barely clear tier 1 of map 1 on its first
run. (Before tiers the target was to run out of lives around the middle and
clear on the second or third run; that level now sits between tiers 1 and 2.)
Tier 1 of map N is tuned for heroes carrying roughly N-1 maps' worth of
upgrades, so map 2 is close to impossible on a first run.

## 9. Saving

- Three save files in browser storage. Each holds up to 4 named heroes, the
  item pool, map knowledge, unlocks, the story pieces heard, and any run in progress.
- Autosave at every checkpoint and at the hub. Closing the browser mid-section
  resumes from the last checkpoint with the same player's turn.
- Export a save to a file and import it again, for backup or another computer.
- In co-op across browsers the run lives in the host's save. Nothing is stored
  in a joined player's browser.

## 10. Presentation

- **Art:** original pixel art authored in code. 16x16 tiles and sprites, a
  limited retro palette per map theme, 4 facing directions for heroes and
  monsters **(default)**.
- **View:** low internal resolution (about 384x216) scaled up by whole numbers
  for crisp pixels **(default)**.
- **Feel:** small movements answer what happens, and none of them changes a rule. A struck
  monster flattens for a moment, a slime leaves the ground as it hops and squashes as it lands,
  a wolf bunches before it springs, and a beaten monster bursts into puffs and stars. Coins and
  hearts hop as they drop, chests and pots spring when opened, damage numbers land big and
  settle. A weapon a hero keeps hold of is seen in their hand for as long as a blow lasts: a
  blade crosses its arc and leaves a smear behind it, coming back the other way if the next
  swing follows soon; a club or the cleaver swings past the end of its arc and knocks dust from
  the ground; the spear goes straight out; fists jab one after the other; a bow springs as it
  lets go, and a blowpipe puffs. A thrown knife, a thrown axe or a bolt of fire is in the air
  the moment the button is pressed, so nothing is drawn in the hand for those. The hero leans
  into each blow and each throw, and rocks back from a bowshot. A light weapon's blow still lands
  the moment the button is pressed, so its picture starts with the blade already at the middle of
  its arc, and everything after is follow-through. A weapon with a wind-up (section 5) is seen
  drawn back first: held behind the hero, or the bow bent with its arrow on the string. While a
  charge fills it trembles, motes are drawn in to it and a ring closes on the hero, and at full
  it flashes. A full-charge blow leaves a gold smear, more dust and a shake of the screen. Sparks fly from whatever is struck, in the weapon's
  own colours: pale steel, wood chips, embers from Emberbrand, motes of light from Dawnbreaker.
  Those two also shed their colours as they swing, and every shot a hero looses leaves a thin
  trail in the air. The Short Sword cuts a thin silver crescent, the Longsword a wider one.
  Both glint at the leading edge. The Club flattens foes briefly, the Cleaver throws chips and
  the Spade leaves a fading furrow on dusty ground. The Spear flashes at full reach. The War
  Bow trembles and sends out a pressure ring. Emberbrand's embers linger and Dawnbreaker's
  wave gilds the ground. Kingsplitter sheds orange sparks and flares on the catch. Harrow trails
  a pale copy and draws wisps from the fallen. These effects leave reach and timing unchanged.
  Heroes kick up dust on dry ground and leaves in long grass. A screen's
  panels ease in when it opens. The gold count jumps when gold is gained, the health bar jolts
  when health is lost, and an ability's slot dips when it is used.
- **Finding your hero.** Each screen draws a small mark at its hero's feet and a one-pixel
  outline in the hero's colour. It grows clearer at night or when a visible monster overlaps.
  Losing health, including comeback health, briefly brightens the outline. While protected,
  the hero stays nearly opaque with a steady gold edge. An ally watching a downed hero sees
  the usual fallen pose. The marks are local and never show through the fog.
- **Hurt monsters:** a blow shows on what it lands on. The monster is held white for the
  hit-stop, then reels back from the blow and tips over for a fifth of a second. It sheds
  something in the direction it was struck, by its kind: blood from beasts and bandits, goo from
  slimes, bone chips from skeletons, mist from shades, splinters and stone from things made of
  them. Wet kinds leave a stain on the ground that fades after about six seconds. A monster
  below 35% health drips as it moves and leaves a trail. Bleeding is for the eye only: it does
  no damage. A monster killed by a hard enough blow is thrown: its body flies the way it was
  hit, spinning, and bursts where it stops. A burning monster carries a flame over its head and
  a glow on the ground, sheds embers and crackles at each tick; one that dies burning falls to
  ash, and a puff of smoke rises when a fire goes out. A poisoned one gives off green bubbles.
- **Attack warnings.** A pale ring closes inside the danger circle, a glint moves out
  across a swing and a bar travels along a rush in the final quarter-second. For jumps
  that time runs down to landing. Stuns hold the warning with the attack. Two lines
  appear when the Chief stops steering his charge. Each shot in a volley has its own
  line. Bubbles mark geysers and bony fingers mark rising hands. Each screen gets the
  warnings of the monsters visible to its own hero.
- **Overheard:** monsters talk to each other while they think nobody is listening. A huddle (section 5) starts a
  conversation when a hero first has it in sight, so it is heard from its first line: two to
  four short lines, one at a time, in a paper bubble over whoever is speaking. The words are
  written out a letter at a time, the speaker bobs once, the others turn to listen, and each
  line opens with a murmur in the speaker's own pitch, quieter with distance. After 5 to 9
  seconds of being watched they find something else to say.
  - *Who talks.* Bandits of every kind talk in words, and each has a name of their own for the
    run. Slimes talk in pictures and marks: a heart, a coin, a sword, a note of music, a star,
    and a "?", "!" or "...". Lizardfolk trade fishing stories in the Mire. Skeletons and
    Gravecallers talk about their missing parts and the flowers on their graves. Glaziers and
    Pane Bearers talk about smudges, panes and seven years of bad luck. In a few
    conversations a coin, frog or bone passes between speakers. The nearest group within
    seven tiles and sight of an opening chest can comment without raising the alarm,
    even in darkness. Each hero sees the reply only while the speaker is in view.
  - *What is said.* No line is longer than 30 letters. A conversation is not heard twice in a
    session until all of its kind have been. Like the story (section 13) nothing explains: the
    talk is funny or ordinary first, and belongs to a layer of the map. The first layer is
    everyday talk (supper, sore feet, who is on watch, whether the party might be nice). The
    second, heard from tier 2, is about things coming round again. The third, from tier 3, is
    about something early and half remembered. A tier's own layer is heard more often than not.
  - *Coming back.* A monster beaten in an attempt that then failed is back in the next, as the
    rules have always had it. If one of a huddle has come back, that is what they talk about
    first ("Didn't that one kill you?" "Twice.").
  - *Cut short.* When one of them notices a hero the line stops in the middle of its word, with
    a dash, and the "!" goes up over all of them. If one is felled before any of them has
    noticed anyone, those left are about a second working out what happened: the nearest says
    the fallen one's name ("...Gus?"), a slime only "?", and then they look up.
  - Bubbles are drawn by the page over the canvas, under the rest of the HUD, only where a
    screen's hero can see the speaker. In co-op the host sends each line to every screen
    with the time it was begun, so a screen it reaches late does not keep it up late, and a
    player who joins in the middle of a line is sent it from where it has got to.
    With reduced motion a line appears whole and its bubble does not pop.
  - `?chat` in the address makes every group that could talk do so, for looking at it.
- **Small life:** what the air of a place can be heard to hold can also be seen. Mood only: no
  rule reads any of it, each screen draws its own, and none of it is sent in co-op.
  - *Frogs* sit on mud at the water's edge in the mire, up to three in view. One puffs its
    throat when a frog is heard, and when a hero comes within about two tiles it leaps into
    the water with a plop and a ring of ripples.
  - *Moths* gather round a lit soul lamp, three to a lamp, coming in out of the dark over a
    couple of seconds and leaving when the lamp goes out.
  - *An owl* crosses over the Hollow Graves every half minute or so, and on some of the hoots
    that are heard: a pale shape well above the fog with its shadow passing over the ground.
  - *Drips* fall into the seeps on the floor of a cave or a crypt, each with a ring where it
    lands, in time with the drips that are heard.
- **A beaten section settles:** when the last monster of a section is beaten, three soft notes
  are heard on every screen and the place lets go. Out of doors, where its monsters stood,
  butterflies come out (two to a spot, at most seven in view, in the colours of the map), more
  birds land and they land on bare ground as well as grass, and more fireflies rise. Under a
  roof there is only the sound. All of it leaves in the rain like the other birds and
  fireflies, and is gone again if the attempt fails and the monsters are back. In co-op the
  host sends which sections are settled with each snapshot; each screen draws its own.
- **A hero left alone:** a hero whose player does nothing, with nothing hunting them, does not
  stand like a statue. Near a burning fire (a campfire the party has lit, or a lit brazier,
  within two and a half tiles) they turn to it after 2.5 seconds and hold their hands out,
  and after 8 seconds sit down facing it. Anywhere else they glance to one side and the other
  after 6 seconds and sit after 12. Any step, turn or button puts them back on their feet at
  once, and so does being noticed. It is a picture only: a sitting hero is hit, moves and
  acts exactly as a standing one. Each kind of hero has six more frames for it.
- **Camp keepsakes.** Clearing the Woods earns the Chief's dented helm, the Mire the
  Priest's bell and the Graves the Sexton's soul lamp. These trophies appear by the hub
  title and beside the party's packs at campfires. A hero who clears any map without
  falling unlocks a gold scarf.
- **Appearance.** Select a seated hero at The Camp or at any checkpoint.
  You can also choose Appearance beside Trade at a checkpoint. Preview hairstyles,
  hair colours, skin tones, beards, outfits and scarves. Saving updates the seated
  hero and portrait immediately. Heroes keep the same look on the road and in
  future runs. Local players can switch between all locally controlled heroes in
  the editor. Each online guest can edit only their assigned hero in the host’s save.
- **Signs of home:** bandits live where they stand. On map 1, at four of the places a pack of
  them waits, there are bedrolls by where they stand, and at three of them a cook pot or a
  washing line. Bedrolls are walked over; the pot and the line stand in the way like a crate.
  Nothing is said about them. Not built on maps 2 and 3.
- **Weather:** the outdoor half of each map has weather, picked for the run from that map's own
  short list by the run's seed, so both screens of a co-op run have the same. Each screen draws its
  own weather outdoors. The seed also controls optional discoveries. Weather leaves combat,
  sight and the required route unchanged.

  In the Woods, showers grow golden mushrooms near a hollow stump. A bear sleeps by the grove
  chest on breezy and rainy runs. In the Mire, push a boat across to the cache or take the eastern
  raft path during a storm. A projectile can ring the submerged bell once per run. In the Graves,
  fog brings a mushroom offering. Look for a named headstone and a statue that turns out of sight.
  The `?weather` visual preview leaves these seeded discoveries unchanged.

  | Map | Weather, and how often **(default)** |
  |---|---|
  | 1. Whispering Woods | A breeze with leaves blown across on gusts (5 runs in 10), clear (3), a rain shower that passes and comes back (2) |
  | 2. The Drowned Mire | Low mist, thickest over the water (5), thin steady rain through a little mist (2), storm (1), clear (2) |
  | 3. Hollow Graves | Banks of fog and a few dead leaves (5), a storm: driving rain, leaves, lightning and thunder (3), clear (2) |
  | 4. Stormwatch Pass | A storm (5), a breeze (3), clear (2). The wind gusts on the ledges blow whatever the weather |
  | 5. The Scoured Waste | Clear (7), a breeze (3). It never rains: the sun is the point of the place |

  Rain darkens the open ground a little and leaves a fleck of spray where each drop lands; it makes
  no rings on water, which would hide the ripples over the drowned. Mist and fog are grey, never
  the green of a gas vent's cloud, and lie on the ground under everyone's feet, so a hero or a
  monster standing in mist is as plain to see as one out of it. The dark of the rain is an even
  tint, drawn under the red circles that warn of a blow. Lightning lights only ground the hero already
  sees: all weather is drawn under the fog of war. Birds fly off and fireflies stay away while it
  rains. `?weather=storm` (or any other weather's name) in the address forces one, for looking at it.
- **Tracks and debris.** Tufts of grass and reeds bend away from moving boots and spring back.
  Mud holds footprints for a few seconds, and walking out of shallow water leaves four
  fading wet prints. Each screen draws tracks locally. Arrows stick briefly in tree trunks,
  sparing the marked tree. Bombs scatter leaves and leave soot. Broken pots leave chips.
  All of these marks fade without altering terrain or dropping recoverable items.
- **Wind and water:** the outdoors never stands quite still, and none of it touches a rule. The
  wind crosses the map in waves, in the direction the run's weather blows: as a crest passes,
  the tops of leafy trees, pines and yews lean a pixel or two downwind, and tufts of grass,
  flowers, bushes and reeds bend with them, so a gust is seen to travel. How hard it blows
  follows the weather and its gusts: a storm bends everything, a breeze most of it, and on a clear
  or misty day a light air stirs a treetop only now and then. Dead and bare trees stand stiff. Under
  a roof there is no wind, only a draught, the same whatever the weather: in a cave tree roots
  hang down the rock of about one stretch of wall in five, in a crypt a cobweb is strung across
  its corner, and their loose ends are blown to the east as a crest of the draught passes.
  Cracked wall is left bare, so the cracks are seen. Water moves all the time, indoors too: the
  glints on a pond, the scum of the mire and the temple's channels slide out and back, a little
  faster in a wind. Every map has some: where a place has no water of its own it has standing
  water, which is only to look at and is walked through like the ground it lies on, with a
  splashing footfall and nothing else. Rain stands in puddles on the sod of the Hollow Graves,
  and seeps lie on the floor of the cave under the Whispering Woods and of the crypt, a few of
  them at the foot of a brazier or a soul lamp. Standing water lies only on bare ground with
  the same ground all round it, never against a path, a wall, a pit, under anything placed or where a monster starts.
  Water also shows what stands over it: heroes, monsters, lamps and fires, and the trees, reeds,
  bushes and boulders on its bank are drawn again upside down from their feet, faint and
  wavering, fading with distance. A reflection lies on the water only, under its banks, so a
  hero on the north bank of a pond is seen in it and one on the south bank is not; fires
  reflect brighter. A raft covers its own water. Each screen draws its own.
- **Moving light.** Firebolts and burning enemies carry dithered pools of amber light.
  A chest throws gold light for just over half a second when opened in sight. Heroes,
  trees and temple stone cast short shadows away from nearby flames, lit soul lamps and
  opening chests. A shadow needs a clear line to the light. Each screen draws its own,
  using at most twelve extra pools at once. Sight, exploration and soul-light rules
  stay the same. With reduced motion the chest glow is skipped and flame light is steady.
- **Landmarks.** Look for the little round-windowed door in the Woods, the Ferryman’s drying
  net in the Mire and the wreath in the Graves. These are scenery only. Fungi, rushes, fallen
  leaves, broken paving joints and wall details stay in the same places on repeat visits.
- **Time of day:** each map is played at an hour of its own, laid over its outdoor half only.
  Away from any light the open ground takes the map's colour; around every lit campfire and
  brazier, and around the hero, warm light opens up again in dithered bands, and around every
  lit lamp a cool blue one, so what stands in it keeps its own colours. The glow in the air over
  the fires is softened to match.
  Like the weather it is mood only, and it stops at the dungeon door. A map at dusk or by night
  has no cloud shadows, whatever its weather: they would cross ground lit by the fires.

  | Map | Hour | Colour away from the light |
  |---|---|---|
  | 1. Whispering Woods | Day | None: it is played in daylight, under the cloud shadows (see Depth) |
  | 2. The Drowned Mire | Dusk | Murky green: the light sinking into the bog |
  | 3. Hollow Graves | Night | Cold blue-grey: moonlight on the stones |
  | 4. Stormwatch Pass | Dusk | Slate blue: storm light on bare rock |
  | 5. The Scoured Waste | Day | None: full daylight, the first since map 1. The mausoleum inside is dark |

  `?grade=dusk` or `?grade=night` in the address forces that hour on every map, in the hour's
  own colour rather than the map's, for looking at it; `?grade=off` turns the hour off and
  leaves every map in daylight.
- **Depth:** the view is from straight above, with no sky and no horizon, so depth comes from three
  layers that move apart from the ground. All are mood only: no rule reads them, each screen draws
  its own, and none is sent to a guest.
  - *Cloud shadows* cross the open ground on the days with a sky to see, on a map played in
    daylight (see Time of day): clear, a breeze, and a shower between its rains (they are lost in the grey as the rain comes over). They go the way the
    wind blows, 5 to 13 pixels a second **(default)**, darken what they cross by about a fifth,
    treetops and heroes alike, and stop at the dungeon door. Under mist, fog, drizzle or a storm the
    light is flat and there are none. They need the WebGL renderer: a browser that falls back to
    the canvas renderer draws none, and loses nothing else.
  - *Boughs* hang over the edges of the view: the crowns of the tallest trees, nearer the eye than
    anything else, drawn as dark shapes. One tree in three **(default)** that the party has seen
    holds one out. A bough crosses the screen 1.15 times as fast as the ground **(default)**, which
    is what makes the ground look further off. It is whole at the very edge of the view and gone 40
    pixels in, so nothing in the foreground comes between the player and the fight; one with a hero
    or a monster under it thins as a treetop does. Boughs are drawn over the fog of war, but only
    for trees already seen, so they show nothing of the map the party has not found. They clear
    while the hero is under a roof.
  - *Ground mist* (see Weather) lies under everyone's feet and drifts on the wind.
- **Reduced motion:** for a player whose system asks for less motion, the menus and the HUD
  hold still, the campfire on the camp screen is a still picture (the scene round a run's campfire too: nobody blinks or breathes), and the scenery stops its
  idle movement: firelight is steady, no fireflies or sparks drift, nothing sways, water lies
  still and reflections do not waver. No frog, moth, butterfly, owl or drip is drawn, a resting hero sits down without the glance about, and the camp's cat does not blink. Weather keeps its tint and
  its sound and loses everything that moves or flashes: no falling rain, leaves, drifting mist or
  lightning. Cloud shadows lie where they are, and the boughs at the edges of the view move with
  the ground, no faster. Movement that answers
  something happening in the world is drawn the same either way. That covers everything under
  Feel that happens in the dungeon, a hero's swings, smears, sparks, lean and shot trails
  included, and the screen shakes.
- **HUD:** HP (comeback health as a gold strip), the 3 active slots with cooldown
  sweeps, the passive slot, gold, party lives and any life waiting for rescue,
  whose turn it is, a small minimap. In co-op, a name and health bar over every other
  hero, or at the screen's edge with an arrow when they are out of view.
- **Audio:** sound effects and music synthesised in the browser. The music is slow, far off and never the same
  twice **(default; not yet judged by ear in play)**. A bowed chord swells and gives way to another, chosen as it goes from a handful that
  never lead home; over it one short phrase of the place's tune is played, then nothing, sometimes for a long while;
  now and then a glass bell, a note sung far away, or only the chord. Each place has its own key, pace and players:
  the camp a lullaby in three on piano and plucked string; the forest bright and strange; the cave dark and mostly
  silence; the swamp uneasy, with a reed pipe; the temple a chant sung far off, with a tolling bell; the graveyard
  a cold music box on glass bells; the crypt the slowest and lowest. A fight adds hand drums and a low bowed string,
  in a rhythm of the place's own. A boss's music is always a fight: faster, brighter, the tune doubled an octave down.
  Beside a campfire the music box plays the place's tune through, phrase by phrase, alone.
  The chiptune loops this replaced are still in the game, for hearing one beside the other (`?oldmusic`).
  Menus, pickups and jingles are played on a soft struck-bar voice, and coins picked up in quick succession climb a scale.
  Each place has its own air under the music (wind and birdsong, cave drips, frogs and crickets, running water, a cold wind and an owl),
  a campfire crackles louder as a hero walks up to it, footfalls change with the ground, and caves and
  temples echo. Rain is heard as hard as it falls, and thunder follows each flash of lightning, sooner and
  sharper for a strike close by; both are dulled in a doorway, fainter with every step further in,
  and gone after seven tiles. Birdsong stops while it rains. Footfalls and the campfire are heard only on a hero's own screen.
  A heavy weapon lands with a thud and a full charge with a slam; a heave is heard as a heavy
  weapon is drawn back, and a chime when a charge is full.
  Traps are heard at work: spikes coming up and drawing back, a dart loosed, a gas vent breathing
  out. The spikes and the dart are a few hundredths of a second long, and the vent's puff about
  a third of a second. All are quiet, since they come round again and again, and are heard only
  within seven tiles, fading with distance. Somebody the hero talks to opens
  with a murmur ("hmm", "oh", "mm-hm"): one of seven, never one of the last two, pitched to that
  speaker's own voice. A sign says nothing.

## 11. Technology

- TypeScript, built with Vite, on the Phaser 2D engine **(default)**.
- Maps authored as data files so that maps 2-8 are content, not new code.
- No server of our own; everything runs and saves locally in the browser.
- Co-op links each guest's browser directly to the host's (WebRTC). A free public
  service (PeerJS's broker) introduces them by the room code; after that they talk to
  each other. The host sends each guest their own picture of the world, so its upload
  grows with every guest.
  There is no relay, so two networks that cannot reach each other directly cannot
  play together, and on one machine or one home network the browser needs the
  system's permission to use the local network.

## 12. First delivery: hub + map 1

- All core systems: turns and hand-off, lives, rescue, camp and trading, merchant,
  inventory with the swap-when-safe rule, fog of war, saving with 3 files and
  export/import, hub with hero profiles, upgrades and starter kits.
- Map 1 complete: 6 sections from forest into bandit cave, 6 monster types,
  one monster generator, traps, 2 main-path puzzles, 2-3 secrets, one NPC, one
  merchant, a 3-phase mini-boss.
- About 12-15 items across the three categories.
- Three music tracks (hub, map, boss) and core sound effects.

Maps 5-8 and the final boss follow. Maps 2, 3 and 4, the first full boss and the tier system are built (section 6).
Of the 2026-11-25 revision, the starter kit rework (Prowess, offers by role,
one pinned item, re-rolls) is built on map 1. Prowess for the halfway campfire
is awarded when the run ends, not at the campfire itself. First-time secret
prizes are built too: the item on a secret's pedestal is won once per save,
and the pedestal stands empty on later runs. The three difficulty tiers are
built on map 1 too, with the second pinned item, the tier 3 extra offer, each
higher tier's own secrets, and four tier-only items.

## 13. Story

Direction set 2026-12-10, and it is a beginning. What the rules mean is decided. How it is told
is proposed: everything marked **(default)**. One piece is built as a trial (see "Built so far" at
the end of this section); nothing else here is.

**The theme.** Understanding ourselves is the biggest mystery in our lives. On the surface the
game is classic fantasy and stays that way. Underneath, the maps are an inner world, and playing
them again and again is how it comes to be understood. The player is never told this. They are
handed small pieces over many runs and fit them together themselves, like a puzzle that unfolds
slowly, and the last piece is their own life.

**What the rules mean.** The rules came first and the story is what explains them. No rule
changes for the story's sake.

| What the player sees | What it is |
|---|---|
| Monsters come back in an unfinished section | Childhood traumas. They always return, and have to be fought back over and over |
| A fallen hero's life waits where they fell until another hero reaches it | We start life helpless, and nobody survives without the help of others |
| The same map again on a higher tier | Each map is one area of the human psyche and soul. Each tier is a layer of it, peeled like an onion |
| The music box beside a campfire | The subconscious self |
| The bosses | Not decided. This waits until all eight maps are built |

A tier is a layer. There are three today and there may be more later, five for example, so the
story is written per map and per layer and never assumes three.

**How it stays hidden.** The feeling of the game must not break suddenly, so:

- Nothing explains. A piece of the story is an image, a sound or a few words, and what it means
  is left to the player. No line says what a monster, a map or the music box is.
- For as long as it can, everything reads two ways, and the fantasy reading comes first.
- What is shown is small and common, not particular and terrible: the kind of thing most
  childhoods hold (being left behind, the dark, a voice through a wall, a hand let go), never one
  specific harm. The gap is where the player puts their own life. **(default)**
- Each layer is a little less disguised than the one above it **(default)**:

  | Layer | What the player comes to notice |
  |---|---|
  | 1 | Things that do not belong. It is fantasy, with odd details: a tune the hero seems to know |
  | 2 | The same things turn up in every map. There is a pattern |
  | 3 | The pieces are one life, and they come from early in it |
  | Deeper, if added | The world is inside, not outside, and whose it is |

  The last turn, toward the player's own life, waits for the end, with the bosses.

**How it is told (default).**

- **Pieces.** Each map and layer has a short list of story pieces, in order. A piece is a few
  lines at most with one image or sound: short enough to read aloud to four people at one
  keyboard. Pieces belong to the save file, like map knowledge. In co-op every screen shows a
  piece and the host's save keeps it.
- **From the music box, at the campfire.** A campfire is on the main path, it is safe, and it is
  when the whole party is looking. When a piece is due, the music box plays a phrase that is not
  in the map's tune, and the piece is shown. The next unheard piece is always the one given, the
  shallower layers first, so nothing can be missed: a piece not yet heard is still waiting.
- **Pace.** At most one piece at a campfire per run, and one more the first time a layer's boss
  falls. A run that fails gives one at the hub, so losing moves the story on as well.
- **Echoes.** Places in a map that wake when the story reaches them. An echo is heard before it
  is seen: the map's music thins and a phrase of the hidden theme grows as a hero comes near.
  They are off the main path and can be missed. A missed one stays awake on later runs, and
  after two runs without a visit it is marked on the full map.
- **The bestiary.** A monster's entry gains a line on each layer where it is first beaten. The
  first line is a field guide's. Deeper lines read more and more like somebody remembering.
  This is where the monsters' meaning is told, never in the fight itself.
- **Carvings.** Every map has carvings in a script nobody can read, from the first run. Pieces
  teach its signs a few at a time, so a room walked through twenty times gives up new words.
- **Rescue.** Winning back a fallen hero's life plays one short phrase of the hidden theme, the
  same every time. The player hears it dozens of times before learning what tune it is from.
- **The journal.** At the hub, every piece heard so far, in order, with the missing ones shown
  as gaps. A piece is never played twice unasked.

**The hidden theme (default).** The music box has a tune of its own, about eight phrases long.

- It is in the game from the first run: bits of it are quiet counter-melodies in the map and
  boss tracks, so that when it is finally heard whole the player has known it all along.
- Each piece heard at a campfire adds its phrase to what the music box plays after the map's
  tune. The box knows the tune before the hero does, and how much of it the box plays is how far
  the story has come, heard instead of read.
- Every phrase ends unresolved. The resolution waits for the end.
- While a piece plays, bass and drums fall away, a low drone comes in, and the phrase is played
  on the struck-bar voice with the long stone echo, the lines appearing in time with its notes.
  With reduced motion the lines appear whole.

**Built so far (2026-12-10).** One piece, to try the telling before anything is written in
earnest. Its words and its phrase are first drafts.

- Map 1 has one piece on its first layer. It is told at the first campfire a run reaches from
  the second on, so a run's first camp is as it always was **(default)**. The save keeps the
  pieces it has heard, and a save from before the story has heard none.
- The piece has a screen of its own before the camp opens: the dark, the fire with the party
  round it, and the lines coming up one at a time, each on a note. Nothing can be pressed until
  the last note has rung out, about 15 seconds, so a piece is not skipped by a key already on
  its way down. Then "Make camp" opens the camp as usual. The lines and the button keep the
  phrase's own time: if the page is hidden half way through, both wait with the sound.
- The map's music sinks away, a low drone comes up, and the music box plays the hidden theme's
  first phrase through a long echo of its own. The phrase is ten notes in E minor and stops on
  the fourth, unresolved. The music comes back a rest after the last note has rung out.
- A piece counts as heard when "Make camp" is pressed. Closing the game in the middle of one
  leaves it for the next campfire.
- In co-op every screen shows the piece and hears the phrase, each on its own clock, and the host
  makes camp for all. The host cannot make camp until every guest's phrase is over as well, so a
  guest whose page was hidden is not cut off half way. A guest who leaves is not waited for.
  One who joins in the middle hears the piece from its start, and the host waits for that too,
  even if "Make camp" was already showing.
- `?story` in the address plays map 1's piece at every campfire, heard or not, for looking at it.
- Not built: more than one piece, a piece after a boss or a failed run, echoes, the bestiary's
  lines, carvings, the rescue phrase, the journal, the theme inside the map and boss tracks,
  and the music box adding phrases to the map's tune.

## 14. Still open

- Story: which area of the psyche each map is. First guesses for the first three
  **(default)**: the Whispering Woods and its bandits are fear and what is taken from us, the
  Drowned Mire is what has been pushed under, Hollow Graves is loss. Stormwatch Pass has no guess yet. The Scoured Waste, where the heroes meet
  themselves and a ruler who only gives back what he is given, may be how one is seen: also a guess.
- Story: who the heroes are. Rescue says nobody survives without others, yet up to four heroes
  walk one inner world, and solo a player runs back to their own body. Are they separate
  people, or parts of one self?
- Story: what the campfire, the shared meal, the pool of lives, the merchant and the dark lord
  are. What the bosses are waits until all eight maps are built, and so does the ending: what
  the last piece is and how the game turns to the player.
- Story: how the layers' table stretches if a map gets five tiers, how many pieces a layer
  holds, and the pace. The one piece that is built has draft words and a draft phrase.
- Story: nobody has listened to the built piece's phrase, its drone or its echo. In co-op it has
  been tried only with linked tabs of one browser, for two players and for three, never across separate browsers. Whether 15 seconds with nothing to press is right is open, and so
  is whether the piece should be a screen of its own or play over the camp screen.
- Exact numbers: HP, damage, prices, upgrade costs. These will be tuned by
  playing the vertical slice.
- Prowess: the name, the starting amount, what earns it and each item's price.
  New heroes now start every run with a kit, so map 1 may need retuning to keep
  the difficulty target.
- Tiers: the names, the numbers in the table in section 6 (tier 1 has not yet
  been checked against a real first run), and which items each tier of each
  map holds.
- Secret placement per tier: every map needs three sets of secrets. Map 1 has
  all three (4, 3 and 3 secrets, the marked tree among them on each); a map is built once per tier, so anything can
  differ between tiers.
- The four tier-only items: their numbers, and whether the hints for the
  higher tiers' secrets are enough (there are no signs or NPC lines for them).
- Variants and the Chief's added attacks: their numbers, and whether the Chief
  should gain a different attack in each phase instead of the same ones throughout.
- Map 2 has been checked by the map validator, the rule checks and a scripted play-through of each
  mechanic and each boss tier, but not played start to finish by a person. Its numbers are all
  first guesses: the map's multipliers, every monster and item, vent and plank timings, the Priest.
- Map 2's water: whether resetting the levels every turn is right, or whether they should stay as
  the last hero left them.
- Map 3 has been checked the same way: the map validator, the rule checks, and a scripted
  play-through of each mechanic, each secret and the Sexton on tiers 1 and 3. Nobody has played it
  start to finish, its music and sounds have not been listened to, and co-op on it has not been
  tried. Its numbers are all first guesses: the map's multipliers, every monster and item, lamp
  times, the Sexton. It has a third more monsters than map 2; that may be too many.
- Map 3's lamps: whether a puzzle's lamps should stay lit across turns once solved (they do), and
  whether shades are fun or only a chore for a hero with no light of their own.
- Map 4 has been checked by the map validator, the rule checks, and in a browser on tier 1: a
  gust carrying an idle hero off a ledge, a Watchman's shield against each kind of blow, the
  drawbridge coming down, and the Warden driven through all four phases to the win screen by
  scripted damage, with his gale, its shelter, his braced back, the lines, the cross and the live
  pillars each seen to work. His two higher-tier attacks were switched on by hand in that tier 1
  fight. Nobody has played the map start to finish or fought the Warden by hand, tiers 2 and 3 and
  their secrets have not been run in a browser, co-op on it has not been tried, and its music and
  sounds have not been listened to. Its numbers are all first guesses: the map's multipliers, every
  monster and item, the gusts, the Warden.
- Map 5 has been checked by the map validator (which also proves every beam puzzle and twin plate
  can be solved, on every tier), the rule checks, and in a browser on tier 1: a shot rebounding off
  glass, the Sun Court's mirror lighting its seal and opening its door, a beam burning a hero, a
  reflection stepping out, mirroring a walk, pressing a twin plate and being walked into a pit,
  and the Regent driven through all three phases to the win screen by
  scripted damage, with his mirrored place under each seam, a rebounded disc breaking on him, his
  answer to a close blow and to a far one each seen to work. Split discs were seen on tier 2 and
  the turning seam was switched on by hand there. Nobody has played the map start to finish or
  fought the Regent by hand, the secrets and tier 3 have not been run in a browser, co-op on it has
  not been tried (a guest's screen predicts its own shots: whether a rebound looks the same on both
  screens is not known), and its music and sounds have been measured but not listened to. Its
  numbers are all first guesses: the map's multipliers, every monster and item, the beams, the Regent.
- Map 5's monsters were rebuilt on 2026-12-21 so that none repeats a monster or an attack of
  another map. Each was summoned beside a hero on tier 1 and stepped by hand: a scarab caroming
  and unrolling (it reached a hero standing still three times in 15 s); a shardling closing a
  ring of about 21 shards, its body doing no harm and one shard cutting once; a prism's wake
  growing and going with it; a glazier's spot gathering, burning a still hero three times, and
  going out at a stagger and when its glazier lost sight of it; a master's two spots; a bearer's
  flash catching a hero facing it and missing one turned away or side-on, a turned hero walking
  the other way, a shot from behind thrown back, one blow breaking the pane, and the bearer
  keeping away after; a knight changing places with the hero. Not done: nobody has fought them
  by hand, they have not been seen at the places the map puts them, and a co-op guest has not
  been turned about (the guest predicts its own walking from a number the host sends).
- Whether left-for-right is fun or only annoying, most of all near the Shattered Flat's holes
  and with a Mirror Knight's swap on top of it. Whether "look away" reads for a mouse player,
  for whom it means putting the cursor behind the hero.
- Whether scarabs are a threat or only noise: they miss a moving hero most of the time by design.
- Map 5's reflections: whether leading one is fun or fiddly with a controller, whether 4.5 tiles
  is the right distance for one to step out, and whether a reflection that hurts on touch is fair
  in the narrow gallery corridor.
- The Regent: whether a lone hero can read a disc well enough to put him in its way, whether his
  answer (half a second, with no arc drawn) is fair to a hero with a slow weapon, and whether the
  fight is too passive for a party that refuses to strike. A party of four gives him only one
  hero to mirror: whether the other three make it too easy is open.
- The Sunken Bell's two pieces of music and the air under them have been rendered and measured
  against the other maps' (level, no clipping, every mood, scape and loop), and the game has been
  seen to ask for the right one on the water, in the tower and in the Bell's hall. Nobody has
  listened to them.
- Map 4's wind: whether 58 px/s is the right push (it cannot be out-walked by much), whether
  monsters should be moved by it too, and whether Iron Crampons make the ledges too easy.
- The full boss: whether a fourth phase and a larger hall are enough to set the Warden apart from
  the mini-bosses. Whether a lone hero can get behind a braced Warden in time, whether the gale's
  3.4 s is too long an opening, and whether the last phase leaves anywhere to stand have not been
  found out by play. A hero standing in the hall's entrance is out of the gale and the lines and
  can draw him out of the hall proper; whether that needs closing is open.
- Depth: the cloud shadows and the boughs have been looked at in a browser and not played with.
  Open: how dark and how fast the shadows should be, how many trees should hold a bough out, and
  whether the boughs show enough, since most of the edge of the view is in the dark of the fog of
  war. On a guest's screen a bough thins for a monster and a treetop does not yet. The guest's
  screen has not been looked at.
- Weather: nobody has listened to the rain or the thunder, and every number is a first guess: how
  often each weather comes, how thick the mist and how dark the rain. It is the same for a whole
  run. Whether it should change between sections or affect combat and sight is open.
- Time of day: the colours and how far each light reaches are first guesses, looked at only on a
  Mac. Whether night is too dark to play on a dim screen is open, and so is whether the hour
  should change as a run goes on.
- Co-op numbers: monster and boss health for two, heart drops, and both bosses have
  not been tuned by play. Neither has the last-life rule or the campfire rule.
- Co-op: how the joined player's attacks feel over a real connection. Swings and
  shots now show at once, but their results still wait for the host, and dashes,
  bombs and facing-control attacks wait entirely. Next steps if it is not enough:
  judging a hit by where the monsters were when the player clicked, and starting
  dashes at once.
- Co-op for three and four players has been checked with four tabs of one browser (joining,
  a fifth player turned away, kit choices, ready, pause and resume from any player, dropping
  out and coming back), not played over real connections or through a fight. Open: the health numbers for three and four, whether the
  host's upload holds up with three guests, whether guests should pick their own hero in
  the room rather than taking the next one, and whether a hero nobody plays should be
  safe from monsters instead of standing in harm's way.
- Co-op: whether a relay is needed for networks that cannot connect directly.
- The world map: the land's name ("The Known Lands" is a stand-in), where maps 4 to 8 really
  lie and what their country looks like, what the two hidden places without maps hold, whether the Sunken Bell should have an item of its own,
  and whether their conditions are the right ones. Nobody has yet earned one by playing. It has
  been tried with a mouse only: no touch pinch to zoom.
- Old saves: Quartermaster levels already bought change meaning, from a kit
  discount to a re-roll discount. Nothing is refunded as built; decide whether
  it should be.
