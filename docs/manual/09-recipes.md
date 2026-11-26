# 09 — Recipes

Every recipe ends with the per-change check: the listed tests + `npm run typecheck` + `npm run lint`.
Full suite, e2e and build wait for the end of the phase ([08](08-testing-and-tools.md#verification-policy)).
New art always goes **assets → catalog review by the user → layout/wiring**.

## 1. Add an enemy

Details: [06 Enemies](06-combat-content.md#enemies).

1. `src/core/data/stages.ts`: add the id to `EnemyId`; add `enemy(...)` / `elite(...)` to the stage's `enemies`;
   add `SpawnRule`s to the waves (and `boss.minions` if it should escort the boss).
2. Art: follow [10 Recipes](10-character-design.md#9-recipes) (size class, nearest 0x72 base, family ramp, run offsets).
   0x72 animation → `ANIMATIONS` in `src/game/art/sources.ts` + converter; or hand-drawn `${name}_f0..f3` in
   `src/game/art/custom/<theme>.ts` ([7](#7-add-a-sprite-from-a-code-grid)). A loop with another frame count or
   rate uses `${key}_${i}` keys and an explicit entry in `createAnimations` (like the camp fires).
3. `src/game/assets.ts`: `ENEMY_ART[id] = { anim, scale, radius, color }` (the `Record<EnemyId, …>` type forces it):
   scale 1, radius ≈ 0.4–0.5 × body width, `color` = body base tone.
4. Special movement: reuse `ranged` (keep distance + shoot) or `support` (keep distance, no shot), or add a flag on `EnemyDef` + a pure helper in `src/battle/` + a branch in
   `BattleWorld.moveEnemies` / `tickEnemyStatus`.
5. Tests: `tests/battle/enemies.test.ts` (stats), `tests/core/data.test.ts`, `tests/game/art.test.ts`, the stage's
   balance cases in `tests/core/balance.test.ts`.

Done: typecheck forces every map entry; data and art tests pass; balance targets still hold.

## 2. Add a boss

Details: [06 Bosses](06-combat-content.md#bosses).

1. Enemy entry with `boss(id, name, 1, speed, damage)` in the stage's `enemies`; set `StageDef.boss`
   (`enemyId`, `hp`, `minionHpMult`, `minions`).
2. `BOSS_ATTACKS[id]` in `src/battle/bossAi.ts` (existing attacks, or recipe 3 first).
3. Art per [10 §7](10-character-design.md#7-bosses): a small base (≈16–32 px) from the nearest 0x72 enemy's frames and
   2-tone ramp, ≤ 3 accents, pose frames derived from a run frame; catalog review before wiring.
4. `ENEMY_ART[id]`: integer scale 2–3 (giant slime/frog/orc chief scale 3, radius 18; big demon scale 2, radius 22);
   `ENEMY_LASH_FRAME` if it opens its mouth.
5. Tests: `tests/battle/bossAi.test.ts` (attack cycle), `tests/battle/enemies.test.ts`, balance cases; tune boss HP
   ([07 Tuning](07-meta-save-balance.md#tuning-method)).

Done: cycle test passes; stage balance targets hold.

## 3. Add a boss attack

Details: [06 Adding a boss attack](06-combat-content.md#adding-a-boss-attack-end-to-end).

1. Pure: `BossAttack`, `BOSS_TIMING` (+ enraged), `telegraphTime` branch, hit-test/geometry helpers in
   `src/battle/bossAi.ts` or `src/battle/<attack>.ts`; add to `BOSS_ATTACKS`.
2. Tests first: `tests/battle/bossAi.test.ts` or `tests/battle/<attack>.test.ts` (timings normal/enraged, cycle,
   hit edges, any schedule).
3. World: `warn()` and `fire()` branches in `src/game/combat/world.ts`; per-boss state on `Enemy` stepped in
   `tickBosses`; cleanup in `dropTelegraph` and `clear`.
4. Effect: baked fx (recipe 6) or `Graphics`; depth per [01 Depth](01-architecture.md#depth-layers).
5. Bot: `e.zones` for the warned area; soft zones in `BattleScene.step` for lasting hazards.

Done: pure tests pass; no Phaser import in the pure file (lint).

## 4. Add a weapon

Details: [06 Weapons](06-combat-content.md#weapons).

1. `src/core/types.ts`: `WeaponId`. `src/core/data/items.ts`: `WEAPONS` entry (`hits`/`strikes` for the model).
2. Art: sprite (0x72 `IMAGES` or custom grid); `WEAPON_ART[id]` in `src/game/assets.ts`.
3. Behaviour: an existing `WeaponPattern`, or a new one → `FIRE` entry in `src/game/combat/weapons.ts`,
   `PATTERN_TEXT` in `src/prep/describe.ts`, `siblingGap` in `src/battle/volley.ts` if copies should not alternate.
   Put geometry in `src/battle/geometry.ts` (tested).
4. Locked at first? `UnlockId` + `LOCKED_ITEMS` + `UNLOCKS` + rule in `unlocksFor` (and a save migration if old
   saves must be treated specially).
5. Tests: update the count in `tests/core/data.test.ts`; `tests/core/loadout.test.ts`, `tests/prep/describe.test.ts`;
   balance mono-weapon cases (new weapon must land at 0.5–1.5× greedy average on every stage).

Done: weapon fires in the training room panel (it lists `WEAPONS` automatically) — check only if the user asks.

## 5. Add an item / accessory

1. `AccessoryId` (`src/core/types.ts`), `ACCESSORIES` entry with an existing `AccessoryEffect`.
2. Icon: `ITEM_ICON_SOURCES` (Alex pack) + converter, or a custom grid keyed `icon-${id}`.
3. New effect kind only: `AccessoryEffect` union, `computeLoadout` (`src/core/bag/loadout.ts`), `effectText`
   (`src/prep/describe.ts`), the balance model in `src/core/balance.ts`, `loadoutSummary` if it shows in prep.
4. Locked at first: as in recipe 4 step 4.
5. Tests: `tests/core/data.test.ts` count, `tests/core/loadout.test.ts`, `tests/prep/describe.test.ts`,
   `tests/game/art.test.ts` (icon exists).

## 6. Add an fx effect

Details: [03 pixelfx effects](03-art-pipeline.md#pixelfx-effects).

1. In `/Users/gimgyeongjong/projects/pixelfx`: `node tools/new.mjs bagrogue/<name> [--loop]`, author with
   `_lib.js` helpers and 0x72 colours, `node tools/render.mjs bagrogue/<name>` → show the contact sheet to the user.
2. After approval: `node tools/check.mjs bagrogue/<name>`, `node tools/render.mjs bagrogue/<name> --sheet`.
3. `FX_SOURCES` += `{ name, key: 'fx_<snake>' }`; run the converter with 4 args
   ([03 Regenerate](03-art-pipeline.md#regenerate)); keep the gen diff to your effect.
4. Play: one-shot `playFx(key, x, y, depth)` in `BattleWorld`; looping → a sprite with pivot origin and `play(key)`.
5. Tests: `tests/game/art.test.ts` (looping list and sizes if it loops).

## 7. Add a sprite from a code grid

1. Draw in `src/game/art/custom/<theme>.ts`, palette chars from `PALETTE_0X72`; `#222222` outline for things
   that stand (enemies, props), none for walkable decals.
2. Keys: animation `${name}_f0..f3` (`bobFrames` for a bob), still image without `_f0`.
3. New file → spread into `SPRITES` (`src/game/art/index.ts`) and add to the count in `tests/game/art.test.ts`.
4. Tests: decode, 0x72 colours, outline rule, expected size. Catalog to the user before use.

## 8. Add a stage

Details: [05](05-stages-and-floors.md), [07](07-meta-save-balance.md#adding-a-version).

Stages are the seven theme ids (`StageId`, `STAGE_ORDER`); adding a stage means giving a theme content.

1. `src/core/data/stages.ts`: add the theme's `STAGES` entry (`id`, `name` = `STAGE_INFO[id].name`, `hpScale`,
   `enemies`, 5 `waves`, `boss`, `theme`) and set its `STAGE_INFO[id].bossName`.
2. Enemies and boss: recipes 1–3. Floor: tile pattern (`theme.layers: null`) or a floor set (recipe 9).
3. Unlocks: nothing to do. It joins `availableOrder()` and opens after the previous available theme is cleared
   (`src/core/unlocks.ts`); saves that already cleared that theme open it on their next finished run.
   No save change. Only a new character/item reward needs `unlocksFor` + `UNLOCKS`.
4. Dev and sims: `devBattle`/`devTraining` pick it up from `availableOrder()`; `e2e/sim/difficulty.spec.ts` (stage label).
5. Balance: add the stage to the mono-weapon `it.each` and to the order test in `tests/core/balance.test.ts`;
   tune per [07](07-meta-save-balance.md#tuning-method).
6. Tests: `tests/menu/select.test.ts` (lock hints/order), `tests/core/data.test.ts`; e2e select/lock case in `e2e/menus.spec.ts` (run at phase end).

## 9. Add a floor layer set

Map art is made in pixelfx with `_material.js` ([03](03-art-pipeline.md#map-assets-from-pixelfx-materials)):
1. In a pixelfx worktree branch: `_<theme>.js` factories + one file per asset (`<theme>-floor`, patches, `-decals`,
   props, hazards, gimmicks); every `draw` ends with `snap0x72(p)`.
2. `node tools/render.mjs "bagrogue/<theme>-*" --sheet`, `node tools/check.mjs "bagrogue/<theme>-*"` (fix canvas
   overflow; loop-seam warnings on variant sheets are expected).
3. Compose a catalog, a field sample with the theme's units and GIFs for anything animated; copy to
   `.superpowers/previews/map/`; stop for the user's review.
4. After approval: `FX_SOURCES` + converter (4 args), then the layout below uses the `fx_*` keys.

Then follow the checklist in [05 Add a new stage floor set](05-stages-and-floors.md#add-a-new-stage-floor-set-checklist):
assets file → catalog review → (after approval) `FLOOR_SETS` layout → per-set ground painter in `ChunkFloor` →
`StageTheme.layers` → tests (`tests/game/<theme>.test.ts`, `tests/battle/fieldDeco.test.ts`, `tests/game/art.test.ts`).

## 10. Bump the save version

Details: [07 Adding a version](07-meta-save-balance.md#adding-a-version).

1. `SAVE_VERSION`, `version` literals in `MetaState`/`RunState`, `createMeta`, `createRun`.
2. `metaVnToVn1` chained in `migrateMeta`; `migrateRun` bump.
3. Fixtures: `tests/core/save.test.ts` (incl. the "unknown version" numbers), `tests/menu/select.test.ts`,
   `tests/core/balance.test.ts`, `e2e/menus.spec.ts`, `e2e/sim/difficulty.spec.ts`.
4. Tests: migration from every older version, progress never moves backwards, round trips;
   run `tests/core/save.test.ts`, `tests/save/storage.test.ts`, `tests/flow/session.test.ts`.

## 11. Make an original character's motions

1. Fill in a sheet for the character in [13](13-character-sheets.md) from the template. Get the base sprite approved
   (the user's own drawing wins; read it into a grid from a Piskel screenshot or file).
2. Copy `scripts/motion-kit/characters/knight.json` to `<name>.json`. Fill in:
   - the grid;
   - the row map;
   - the hip columns and the leg/foot colours;
   - the hurt and shut-eye pixels.
3. Run `python3 scripts/motion-kit/motion_kit.py scripts/motion-kit/characters/<name>.json`. It needs Pillow.
4. Read `stage5_qa.json`. Every gate must pass. If one fails, change the spec or the tables and run again.
5. Show the user stages 1–3, `stage4_all_motions.gif`, the game-scale GIF and one GIF per motion. Iterate on the
   feedback, and record each new rule in 10 §11 / 12.
6. After approval, convert the frames to code grids in `src/game/art/custom/`, then wire them up (recipe 7).

Small monsters: edit `scripts/motion-kit/small_monsters.py`, run it, and check the run frames beside the 0x72
cast at game scale (no weapon, no red band, equal eyes).

Details: [10 §11](10-character-design.md), [12](12-asset-requirements.md) (§2 kinds, §7 motion, §9 checklist).

## Related

[README](README.md) · [03](03-art-pipeline.md) · [05](05-stages-and-floors.md) · [06](06-combat-content.md) ·
[07](07-meta-save-balance.md) · [08](08-testing-and-tools.md) · [10](10-character-design.md)
