# 05 — Stages and floors

## Stage data

All stages are in `src/core/data/stages.ts` → `STAGES: Record<StageId, StageDef>`. Key order is the select-screen
order (`stageOptions` in `src/menu/select.ts` uses `Object.values(STAGES)`).

| `StageDef` field | Meaning |
|---|---|
| `id`, `name` | `StageId` (`'forest' \| 'swamp' \| 'crypt'` in `src/core/types.ts`), Korean display name |
| `hpScale` | Stage HP multiplier on top of each wave's `hpMult` (forest 1, swamp 1.15, crypt 1.5) |
| `enemies` | `Partial<Record<EnemyId, EnemyDef>>` — every enemy that can appear in this stage, boss included |
| `waves` | 5 × `WaveDef { duration, hpMult, maxAlive, spawns: SpawnRule[] }` |
| `boss` | `BossDef { enemyId, hp, minionHpMult, minions }` |
| `unlock` | `UnlockId` needed to pick it, or `null` |
| `theme` | `StageTheme { puddles, layers }` |

`StageTheme`:

| Field | Values | Effect |
|---|---|---|
| `puddles` | `boolean` | Mud puddles that slow the player (swamp) |
| `layers` | `'meadow' \| 'bog' \| null` | Layered chunk floor with obstacles; null = 0x72 tile-pattern floor |

Current: forest `{ puddles: false, layers: 'meadow' }`, swamp `{ puddles: true, layers: 'bog' }`,
crypt `{ puddles: false, layers: null }`.

## Unlock chain

| Win | Unlocks (`unlocksFor` in `src/core/meta.ts`) |
|---|---|
| forest | `hunter`, `swamp` |
| swamp | `crypt` |
| crypt | `lucky-pendant` |

Condition text shown while locked: `UNLOCKS` in `src/core/data/meta.ts`. A stage's `unlock` id must be in
`UnlockId` and `UNLOCKS`. Inserting a stage in the chain also needs a save migration that opens it for saves that
already opened the next stage ([07](07-meta-save-balance.md#adding-a-version)).

## Floors: two systems

`BattleScene.drawFloor()`:

- **Tile-pattern floor** (`layers: null`): one 256 px canvas texture `floor-pattern-${stageId}` of random
  `floor_${n}` tiles (fixed `FLOOR_SEED`), repeated by a `TileSprite` that follows the camera.
- **Layered floor** (`layers` set): `new ChunkFloor(scene, set, config.seed)`; first `update(view, true)` builds
  every visible chunk, later frames build at most `BUILDS_PER_FRAME = 1`. `followFloor()` calls `update` each step.

## Layered floor (L1–L4)

Layout is pure (`src/battle/fieldDeco.ts`), drawing is Phaser (`src/game/field/chunks.ts`).
Rules per set live in `FLOOR_SETS[set]: FloorSetDef`; `FloorSet = 'meadow' | 'bog'`.

| Layer | Content | Layout (`chunkLayout`) | Drawing |
|---|---|---|---|
| L1 base | Near-plain 16×16 tiles, weighted (`base`) | `base[]`: `FIELD_TILES²` tile indices | `${set}_base_${i}` into the chunk RenderTexture |
| L2 patches | Ground blobs (`patches.kinds`, `count` weights): meadow lush grass; bog moss and wet muck | `patches[]` by top-left | `${set}_patch_${kind}` |
| L2 water (bog) | Pools (`water.kinds`, `count`), kept apart and off the mud puddles; **obstacles**: each has a water-body ellipse `collider { dx, dy, rx, ry }` (relative to the pool box centre, `dx` mirrored with the patch) | appended to `patches[]` after the others | `${set}_patch_pool_*` |
| L2 dirt (meadow) | Trails (world-space noise contour, gated) + per-chunk `clearings`; `trails: null` = none | `dirtMask(set, cx, cy, seed)` → `DIRT_SPAN²` cells (0 grass · 1 edge · 2 dirt · 3 trodden · 4 rut), 1 px apron | `GROUND_PAINTERS[set]` (`paintMeadowDirt`) → throwaway texture, stamped, removed |
| L3 decals | Clusters (`clusters`), `clumpOnly` filter, `edgeTufts` along dirt; bog adds `water.rim` plants on pool edges, `water.floating` lily pads only inside pools, `propDecals` (mushrooms, moss, twigs by trees) at prop feet | `decals[]` by top-left, kept off props, sparse on dirt (`onDirt`), off water except floating ones | `${set}_decal_${kind}` (no `#222222` outline: walkable) |
| L4 props | Grove (`grove`) + scatter (`scatter`), each with a footprint `Collider { dx, dy, r }` | `props[]` by pivot (bottom centre) | Separate `Image`s, origin (0.5, 1), depth `entityDepth(pivot y)` |

Trails are a world-space field, so they continue across chunk edges (tested via the apron).
Layout is deterministic: `createRandom(hashSeed(seed, cx, cy, 0xf1e1d))`; same set + chunk + seed = same chunk.

### Spacing rules (enforced in `tryProp` and the pool placement, tested in `tests/battle/fieldDeco*.test.ts`)

Two collider kinds: props are circles `{ x, y, r }`; pools are axis-aligned ellipses `{ x, y, r, ry }` (`r` the
horizontal radius). The rules below hold between any two obstacles of either kind (gaps measured edge to edge).

| Rule | Constant |
|---|---|
| Free space between any two colliders (player is a 6 px circle) | `PROP_GAP = 20` |
| Distance between two prop pivots | `PROP_SPACING = 40` |
| No collider within this distance of the world origin | `PROP_SAFE_RADIUS = 96` |
| Collider + `PROP_GAP / 2` stays inside its own chunk (so neighbours keep the gap) | — |
| No prop on dirt (`dirt(fx, fy) < r + 3` is rejected) | — |
| No prop on water: off the pool sprite (grown by `r + 4`) and a full `PROP_GAP` from its water body | bog |
| Pools: water body inside the chunk with `PROP_GAP / 2` to spare, `PROP_GAP` from each other, edge ≥ `PROP_SAFE_RADIUS` from the origin | bog |
| No prop on a mud puddle (puddle ellipse grown by `r + 6`; puddles from `puddlesIn(…, seed)`, the battle's seed) | `avoidPuddles` (bog) |

`propColliders(set, cx, cy, seed)` returns every obstacle of the chunk in world px (prop circles, then pool
ellipses); `onDirt(...)` is the point query. `tests/battle/fieldDecoBog.test.ts` also flood-fills each chunk's
walkable area (player radius) over 300 seeds to prove no floor is sealed off.

### `ChunkFloor` (`src/game/field/chunks.ts`)

- One `RenderTexture` per chunk (L1–L3 baked), at depth `DEPTH.floor`; props as y-sorted images.
- Keeps chunks within `MARGIN_CHUNKS = 1` around the view, destroys the rest.
- `near(x, y, range)` returns colliders of live chunks; it widens the search by `MAX_COLLIDER_R = 30` (bog pool
  water up to `rx` 25.5 plus offset). **Raise it if a new collider reaches further from its centre.**
- `paint` takes the dirt painter from `GROUND_PAINTERS[set]` (meadow: `paintMeadowDirt`); a set without one (bog)
  skips the dirt layer.

## Obstacles

`src/battle/obstacles.ts`: `pushOut(p, r, colliders)` and `blockedBy(p, r, colliders)` over `Circle { x, y, r, ry? }`
— a circle, or with `ry` an ellipse. The obstacle is grown by the mover's radius on both axes and an overlapping
centre is pushed radially (in the grown shape's scale) onto its edge, 3 passes, so a step into it becomes a slide.

| Who | Collides with props? | Where |
|---|---|---|
| Player | yes (props and bog pools), radius `PLAYER_RADIUS` | `BattleScene.movePlayer` |
| Normal enemies and elites | yes, own `radius` | `BattleWorld.moveEnemies` (`!e.stats.boss`) |
| Bosses, projectiles, coins, tongue pull | no | — |
| Spawns | retried `SPAWN_RETRIES = 4` times with clearance `SPAWN_CLEARANCE = 8` | `BattleWorld.spawnPoint` |
| Dev bot | obstacles within 70 px become soft zones (`r + 8`; for pools `r` is the long radius) | `BattleScene.propZones` |

## Hazards

**Mud puddles** (`src/battle/puddles.ts`, swamp): field cut into `PUDDLE_CELL = 160` squares; each holds a puddle
with `PUDDLE_CHANCE = 0.35`, size from `PUDDLE_SIZES` (24×12, 32×16, 48×24 ellipses), none within
`PUDDLE_SAFE_RADIUS = 48` of the start. `puddlesIn(rect, seed)` returns those overlapping a rect; `inPuddle(p, list)`
tests ellipses. Player speed × `MUD_SLOW = 0.6` inside any (once). `BattleScene.syncPuddles` keeps looping
`fx_mud_s/m/l` sprites at `DEPTH.puddle`, start frame and flip from an FNV hash of the puddle key.

**Poison pools** (`src/battle/spit.ts`, any stage with a spitting boss): see
[06](06-combat-content.md#spit-and-poison-pools). Both hazards are soft zones for the bot.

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

### Bog set (swamp)

Calm murky ground (`BOG_GROUND`), moss carpets and pale wet-muck stains (`patches`), 1–3 pools per chunk with
reeds and cattails on their rims and lily pads only inside, a few open-floor tufts, mushrooms and moss at the feet of
props and twigs by the dead trees. Props: `deadtree`, `deadtree_s`, `rock_moss`, `log_rot` (one centre circle),
`stump_old`; fewer than the forest (small dead-tree clumps + scatter), never on water or a mud puddle. The pools
(`BOG_POOLS` in `bog.ts`: size and water-body ellipse per size) block movement like props.

## Planned (not on main)

- **Orc fortress** (`'orc-fort'`, between swamp and crypt, theme spec §7, `docs/plans/2026-11-25-plan6b-orc-fort.md`):
  masked orc, orc shaman (shield), ogre boss with a quake attack, save v4, floor set `fortress`. Not started.

## Related

[README](README.md) · [01 architecture](01-architecture.md) · [03 art pipeline](03-art-pipeline.md) ·
[07 meta, save, balance](07-meta-save-balance.md) · [09 recipes](09-recipes.md#9-add-a-floor-layer-set)
