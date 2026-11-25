# Plan 6B: Stage floor tiles + Orc fortress

> **2026-11-25:** 스테이지 구조의 정본은 `docs/specs/2026-11-25-stage-structure-design.md`(7테마 × 6난이도)다. 오크 요새는 캠프·요새 두 테마로 나뉘므로, 이 계획은 그 기준에 맞춰 요새 단계에서 다시 짠다.

> Executed task by task with subagents. Process (user, 2026-11-24/25): no per-task reviewer; after each task run only the tests for what changed (+ typecheck, lint); the full suite, e2e and build run once at the end. No bot sims, no Playwright/training-room screenshots unless the user asks. Art gets a PIL preview shown to the user before it is applied.

**Spec:** `docs/specs/2026-11-24-theme-stages-design.md` §7 (orc fortress) and §8 (floor tiles).

## Global constraints
- `src/core`, `src/battle`, `src/flow`, `src/prep`, `src/menu`, `src/game/art` import no phaser/react (ESLint enforces).
- All art is code grids using 0x72 palette colours; effects authored with pixelfx (MIT, Patch & Hugo Duprez) are baked and converted by `scripts/png-to-grid.ts` (4th arg `/Users/gimgyeongjong/projects/pixelfx/records/bagrogue`).
- Saves never move progress backwards.
- Commits: `git -c user.name=Kyungjong-kim -c user.email=rudwhd4474@naver.com commit`, no trailer, never push.

## Task 1 — Floor tile sets (art first, preview, then apply)
- `src/game/art/custom/floors.ts`: deterministic generator(s) producing 16×16 grids, 8 per set, keys `floor_meadow_1..8`, `floor_bog_1..8`, `floor_fortress_1..8` (dungeon = existing `floor_1..8`). 0x72 colours only, 2–4 shade steps, seamless when tiled in any combination (features stay inside the tile or wrap), calm enough for a battle floor (enemies must stay readable on top).
- Preview PNG (PIL, outside the repo): for each set an 8×5 random patch at ×3 with the knight and a goblin on top, labelled 숲길/늪지대/오크 요새/지하묘지. Show the user; apply after OK.
- Apply: `StageTheme.floor` becomes `'meadow' | 'bog' | 'fortress' | 'dungeon'`; `floorKey(n, stageId)` maps to the set; `BattleScene.drawFloor` unchanged otherwise; remove `recolor.ts`, `themeSprites` and their tests; forest → meadow, swamp → bog, crypt → dungeon (fortress used in Task 2). Tests: every set has 8 tiles, 16×16, 0x72 colours only, seamless check (each tile's left/right and top/bottom edge columns don't create a hard seam: e.g. no full-length outline line along an edge).

## Task 2 — Orc fortress data, unlock chain, save v4
- Converter `ANIMATIONS` += `masked_orc_run_anim`, `orc_shaman_run_anim`, `ogre_run_anim`; rerun converter (existing grids unchanged apart from additions).
- `EnemyId` += `masked-orc`, `orc-shaman`, `ogre`; `ENEMY_ART` (ogre scale 2, radius ~20). Stage `orc-fort` per spec §7 between swamp and crypt (`theme: { floor: 'fortress', puddles: false }`, hpScale 1.3, waves, boss ogre 5500 with minions). `StageId`/`UnlockId` += `orc-fort`; `UNLOCKS` (orc fortress: 늪지대 클리어; crypt: 오크 요새 클리어); `unlocksFor` swamp win → orc-fort, orc-fort win → crypt.
- Save v4 with v3 → v4 migration (best['orc-fort'] = 0; crypt unlocked ⇒ orc-fort unlocked); run v3 → v4 bump. Update fixtures (tests, e2e META, sim ALL_UNLOCKED).
- `BOSS_ATTACKS.ogre = ['slam', 'charge', 'slam', 'charge']` for now (Task 4 adds quake). Shaman moves like the necromancer (keeps distance) but does not shoot (ranged=false movement-only flag if needed — read how `ranged`/necromancer movement work and choose the smallest change; report it).
- Balance tests: orc-fort in the mono-weapon `it.each` and an ordering test swamp > orc-fort > crypt (model greedy wins); tune only orc-fort (hpScale step 0.05, then boss hp step 250).
- Training room and devBattle stage lists include orc-fort.
- Tests run: core/meta, save, select, result, balance (orc-fort parts), art.

## Task 3 — Shaman shield
- Pure (`src/battle/shield.ts`): `SHIELD_EVERY = 4`, `SHIELD_RADIUS = 60`, `SHIELD_TARGETS = 3`, `SHIELD_ABSORB = 20`; `pickShieldTargets(caster, others, max, radius)` (nearest unshielded first, excludes caster and bosses), `absorb(shield, damage): { shield, rest }`. Unit tests.
- World: enemies get `shield: number` (0 = none); shamans tick a timer and apply `SHIELD_ABSORB × wave hpMult × stage hpScale` to targets; `damage()` subtracts from the shield first (numbers still show the full hit; DPS meter counts only HP removed); a cyan film like the burn glow (`#73eff7` tint-fill sprite, alpha 0.35) while shielded; cleared on kill/clear.
- Tests: shield.test.ts.

## Task 4 — Ogre quake
- bossAi: `'quake'` attack (`quakeTelegraph 0.8`, enraged 0.6), `QUAKE_BANDS = [[0,32],[32,64],[64,96]]`, `QUAKE_GAP = 0.3`; pure `quakeBandAt(center, p)` (ellipse plane: dy ×2) and `quakeSchedule(t)` → which bands detonate. Ogre list `['slam', 'charge', 'quake', 'charge']`.
- World: telegraph draws the three bands faintly (ellipses); after the telegraph the bands detonate in turn (keep a small per-boss quake state stepped each frame); a player inside a detonating band takes `stats.damage × 1.0`; bot danger zones cover the not-yet-detonated bands.
- Effect: a top-down "quake band" burst authored in pixelfx (`bagrogue/quake-ring`, dust/cracks along an elliptical ring; render at the three band radii or scale one ring sprite per band), baked + converted; preview first.
- Tests: bossAi quake tests.

## Task 5 — Docs, e2e, final
- Main design spec: stages table, unlocks, floors, shield, quake, save v4; meta spec §6 v4.
- e2e: orc fortress selectable once unlocked (extend the swamp test or add one).
- Final: full `npm test`, `npx playwright test`, `npm run build`, then merge.
