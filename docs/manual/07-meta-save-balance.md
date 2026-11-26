# 07 — Meta progression, saves, balance

## Meta progression

Data: `src/core/data/meta.ts`. Reducer: `applyMeta(state, command)` in `src/core/meta.ts`
(commands `runFinished`, `levelUp`, `buyPerk`, `tutorialSeen`; rejections come back as a `rejected` event).

| Piece | Code |
|---|---|
| Stars per run | `starsFor(summary)` = `reached` + `CLEAR_BONUS_STARS` (10) on a win |
| Gold per run | `settleGold(run, won)` in `src/core/run.ts`: coins + paid value of kept items (full on a win, × `mods.sellRate` on a loss) − `startValue`, min 0; bag pieces excluded |
| Best record | `best[stageId]` = max(reached, 7 on a win) — 1–5 waves, 6 boss reached, 7 cleared; `best` is partial (missing = never played) |
| Stage unlocks | `meta.stages` (every stage ever unlocked) = `unlockedStages(meta)` after each run, `stageUnlocked` events ([05](05-stages-and-floors.md#unlock-rule)) |
| Growth level | 0..`GROWTH_MAX` (40), cost `growthCost(L) = round(30 × 1.18^(L−1))` gold, stats cycle through `GROWTH_STATS` (damage +2%, HP +4, attack speed +1.5%, armor +0.5) |
| Caps | Level stops at `GROWTH_CAPS` 10 / 20 / 30 until a perk of that tier is bought (`growthCap(perks)`) |
| Perks | `PERKS` (3 per tier), cost `PERK_COST` 15 / 30 / 50 stars, need the tier's level (`perkRequiredLevel`) |
| Run modifiers | `runModsFor(meta)` → `RunMods`, frozen into `RunState.mods` at run start |
| Unlocks | `unlocksFor(summary)` (characters and items only); locked shop items in `LOCKED_ITEMS`; labels in `UNLOCKS` |

Item unlocks: `lightning-orb` (reach wave 5), `throwing-axe` (100 coins in a run), `fire-charm` (any weapon ★3),
`lucky-pendant` (dungeon clear). Character `hunter`: forest clear. Stage unlocks: [05](05-stages-and-floors.md#unlock-rule).
Menu view models: `src/menu/progress.ts` (`growthView`, `perkTiers`, `unlockRows`), `src/menu/select.ts`, `src/menu/result.ts`.

## Save format

| Key (`src/save/storage.ts`) | Content | Written |
|---|---|---|
| `META_KEY = 'bagrogue.meta.v1'` | `MetaState` | after every meta dispatch (`GameSession` subscribes) |
| `RUN_KEY = 'bagrogue.run.v1'` | `RunState` | run start, entering prep, `nextWave` (at once); prep commands (300 ms debounce); tab hidden / pagehide (`flush`); cleared when the run settles |

The `.v1` in the key is not the format version — `version` inside the JSON is. Current: `SAVE_VERSION = 5`
(`src/core/save.ts`), and both `MetaState.version` and `RunState.version` are the literal type `5`.

Load path: `parseMeta` / `parseRun` → `JSON.parse` → `migrateMeta` / `migrateRun` → shape guard
`isMetaState` / `isRunState`. Errors: `invalidJson`, `unsupportedVersion`, `invalidShape`. On any failure storage
keeps the text under `${key}_backup`, removes the key, and the session shows a notice (`NOTICES` in
`src/flow/session.ts`); a corrupt run drops only the run. Unavailable storage → play without saving.

`isMetaState` checks that `best` keys are `StageId`s with values 0–7, `stages` holds only `StageId`s, level/perk
consistency, known unlock and perk ids. `isRunState` checks the character id, that the stage is a `StageId` with
content (`isAvailable`), board bounds, staging 3–4 slots, `isMods` bounds, `pieces`.

### How v4 → v5 was done (movable bag pieces)

- `RunState.pieces` (`AttachedPiece[]`): bag pieces attached during the current prep, still movable. `migrateRun`
  v4 → v5 adds `pieces: []` (what was attached before stays attached); `migrateMeta` v4 → v5 only bumps `version`.
  `isRunState` checks each piece (bag-piece id, board bounds, rotation).
- Rules (`src/core/run.ts`): `place` of an attached piece's uid moves it (`movePiece`: lift, then the same
  `checkBagPiecePlacement` as from staging); `unplace` puts it back in staging; `sell` refunds it. Lifting needs no item
  on its cells (`pieceHoldsItems`) and the rest of the bag still in one piece (`bagConnected`, else `bagWouldSplit`).
  `nextWave` empties `pieces` (fixed from then on). Prep: a movable piece gets a light `#d3bfa9` 1-px rim pulsing
  (alpha 1 ↔ 0.6), yellow when selected; none while an item sits on it (`pieceBlocked`; a tap then toasts
  「조각 위 아이템을 먼저 옮겨요」). Tap selects it; rotate tries in place, then one cell to a side (`PIECE_KICKS`,
  `rotatePiece` in `src/prep/rotate.ts`) and otherwise leaves it where it is (「돌릴 자리가 없어요」, never back to
  staging); drag moves it.

### How v3 → v4 was done (theme ids)

- `metaV3ToV4`: `best` keeps `forest`, `swamp`; `crypt` → `dungeon`. New `stages`: `['forest']`, + `'swamp'` if
  `unlocked` had `'swamp'`, + `'camp', 'fortress', 'dungeon'` if it had `'crypt'`, then merged with
  `unlockedStages` of the migrated records. `unlocked` drops `'swamp'` and `'crypt'` (stage unlocks are computed now).
- `migrateRun`: v3 → v4 maps `stageId: 'crypt'` → `'dungeon'`; v1/v2 runs go through v3 first.
- After v4, a theme gaining content needs no save change: `best` and `stages` are keyed by theme id.

### How v2 → v3 was done (swamp)

- `metaV2ToV3`: `best.swamp = 0`; if `unlocked` has `'crypt'` and not `'swamp'`, append `'swamp'` (the swamp sits
  before the crypt, so progress never moves backwards).
- `migrateMeta` steps one version at a time: v1 → `metaV1ToV2` (refund removed upgrades) → `metaV2ToV3` → `metaV3ToV4`.
  Malformed old saves are returned unchanged so the shape guard rejects them.
- `migrateRun`: v1 → v3 adds `mods: NO_MODS, startValue: 0`; v2 → v3 only bumps `version`.

### Adding a version

For v(n+1) (only for a real format change; new theme content needs none):

1. `SAVE_VERSION = n+1`; change the `version` literal in `RunState` and `MetaState` (`src/core/types.ts`),
   `createMeta()` and `createRun()`.
2. Add `metaVnToVn1(raw)` and chain it at the end of `migrateMeta` (accept versions 1..n). Fill every new field
   with a neutral value. Never remove an unlock, never lower stars/gold/level.
3. `migrateRun`: bump vn → vn+1 (add defaults for any new run field).
4. Update fixtures that spell out a version or the full stage/unlock lists:
   - `tests/core/save.test.ts` — migration cases, and the "unknown version" asserts that use `version: 4`
     (move them to the next unused number);
   - `tests/menu/select.test.ts` (`best`/`stages` objects), `tests/core/balance.test.ts` (`ALL_UNLOCKED.unlocked`);
   - `e2e/menus.spec.ts` (`META`), `e2e/sim/difficulty.spec.ts` (`ALL_UNLOCKED`);
5. Tests: a vn save converts (fields added, unlock rule), older versions still convert through the chain,
   current saves round-trip. Run `tests/core/save.test.ts`, `tests/save/storage.test.ts`, `tests/flow/session.test.ts`.

## Balance tests

`tests/core/balance.test.ts` drives the approximate model in `src/core/balance.ts` (`simulateRun`,
`greedyStrategy`, `monoWeaponStrategy`, `noSpendStrategy`, `effectiveDps`, `singleTargetDps`, `estimateWave`,
`estimateBoss`, `MODEL`). 50 seeds (`SEEDS`), squire.

| Test | Target (wins of 50) |
|---|---|
| Greedy, forest, fresh meta | 30–45 |
| No-spend bot, forest | loses on wave 3 or 4 (5 seeds) |
| Mono-weapon build vs greedy average `finalDps`, per stage (`it.each(['forest','swamp','dungeon'])`) | ratio 0.5–1.5 for every unlocked weapon |
| Stage order, all unlocked | forest > swamp > dungeon; swamp 30–35 |
| Dungeon, all unlocked | 8–30 |
| Growth never hurts (dungeon) | wins(Lv0) ≤ wins(Lv10 + `startCoins`) ≤ wins(Lv20 + `startCoins`, `bossDamage`), last > first |

Runtime guards: `seededRuns` awaits `setImmediate` after every run (`tick`) so long synchronous loops do not starve
vitest's worker RPC (timeouts otherwise), and the mono-weapon check is split per stage with `it.each` and a
120 s timeout. Keep both patterns when you add a stage (add it to the `it.each` list and to the order test).

The model is more forgiving than the real game (no space, no mud slow). Unit tests only pin model targets;
real difficulty is checked by play and by the browser sim.

### Tuning method

1. Change **one stage** only; leave other stages' numbers alone.
2. Tune the **boss HP** first (steps of 250–500) with `hpScale` at its spec value. The swamp got its target this way
   (5000 → 5500 at `hpScale` 1.15).
3. Only if boss HP alone cannot reach the target, step `hpScale` by 0.05.
4. Rerun just the affected balance cases (`npx vitest run tests/core/balance.test.ts -t swamp`), then the whole file once.
5. Record the measured wins in the commit message (e.g. `greedy F/S/C = 41/31/25`).

## Difficulty sim (browser)

`npm run sim:difficulty` = `SIM=1 playwright test e2e/sim/difficulty.spec.ts --workers=6 --reporter=line`.
The bot (`?bot=1&speed=N`) plays whole runs per stage (greedy prep, autopilot battles) and prints one `RESULT`
JSON line per run (summary + real seconds). Env: `RUNS` (default 4 per stage), `SPEED` (default 4, max 8).
Skipped in normal e2e. It takes minutes; run it only when the user asks.

## Related

[README](README.md) · [05 stages and floors](05-stages-and-floors.md) · [08 testing](08-testing-and-tools.md) ·
[09 recipes](09-recipes.md#10-bump-the-save-version)
