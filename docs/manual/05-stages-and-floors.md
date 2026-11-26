# 05 — Stages and floors

## Stage data

Stage ids are the seven **theme ids** (`StageId` in `src/core/types.ts`), in unlock order
`STAGE_ORDER` (`src/core/data/stages.ts`):

| id | name | content |
|---|---|---|
| `forest` | 숲 | yes (boss 거대 슬라임) |
| `swamp` | 늪지대 | yes (boss 거대 개구리) |
| `camp` | 캠프 | yes (boss 오크 족장: chargeChain → cleave → slam → warcry → chargeChain → cleave; tents, war drums, campfires) |
| `fortress` | 요새 | yes (boss 오가: quake → hammerSwing → boulder → slam → hammerSwing → boulder; arrow towers, spike traps, boiling oil; shaman shield) |
| `dungeon` | 던전 | yes (boss 대악마; the old `crypt` 지하묘지, same numbers) |
| `hell` | 지옥 | not yet |
| `abyss` | 심연 | not yet |

`STAGE_INFO: Record<StageId, { name, bossName }>` holds display info for all seven (`bossName` null without
content). Content lives in `STAGES: Partial<Record<StageId, StageDef>>` (forest, swamp, camp, fortress, dungeon). Always read it
through `stageDef(id)` (throws `No content for stage <id>` for a theme without content); `isAvailable(id)` says
whether a theme has content. The select screen lists all seven in `STAGE_ORDER` (`stageOptions` in
`src/menu/select.ts`); themes without content show 「준비 중」 and cannot be picked.

| `StageDef` field | Meaning |
|---|---|
| `id`, `name` | `StageId`, short Korean theme name (same as `STAGE_INFO[id].name`) |
| `hpScale` | Stage HP multiplier on top of each wave's `hpMult` (forest 1, swamp 1.15, camp 1.1, fortress 1.12, dungeon 1.3) |
| `enemies` | `Partial<Record<EnemyId, EnemyDef>>` — every enemy that can appear in this stage, boss included |
| `waves` | 5 × `WaveDef { duration, hpMult, maxAlive, spawns: SpawnRule[] }` |
| `boss` | `BossDef { enemyId, hp, minionHpMult, minions }` |
| `theme` | `StageTheme { puddles, layers }` |

`StageTheme`:

| Field | Values | Effect |
|---|---|---|
| `puddles` | `boolean` | Mud puddles that slow the player (swamp) |
| `layers` | `'meadow' \| 'bog' \| 'camp' \| 'fortress' \| 'dungeon' \| null` | Layered chunk floor with obstacles; null = 0x72 tile-pattern floor |
| `campfires` | `boolean?` | Campfires on the field (camp); drawn, burn the player, avoided by the bot |
| `spikes` | `boolean?` | Spike trap plates on the field (fortress); cycle and damage in `FortressGimmicks` |

Current: forest `{ puddles: false, layers: 'meadow' }`, swamp `{ puddles: true, layers: 'bog' }`,
camp `{ puddles: false, layers: 'camp', campfires: true }`, fortress `{ puddles: false, layers: 'fortress', spikes: true }`,
dungeon `{ puddles: false, layers: null }`.

## Unlock rule

Stage unlocks are computed, not stored as `UnlockId`s (`src/core/unlocks.ts`, pure):

- `availableOrder()` = `STAGE_ORDER` filtered by `isAvailable` (now forest → swamp → camp → fortress → dungeon).
- `isCleared(meta, id)` = `(meta.best[id] ?? 0) > BOSS_REACHED`.
- `unlockedStages(meta)` = `forest` ∪ `meta.stages` (every stage ever unlocked) ∪ the next available stage after
  each cleared one, in `STAGE_ORDER` order. `isUnlocked(meta, id)` reads it.
- `lockHint(id)` = `'<previous available stage> 클리어 시 열림'`, or `'준비 중'` for a theme without content.

`finishRun` (`src/core/meta.ts`) records `best`, then sets `meta.stages = unlockedStages(meta)` and emits
`{ type: 'stageUnlocked', id }` for each new id; the result screen lists them (stage names first) with the other
unlocks. Because `meta.stages` is persisted, nothing re-locks when a theme gains content and joins the order; a save
that already cleared the stage before it opens the new theme on its next finished run.

Character and item unlocks stay `UnlockId`s (`unlocksFor`): `hunter` on a forest win, `lucky-pendant` on a dungeon
win, plus the item rules in [07](07-meta-save-balance.md#meta-progression). Condition text: `UNLOCKS` in
`src/core/data/meta.ts`.

## Floors: two systems

`BattleScene.drawFloor()`:

- **Tile-pattern floor** (`layers: null`): one 256 px canvas texture `floor-pattern-${stageId}` of random
  `floor_${n}` tiles (fixed `FLOOR_SEED`), repeated by a `TileSprite` that follows the camera.
- **Layered floor** (`layers` set): `new ChunkFloor(scene, set, config.seed)`; first `update(view, true)` builds
  every visible chunk, later frames build at most `BUILDS_PER_FRAME = 1`. `followFloor()` calls `update` each step.

## Layered floor (L1–L4)

Layout is pure (`src/battle/fieldDeco.ts`), drawing is Phaser (`src/game/field/chunks.ts`).
Rules per set live in `FLOOR_SETS[set]: FloorSetDef`; `FloorSet = 'meadow' | 'bog' | 'camp' | 'fortress'`.

| Layer | Content | Layout (`chunkLayout`) | Drawing |
|---|---|---|---|
| L1 base | Near-plain 16×16 tiles, weighted (`base`) | `base[]`: `FIELD_TILES²` tile indices | `${set}_base_${i}` into the chunk RenderTexture |
| L2 patches | Ground blobs (`patches.kinds`, `count` weights): meadow lush grass; bog moss and wet muck | `patches[]` by top-left | `${set}_patch_${kind}` |
| L2 water (bog) | Pools (`water.kinds`, `count`), kept apart and off the mud puddles; **obstacles**: each has a water-body ellipse `collider { dx, dy, rx, ry }` (relative to the pool box centre, `dx` mirrored with the patch) | appended to `patches[]` after the others | `${set}_patch_pool_*` |
| L2 dirt (meadow) | Trails (world-space noise contour, gated) + per-chunk `clearings`; `trails: null` = none | `dirtMask(set, cx, cy, seed)` → `DIRT_SPAN²` cells (0 grass · 1 edge · 2 dirt · 3 trodden · 4 rut), 1 px apron | `GROUND_PAINTERS[set]` (`paintMeadowDirt`) → throwaway texture, stamped, removed |
| L3 decals | Clusters (`clusters`), `clumpOnly` filter, `edgeTufts` along dirt; bog adds `water.rim` plants on pool edges, `water.floating` lily pads only inside pools, `propDecals` (mushrooms, moss, twigs by trees) at prop feet | `decals[]` by top-left, kept off props, sparse on dirt (`onDirt`), off water except floating ones | `${set}_decal_${kind}` (no `#222222` outline: walkable) |
| L4 props | Grove (`grove`, `around`: neighbours on every side instead of stacked) + runs (`runs`: 2–3 pieces of one kind end to end along its long axis, a gap between) + scatter (`scatter`), each with a footprint `Collider`: `{ dx, dy, r, ry? }` (circle, with `ry` an ellipse, `r` horizontal) or `{ kind: 'rect', dx, dy, hw, hh }` | `props[]` by pivot (bottom centre) | Separate `Image`s, origin (0.5, 1), depth `entityDepth(pivot y)` |
| L4 camp objects | Tents and war drums (`tents: true`), from `chunkTents` / `chunkDrums` (`src/battle/camp.ts`, own seed); obstacles placed before the props | `tents[]`, `drums[]` by pivot | `${set}_tent`, `${set}_drum` images like props |
| L4 fortress towers | Arrow towers (`towers: true`), from `chunkTowers` (`src/battle/fortress.ts`, own seed); obstacles placed before the props, decals by kind `tower` | `towers[]` by pivot | `${set}_tower` (intact) images like props |

Trails are a world-space field, so they continue across chunk edges (tested via the apron).
Layout is deterministic: `createRandom(hashSeed(seed, cx, cy, 0xf1e1d))`; same set + chunk + seed = same chunk.

### Spacing rules (enforced in `tryProp` and the pool placement, tested in `tests/battle/fieldDeco*.test.ts`)

Three collider kinds (`Obstacle` in `src/battle/obstacles.ts`, world px): circles `{ x, y, r }`, axis-aligned ellipses
`{ x, y, r, ry }` (`r` the horizontal radius) and axis-aligned rects `{ kind: 'rect', x, y, hw, hh }` (half-width and
half-height). **Shape follows the footprint:** round → circle or ellipse (rocks, trunks, stumps, totem pole, boulders,
bog pools, tents, drums); straight or boxy → rect (camp `fence_h`, `fence_h2`, `fence_v`, `rack`, `logpile`, bog
`log_rot`). The footprint is the base on the ground, not the whole sprite: a rect spans the base's outline and its bottom
edge sits on the bottom outline row. The rules below hold between any two obstacles (`shapesClash` in
`src/battle/fieldGrid.ts`: box–box and box–circle exact, box–ellipse against the ellipse's bounding box, an ellipse
pair when each centre lies inside the other grown by both radii plus the gap, per axis; exact for circles).

| Rule | Constant |
|---|---|
| Free space between any two colliders (player is a 6 px circle) | `PROP_GAP = 20` |
| Distance between two prop pivots | `PROP_SPACING = 40` |
| No collider within this distance of the world origin (`shapeDistance`: a rect's nearest point) | `PROP_SAFE_RADIUS = 96` |
| Collider (its bounding box) + `PROP_GAP / 2` stays inside its own chunk (so neighbours keep the gap) | — |
| No prop on dirt (`dirt(fx, fy) < reach + 3` is rejected; reach = `r`, the long radius, or a rect's half-diagonal) | — |
| No prop on water: off the pool sprite (grown by `r + 4`) and a full `PROP_GAP` from its water body | bog |
| Pools: water body inside the chunk with `PROP_GAP / 2` to spare, `PROP_GAP` from each other, edge ≥ `PROP_SAFE_RADIUS` from the origin | bog |
| No prop on a mud puddle (puddle ellipse grown by `r + 6`; puddles from `puddlesIn(…, seed)`, the battle's seed) | `avoidPuddles` (bog) |
| No prop or decal on a campfire (same margin; fires from `firesIn(…, seed)`) | `avoidFires` (camp) |
| No prop within `PROP_GAP` of a spike plate's square, no decal on one (plates from `spikesIn(…, seed)`) | `avoidSpikes` (fortress) |
| Tents: none within `TENT_SAFE_RADIUS = 200` of the origin; drums: `DRUM_SAFE_RADIUS = 250`; both inside their chunk with the gap, apart from each other, drums `DRUM_APART = 120` between pivots; across chunk edges too (candidates checked against the 8 neighbour chunks, the outranking chunk's structure stays: `chunkOutranks`; towers the same) | `src/battle/camp.ts`, `fieldGrid.ts` |
| Towers: none within `TOWER_SAFE_RADIUS = 250` of the origin, inside their chunk with the gap, `PROP_GAP` off spike plates, `PROP_GAP + 60` apart | `src/battle/fortress.ts` |

`propColliders(set, cx, cy, seed)` returns every obstacle of the chunk in world px (props, tents, drums, towers, then
pool ellipses); `onDirt(...)` is the point query. `tests/battle/fieldDecoBog.test.ts` also flood-fills each chunk's
walkable area (player radius) over 300 seeds to prove no floor is sealed off.

### `ChunkFloor` (`src/game/field/chunks.ts`)

- One `RenderTexture` per chunk (L1–L3 baked), at depth `DEPTH.floor`; props as y-sorted images.
- Keeps chunks within `MARGIN_CHUNKS = 1` around the view, destroys the rest.
- `near(x, y, range)` returns colliders of live chunks; it widens the search by `MAX_COLLIDER_R = 36` per axis (camp
  double fence rect `hw` 33). **Raise it if a new collider reaches further from its centre on either axis.**
- `paint` takes the dirt painter from `GROUND_PAINTERS[set]` (meadow: `paintMeadowDirt`); a set without one (bog)
  skips the dirt layer.

## Obstacles

`src/battle/obstacles.ts`: `pushOut(p, r, colliders)` and `blockedBy(p, r, colliders)` over `Obstacle` (3 passes).

- Circle / ellipse: grown by the mover's radius on both axes; an overlapping centre is pushed radially (in the grown
  shape's scale) onto its edge, so a step into it becomes a slide round the curve.
- Rect: circle against the box's closest point. Off a face the push is straight out of that face, so pressing square
  into a fence stops dead and only the step's part along the face slides; off a corner it is radial from the corner
  point (a sharp corner); a centre already inside leaves through the nearest face (least penetration).

| Who | Collides with props? | Where |
|---|---|---|
| Player | yes (props and bog pools), radius `PLAYER_RADIUS` | `BattleScene.movePlayer` |
| Normal enemies and elites | yes, own `radius` | `BattleWorld.moveEnemies` (`!e.stats.boss`) |
| Bosses, projectiles, coins, tongue pull | no | — |
| Spawns | retried `SPAWN_RETRIES = 4` times with clearance `SPAWN_CLEARANCE = 8` | `BattleWorld.spawnPoint` |
| Dev bot | obstacles within 70 px become soft zones (circle of `r + 8`; ellipses the long radius, rects the half-diagonal) | `BattleScene.propZones` |

## Hazards

**Mud puddles** (`src/battle/puddles.ts`, swamp): field cut into `PUDDLE_CELL = 160` squares; each holds a puddle
with `PUDDLE_CHANCE = 0.35`, size from `PUDDLE_SIZES` (24×12, 32×16, 48×24 ellipses), none within
`PUDDLE_SAFE_RADIUS = 48` of the start. `puddlesIn(rect, seed)` returns those overlapping a rect; `inPuddle(p, list)`
tests ellipses. Player speed × `MUD_SLOW = 0.6` inside any (once). `BattleScene.syncPuddles` keeps looping
`fx_mud_s/m/l` sprites at `DEPTH.puddle`, start frame and flip from an FNV hash of the puddle key.

**Campfires** (`src/battle/camp.ts`, camp): `FIRE_CELL = 160` squares, `FIRE_CHANCE = 0.18`, ×`FIRE_NEAR_TENT_MULT = 2`
when the fire's centre is within `FIRE_NEAR_TENT = 120` of a tent's, sizes `FIRE_SIZES` (14×8, 20×10 ellipses), none
within `FIRE_SAFE_RADIUS = 64` of the start, never on a tent or drum. `firesIn(rect, seed)`. `BattleScene.syncFires`
keeps looping `camp_fire_s/l` sprites (6 frames, 10 fps, `CAMP_FIRE`) at `DEPTH.puddle`, start frame and flip from the
key hash; they are soft zones for the bot. Standing in one burns the player `FIRE_TICK_DAMAGE` 2 × `hpScale` every
`FIRE_TICK` 0.5 s (`stepFireBurn`, through `hurt` like poison; no slow; enemies unaffected), in `BattleScene.burnInFire`.

**Tents and war drums** (`src/battle/camp.ts`): `chunkTents` (0.4 per chunk) and `chunkDrums` (0.25 per chunk) per
floor chunk, `tentsIn` / `drumsIn(rect, seed)`. Colliders stay in the chunk floor (intact or wrecked). In battle (not
the training room) `CampGimmicks` (`src/game/combat/camp.ts`) owns their art (`ChunkFloor(…, gimmickArt = false)`) and
makes each one within `SYNC_MARGIN` 192 px of the view a structure target
([06](06-combat-content.md#structures-camp-tents-and-war-drums)), HP `structureMaxHp` = `STRUCTURE_HP` (tent 80, drum
60) × wave `hpMult` (boss round: `minionHpMult`) × `hpScale`. HP and the wrecked state are kept per key for the round.

- Tent: while the player is within `TENT_SPAWN_RANGE` 140 of its footprint, `stepTentSpawn` sends `TENT_SPAWN_COUNT` 2
  goblins out of `Tent.entrance` every `TENT_SPAWN_EVERY` 5 s, at most `TENT_MAX_ALIVE` 6 alive per tent. Boss round:
  art and collider only (not a target, no spawns). Destroyed: 3 coins, `camp_tent_broken` (after its collapse; damage art: manual 06 Structures).
- Drum: beats every `DRUM_EVERY` 18 s on the round clock shifted by `drumOffset(key, seed)` (first beat 2.2–18 s in).
  `DRUM_WARN` 1.2 s before (`drumWarnLeft`): `camp_drum_beat` loop, a red ring `DRUM_RADIUS` 220, and a `drum-warning`
  event (the UI pulses the red screen edge) if the player is inside. On the beat (`drumBeat`) `fx_drum_beat` plays on the ground layer and enemies in the ring get
  `DRUM_HASTE` ×1.35 for 4 s (multiplies with warcry). Works in the boss round. Destroyed: 2 coins,
  `camp_drum_broken` (after its collapse), silent.

**Fortress gimmicks** (`src/battle/fortress.ts` placement, `src/battle/fortressGimmicks.ts` rules,
`src/game/combat/fortress.ts` `FortressGimmicks` wiring). In battle (not the training room, which keeps towers as chunk
floor art and plates retracted via `BattleScene.syncSpikes`) `FortressGimmicks` owns tower and plate art
(`ChunkFloor(…, gimmickArt = false)`); `BattleScene` calls `update`, `broken` (routed by `structure.kind === 'tower'`),
`speedMult` (movement), `dangerZones` / `softZones` (bot) and `clear` (round end). Player hits go through
`BattleScene.hitPlayer` (`hurt`, armor, i-frames, feedback). All damage × the stage's `hpScale`.

**Spike traps**: `SPIKE_CELL = 160` squares, `SPIKE_CHANCE = 0.25`; a group of 2–4 `SPIKE_PLATE = 32` px plates
touching edge to edge (`SPIKE_SHAPES`: rows of 2–4, columns of 2–3, an L, a 2×2 block, a step), `SPIKE_PAD` 8 inside its
cell, no plate square within `SPIKE_SAFE_RADIUS = 96` of the start. `spikesIn(rect, seed)` returns
`SpikePlate { key, group, x, y }` (plate centre = sprite pivot); `plateShape` is its hit square; the layout keeps towers
and props a `PROP_GAP` away. Plates within 64 px of the view are sprites at `DEPTH.puddle` (origin
`FORTRESS_SPIKES.pivot`). Cycle `SPIKE_CYCLE` 3 s shifted per group by `spikeOffset(group, seed)` (a group moves
together): `SPIKE_DOWN` 1.6 s retracted (`fortress_spikes_down`) → `SPIKE_RATTLE` 0.6 s (`fortress_spikes_rattle`
loop) → `SPIKE_UP` 0.8 s (`fortress_spikes_up`), from `spikePhase`. A player on a raised plate (`onPlate`, the hit
square) takes `SPIKE_DAMAGE` 8 once per contact (`spikeHits`: when the spikes rise under them or they step onto raised
spikes; tracked per group). Enemies unaffected. Bot danger zones (r `SPIKE_ZONE_R` 23) only while rattling or raised.

**Arrow towers**: `chunkTowers` per floor chunk (`TOWER_COUNT` weights, 0.3 per chunk), `towersIn(rect, seed)` →
`Tower { key, x, y, collider, muzzle }` (`TOWER_COLLIDER` / `TOWER_MUZZLE` are `FORTRESS_TOWER.collider` / `.muzzle`
from the art file, muzzle `{ dx: 0, dy: -38 }`). Colliders stay in
the chunk floor (intact or broken). Towers within `SYNC_MARGIN` 192 px of the view are structure targets
([06](06-combat-content.md#structures-camp-tents-and-war-drums)) of kind `tower`, HP `structureMaxHp('tower')` =
`STRUCTURE_HP.tower` 100 × wave `hpMult` (boss round: `minionHpMult`) × `hpScale`, target radius 12. HP, broken state
and firing clock are kept per key for the round. While the player is within `TOWER_RANGE` 220 of the footprint centre,
`stepTower` runs the clock: every `TOWER_EVERY` 2.5 s a `TOWER_AIM` 0.6 s thin red aim line from the muzzle to the
player's position (locked when it starts; the first aim 0–1 s after the player comes in range, `towerClock`), then an
arrow from the muzzle along it (`TOWER_ARROW_SPEED` 260, `TOWER_ARROW_DAMAGE` 6, range 320). Arrows stop on any
obstacle except their own tower's stone; hitting the player or an obstacle plays the `fortress_arrow_hit` spark
(`ARROW_HIT_FX`, `DEPTH.weaponFx`), running out of range does not. Towers shoot in the boss round too. Destroyed: 3 coins
(`STRUCTURE_COINS.tower`), `fortress_tower_broken`. Damage art (`custom/towerDamage.ts`, approved 2026-11-26): below 60 % /
30 % HP the sprite swaps to `fortress_tower_d60` / `_d30` (`structureDamageStage`); each hit with feedback plays the stone
chips `fortress_tower_hit` (6 frames, 0.25 s) on the drum's side facing the shot (`towerHitPoint`, via
`BattleWorld.onStructureHit`); destroyed, `fortress_tower_collapse` (9 frames, 0.5 s, pivot = bottom centre) plays, then the
broken tower stays (collider and targeting as before: the target goes at once). Arrow art: texture key `TOWER_ARROW_TEXTURE`
(`fortress_arrow`, `custom/fortressFx.ts`), drawn pointing right and turned to its heading.

**Boiling oil**: every `OIL_EVERY` 12 s of the round clock (`oilDue`, first at 12 s; boss round too) 1 or 2 pours at
random points within `OIL_SPREAD` 120 of the player (`oilTargets`, seeded per round). Each: a red warning circle
`OIL_RADIUS` 40 for `OIL_WARN` 1.0 s (bot danger zone), then the `fortress_oil_pour` one-shot; a player inside the
circle takes `OIL_POUR_DAMAGE` 5. A puddle (`oilPool`: ellipse `OIL_POOL_RX` 20 × `OIL_POOL_RY` 10, `fortress_oil`
loop at `DEPTH.puddle`, shown once the splash ends, fades over its last 0.5 s) lasts `OIL_POOL_TIME` 6 s from the
pour: on it the player burns `OIL_TICK_DAMAGE` 1.5 every 0.5 s (`stepFireBurn`) and moves × `OIL_SLOW` 0.6; bot soft
zone. Enemies unaffected. If a standing tower is within `OIL_TOWER_RANGE` 260 of the landing point, the nearest
throws the oil: the `fortress_oil_glob` loop (4 frames) flies from its muzzle along `oilArc` during the warning;
otherwise only the pour plays (it falls from above).

**Dungeon gimmicks** (`src/battle/dungeon.ts` + `tombsIn` in `fieldDeco.ts` placement, `src/battle/dungeonGimmicks.ts`
rules, `src/game/combat/dungeon.ts` `DungeonGimmicks` wiring; dungeon spec §1–§3). In battle (not the training room,
which keeps chests, tombs and rings as chunk floor art) `DungeonGimmicks` owns their art (`ChunkFloor(…, gimmickArt =
false)`, which also leaves the chest colliders out: `propColliders(…, chests = false)`). `BattleScene` calls `update`,
`broken` (routed by `structure.kind` `tomb` / `candelabrum`), `chestColliders` (added to `obstaclesNear`, which also feeds
the world), `damageMult` (world option `damageTakenMult`) and `clear` (round end).

- **Chests**: at most `CHEST_PER_ROUND` 2 per round: candidates from `chestsIn` are placed in the order their collider
  comes within 24 px of the view (`admitChests`); later candidates are never drawn and have no collider. None in the
  boss round. A placed chest is `chest_full_open_anim_f0` (pivot bottom centre) with its rect collider (16×10,
  `DUNGEON_CHEST`) for the whole round. It opens when the player's feet (`footPoint`) come within `CHEST_OPEN_RANGE` 36
  of the box centre: `CHEST_OPEN_TIME` 0.4 s open animation, outcome `chestOutcome(key, seed)` (`CHEST_ODDS`):
  65% gold (`chest_full_open_anim`, then `CHEST_GOLD_COINS` 2 coins hop out and it stays as `chest_empty_open_anim_f2`),
  30% mimic (`chest_mimic_open`, then the chest and its collider go and enemy `mimic` hops off from the box), 5% gem
  (like gold, but one `dungeon_gem` pickup worth `CHEST_GEM_VALUE` 10, via `BattleWorld.dropLoot`, looping its
  `dungeon_gem_sparkle` shimmer). Opened state lasts the round. Gem art: `custom/dungeonUnits.ts`.
  Visibility (`DungeonGimmicks.markChests`): a closed chest glints (`chestGlint`: `CHEST_GLINT_TIME` 0.4 s every
  `CHEST_GLINT_EVERY` 1.2 s, phase per key): three small yellow stars on it light up `CHEST_GLINT_STAGGER` 0.08 s apart
  and the whole chest brightens (an additive copy of its art on the same spot and origin, up to `CHEST_SHINE` 0.5 alpha); every closed chest within
  `CHEST_ARROW_RANGE` 400 px of the player that is off screen gets an arrow `EDGE_ARROW_INSET` 8 px inside
  the view edge pointing at it (`edgeArrow`; `drawEdgeArrow` in `src/game/combat/marker.ts`: 0x72 yellow `#facb3e`, `#222222`
  outline, alpha never below `EDGE_ARROW.minAlpha` 0.85, the same arrow for the stage gate): placed chests plus, outside the boss round, the nearest candidates
  `admitChests` would place next (looked up every 0.25 s), so the 2-per-round cap holds.
- **Rising tombs**: living tombs within `SYNC_MARGIN` 192 of the view are structure targets of kind `tomb`
  (`STRUCTURE_HP.tomb` 70 × `hpMult` × `hpScale`, target radius 8 tombstone / 12 coffin), drawn with the
  `dungeon_tomb_{kind}` glow loop; HP, broken state and clock per key. While the player is within `TOMB_RANGE` 160 of
  the footprint centre and the tomb has fewer than `TOMB_MAX_ALIVE` 3 raised skeletons alive, `stepTomb` runs (out of
  range or out of the synced area the clock pauses, never resets; it starts part-wound, `TOMB_CLOCK`, so the first
  skeleton rises `TOMB_FIRST` 2 s after the player first comes in range): every `TOMB_EVERY` 6 s a `TOMB_WARN` 0.6 s warning (a `bone_hand` clawing up just below the footprint: frames 0-2
  once, then `bone_hand_loop` 2-3, the skeleton king's legion art), then one `skeleton` rises there. Boss round: glow art only, no target, no rising. Destroyed: 2
  coins, `dungeon_tomb_{kind}_broken` after its collapse (damage art: manual 06 Structures); the prop collider stays.
- **Cursed candles**: rings within 192 of the view: the candelabrum is a structure target of kind `candelabrum`
  (`STRUCTURE_HP.candelabrum` 40 × `hpMult` × `hpScale`, radius 8; boss round too) playing `dungeon_candelabrum`, the
  floor candles `dungeon_ring_candle`. While it stands, enemies (not structures) within `CURSE_RADIUS` 80 of the ring
  centre take × `CURSE_DAMAGE_MULT` 0.7 of every hit (`curseMult`, applied in `BattleWorld.damage` before the shield) and
  wear a purple film (`curseGlow`, alpha `CURSE_FILM_ALPHA` 0.3). The lit ring's glyph pulses: the 12 slices
  `dungeon_glyph_ring_glow_{0..11}` sit on the ring centre at `DEPTH.floor + 1` (over the baked floor glyph), alpha each
  frame from `glyphPulse(roundTime, glyphClock(seed, ringKey))` (`dungeonGimmicks.ts`: a light runs round from the
  top, then the ring breathes to 0.5; each ring its own base period 3.6–4.4 s stepped across the candle cells by sixths
  of the range (x 1/6, y 1/3: every on-screen neighbour, diagonals too, ≥ 1/6 apart) so neighbours drift apart, each
  cycle ±0.1 s of it, so 3.5–4.5 s; phase offset per ring). Destroyed: 1 coin, `dungeon_candelabrum_out` and
  `dungeon_ring_candle_out`, the glow slices go, effect off for the round.

**Poison pools** (`src/battle/spit.ts`, any stage with a spitting boss): see
[06](06-combat-content.md#spit-and-poison-pools). Both hazards are soft zones for the bot.

**Feet, not centre:** every ground hazard the player stands in — mud puddles (slow), campfires, oil puddles (burn and
slow), spike plates, poison pools (landing hit and ticks) — tests `footPoint(player)` (`src/battle/geometry.ts`: the
sprite's bottom-centre, `PLAYER_FOOT_OFFSET` = `PLAYER_SPRITE_HEIGHT` 28 / 2 below the centre). Landing hits (oil pour
circle, boulder, slam) and bot zones still use the centre.

### Hell gimmicks

`HellGimmicks` (`src/game/combat/hell.ts`, rules in `src/battle/hellGimmicks.ts`) runs in every hell battle except the
training room (`STAGES.hell` since 2026-11-26, unlocked by clearing the dungeon; layered floor `layers: 'hell'`).
Placement (`src/battle/hellField.ts`, hell v3 user-approved 2026-11-26): per chunk, in order altar → vent → 0–2 lava
bodies (a river stretch with chance `HELL_FIELD.lava.river`, else a pool s/m/l) → crack, each trying a few seeded
spots. Every footprint (pool/river body, vent hit circle, altar footprint with its sigil radius 44, crack art box) is
grown by half of `GAP` 20 and kept inside its chunk, and keeps a full `GAP` from every other one, so chunks never crowd
each other and the walkable floor stays one connected piece (tested). Start distances: `HELL_FIELD` altar 200, vent
150, lava 140, crack 100. Art: lava `fx_hell_pool_{s,m,l}` / `fx_hell_river_{m,l}` and cracks `fx_hell_crack_{a,b}`
(pixelfx loops, `HELL_LAVA` / `HELL_CRACK_LINES`), the vent `fx_hell_fissure_{0..7}` picked by phase (`HELL_VENT`), the
altar `hell_altar_{0,1}` loop / `hell_altar_broken` over its floor sigil `hell_altar_glyph`, which glows red through the
summon warning.

- **Lava pools and rivers**: obstacles by their body ellipse (`POOL_BODIES` s/m/l, `RIVER_BODIES` m/l — the
  meandering river art's tapering tips lie inside the ellipse's box), in `obstaclesNear` (player, enemies, bot prop zones).
- **Lava cracks**: walkable; the line is the art's trunk (`CRACK_LINES`, the same numbers as the art) moved to the
  crack; feet within `CRACK_HALF_WIDTH` 4 of the line (`onCrack`) set the player alight with
  `CRACK_BURN` 4/s, lasting 2 s after stepping off (the shared player burn, `BattleWorld.burnPlayer`). Enemies are not
  hurt. Bot soft zones along them.
- **Fire vents** (a ground fissure, not a hole): `fissureVent(t)` over a 5 s cycle — `idle` (a healed scar), `crack1–3`
  through the 1.0 s warning (the fissure grows and leaks light, the spot shakes), `erupt` 0.6 s (radius `VENT_RADIUS`
  22: the player and every enemy inside take `VENT_DAMAGE` 12 once per eruption, `ventCycle`), `cool` 0.5 s. Each vent's
  cycle is offset by `ventOffset(key, seed)`. Bot danger zones from `crack2` through the eruption. No collider.
- **Demon altars**: structures of kind `'altar'` (`STRUCTURE_HP.altar` 80 × `hpMult` × `hpScale`, `STRUCTURE_COINS.altar`
  2; HP bar, flash, cracks and first-sight hint like every structure), rect collider kept when broken. While the player
  is within `ALTAR_RANGE` 200: first summon `ALTAR_FIRST` 2 s after coming in range, then every `ALTAR_EVERY` 7 s, after
  an `ALTAR_WARN` 0.6 s red sigil glow, `ALTAR_SUMMONS` 2 imps (at most `ALTAR_MAX_ALIVE` 4 alive per altar,
  `stepAltar`). None in the boss round.

## Add a new stage floor set (checklist)

1. **Assets file**: `src/game/art/custom/<theme>.ts` exporting `SPRITES_<THEME>` with keys
   `${set}_base_*`, `${set}_patch_*`, `${set}_decal_*`, `${set}_prop_*` and a dirt/ground painter if the set has
   one. 0x72 colours only; props outlined, decals not. Register in `SPRITES` + the art test count.
2. **Catalog for review**: render every asset (with the knight and an enemy for scale) and show the user.
   Stop until the user approves. Do not lay anything out before that.
3. **Layout** (after approval): add the set to `FloorSet` and `FLOOR_SETS` in `fieldDeco.ts` (sizes must match the
   sprites), keep the spacing rules, make `ChunkFloor.paint` pick the set's ground painter, raise `MAX_COLLIDER_R`
   if needed.
4. **Wire**: widen `StageTheme.layers` and set the stage's `theme.layers`.
5. **Tests**: copy `tests/game/forest.test.ts` (decode, palette, sizes match layout, outlines) and extend
   `tests/battle/fieldDeco.test.ts` cases to the new set (determinism, chunk bounds, gap, safe radius, off-dirt).
   Run those two + `tests/game/art.test.ts`, typecheck, lint.

### Meadow set (forest)

Dark grass ground (0x72 `#3e5442`, no custom colour) with few specks. Lush grass is a bed of the meadow's own
V-bladed tufts packed back to front (shaded side and back rows a step darker, the front row's root line as its contact
shadow), so it stands up instead of lying flat. Dirt trails and clearings come from a world-space mask
(`dirtMask`, painted by `paintMeadowDirt`): grass bites into the crumbly rim, damper stretches show more dark specks;
clearings use the organic outline (`clearings.shape`: the radius wavers with the angle plus a fine edge noise, two
size classes) instead of the faceted 9 px wobble. Decals are about a third of the first version's count, laid as rare
mixed groups (2–3 tufts with 2–4 flowers of one colour, bushes, mushrooms, litter) with bare ground between. Props:
`tree`, `tree_s` (groves), `rock`, `stump`.

### Hell set

Red-black basalt (0x72 `#38262d`, lit grains `HELL_STONE`) with few dark seams (no embers: red is kept for the lava,
the vent and the altar); worn variants (a cooled-crust chip, loose pebbles) in rare `wear` clumps. Patches: ash as small
lit mounds, cooled lava crust, flat scorch marks, 0–3 per chunk. Decals: rocks, ash piles, bones, skulls, horns, ribs,
chains. Props (footprints = `HELL_PROPS`): `column`, `columns`, `boulder`, `skulls` circles/ellipses, `obelisk` a rect;
a few columns standing together (`grove`) and single pieces. `avoidHell`: props and decals keep off the gimmicks
(lava bodies, vent circles, altars with their sigil, the cracks' art). Dark marks step down lava > walkable crack >
the vent's healed scar > cooled lava > scorch.

### Bog set (swamp)

Dark low-saturation olive ground (`BOG_GROUND`) with lone grass tufts; worn variants (dense sedge, moss bumps, a
root, flat wet ovals) only in rare world-space clumps (`wear`, like the dungeon slabs). Patches: moss carpets,
two-tone wet muck (lighter than the mud hazard's dark bank, darker than soil), faint wet soil — the dark ground marks
step down mud hazard > muck > soil. 1–3 pools per chunk (one murky dark-teal tone, an algae band inside the bank)
with reeds and cattails on their rims and 1–3 lily pads only inside, a few open-floor tufts, mushrooms and moss at the feet of
props and twigs by the dead trees. Props: `deadtree`, `deadtree_s`, `rock_moss`, `log_rot` (a rect over the whole lying log),
`stump_old`; fewer than the forest (small dead-tree clumps + scatter), never on water or a mud puddle. The pools
(`BOG_POOLS` in `bog.ts`: size and water-body ellipse per size) block movement like props.

### Camp set

Packed warm-brown earth (`CAMP_GROUND`) with few specks; worn variants (stones, trodden straw, a set stone, hoof dents)
in rare `wear` clumps. Patches: cart ruts and boot prints (shaded as hollows), trampled straw, small ash beds with burnt
sticks, damp earth, broad dust (`CAMP_PACKED`) and dark-earth stretches. World-space ground marks
(`groundMarks` → `campMarksIn`, drawn by every chunk they overlap): trodden earth round each tent and rack (the biggest
size that stays `fireGap` 30 px off every campfire, none if none fits) under the patches, and the scorch ring centred
under each campfire over them. Dark marks step down campfire > scorch > ash > damp earth > dust. Rare bone litter
(`bone_s`, `rib_s`, `jaw_s`, `bone_heap`). Props:
`fence_h`, `fence_h2` (two pieces as one run, one collider), `fence_v`, `logpile`, `boulder`, `rack`, `totem` (a small
camp corner of racks/woodpiles/totem + scattered fences and boulders), plus the tents and drums. Fences, rack and
woodpile have rect colliders; boulder and totem circles; tents and drums ellipses. Litter clusters by
kind (`propDecals.byProp`): bones and skulls by the totem and drums, broken weapons by racks and fences, straw and cloth
by the tents; a little open-floor litter. Previews: `camp_layout_wide.png` / `camp_layout_zoom.png`, collider outlines `camp_colliders.png` (scratchpad).

### Fortress set

Flagstones on 0x72 `#545454` (lit edges `FORTRESS_STONE`) laid one by one: a stone inside a tile takes one of
three close greys (never the same as the stone before), a stone running on into the next tile keeps the ground grey so
no seam changes tone; soft joints with warm grey-brown earth in places. Patches: plank floor, moss cushions on short
cracks, broken flagstones, drifted dust, well-trodden ways (`worn_m`, `worn_l`). Course lines are broken by tall
stones crossing some tile edges: `baseEdges` (`FloorSetDef`) gives each base tile its top/bottom edge
(`FORTRESS_BASE_EDGES`), every horizontal tile edge is open with chance `open` by a world-space `latticeHash`, and each
tile is drawn from the tiles whose edges match. Worn variants (a split flag, a missing flag with a broken rim, weeds in
the joints) and two big single stones come only in rare `wear` clumps (closed tiles, no two touching alike). The
walls are crenellated (merlon tops lit, the crenel walkway in shade).
Props (footprints = `FORTRESS_PROPS` in `custom/fortress.ts`): `crate`, `rack`, `wall_h`, `wall_v` rects; `barrel`,
`pillar`, `banner` circles. A supply pile of crates and barrels (`grove` with `around`), a broken low wall line
(`runs`: 2–3 `wall_h` side by side or `wall_v` one below the other, a gap of `PROP_GAP` + 1–4 px between pieces), and
single pillars, racks, banner poles, crates, barrels and wall pieces. Arrow towers and spike plates as above. Litter
by kind (`propDecals.byProp`): arrows and helmets by racks and towers, bones, skulls and chains by the walls, rubble by
the pillars, straw by crates and barrels, banner scraps by the banner poles; a little open-floor rubble, arrows and
straw. Previews: `fortress_layout_wide.png` / `fortress_layout_zoom.png` (scratchpad `floors/`).

### Dungeon set

Old worn slabs on the 0x72 dungeon floor colour `#483b3a` (lit edges `DUNGEON_STONE`), laid in courses with open
edges like the fortress (`baseEdges`, `DUNGEON_BASE_EDGES`), soft seams one step below the ground. Worn slabs
(cracked, a missing stone as a dark-brown socket, mossy seams; base weight 0) come only in rare world-space clumps
(`FloorSetDef.wear`: 4×4-tile squares worn at 30 %, half their closed tiles worn ≈ 1 tile in 10). Patches: cracked
floor, damp stains, slime, dirt, old dark stains. Props (footprints = `DUNGEON_PROPS` in `custom/dungeon.ts`):
`coffin`, `sarcophagus`, `tombstone`, `statue` rects; `pillar`, `pillar_stump` circles; `bones` (bone pile) an
ellipse. A burial corner (`grove` with `around`: tombstones and coffins round a sarcophagus or statue), a ruined aisle
(`runs` with `mix`: pillars and stumps drawn per piece, `spacing` 44–52 px between pivots, a parallel second row
`aisle` 64 px away), single bone piles, tombstones, coffins, stumps and statues. Litter by kind: candles, skulls and
cobwebs at the tombs and statues, bones by the coffins and bone piles, rubble and cobwebs by the pillars; a little
open-floor rubble and bones.

Dungeon gimmick placement (dungeon spec §1–§3; the gimmick logic is the battle's):

- **Candle rings** (`src/battle/dungeon.ts`, `candlesIn(rect, seed)`): `CANDLE_CELL = 160` squares, `CANDLE_CHANCE =
  0.15`, centre ≥ `CANDLE_SAFE_RADIUS = 150` from the start, the ring (`RING_RADIUS` 48, clear area `RING_CLEAR` 56)
  inside its cell; 4–5 floor candles on the ring. Props keep half a gap off the clear area, decals keep off it; the
  candelabrum (circle r5) is an obstacle in `ChunkLayout.candles` of the chunk holding the centre. `ChunkFloor` bakes the
  glyph into every chunk it overlaps and, unless the battle's gimmicks draw them, stands the candelabrum and candles.
- **Chests** (`chestsIn`, `chunkChests`): `CHEST_COUNT` weights [3, 1] = 0.25 per chunk, [1, 1] = 0.5 in chunks within
  `CHEST_NEAR_CHUNKS = 3` of the start (Chebyshev), collider ≥ `CHEST_SAFE_RADIUS = 200` from the start, off the rings;
  rect footprint `DUNGEON_CHEST`, in `ChunkLayout.chests`. Props and decals keep off `CHEST_CLEAR = 40` round each chest
  (`chestClear`, also across chunk edges), so it stands in open floor in plain sight. Drawn (static
  `chest_full_open_anim_f0`) only once that 0x72 frame is converted.
- **Living tombs** (`tombsIn(rect, seed)` in `fieldDeco.ts`, cached per chunk): `livingTombs` marks tombstones and coffins
  with chance 0.16 (≈ 0.3 per chunk), footprint ≥ 200 from the start, by a per-prop hash (`PlacedProp.living`). They
  keep their prop collider; `ChunkFloor` draws `dungeon_tomb_{kind}_0` unless the battle's gimmicks draw them.

## Planned (not on main)

- **Fortress gimmicks and skills**: shaman shield, archer arrows, ogre skills, tower shots and HP, spike cycle,
  boiling oil (`docs/specs/2026-11-25-fortress-design.md` §6 steps 4–6).
- **Content for `hell`, `abyss`** and difficulties per theme
  (`docs/specs/2026-11-25-stage-structure-design.md` §9). Adding a theme's content is data only: it joins the
  unlock order automatically, with no save change.

## Related

[README](README.md) · [01 architecture](01-architecture.md) · [03 art pipeline](03-art-pipeline.md) ·
[07 meta, save, balance](07-meta-save-balance.md) · [09 recipes](09-recipes.md#9-add-a-floor-layer-set)
