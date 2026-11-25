# Plan 7: Theme foundation (7 theme ids, theme-order unlocks, save v4)

> Spec: `docs/specs/2026-11-25-stage-structure-design.md` §9 step 1 (canonical). One implementer, one task. Process (CLAUDE.md, manual 02, user 2026-11-25): **no new tests and no test runs** in this plan — tests come in step 8 once content exists. Gates are `npm run typecheck` and `npm run lint` only. Existing tests/e2e that stop compiling because of renames are fixed mechanically (rename ids), nothing more. No sims, no screenshots.

**Goal:** Stage ids become the seven theme ids, the crypt becomes the dungeon, stages unlock in theme order skipping themes that have no content yet, and save v4 stores records/unlocks per theme id — so later themes (camp, fortress, hell, abyss) drop in by adding data, with no save change.

**Out of scope:** difficulties, `StageKey`, reward multipliers, override table, visual tiers (spec §9 steps 6–7; see `docs/plans/2026-11-25-difficulty-draft.md`).

## Global constraints

- Theme ids and order: `forest` 숲, `swamp` 늪지대, `camp` 캠프, `fortress` 요새, `dungeon` 던전, `hell` 지옥, `abyss` 심연. Content exists for forest, swamp, dungeon.
- `crypt` → `dungeon` everywhere (id, name 던전). Its enemies, waves, boss and numbers stay exactly the same; forest and swamp numbers stay exactly the same.
- Saves never move progress backwards. Purity rule and git rules: CLAUDE.md. Commits: `git -c user.name=Kyungjong-kim -c user.email=rudwhd4474@naver.com commit`, no trailer, never push.

## Changes

**Types (`src/core/types.ts`)**
- `export type StageId = 'forest' | 'swamp' | 'camp' | 'fortress' | 'dungeon' | 'hell' | 'abyss'` (keep the name `StageId`; it now means theme id).
- `UnlockId` drops `'swamp' | 'crypt'` (characters/items only).
- `MetaState`: `version: 4`; `best: Partial<Record<StageId, number>>`; new `stages: StageId[]` (every stage ever unlocked; persisted so nothing re-locks when the order changes).
- `MetaEvent` gains `{ type: 'stageUnlocked'; id: StageId }`.

**Stage data (`src/core/data/stages.ts`)**
- `STAGE_ORDER: readonly StageId[]` (the 7 ids above) and `STAGE_INFO: Readonly<Record<StageId, { name: string; bossName: string | null }>>` (names 숲, 늪지대, 캠프, 요새, 던전, 지옥, 심연; boss names from the content where it exists, else null).
- `STAGES: Readonly<Partial<Record<StageId, StageDef>>>` with entries `forest`, `swamp`, `dungeon` (today's crypt entry renamed; `name` fields become the short theme names above). `StageDef.unlock` is removed (unlocks are computed).
- `stageDef(id: StageId): StageDef` — throws `Error('No content for stage <id>')` if missing. `isAvailable(id): boolean`. Replace every `STAGES[x]` read in the game with `stageDef(x)`.

**Unlocks (`src/core/unlocks.ts`, new, pure)**
- `availableOrder(): StageId[]` = `STAGE_ORDER` filtered by `isAvailable`.
- `isCleared(meta, id) = (meta.best[id] ?? 0) > BOSS_REACHED`.
- `unlockedStages(meta): StageId[]` = `forest` ∪ `meta.stages` ∪ the next available stage after each cleared one, returned in `STAGE_ORDER` order.
- `isUnlocked(meta, id)`, `lockHint(id): string` = `'<previous available stage name> 클리어 시 열림'`, or `'준비 중'` when not available.

**Meta (`src/core/meta.ts`, `src/core/data/meta.ts`)**
- `createMeta()`: `version: 4`, `best: {}`, `stages: ['forest']`.
- `finishRun`: record `best[id]`; then set `meta.stages = unlockedStages(meta)` and emit `stageUnlocked` for each new id.
- `unlocksFor`: `hunter` on a forest win (unchanged), `lucky-pendant` on a dungeon win; remove the swamp/crypt stage unlocks. `UNLOCKS`: drop the swamp/crypt rows; lucky-pendant condition `'던전 클리어'`.

**Save (`src/core/save.ts`)**
- `SAVE_VERSION = 4`; meta chain v1 → v2 → v3 → v4; `metaV3ToV4`:
  - `best`: keep `forest`, `swamp`; `crypt` → `dungeon`.
  - `stages`: `['forest']`, + `'swamp'` if `unlocked` had `'swamp'`, + `'camp', 'fortress', 'dungeon'` if it had `'crypt'`; then merged with `unlockedStages` of the migrated records.
  - `unlocked`: remove `'swamp'` and `'crypt'`.
- Run saves: v3 → v4 maps `stageId: 'crypt'` → `'dungeon'` (v1/v2 runs go through v3 first). `isMetaState`/`isRunState` accept only `StageId` values; a run's stage must have content (`isAvailable`).

**Flow, menus, UI**
- `src/flow/session.ts`, `src/core/run.ts`, `src/core/balance.ts`, `src/battle/*`, `src/game/**`: `stageDef(id)` instead of `STAGES[id]`; `'crypt'` → `'dungeon'`.
- `src/menu/select.ts` `stageOptions(meta)`: one option per `STAGE_ORDER` id with `available` (false → `locked: true`, `lockHint: '준비 중'`), `locked`/`lockHint` from `unlocks.ts`, `best`, `cleared`, `bossName`.
- `src/ui/screens/SelectScreen.tsx`: render all 7 as today's stage buttons/cards; unavailable and locked ones disabled with their hint. No ui-kit changes.
- `src/menu/result.ts` / `ResultScreen.tsx`: list `stageUnlocked` events by stage name with the other unlocks.
- Dev: `devBattle` `?stage=` accepts available ids (and `crypt` as an alias of `dungeon`); `devTraining` lists available stages; `src/battle/training.ts` uses `stageDef`.

**Mechanical fixes only:** tests, e2e fixtures and `e2e/sim/difficulty.spec.ts` that reference `'crypt'`, `STAGES.crypt`, the old `best` shape or `unlocked: ['swamp' | 'crypt']` — rename/reshape so `npm run typecheck` passes. Do not add or run tests.

**Docs:** `docs/manual/05-stages-and-floors.md` (stage list, unlock rule, `stageDef`), `07-meta-save-balance.md` (save v4), `README.md` glossary/drift (crypt → dungeon), `09-recipes.md` "add a stage" (add content + it unlocks automatically; no save change).

## Done

- `npm run typecheck` and `npm run lint` exit 0.
- Commit `feat: theme foundation — 7 stage ids, theme-order unlocks, save v4`.
- Report: files changed, anything that could not follow the plan.
