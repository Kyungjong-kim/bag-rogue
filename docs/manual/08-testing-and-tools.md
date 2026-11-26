# 08 — Testing and tools

## Commands

| Command | Does |
|---|---|
| `npm test` | `vitest run` — every `tests/**/*.test.ts` in node (balance tests take minutes) |
| `npx vitest run tests/battle/bossAi.test.ts` | One file; add `-t "<name part>"` to filter cases |
| `npm run typecheck` | `tsc` for the app (`tsconfig.json`: `src`, `tests`) and node side (`tsconfig.node.json`: `e2e`, `scripts`, configs) |
| `npm run lint` | `eslint .` (incl. the purity rule) |
| `npm run build` | typecheck + `vite build` |
| `npm run e2e` | `playwright test` (starts its own dev server on 5199) |
| `npm run sim:difficulty` | Browser bot difficulty probe ([07](07-meta-save-balance.md#difficulty-sim-browser)) |
| `npm run dev` | Vite dev server |

Worktrees: `node_modules` is not checked out. Symlink the main checkout's (`ln -s ../../../node_modules node_modules`
from `.claude/worktrees/<name>/`); `vite.config.ts` already allows serving from its real path.

## Verification policy

- **Per change**: the test files for what you touched + `npm run typecheck` + `npm run lint`.
- **End of a phase only**: full `npm test`, `npm run e2e`, `npm run build`.
- No bot sims, no Playwright or training-room screenshots unless the user asks.

## Test layout

`tests/` mirrors `src/` (vitest, `environment: 'node'`, no Phaser). Shared helpers: `tests/core/helpers.ts`
(`newRun`, `atOrigin`, `freshMeta`, …), `tests/flow/memoryStorage.ts` (in-memory `KeyValueStorage`).

| Area | Files | Covers |
|---|---|---|
| Core rules | `tests/core/grid`, `loadout`, `shop`, `run`, `meta`, `rng`, `data` | Shapes and placement, adjacency and ★, shop rolls and prices, run state machine and settlement, meta commands and unlocks, data invariants (8 weapons + 8 accessories, 5 waves per stage, known enemies, start bags fit) |
| Saves | `tests/core/save`, `tests/save/storage` | Round trips, migrations v1→v4, shape rejection, backups, debouncer |
| Balance | `tests/core/balance` | Model targets ([07](07-meta-save-balance.md#balance-tests)) |
| Battle rules | `tests/battle/*` | Boss AI, tongue, jump pose, spit/poison, puddles, obstacles, field layout, spawner, volley, spin, status, burn numbers, impact, knockback, player, geometry, field relocation, autopilot, training bag, result mapping, HUD ghost, boss clock |
| Flow | `tests/flow/session`, `screen`, `tests/store/store` | Steps, saves at the right moments, settling, resume, reset |
| Prep / menus | `tests/prep/*`, `tests/menu/*` | Layout hit rects, drop preview, rotate kicks, texts, hints, view models |
| Game helpers | `tests/game/art`, `forest`, `depth`, `sweep`, `bolt`, `tongue` | Grids, palettes, outlines, fx sizes/loops, floor art, depth bands, drawing math |

When you add a pure module, add `tests/<same dir>/<same name>.test.ts`.

## e2e (Playwright)

`playwright.config.ts`: `testDir: 'e2e'`, base URL `http://localhost:5199`, viewport 390×693, one chromium
project, `webServer: npm run dev -- --port 5199 --strictPort` (reused locally when already running).
Use the installed browser — never download one:

```sh
PW_CHROMIUM=/Users/gimgyeongjong/Library/Caches/ms-playwright/chromium_headless_shell-1248/chrome-headless-shell-mac-arm64/chrome-headless-shell npm run e2e
```

The config reads it as `launchOptions: process.env.PW_CHROMIUM ? { executablePath: process.env.PW_CHROMIUM } : {}`.

| Spec | Covers |
|---|---|
| `e2e/run.spec.ts` | Prep smoke (buy, place, reload, sell, next wave, mid-wave reload ends run), drag release, first-run hints, give up, key capture release, rotate, swap |
| `e2e/menus.spec.ts` | Title → select → run, swamp unlocked and its battle, locks, growth/perks persist, start weapon perk, reset, corrupt save notice, pixel theme |
| `e2e/battle.spec.ts` | Pause/resume/report, abandon, fps ≥ 50 with 200+ enemies (two builds), floor depth, sword sweep ≤ cone |
| `e2e/sim/difficulty.spec.ts` | Skipped unless `SIM=1` |

Known flake mitigations (keep them):
- **fps test**: spawns 300 and tops back up to 300 every 110 ms (a strong build kills fast and parallel load delays
  refills), samples every third tick, asserts min enemies ≥ 200 and average fps ≥ 50.
- **swamp puddles**: about one seed in nine has no puddle near the start, so the test moves the player 200 px
  sideways up to 10 times until `puddles.length > 0`.
- Prep and battle coordinates are given in the 360×640 logical frame and scaled to the canvas box
  (`tapGame`, `gamePoint`); rect constants come from `src/prep/layout.ts`.

Seeding saves in e2e: `page.addInitScript` writes `bagrogue.meta.v1` once per tab (`sessionStorage` guard) so
reloads keep what the game wrote. Fixtures carry `version` — update them with every save bump.

## Dev server and dev URLs

`npm run dev` serves on **5173** (`vite.config.ts` `server.port`). e2e uses 5199. **Never use port 3001**
(another project owns it).

Dev-only (ignored in production builds, `import.meta.env.DEV`), parsed in `src/main.tsx`:

| URL | Does |
|---|---|
| `/?dev=battle&stage=<available id>&round=1..5\|boss&char=squire\|hunter&build=start\|mid\|strong&seed=N[&level=N][&perks=…]` | Battle only (`configFromUrl` in `src/game/dev/devBattle.ts`); result in the `#dev-result` overlay, click to replay; boss rounds add boss HP taken off (`BattleWorld.bossDamageDealt`) and seconds within the shortest weapon's reach of a boss out of seconds with a boss up (`BattleScene.debugBossStats`, also in `window.__lastBattle.boss`). `level=0..40` (growth level) and `perks=none\|all\|tier1\|tier2\|tier3\|<id,id>` (`tierN` = every perk of tiers 1..N; `perksFromParam`) go through `runModsFor` → `computeLoadout`, the same path a menu run takes, so HP, armor, damage, attack speed, boss hunter, last stand and accessory boost match a meta at that level; default none (no growth). Shop/bag perks (start weapon, staging, coins, bag cells, reroll, sell rate) do nothing here. The level is not capped by perks (a real meta needs a tier-1 perk past 10, tier 2 past 20, tier 3 past 30). Example: `/?dev=battle&stage=fortress&round=5&build=mid&seed=2&level=12&perks=tier1&bot=1&speed=4`. `&gate=1` with `round=boss`: no boss, the stage gate opens at once (`BattleConfig.devGate`) |
| `/?dev=training[&stage=<id>]` | Training room (`devTraining.ts`): endless, invincible, no timer; panel for stage, enemy kind (all or one), count 1/5/15, wave or boss mode, every weapon ×0–3 and ★1–3, adjacent whetstone/feather/fire charm on all weapons; HUD shows DPS over the last 5 s (HP actually removed) |
| `&bot=1` | Bot moves in battle (`autopilotMove`: leaves danger zones; dodges danger lanes — enemy bullets/arrows in flight and locked aim lines of archers and arrow towers — only when the shot reaches it within `AUTOPILOT_DODGE_WINDOW` 0.5 s, picking among 16 directions the one that leaves the lane without crossing it and keeps the most room from mobs (never into contact range, `dodgeMove`), else takes the hit; fights bosses in safe windows (`kiteMove`, `BattleWorld.bossKites`): while the boss chases or recovers with no warning zones up it closes to `engageHold` = `AUTOPILOT_REACH_INSET` 6 px inside its shortest damaging weapon's range (`shortestWeaponReach`), never nearer than boss radius + player radius + `AUTOPILOT_BOSS_CONTACT_GAP` 4, and waits instead of pushing in while a minion stands between it and the boss (`wayBlocked`; weapons hit the nearest first); while the boss telegraphs or acts, or zones are up, it backs off to boss radius + player radius + `AUTOPILOT_BOSS_STAY_OUT` 40; it circle-strafes toward the side with fewer mobs; coins next to a boss are skipped); backs off other enemies, picks coins) and shops in prep (`greedyStrategy` via `session.autoPrep`); with `dev=battle` it replays battles hands-free |
| `&speed=N` | N simulation steps per frame (1–8) |

Window hooks (dev): `__session`, `__screens`, `__loadNotices`, `__battle()` (BattleScene: `debugState`,
`debugSpawn(n)`, `debugSkip`, `debugInvincible`), `__lastBattle` (dev battle result + run command).
`devBattle.ts` has a hard-coded stage list; add new stages there.

## Related

[README](README.md) · [01 architecture](01-architecture.md) · [07 meta, save, balance](07-meta-save-balance.md) ·
[09 recipes](09-recipes.md)
