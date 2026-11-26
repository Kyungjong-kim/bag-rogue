# Bag Rogue developer manual

Bag Rogue is a 2D top-down survivor-like roguelike for the mobile portrait web (360×640, touch first).
A run is one stage: 5 timed waves and a boss, with a **prep** screen (shop + grid-bag puzzle) between rounds.
Weapons in the bag attack on their own; the player only moves. Finished runs pay stars and gold that buy
meta progression (growth levels, breakthrough perks, unlocks).
Stack: Phaser 3 (battle, prep) + React 19 / `@kyungjong-kim/ui-kit` (menus) + TypeScript, Vite, Vitest, Playwright.

## How to use this manual

- Read this page, then [01-architecture.md](01-architecture.md), before changing code.
- For a concrete job, open [09-recipes.md](09-recipes.md); every recipe links the section with the details.
- **Code wins.** Every path, export and constant here was checked against `main`. If a doc and the code disagree,
  trust the code, fix the doc, and add the mismatch to [Known drift](#known-drift) if you cannot resolve it.
- The specs in `docs/specs/` are design intent and history (Korean). The manual describes current behaviour.
- The plans in `docs/plans/` show how work was cut into tasks; reuse their shape (global constraints, files, tests per task).

## Read this for that task

| Task | Read |
|---|---|
| Understand the layers, the run loop, where code goes | [01-architecture.md](01-architecture.md) |
| How work is planned, branched, verified and committed | [02-dev-process.md](02-dev-process.md) |
| Add or regenerate a sprite, animation or baked effect | [03-art-pipeline.md](03-art-pipeline.md) |
| Decide how new art should look (palette, outline, shading) | [04-art-style-guide.md](04-art-style-guide.md) |
| Draw a new character, enemy, elite or boss (sizes, ramps, faces, frames) | [10-character-design.md](10-character-design.md) |
| Make any new sprite, motion or effect: the asset generation guide (process, kinds, rules, gates, checklist, review log) | [12-asset-requirements.md](12-asset-requirements.md) |
| One character's own look (headgear, features, colours, items) or a new character's sheet | [13-character-sheets.md](13-character-sheets.md) |
| Boss attacks, player or special motions: the joint rig, anatomy-based keys, speed techniques, painting on the rig, effects, export | [14-rig-animation.md](14-rig-animation.md) |
| Add a stage, a floor layer set, obstacles, hazards | [05-stages-and-floors.md](05-stages-and-floors.md) |
| Add an enemy, boss, boss attack, weapon, accessory | [06-combat-content.md](06-combat-content.md) |
| Unlocks, perks, save format and migrations, balance tuning | [07-meta-save-balance.md](07-meta-save-balance.md) |
| Run tests, e2e, the dev server, dev URLs | [08-testing-and-tools.md](08-testing-and-tools.md) |
| Step lists with files, tests and done criteria | [09-recipes.md](09-recipes.md) |

## Files

| File | Contents |
|---|---|
| [01-architecture.md](01-architecture.md) | Directory map, purity rule, run data flow, battle wiring, depth, main loop |
| [02-dev-process.md](02-dev-process.md) | Pipeline, subagents, verification policy, art review workflow, git rules |
| [03-art-pipeline.md](03-art-pipeline.md) | Code-grid sprites, converter, boot, palette rule, pixelfx, licences |
| [04-art-style-guide.md](04-art-style-guide.md) | Camera and pixel scale, shading, height classes, hazards vs decoration, stage colour, palette, effects |
| [05-stages-and-floors.md](05-stages-and-floors.md) | Stage data, unlock rule, layered floors, chunks, obstacles, puddles |
| [06-combat-content.md](06-combat-content.md) | Enemies, waves, bosses and attacks, weapons, statuses, feedback caps |
| [07-meta-save-balance.md](07-meta-save-balance.md) | Meta progression, saves and migrations, balance tests and tuning |
| [08-testing-and-tools.md](08-testing-and-tools.md) | Commands, test layout, e2e notes, dev server and dev URLs |
| [09-recipes.md](09-recipes.md) | Copy-able step lists for common jobs |
| [11-team-roles.md](11-team-roles.md) | Role sessions (coordinator, character design, map design, balance), ownership, branches, ports |
| [10-character-design.md](10-character-design.md) | Measured character/monster patterns: size classes, ≤ 3-tone ramps, faces, run cycles, boss scale, checklist |
| [12-asset-requirements.md](12-asset-requirements.md) | Asset generation guide (shared rules only): work rules (§0, read first), process, kinds, base proportions, common face/monster/effect rules, motion pipeline and gates, principles, checklist, feedback log |
| [13-character-sheets.md](13-character-sheets.md) | Per-character custom requirements (knight, goblin, skeleton, bosses) and the sheet template for new characters |
| [13a-character-handoff.md](13a-character-handoff.md) | Character-design handoff (2026-11-26): the user's repeated corrections verbatim, open work (ogre base awaiting approval), approved vs unused files, tool state |
| [14-rig-animation.md](14-rig-animation.md) | Rig animation: the shared joint rig (`rig.py`, `props.py`), joint tables from real motion, blob animation with anticipation / smear / hit-stop / squash and stretch, painting on the rig, effect layers, final-round export |

Specs: [bag-rogue-design](../specs/2026-11-23-bag-rogue-design.md) ·
[meta-progression-design](../specs/2026-11-23-meta-progression-design.md) ·
[theme-stages-design](../specs/2026-11-24-theme-stages-design.md) ·
[stage-structure-design](../specs/2026-11-25-stage-structure-design.md).
Repo rules for agents: [CLAUDE.md](../../CLAUDE.md).

## Glossary

| Term | Meaning (code name) |
|---|---|
| Run | One play of one stage, from wave 1 to win/loss (`RunState`, `src/core/run.ts`) |
| Meta | Progress kept between runs: stars, gold, level, perks, unlocks, best records (`MetaState`, `src/core/meta.ts`) |
| Stage / theme | One of seven themes (`StageId`: forest, swamp, camp, fortress, dungeon, hell, abyss; `STAGE_ORDER`); those with content have their own enemies, waves, boss and floor (`StageDef` via `stageDef(id)` in `src/core/data/stages.ts`). The old 지하묘지 `crypt` is now 던전 `dungeon` |
| Round | One battle: a wave or the boss (`Round` in `src/battle/enemies.ts`) |
| Wave | Timed round with spawn rules (`WaveDef`); `WAVE_COUNT = 5` per stage |
| Prep | The shop + bag screen between rounds (`PrepScene`, logic in `src/prep/`) |
| Loadout | Final weapon and player stats computed from the bag for one battle (`computeLoadout`) |
| ★ (star level) | Item merge level 1–3, multiplies damage/effects by `STAR_DAMAGE` |
| Stars / gold | Meta currencies: stars from reached round + clear bonus, gold from settled run value |
| Perk | Breakthrough upgrade bought with stars (`PERKS`, `PerkId`) |
| hpMult / hpScale | Per-wave and per-stage enemy HP multipliers (`WaveDef.hpMult`, `StageDef.hpScale`) |
| Elite | Enemy defined with `elite()`: always drops 5 coins (`EnemyStats.elite`) |
| Boss pattern | A boss's attack list cycled in order (`BOSS_ATTACKS`, `BossAttack` in `src/battle/bossAi.ts`) |
| Telegraph | The warning before a boss attack (mode `'telegraph'`, drawn by `BattleWorld.warn`) |
| Enrage | One-time boss speed-up at `BOSS_ENRAGE_AT` (50%) HP |
| Danger zone / soft zone | Circles the dev bot leaves at once (boss warnings) / drifts out of gently (mud, poison, props) |
| Layer L1–L4 | Layered floor: L1 base tiles, L2 patches + dirt, L3 decals, L4 obstacle props |
| Floor set | One family of floor art + layout rules (`FloorSet`, `FLOOR_SETS` in `src/battle/fieldDeco.ts`) |
| Chunk | 256 px floor square (`FIELD_CHUNK`), laid out by `chunkLayout`, drawn by `ChunkFloor` |
| Prop / collider | L4 sprite with a footprint circle that blocks the player and normal enemies |
| Hazard | Ground effect: swamp mud puddles (slow) and boss poison pools (damage over time) |
| Grid sprite | `Sprite { palette, rows }`: one char per pixel, `.` transparent (`src/game/art/grid.ts`) |
| fx | Baked pixelfx effect: frames `${key}_${i}` + `FX_ANIMS[key]` (`src/game/art/gen/fx.ts`) |
| Copy slot | A weapon's index among copies of the same weapon (`copySlots` in `src/battle/volley.ts`) |
| Pure / engine-free | Code that imports neither `phaser` nor `react` and is unit-tested in node |

## Known drift

Specs vs code on `main` (code is right unless noted):

1. Theme spec §8 names the floor-set field `StageTheme.floor`; code calls it `layers` (`'meadow' | 'bog' | null`).
   The recolor path is gone as the spec says (forest `meadow`, swamp `bog`, dungeon the 0x72 tile floor).
2. Plan 6B task 1 (`src/game/art/custom/floors.ts`, keys `floor_meadow_1..8`) was not built; the forest instead
   uses the layered `meadow` set in `src/game/art/custom/forest.ts` (`meadow_base_0..3`, patches, decals, props).
3. Main spec §2.5 says hammer copies use a 0.3 s hit cooldown and stagger by `0.3 × rank ÷ copies`; code uses
   `SPIN_HIT_COOLDOWN = 0.6` for both (`src/battle/spin.ts`).
4. Theme spec §4.1 lists giant frog HP 5000; code (and main spec §2.8) use 5500.
5. Main spec §3.2 lists `core/bag/shape.ts` and `ui/screens/ProgressScreen`; shapes live in `src/core/bag/grid.ts`
   and the screen is `src/ui/screens/GrowthScreen.tsx`.
6. Main spec §6.5 lists the purity dirs without `src/game/art/**`; ESLint also covers it.
7. Save keys are still named `bagrogue.meta.v1` / `bagrogue.run.v1` while the format is v4. Intentional: the
   key name is not the version; `version` inside the JSON is.
8. `THIRD_PARTY_NOTICES.md` lists 4 pixelfx effects; 8 are shipped (`FX_SOURCES`).
9. Plan 6B task 2 tunes `hpScale` (step 0.05) before boss HP; the method that produced current numbers (swamp)
   tuned boss HP first with `hpScale` at its spec value. Follow [07](07-meta-save-balance.md#tuning-method).
10. Suspect, not verified: `e2e/battle.spec.ts` "sprites stay in front of the floor" looks up a `TileSprite`
    floor on the forest, which now draws `ChunkFloor` render textures; the test falls back to depth 0.
11. The pixelfx clone's `records/bagrogue/` currently differs from the committed `gen/fx.ts` for the mud and
    poison-pool effects: a fresh converter run rewrites those frames. See [03](03-art-pipeline.md#regenerate).
12. Older specs and plans say 지하묘지 / `crypt` (and 숲길 for the forest); code calls it 던전 / `dungeon` (forest 숲).
    The stage-structure spec §6 stores records per `StageKey` (`theme:difficulty`); step 1 (Plan 7) keys them per
    theme id (`best`, `stages`), difficulties come later.

## Related

[01-architecture.md](01-architecture.md) · [09-recipes.md](09-recipes.md) · [CLAUDE.md](../../CLAUDE.md)
