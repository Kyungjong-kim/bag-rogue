# Draft: difficulty phase (spec §9 step 6)

> **Draft, not active (2026-11-25).** Order changed to content first: themes are built before difficulties (spec §9). This draft was written for the old order; before step 6 re-cut it on top of the theme foundation (plan 7): stage ids are theme ids by then, save v4 exists, so this becomes save v5 (`<theme>` → `<theme>:easy`) and Task 2 shrinks accordingly. Tests are deferred to step 8.

> **For agentic workers:** execute task by task (superpowers:subagent-driven-development). Process (CLAUDE.md, manual 02): no per-task reviewer; after each task run only the tests for what changed + `npm run typecheck` + `npm run lint`; full `npm test`, e2e and build once at the end (Task 7). No bot sims, no screenshots unless the user asks.

**Goal:** Replace the three fixed stages with `theme:difficulty` stages resolved from theme data × difficulty data × an override table, so forest, swamp and dungeon are playable on all six difficulties with theme-first unlocks and save v4.

**Spec:** `docs/specs/2026-11-25-stage-structure-design.md` (canonical) — phase 1 (§9). Read §2–§7 and §10 before your task.

**Architecture:** Pure data in `src/core/data/` (`themes.ts`, `difficulties.ts`, `overrides.ts`) and a pure `resolveStage` in `src/core/data/stages.ts` that returns today's `StageDef` shape plus a few new fields. Everything that read `STAGES[stageId]` reads `stageDef(key)` instead; the battle keeps consuming `StageDef`. Meta stores best records per `StageKey` and a list of unlocked stage keys; unlocks are computed by a pure function.

**Tech stack:** TypeScript, Vitest, Phaser 3 (battle only), React + ui-kit (select screen).

## Global constraints

- Theme ids/order: `forest` 숲, `swamp` 늪지대, `camp` 캠프, `fortress` 요새, `dungeon` 던전, `hell` 지옥, `abyss` 심연. `available`: forest, swamp, dungeon = true; others false.
- Difficulty ids/order: `easy` 이지, `normal` 노말, `hard` 하드, `very-hard` 베리하드, `hell` 헬, `extreme` 익스트림.
- `StageKey = \`${ThemeId}:${DifficultyId}\``. The old `StageId` type is removed; `crypt` becomes `dungeon` (name 던전, enemies/boss/numbers unchanged).
- Difficulty multipliers: exactly the table in spec §3.1 (starting values; only Task 6 may tune `hp`).
- Easy must stay balanced exactly as today: `resolveStage(t, 'easy')` for forest/swamp/dungeon equals today's forest/swamp/crypt `StageDef` field-for-field (except the new fields and the renamed id/name of crypt).
- Boss HP rule (fixes spec §3.1, which wrongly multiplied by theme `hpScale`; today's boss HP already includes the theme): **boss hp = theme boss hp × difficulty `hp`**, or the override value × difficulty `hp`. Normal enemies: def hp × wave `hpMult` × theme `hpScale` × difficulty `hp` (stage `hpScale` in the resolved def = theme `hpScale` × difficulty `hp`). Update spec §3.1 in Task 7.
- Purity rule, art rules, git rules: CLAUDE.md. Commits: `git -c user.name=Kyungjong-kim -c user.email=rudwhd4474@naver.com commit`, no trailer, never push.
- Saves never move progress backwards.

## File map

| File | Change |
|---|---|
| `src/core/types.ts` | `ThemeId`, `DifficultyId`, `StageKey`; remove `StageId`; `UnlockId` drops `'swamp' | 'crypt'`; `MetaState.best: Partial<Record<StageKey, number>>`, `MetaState.stages: StageKey[]`; `RunState.stageId`/`RunSummary.stageId`/`BattleConfig.stageId: StageKey` |
| `src/core/data/themes.ts` (new) | `ThemeDef`, `THEMES`, `THEME_ORDER` |
| `src/core/data/difficulties.ts` (new) | `DifficultyDef`, `DIFFICULTIES`, `DIFFICULTY_ORDER` |
| `src/core/data/overrides.ts` (new) | `StageOverride`, `STAGE_OVERRIDES` (`{}` in phase 1; overrides arrive with theme content) |
| `src/core/data/stages.ts` | keeps `EnemyId`, `EnemyDef`, `WaveDef`, `SpawnRule`, `StageDef` (+ new fields); `resolveStage`, `stageDef`, `stageKey`, `parseStageKey`, `isStageKey`, `ALL_STAGE_KEYS`; `STAGES` removed |
| `src/core/unlocks.ts` (new) | `stageOrder`, `nextStage`, `unlockedStages`, `isStageCleared` |
| `src/core/meta.ts`, `src/core/data/meta.ts` | best per key, stage unlocks, reward multiplier, `UNLOCKS` without swamp/crypt |
| `src/core/save.ts` | `SAVE_VERSION = 4`, `metaV3ToV4`, run v3 → v4 |
| `src/core/run.ts`, `src/core/balance.ts`, `src/flow/session.ts` | `StageKey`, `stageDef(key)` |
| `src/battle/*`, `src/game/**` | `stageDef(key)`; boss attacks, telegraph scale, puddle density from `StageDef` |
| `src/menu/select.ts`, `src/menu/result.ts`, `src/ui/screens/SelectScreen.tsx`, `ResultScreen.tsx` | difficulty tabs, theme cards, gold with reward multiplier |
| `src/game/dev/devBattle.ts`, `devTraining.ts`, `src/battle/training.ts` | `difficulty` URL param / selector |
| tests, e2e, `e2e/sim/difficulty.spec.ts` | ids, fixtures, new tests |

---

## Task 1 — Theme/difficulty data and `resolveStage` (pure, additive)

**Files:** create `src/core/data/themes.ts`, `src/core/data/difficulties.ts`, `src/core/data/overrides.ts`; modify `src/core/data/stages.ts`, `src/core/types.ts`, `src/battle/bossAi.ts` (re-export `BossAttack`), `src/game/scenes/BattleScene.ts` (`.theme.layers`/`.theme.puddles` → `.field.layers`/`.field.puddles`); test `tests/core/stages.test.ts` (new).

To keep everything compiling, Task 1 keeps `StageId` and a legacy `STAGES: Record<StageId, StageDef>` built from the new data: `{ forest: resolveStage('forest','easy'), swamp: resolveStage('swamp','easy'), crypt: resolveStage('dungeon','easy') }`. `BOSS_ATTACKS` stays in `bossAi.ts` until Task 3 (same rows as the theme data). Task 2 deletes `StageId` and `STAGES`.

**Interfaces (produces):**

```ts
// types.ts
export type ThemeId = 'forest' | 'swamp' | 'camp' | 'fortress' | 'dungeon' | 'hell' | 'abyss'
export type DifficultyId = 'easy' | 'normal' | 'hard' | 'very-hard' | 'hell' | 'extreme'
export type StageKey = `${ThemeId}:${DifficultyId}`
export type VisualTier = 'base' | 'elite' | 'corrupt'

// difficulties.ts
export interface DifficultyDef {
  id: DifficultyId; name: string; order: number
  hp: number; damage: number; speed: number
  spawnEvery: number; maxAlive: number; eliteEvery: number
  bossTelegraph: number; bossHardAttack: boolean
  hazardDensity: number; propDensity: number
  reward: number; tier: VisualTier
}
export const DIFFICULTY_ORDER: readonly DifficultyId[]
export const DIFFICULTIES: Readonly<Record<DifficultyId, DifficultyDef>>

// themes.ts
export interface ThemeContent {
  enemies: Partial<Record<EnemyId, EnemyDef>>
  waves: readonly WaveDef[]
  boss: { enemyId: EnemyId; hp: number; minionHpMult: number; minions: readonly SpawnRule[]; attacks: readonly BossAttack[]; hardAttack: BossAttack }
  floor: FloorSetId | null      // today's StageTheme.layers value
  puddles: boolean               // today's StageTheme.puddles
  hpScale: number
}
export interface ThemeDef { id: ThemeId; name: string; order: number; available: boolean; content: ThemeContent | null }
export const THEME_ORDER: readonly ThemeId[]
export const THEMES: Readonly<Record<ThemeId, ThemeDef>>   // content null for camp, fortress, hell, abyss

// overrides.ts
export interface StageOverride {
  bossHp?: number
  bossAttacks?: readonly BossAttack[]
  waves?: readonly WaveDef[]
  enemies?: Partial<Record<EnemyId, EnemyDef>>
  multipliers?: Partial<Pick<DifficultyDef, 'hp' | 'damage' | 'speed' | 'spawnEvery' | 'maxAlive' | 'eliteEvery' | 'bossTelegraph' | 'hazardDensity' | 'propDensity'>>
}
export const STAGE_OVERRIDES: Readonly<Partial<Record<StageKey, StageOverride>>> = {}

// stages.ts
export interface StageDef {
  id: StageKey; theme: ThemeId; difficulty: DifficultyId
  name: string                                  // '숲 · 하드'
  hpScale: number
  enemies: Partial<Record<EnemyId, EnemyDef>>   // unchanged type
  waves: readonly WaveDef[]                     // unchanged type
  boss: { enemyId: EnemyId; hp: number; minionHpMult: number; minions: readonly SpawnRule[]; attacks: readonly BossAttack[] }
  field: { puddles: boolean; layers: FloorSetId | null }   // was `theme: StageTheme`; the `unlock` field is dropped
  bossTelegraph: number; hazardDensity: number; propDensity: number; reward: number; tier: VisualTier
}
export function resolveStage(theme: ThemeId, difficulty: DifficultyId): StageDef   // throws if theme has no content
export function stageKey(theme: ThemeId, difficulty: DifficultyId): StageKey
export function parseStageKey(key: StageKey): { theme: ThemeId; difficulty: DifficultyId }
export function isStageKey(v: unknown): v is StageKey
export function stageDef(key: StageKey): StageDef                 // memoised resolveStage
export const PLAYABLE_STAGE_KEYS: readonly StageKey[]             // available themes × all difficulties, in unlock order
```

`BossAttack` is imported type-only from `src/battle/bossAi.ts` (core may import types from battle? — no: core must not depend on battle. Move the `BossAttack` union type to `src/core/types.ts` and re-export it from `bossAi.ts`; move `BOSS_ATTACKS` data into the theme content and delete the table from `bossAi.ts` in Task 3). `FloorSetId` likewise moves to `src/core/types.ts` (`'meadow' | 'bog'`).

**Theme content** = today's three `STAGES` entries moved verbatim (forest, swamp, crypt → `dungeon` with name 던전), boss `attacks` = today's `BOSS_ATTACKS` rows, `hardAttack`: forest `'ring'`, swamp `'spit'`, dungeon `'spiral'` (starting choices; the user may change them).

**Resolve rules (exact):**
- `hpScale` = theme `hpScale` × d.`hp`.
- `boss.hp` = (override `bossHp` ?? theme boss hp) × d.`hp`; `boss.minionHpMult` unchanged.
- every enemy: `speed` × d.`speed`, `damage` × d.`damage` (round to 2 decimals); `hp` unchanged (scaled through `hpScale`).
- waves: `maxAlive` = round(`maxAlive` × d.`maxAlive`); each spawn `every` × (enemy is an elite ? d.`eliteEvery` : d.`spawnEvery`), rounded to 2 decimals; same for `boss.minions`. An enemy is an elite when its def has `elite: true` (existing flag).
- `boss.attacks` = override `bossAttacks` ?? (theme attacks + (d.`bossHardAttack` ? [hardAttack] : [])).
- override `waves`/`enemies` replace/merge before the multipliers are applied; override `multipliers` replace the difficulty's values.
- `name` = `${theme.name} · ${difficulty.name}`; `field` from theme; `bossTelegraph`, `hazardDensity`, `propDensity`, `reward`, `tier` from the (overridden) difficulty.

**Tests (`tests/core/stages.test.ts`):**
- every `PLAYABLE_STAGE_KEYS` entry resolves; there are 18 (3 themes × 6); unavailable themes throw.
- easy equals today: snapshot the old `STAGES.forest/swamp/crypt` fields (copy the literal values into the test) and compare `hpScale`, waves, enemies, boss hp/minions/attacks.
- hard forest: `hpScale` 2.5, boss hp 5000 × 2.5, goblin speed 45 × 1.05, first wave `maxAlive` 72, goblin `every` 0.9, orc (elite) `every` 10 × 0.75, attacks end with `'ring'`; normal has no hard attack.
- `parseStageKey(stageKey(t, d))` round-trips; `isStageKey('crypt')` false, `isStageKey('dungeon:easy')` true.
- `resolveStage` is deterministic (two calls deep-equal); `stageDef` returns the same object twice.
- `STAGE_OVERRIDES` keys are all valid stage keys (loop; passes trivially while empty) and a local override applied through an exported `applyOverride(def, override)` helper replaces `bossAttacks`.

Commit: `feat: theme and difficulty data with resolveStage`.

## Task 2 — Switch the game to `StageKey`, save v4, theme-first unlocks, rewards

**Files:** `src/core/types.ts`, `src/core/data/stages.ts` (delete `STAGES`, `StageTheme`), `src/core/unlocks.ts` (new), `src/core/meta.ts`, `src/core/data/meta.ts`, `src/core/save.ts`, `src/core/run.ts`, `src/core/balance.ts`, `src/flow/session.ts`, `src/menu/result.ts`, `src/battle/config.ts`, `src/battle/enemies.ts`, `src/battle/training.ts`, `src/game/scenes/BattleScene.ts`, `src/game/combat/world.ts`, `src/game/dev/devBattle.ts`, `src/game/dev/devTraining.ts`, `src/menu/select.ts` (compile-only here; UI comes in Task 4), all tests/e2e that name stages (`grep -rn "'forest'\|'swamp'\|'crypt'\|StageId\|STAGES" src tests e2e`). Tests: `tests/core/unlocks.test.ts` (new), `tests/core/save.test.ts`, `tests/core/meta.test.ts`, `tests/menu/result.test.ts`, every test touched by the rename.

**Interfaces (produces):**

```ts
// unlocks.ts (pure)
export function stageOrder(): readonly StageKey[]                 // available themes in THEME_ORDER within DIFFICULTY_ORDER: forest:easy, swamp:easy, dungeon:easy, forest:normal, …
export function nextStage(key: StageKey): StageKey | null         // next in stageOrder()
export function isStageCleared(meta: MetaState, key: StageKey): boolean   // (meta.best[key] ?? 0) > BOSS_REACHED
export function unlockedStages(meta: MetaState): StageKey[]       // first stage ∪ meta.stages ∪ nextStage(k) for every cleared k (only available themes), in stageOrder() order
export function isStageUnlocked(meta: MetaState, key: StageKey): boolean
export function lockHint(key: StageKey): string                   // '<이전 스테이지 이름> 클리어 시 열림', or '준비 중' for unavailable themes
```

- `MetaState`: `version: 4`, `best: Partial<Record<StageKey, number>>`, `stages: StageKey[]` (every stage ever unlocked, persisted so nothing re-locks when the order changes), `unlocked: UnlockId[]` (characters/items only). `createMeta()`: `best: {}`, `stages: ['forest:easy']`.
- `finishRun`: record best per key; then `meta.stages = unlockedStages(meta)` and push an event `{ type: 'stageUnlocked', key }` for each new key (new `MetaEvent` variant; the result screen lists them like other unlocks — label = stage name).
- Item/character unlocks: `hunter` on any `forest:*` win; `lucky-pendant` on any `dungeon:*` win; others unchanged. `UNLOCKS` drops `swamp`/`crypt`; `lucky-pendant` condition text '던전 클리어'.
- Rewards: in `finishRun`, `stars = Math.round(starsFor(summary) × reward)`, `gold = Math.round(summary.gold × reward)` with `reward = stageDef(summary.stageId).reward`; `starsChanged`/`goldChanged` carry the multiplied deltas. `Outcome` gets `goldGained` (sum of `goldChanged` deltas) and the result model shows it instead of `summary.gold`.
- Save v4 (`src/core/save.ts`): `SAVE_VERSION = 4`; meta chain v1→v2→v3→v4; `metaV3ToV4(raw)`:
  - `best`: `forest → 'forest:easy'`, `swamp → 'swamp:easy'`, `crypt → 'dungeon:easy'` (drop zeros).
  - `stages`: `['forest:easy']` + `'swamp:easy'` if `unlocked` had `'swamp'` + `['camp:easy','fortress:easy','dungeon:easy']` if it had `'crypt'`; then also everything `unlockedStages` gives for the migrated best records.
  - `unlocked`: remove `'swamp'` and `'crypt'`.
  - run v3 → v4: `stageId` mapped by the same table (`forest`→`forest:easy`, `swamp`→`swamp:easy`, `crypt`→`dungeon:easy`), `version: 4`. v1/v2 runs go through v3 first.
  - `isMetaState`/`isRunState` validate keys with `isStageKey`.
- Battle: every `STAGES[x]` becomes `stageDef(x)`; `StageTheme` reads become `def.field`. `devBattle`: `?stage=<theme>&difficulty=<id>` (defaults forest/easy; also accepts `crypt` as `dungeon`). `devTraining`: stage select lists available themes; add a difficulty select (default easy).

**Tests:**
- unlocks: fresh meta → only `forest:easy`; forest easy cleared → `swamp:easy`; `dungeon:easy` cleared → `forest:normal`; `camp` skipped while unavailable; a key in `meta.stages` stays unlocked even if its predecessor isn't cleared; `lockHint('swamp:easy')` = '숲 · 이지 클리어 시 열림'; `lockHint('camp:easy')` = '준비 중'.
- save: each row of spec §6 table (v3 meta with forest/swamp/crypt best and swamp/crypt unlocks → v4); v1 and v2 metas reach v4; run v3 with `stageId: 'crypt'` → `'dungeon:easy'`; v4 round-trip; a v4 meta with `best: { crypt: 3 }` is `invalidShape`.
- meta: reward multiplier (normal: stars and gold ×1.5 rounded); `stageUnlocked` events; `hunter` on `forest:hard` win.
- Run the renamed suites: `npx vitest run tests/core tests/flow tests/menu tests/battle tests/save tests/prep tests/game` (balance tests run here only as compile check — skip them with `-t` exclusion if slow: `--exclude tests/core/balance.test.ts`, they are Task 6).

Commit: `feat: stage keys, theme-first unlocks, rewards and save v4`.

## Task 3 — Difficulty effects in battle

**Files:** `src/battle/bossAi.ts`, `src/battle/puddles.ts`, `src/game/combat/world.ts`, `src/game/scenes/BattleScene.ts`, `src/battle/autopilot.ts` (only if it reads telegraph times); tests `tests/battle/bossAi.test.ts`, `tests/battle/puddles.test.ts`.

- Boss attack list comes from the stage: `stepBossAi(e.ai, dt, hpFrac, stage.boss.attacks)` (world gets the resolved `StageDef` at construction). Delete `BOSS_ATTACKS` from `bossAi.ts` (data now lives in themes); keep `BossAttack` re-exported from `core/types`.
- Telegraph scale: `telegraphTime(attack, enraged, scale = 1)` multiplies its result; `slamLockTime(enraged, scale = 1)` too (the slam lock is part of the warning). The world passes `stage.bossTelegraph`. Damage windows/timings other than warnings unchanged.
- Hazard density: `puddlesIn(rect, seed, density = 1)` uses `Math.min(1, PUDDLE_CHANCE × density)`; BattleScene passes `stage.hazardDensity`. The bog layout keeps avoiding puddles: `chunkLayout` must call `puddlesIn` with the same density — add a `density` parameter where fieldDeco calls it and thread `stage.hazardDensity` through `ChunkFloor`.
- `propDensity` and `tier` are stored only (used in phase 2).
- Tests: telegraph scale 0.75 shortens each attack's warning (including slam track+lock) by exactly ×0.75; default scale = today's numbers; `puddlesIn` with density 1 equals today's output for 3 seeds, density 1.6 yields ≥ as many puddles over a 2000×2000 rect; the bog layout test still finds no prop/pool on a puddle at density 1.6.
- Run: `tests/battle/bossAi.test.ts tests/battle/puddles.test.ts tests/battle/fieldDeco*.test.ts tests/battle/obstacles.test.ts`.

Commit: `feat: difficulty telegraph scale, hard attacks and hazard density in battle`.

## Task 4 — Select screen with difficulty tabs; result screen

**Files:** `src/menu/select.ts`, `src/ui/screens/SelectScreen.tsx`, `src/menu/result.ts`, `src/ui/screens/ResultScreen.tsx`; tests `tests/menu/select.test.ts` (new or existing), `tests/menu/result.test.ts`.

**Interfaces (produces):**

```ts
export interface DifficultyTab { id: DifficultyId; name: string; locked: boolean; cleared: number; total: number }   // total = available themes
export function difficultyTabs(meta: MetaState): DifficultyTab[]      // locked = no unlocked stage of that difficulty
export interface StageCard { key: StageKey; theme: ThemeId; name: string; bossName: string | null; locked: boolean; available: boolean; lockHint: string | null; best: string | null; cleared: boolean }
export function stageCards(meta: MetaState, difficulty: DifficultyId): StageCard[]   // all 7 themes in THEME_ORDER; unavailable → available false, lockHint '준비 중'
export function initialDifficulty(lastStage: StageKey | null): DifficultyId          // difficulty of the last chosen stage, else 'easy'
```

- `SelectScreen.tsx`: a row of 6 tab buttons (ui-kit components already used on this screen; no ui-kit changes) showing name + `cleared/total` and a lock for locked tabs; below, 7 cards in a vertical list: theme name, best label (`bestLabel`), clear mark, boss name; locked cards disabled with the hint; tapping an unlocked card selects it (same flow as today's stage buttons). Initial tab from `initialDifficulty(session's last choice)`. Fit 360×640 portrait: the card list scrolls if needed.
- Result screen: shows stage name (`stageDef(key).name`), `goldGained`, and new stage unlocks by name.
- Tests: tabs locked/unlocked/counts for fresh, after forest easy win, after dungeon easy win; cards' hints and `available` flags; `initialDifficulty`. Run `tests/menu`.

Commit: `feat: stage select with difficulty tabs`.

## Task 5 — Docs for the new structure (manual + spec fix)

**Files:** `docs/specs/2026-11-25-stage-structure-design.md` (§3.1 boss HP rule as in Global constraints; §6 note: cleared is derived from `best`, stored list is `stages`), `docs/manual/05-stages-and-floors.md`, `07-meta-save-balance.md`, `09-recipes.md` (recipes: add a theme, add a difficulty override, tune a difficulty), `README.md` glossary (theme, difficulty, stage key, override, tier) and drift list, `01-architecture.md` if file names changed, `08-testing-and-tools.md` (`difficulty` URL param). Verify links and backticked paths as the manual's own README says.

Commit: `docs: manual for themes, difficulties and stage keys`.

## Task 6 — Balance per difficulty

**Files:** `tests/core/balance.test.ts`, `tests/core/helpers.ts` (fixtures), `src/core/data/difficulties.ts` (`hp` only), `src/core/data/themes.ts` (only if an easy target breaks — it must not).

- `ASSUMED_META: Record<DifficultyId, MetaState>` in `tests/core/helpers.ts`: easy = today's `ALL_UNLOCKED` fixture; normal = level 10 + all tier-1 perks; hard = level 15 + tier-1; very-hard = level 20 + tier-1 + tier-2; hell = level 25 + tier-1 + tier-2; extreme = level 30 + all perks (use `PERKS` tiers from `src/core/data/meta.ts`; everything unlocked).
- Tests (greedy model, 50 seeds, yield between seeds as today, one `it` per difficulty to stay under the RPC timeout): easy keeps today's assertions with the renamed keys; every difficulty: wins non-increasing forest → swamp → dungeon, forest ≥ 35/50, dungeon ≥ 10/50.
- Tuning: only `DIFFICULTIES[d].hp`, step 0.1, until the targets hold; report final values. If a target cannot be met by `hp` alone, stop and report (don't touch other multipliers).
- Run: `npx vitest run tests/core/balance.test.ts` (long; run once per tuning step).

Commit: `test: balance targets per difficulty` (+ `chore: tune difficulty hp` if values changed).

## Task 7 — e2e and final gates

- e2e (`e2e/menus.spec.ts`, `e2e/run.spec.ts`, `e2e/sim/difficulty.spec.ts` fixtures/META): stage ids → keys; new tests: fresh profile shows 이지 tab with 숲 unlocked, 노말 tab locked; after seeding a meta with `dungeon:easy` cleared, 노말 tab opens with 숲 unlocked; the dungeon card reads 던전; camp card shows 준비 중.
- Check the known suspect: `e2e/battle.spec.ts` "sprites stay in front of the floor" (manual README drift item) — fix it if it fails because the forest floor is now `ChunkFloor`.
- Final: `npm test`, `PW_CHROMIUM=… npm run e2e`, `npm run build` all exit 0. Report numbers.

Commit: `test: e2e for difficulty tabs and stage keys`.
