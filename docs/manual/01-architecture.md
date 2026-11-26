# 01 — Architecture

## Directory map

| Path | Owns | Engine? |
|---|---|---|
| `src/core/` | Game rules: types, data tables, bag grid, loadout, shop, run reducer, meta reducer, stage unlock rule (`unlocks.ts`), save parse/migrate, balance model, RNG | pure |
| `src/core/data/` | `items.ts` (WEAPONS, ACCESSORIES, BAG_PIECES), `characters.ts`, `stages.ts` (`STAGE_ORDER`, `STAGE_INFO`, `STAGES` + `stageDef`, enemies, waves, bosses), `meta.ts` (growth, perks, unlocks) | pure |
| `src/core/bag/` | `grid.ts` (cells, shapes, placement, adjacency), `loadout.ts` (`computeLoadout`) | pure |
| `src/battle/` | Engine-free battle rules: config contract, enemy stats, spawner, boss AI, geometry, statuses, knockback, impact, volley, spin, puddles, spit, obstacles, field decoration layout, autopilot, training helpers | pure |
| `src/store/store.ts` | `Store<S, C, E>`: reducer state + listeners (`dispatch`, `replace`, `subscribe`) | pure |
| `src/save/storage.ts` | localStorage keys, load/write, corrupt backup, `createDebouncer` | pure (DOM storage API only) |
| `src/flow/` | `session.ts` (`GameSession`: run/meta stores, saving, steps, settling), `screen.ts` (`Screen`, `screenFor`) | pure |
| `src/prep/` | Prep-screen logic: layout rects, drop preview, rotate, item text, summary, first-run hints | pure |
| `src/menu/` | Menu view models: `select.ts`, `progress.ts`, `result.ts` | pure |
| `src/game/art/` | Sprite grids (`grid.ts`, `gen/*`, `custom/*`), `sources.ts`, `index.ts` (`SPRITES`) | pure |
| `src/game/scenes/` | Phaser scenes: `BootScene`, `BattleScene`, `BattleUiScene`, `PrepScene` | Phaser |
| `src/game/combat/` | `world.ts` (`BattleWorld`), `weapons.ts` (`fireWeapon`), drawing helpers `sweep.ts`, `bolt.ts`, `tongue.ts` (no Phaser import, unit-tested) | Phaser |
| `src/game/field/chunks.ts` | `ChunkFloor`: layered floor chunks, props, collider lookup | Phaser |
| `src/game/` (files) | `assets.ts` (textures, animations, ENEMY_ART, WEAPON_ART), `flow.ts` (`startFlow`), `depth.ts`, `view.ts` | Phaser |
| `src/game/dev/` | `devBattle.ts` (`?dev=battle`), `devTraining.ts` (`?dev=training`) | Phaser + DOM |
| `src/ui/` | React menus: `App.tsx`, `MenuLayout.tsx`, `screens/*Screen.tsx`, `useStoreState.ts`, `app.css` | React |
| `src/main.tsx` | Boot: fonts, `GameSession`, screen store, `Phaser.Game`, dev query flags, React root | both |
| `scripts/png-to-grid.ts` | PNG → grid converter (plain node) | node |
| `tests/` | Vitest, mirrors `src/` (`tests/core`, `tests/battle`, `tests/game`, …) | node |
| `e2e/` | Playwright specs; `e2e/sim/` is the opt-in difficulty probe | browser |

## Purity rule

`src/core`, `src/battle`, `src/store`, `src/save`, `src/flow`, `src/prep`, `src/menu` and `src/game/art` must not
import `phaser` or `react`. `src/ui` must not import `phaser` or anything under `game/`.
Enforced by ESLint `no-restricted-imports` in `eslint.config.js`:

```js
files: ['src/{core,battle,store,save,flow,prep,menu}/**/*.{ts,tsx}', 'src/game/art/**/*.{ts,tsx}'],
// patterns: phaser, phaser/*  → 'rules, flow and prep logic must stay engine-free …'
//           react, react/*, react-dom, react-dom/*
files: ['src/ui/**/*.{ts,tsx}'],
// patterns: phaser, phaser/*, **/game/** → 'menus talk to the game only through GameSession and goTo.'
```

Consequences:

- Put every rule, formula, timing and geometry in a pure module and test it in `tests/`. Phaser code only
  draws, moves sprites and calls the pure functions.
- `src/game/combat/sweep.ts`, `bolt.ts`, `tongue.ts` are outside the lint block but deliberately import no
  Phaser so they can be tested (`tests/game/sweep.test.ts`, `bolt.test.ts`, `tongue.test.ts`). Keep it that way.
- `src/game/art/sources.ts` is also read by `scripts/png-to-grid.ts` on plain node: it may only have
  `import type` lines (type imports are erased; a value import would not resolve). See [03](03-art-pipeline.md).

## Run data flow

```
main.tsx: GameSession(storage) + ScreenStore → Phaser boot → BootScene builds textures → startFlow()
menu (React)  SelectScreen → goTo(session.startRun(choice))
goTo(step)    stops battle/prep scenes, screens.dispatch(screenFor(step)),
              step.kind 'battle' → scene.start('battle', step.config)   'prep' → scene.start('prep')
battle        BattleScene runs the round → finish() → game.events.emit(BATTLE_ENDED, BattleResult)
startFlow     on BATTLE_ENDED → goTo(session.reportBattle(result))
session       toRunCommand(round, result) → runStore.dispatch → applyRun
              phase prep → save now · phase won/lost → settleIfOver(): summarizeRun → meta 'runFinished'
              → stars, gold, best, unlocks → outcome → step 'result' → ResultScreen
prep          PrepScene → session.dispatchPrep(cmd) (buy/sell/reroll/place/unplace/combine/swap)
              → applyRun → events → redraw; run saved with a 300 ms debounce
              "다음 웨이브" → goTo(session.nextWave()) (saved at once) → step 'battle'
              battleConfig(): computeLoadout(run.bag, characterId, run.mods), seed = hashSeed(run.seed, round)
```

- Battle never calls core reducers mid-round. Input: `BattleConfig` (`src/battle/config.ts`). Output:
  `BattleResult` (`src/battle/result.ts`): `cleared` with raw coins, `died`, or `abandoned`. Core applies the
  coin bonus.
- Reload mid-round: `GameSession.resume` dispatches `abandon` and settles (no mid-wave resume, by design).
- Menus never touch Phaser: they call `GameSession` methods and the `goTo` they receive.
- While a React menu is shown the Phaser loop sleeps (`startFlow` → `game.loop.sleep()`).

## Battle wiring

| Piece | Role |
|---|---|
| `BattleScene` (`src/game/scenes/BattleScene.ts`) | Owns the round: player sprite + `PlayerState`, spawner, weapon timers, floor, puddles, tongue pull, hit-stop, end check, dev hooks (`debugState`, `debugSpawn`, `debugSkip`, `debugInvincible`) |
| `BattleWorld` (`src/game/combat/world.ts`) | Everything else on the field: enemies (incl. boss AI state), projectiles, coins, hammer spins, poison pools/globs, sparks, death effects, damage numbers, `playFx` |
| `fireWeapon` (`src/game/combat/weapons.ts`) | One function per `WeaponPattern` (`FIRE` map); queries the world and calls `world.damage` |
| `BattleUiScene` | HUD (reads `BattleScene.hudState()`), joystick (writes `battle.move`), pause menu (Esc / `II`), abandon |
| Pure modules | `bossAi`, `spit`, `puddles`, `obstacles`, `volley`, `spin`, `status`, `impact`, `knockback`, `player`, `geometry`, `field`, `enemies`, `autopilot` |

`BattleWorld` gets callbacks from the scene: `onPlayerHit`, `onPlayerPull`, `onImpact` (hit-stop),
`onDamage` (DPS meter), `obstacles(x, y, range)` (prop colliders from `ChunkFloor.near`), `bossDamagePct`.

## Main loop

`BattleScene.update` clamps `dt` to `MAX_DT = 0.05` and runs `step(dt)` `devSpeed` times (`?speed=N`).
`step` order:

1. Hit-stop: while `hitStop.left > 0` only tick it (tweens at 0.15× speed) and return.
2. `elapsed += dt`; `syncPuddles()` (swamp only).
3. Dev bot: `autopilotMove(...)` writes `move` (danger zones, danger lanes = enemy bullets/arrows in flight + locked aim lines, enemies with body radii, bosses to kite (`bossKites`), coins, soft zones = puddles + poison pools + props, the player's move speed).
4. `movePlayer`: tongue pull overrides input; else keys + joystick, mud slow, `pushOut` against props.
5. `tickPlayer` (i-frames, regen); boss entry after `BOSS_INTRO_SECONDS`; spawner tick or training refill.
6. Weapons: `copySlots` + `tickWeapons` → `fireWeapon` per due attack.
7. `world.update(dt, elapsed, player, worldView, move)`: pools → relocate stragglers → boss AI → move enemies
   (separation, knockback, obstacle push — bosses too, except mid-jump; bosses sort by their feet `y + radius` — contact damage) → burn ticks + ranged fire → projectiles → spins → coins.
8. Player blink during i-frames, `followFloor()`, `checkEnd()` (death, wave timer, boss defeated / timeout).

`finish()` runs the steps of `endPlan` (`src/battle/endPlan.ts`) in order: clear the world (which removes live effects),
then, when the original knight dies, its death look (`DEATH_POP`), then `'battle-finishing'` for the UI banner and
`BATTLE_ENDED` 1.2 s later. With the death look both wait `deathTime()` (0.5 s, the puff) so the banner does not cover it.

## Depth layers

`src/game/depth.ts`. Entities sort by world y; fixed layers sit far outside the reachable y range (`BAND = 1_000_000`).

| Key | Value | Used for |
|---|---|---|
| `DEPTH.floor` | −3·BAND | Tile-pattern floor, chunk render textures |
| `DEPTH.puddle` | −2.5·BAND | Mud puddles, poison pools |
| `DEPTH.coin` | −2·BAND | Coins; `coin − 1` boss telegraphs and jump shadow; `coin − 2` slam/splash fx |
| `entityDepth(y)` | y clamped to ±(BAND−1) | Player, enemies, props (prop depth = its pivot y) |
| `DEPTH.projectile` | 2·BAND | Arrows, axes, fireballs, bullets, spit glob |
| `DEPTH.weaponFx` | 3·BAND | Sweeps, thrusts, bolts, sparks, death fx |
| `DEPTH.text` | 4·BAND | Damage numbers |

New ground art goes between `floor` and `coin`; anything that stands up uses `entityDepth` of its foot y.
`tests/game/depth.test.ts` guards the ordering.

## Related

[README](README.md) · [05 stages and floors](05-stages-and-floors.md) · [06 combat content](06-combat-content.md) ·
[07 meta, save, balance](07-meta-save-balance.md) · [08 testing](08-testing-and-tools.md)
