# Bag Rogue — Plan 2: Battle Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A playable Phaser battle: the player walks with a virtual joystick or keyboard, the weapons from a `Loadout` attack automatically (8 patterns), enemies spawn from the stage's wave tables, bosses have their patterns, coins drop and are collected, a pause menu can resume or end the run, and the battle reports a result that maps to a core run command.

**Architecture:** Engine-free battle rules (geometry, spawner, enemy stats, player HP/i-frames, burn, cooldowns, result mapping) live in `src/battle/` and are unit-tested like `src/core/`. Phaser code in `src/game/` draws and moves things using those rules: `BattleScene` (world at 2× zoom) and `BattleUiScene` (HUD, joystick, pause menu at 1×). No physics engine — collisions are distance checks over plain arrays, with a 16 px bucket grid for enemy separation. A dev harness (`?stage=…&round=…&build=…`) starts a battle directly; Plan 3 replaces it with the run loop.

**Tech Stack:** Phaser 3.90, Vite 7, TypeScript 5.9 (strict), Vitest 3, Playwright 1.65, Galmuri pixel font, 0x72 DungeonTileset II (CC0).

**Spec:** `docs/specs/2026-11-23-bag-rogue-design.md` (§2.1 rounds/pause, §2.5 weapons, §2.8 enemies, §3.1 battle ↔ core boundary, §3.6 performance, §4.3 battle screen, §4.6 asset mapping).

**Verified:** Every file below was run in a scratch copy before this plan was written: 103 Vitest tests pass (79 existing + 24 new), `tsc --noEmit`, ESLint and `vite build` are clean, and the 3 Playwright tests pass (wave → pause → resume → `waveEnded`; pause menu → `abandon`; 216 enemies at 59 fps average in headless Chromium).

### Decisions taken while prototyping (deviations from the spec text)

| Spec | Plan | Why |
|---|---|---|
| §3.6 "Arcade physics overlap" | Plain distance checks + bucket grid, no physics plugin | Simpler, deterministic, 59 fps with 216 enemies |
| §4.3 arena 720×1280 at 1× | Arena 360×640 world px, camera zoom 2 (view = 180×320 world px) | 16 px sprites were too small at 1×; the arena is still 2× the view on each axis |
| Spec folder `combat/weapons/` one file per weapon | One `combat/weapons.ts` with 8 small fire functions in a pattern map | Each is 5–15 lines; one map keeps the dispatch exhaustive |
| HUD in the battle scene | Separate `BattleUiScene` | Camera zoom would scale the HUD |

## Global Constraints

- Branch per task as the controller decides; commit after every task. **Commit messages must not contain a `Co-Authored-By` line.** Author must be `Kyungjong-kim <rudwhd4474@naver.com>` (check `git config user.email`).
- **Worktree setup for implementers:** do not `npm ci`. Run `ln -s "$(git rev-parse --path-format=absolute --git-common-dir)/../node_modules" node_modules` as the first command. Task 1 installs packages through that link into the shared `node_modules`.
- Exact versions: `phaser@3.90.0`, `galmuri@2.40.3` (dependencies); `vite@7.3.8`, `@playwright/test@1.65.1`, `@types/node@24.19.2` (devDependencies). Install with `-E`.
- `src/core/**` and `src/battle/**` must not import `phaser` or `react` (ESLint enforces it).
- No TypeScript enums or parameter properties. Node 24 runs `scripts/*.ts` directly (type stripping).
- Battle reports raw coins; core applies the lucky pendant bonus. A lost round reports 0 coins (`toRunCommand`).
- View 360×640, `Scale.FIT`, `pixelArt: true`, camera zoom 2. Fonts: `Galmuri9` 10 px (UI), `Galmuri11` 12–16 px (titles), `GalmuriMono7` 8 px (damage numbers).
- Do not change any calibrated number in `src/core/data/*`.
- zsh: pass file lists as arrays, never unquoted `$VAR`.

## File Structure

```
package.json (deps + scripts), tsconfig.json, vite.config.ts, eslint.config.js, playwright.config.ts, index.html, CREDITS.md
scripts/copy-assets.ts            copies the 74 used 0x72 frames into public/assets/0x72
public/assets/0x72/*.png          committed CC0 art (74 files, ~300 KB)
src/battle/                       engine-free battle rules
  constants.ts                    arena, radii, speeds, boss pattern numbers, camera zoom
  geometry.ts                     nearest, radius, cone, line, chain, radial angles, stepToward, clamp
  spawner.ts                      createSpawner(rules, maxAlive)
  enemies.ts                      Round, enemyStats, coinDrop, crossedThresholds
  player.ts                       PlayerState, hurt (armor + i-frames), tickPlayer (regen), isDead
  status.ts                       burn, cooldown ticking
  result.ts                       BattleResult, toRunCommand
src/game/
  view.ts                         view size, fonts, colors
  assets.ts                       animation/image lists, character/enemy/weapon art maps, preload, animations
  combat/world.ts                 BattleWorld: enemies, projectiles, coins, spins, damage, boss patterns
  combat/weapons.ts               fireWeapon: stab, arc, projectile, pierce, boomerang, spin, explosion, chain
  scenes/BootScene.ts             preload + animations, then registry 'onReady'
  scenes/BattleScene.ts           round loop, player movement, spawning, weapons, end detection, debug hooks
  scenes/BattleUiScene.ts         HUD, joystick, pause menu, end banner
  dev/devBattle.ts                URL-driven dev harness and result overlay
src/main.ts                       font loading + Phaser game
tests/battle/*.test.ts            geometry, spawner, enemies, player+status, result
e2e/battle.spec.ts                Playwright: wave/pause/resume/result, abandon, 200-enemy fps
```

---

### Task 1: Tooling for the web app

**Files:**
- Modify: `package.json` (dependencies, scripts), `tsconfig.json`, `vite.config.ts`, `eslint.config.js`
- Create: `index.html`

**Interfaces:**
- Produces: `npm run dev` (Vite), `npm run build` (`tsc --noEmit && vite build`), `npm run e2e` (Playwright). Vite serves the real path of a symlinked `node_modules` (needed by worktrees). ESLint keeps `src/battle/**` engine-free.

- [ ] **Step 1: Install dependencies**

```bash
npm install -E phaser@3.90.0 galmuri@2.40.3
```
```bash
npm install -E -D vite@7.3.8 @playwright/test@1.65.1 @types/node@24.19.2
```
```bash
npm pkg set scripts.dev="vite" scripts.build="tsc --noEmit && vite build" scripts.preview="vite preview" scripts.e2e="playwright test"
```
Expected: `package.json` lists the five packages with exact versions (no `^`) and the four scripts.

- [ ] **Step 2: Replace the config files**

`tsconfig.json`:
```json
{
  "compilerOptions": {
    "target": "ES2022",
    "module": "ESNext",
    "moduleResolution": "Bundler",
    "lib": [
      "ES2022",
      "DOM"
    ],
    "strict": true,
    "noUnusedLocals": true,
    "noUnusedParameters": true,
    "isolatedModules": true,
    "verbatimModuleSyntax": true,
    "esModuleInterop": true,
    "skipLibCheck": true,
    "noEmit": true,
    "types": [
      "vite/client",
      "node"
    ],
    "allowImportingTsExtensions": true
  },
  "include": [
    "src",
    "tests",
    "e2e",
    "scripts",
    "vite.config.ts",
    "playwright.config.ts"
  ]
}
```

`vite.config.ts`:
```ts
import { realpathSync } from 'node:fs'
import { searchForWorkspaceRoot } from 'vite'
import { defineConfig } from 'vitest/config'

export default defineConfig({
  server: {
    port: 5173,
    // Worktrees share the main checkout's node_modules through a symlink; let Vite serve files from its real path.
    fs: { allow: [searchForWorkspaceRoot(process.cwd()), realpathSync('node_modules')] },
  },
  test: {
    include: ['tests/**/*.test.ts'],
    environment: 'node',
  },
})
```

`eslint.config.js`:
```js
import js from '@eslint/js'
import tseslint from 'typescript-eslint'

export default tseslint.config(
  { ignores: ['dist', 'node_modules', 'playwright-report', 'test-results', '.claude', '.superpowers'] },
  js.configs.recommended,
  ...tseslint.configs.recommended,
  {
    files: ['src/core/**/*.ts', 'src/battle/**/*.ts'],
    rules: {
      'no-restricted-imports': [
        'error',
        {
          patterns: [
            { group: ['phaser', 'phaser/*'], message: 'core must stay engine-free (rules are tested without a renderer).' },
            { group: ['react', 'react/*', 'react-dom', 'react-dom/*'], message: 'core must stay UI-free.' },
          ],
        },
      ],
    },
  },
)
```

`index.html`:
```html
<!doctype html>
<html lang="ko">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0, user-scalable=no" />
    <title>Bag Rogue</title>
    <style>
      html, body { margin: 0; height: 100%; background: #1a1c2c; overflow: hidden; touch-action: none; }
      #app { width: 100%; height: 100%; }
      #dev-result { position: fixed; left: 8px; right: 8px; bottom: 8px; padding: 8px; background: #1b2148; color: #f4f4f4; font: 12px monospace; cursor: pointer; }
    </style>
  </head>
  <body>
    <div id="app"></div>
    <div id="dev-result" hidden></div>
    <script type="module" src="/src/main.ts"></script>
  </body>
</html>
```

- [ ] **Step 3: Verify nothing broke**

Run: `npm test && npx tsc --noEmit && npm run lint`
Expected: 79 tests PASS; `tsc` reports nothing because `src/main.ts` does not exist yet and no file includes Phaser; lint clean.

- [ ] **Step 4: Commit**

```bash
git add package.json package-lock.json tsconfig.json vite.config.ts eslint.config.js index.html
git commit -m "chore: add Phaser, Vite and Playwright tooling for the battle"
```

---

### Task 2: Battle geometry and constants

**Files:**
- Create: `src/battle/constants.ts`, `src/battle/geometry.ts`
- Test: `tests/battle/geometry.test.ts`

**Interfaces:**
- Produces: all constants in `constants.ts` (notably `ARENA_W=360`, `ARENA_H=640`, `CAMERA_ZOOM=2`, `PLAYER_IFRAMES=0.5`, `ENEMY_RADIUS=6`, `SPIN_DURATION=1.2`, `EXPLOSION_RADIUS=30`, `CHAIN_HOP_RANGE=70`, `CHAIN_MAX_TARGETS=4`); `type Point`, `dist2`, `nearestIndex`, `withinRadius`, `angleDiff`, `inCone`, `inLine`, `chainTargets`, `radialAngles`, `stepToward`, `clamp`.

- [ ] **Step 1: Write the failing test**

`tests/battle/geometry.test.ts`:
```ts
import { describe, expect, it } from 'vitest'
import { angleDiff, chainTargets, clamp, inCone, inLine, nearestIndex, radialAngles, stepToward, withinRadius } from '../../src/battle/geometry'

const O = { x: 0, y: 0 }

describe('geometry', () => {
  it('finds the nearest point within range', () => {
    const pts = [{ x: 50, y: 0 }, { x: 10, y: 10 }, { x: -5, y: 0 }]
    expect(nearestIndex(O, pts, 100)).toBe(2)
    expect(nearestIndex(O, pts, 4)).toBe(-1)
  })

  it('selects points within a radius', () => {
    expect(withinRadius({ x: 10, y: 0 }, [{ x: 0, y: 0 }, { x: 15, y: 0 }, { x: 50, y: 0 }], 10)).toEqual([0, 1])
  })

  it('measures angle differences across the wrap-around', () => {
    expect(angleDiff(0.1, -0.1)).toBeCloseTo(0.2)
    expect(angleDiff(Math.PI - 0.1, -Math.PI + 0.1)).toBeCloseTo(0.2)
  })

  it('keeps cone hits inside the angle and range', () => {
    const pts = [{ x: 20, y: 0 }, { x: 20, y: 20 }, { x: -20, y: 0 }, { x: 60, y: 0 }]
    expect(inCone(O, 0, Math.PI / 3, 40, pts)).toEqual([0, 1])
  })

  it('keeps line hits inside the thrust rectangle', () => {
    const pts = [{ x: 30, y: 2 }, { x: 30, y: 12 }, { x: -5, y: 0 }, { x: 95, y: 0 }]
    expect(inLine(O, 0, 90, 8, pts)).toEqual([0])
  })

  it('chains through nearby targets without repeats', () => {
    const pts = [{ x: 100, y: 0 }, { x: 30, y: 0 }, { x: 160, y: 0 }, { x: 300, y: 0 }]
    expect(chainTargets(O, pts, 120, 70, 4)).toEqual([1, 0, 2])
    expect(chainTargets(O, pts, 10, 70, 4)).toEqual([])
  })

  it('spaces radial angles evenly', () => {
    const a = radialAngles(4)
    expect(a[1]).toBeCloseTo(Math.PI / 2)
    expect(a).toHaveLength(4)
  })

  it('steps toward a target without overshooting', () => {
    expect(stepToward(O, { x: 10, y: 0 }, 4)).toEqual({ x: 4, y: 0 })
    expect(stepToward(O, { x: 3, y: 0 }, 4)).toEqual({ x: 3, y: 0 })
    expect(clamp(5, 0, 3)).toBe(3)
  })
})
```

- [ ] **Step 2: Run it to verify it fails**

Run: `npx vitest run tests/battle/geometry.test.ts`
Expected: FAIL — cannot resolve `../../src/battle/geometry`.

- [ ] **Step 3: Write the implementation**

`src/battle/constants.ts`:
```ts
/** Battle tuning that the core balance model does not cover. Engine-free. */
export const ARENA_W = 360
export const ARENA_H = 640
/** Seconds of invulnerability after the player takes contact damage. */
export const PLAYER_IFRAMES = 0.5
/** Player and enemy bodies are circles; contact happens when centers are closer than the sum. */
export const PLAYER_RADIUS = 6
export const ENEMY_RADIUS = 6
/** Enemies keep at least this distance from each other (soft push). */
export const ENEMY_SEPARATION = 10
/** Enemies spawn this far outside the camera view, inside the arena. */
export const SPAWN_MARGIN = 24
export const COIN_PICKUP_RADIUS = 8
export const COIN_MAGNET_SPEED = 260
export const ENEMY_BULLET_SPEED = 110
export const ENEMY_BULLET_DAMAGE_SCALE = 1
export const NECROMANCER_FIRE_EVERY = 2.5
export const NECROMANCER_KEEP_DISTANCE = 90
/** Hit cooldown per enemy for continuous weapons (spin). */
export const SPIN_HIT_COOLDOWN = 0.3
export const SPIN_DURATION = 1.2
export const CHAIN_HOP_RANGE = 70
export const CHAIN_MAX_TARGETS = 4
export const EXPLOSION_RADIUS = 30
export const ARC_HALF_ANGLE = Math.PI / 3
export const SPEAR_HALF_WIDTH = 8
export const PROJECTILE_SPEED = 240
export const BOOMERANG_SPEED = 200
/** Giant slime splits into this many slimes at each HP threshold. */
export const SLIME_SPLIT_COUNT = 4
export const SLIME_SPLIT_THRESHOLDS: readonly number[] = [0.5, 0.25]
export const DEMON_VOLLEY_EVERY = 3
export const DEMON_VOLLEY_BULLETS = 12
export const BOSS_DAMAGE_SCALE = 1
/** World pixels are drawn at 2x so 16 px sprites read well on a phone; the view shows 180×320 world px. */
export const CAMERA_ZOOM = 2
```

`src/battle/geometry.ts`:
```ts
export interface Point {
  x: number
  y: number
}

export function dist2(a: Point, b: Point): number {
  const dx = a.x - b.x
  const dy = a.y - b.y
  return dx * dx + dy * dy
}

/** Index of the closest point within `range` of `origin`, or -1. */
export function nearestIndex(origin: Point, points: readonly Point[], range: number): number {
  let best = -1
  let bestD = range * range
  points.forEach((p, i) => {
    const d = dist2(origin, p)
    if (d <= bestD) {
      best = i
      bestD = d
    }
  })
  return best
}

/** Indices of points within `radius` of `center`. */
export function withinRadius(center: Point, points: readonly Point[], radius: number): number[] {
  const r2 = radius * radius
  const out: number[] = []
  points.forEach((p, i) => {
    if (dist2(center, p) <= r2) out.push(i)
  })
  return out
}

/** Smallest absolute difference between two angles, in [0, PI]. */
export function angleDiff(a: number, b: number): number {
  const d = Math.abs(((a - b) % (2 * Math.PI)) + 2 * Math.PI) % (2 * Math.PI)
  return d > Math.PI ? 2 * Math.PI - d : d
}

/** Indices of points inside a circular sector (cone) facing `angle`. */
export function inCone(origin: Point, angle: number, halfAngle: number, range: number, points: readonly Point[]): number[] {
  const r2 = range * range
  const out: number[] = []
  points.forEach((p, i) => {
    const d = dist2(origin, p)
    if (d > r2) return
    if (d === 0 || angleDiff(Math.atan2(p.y - origin.y, p.x - origin.x), angle) <= halfAngle) out.push(i)
  })
  return out
}

/** Indices of points inside a rectangle starting at `origin`, `length` long along `angle`, `halfWidth` to each side. */
export function inLine(origin: Point, angle: number, length: number, halfWidth: number, points: readonly Point[]): number[] {
  const ux = Math.cos(angle)
  const uy = Math.sin(angle)
  const out: number[] = []
  points.forEach((p, i) => {
    const dx = p.x - origin.x
    const dy = p.y - origin.y
    const along = dx * ux + dy * uy
    const across = Math.abs(-dx * uy + dy * ux)
    if (along >= 0 && along <= length && across <= halfWidth) out.push(i)
  })
  return out
}

/**
 * Chain lightning: start at the point nearest `origin` within `range`, then repeatedly hop to the
 * nearest not-yet-hit point within `hopRange` of the last one. Returns indices in hit order.
 */
export function chainTargets(origin: Point, points: readonly Point[], range: number, hopRange: number, maxTargets: number): number[] {
  const first = nearestIndex(origin, points, range)
  if (first < 0) return []
  const hit = [first]
  const used = new Set(hit)
  while (hit.length < maxTargets) {
    const last = points[hit[hit.length - 1] ?? first]
    if (!last) break
    let next = -1
    let bestD = hopRange * hopRange
    points.forEach((p, i) => {
      if (used.has(i)) return
      const d = dist2(last, p)
      if (d <= bestD) {
        next = i
        bestD = d
      }
    })
    if (next < 0) break
    hit.push(next)
    used.add(next)
  }
  return hit
}

/** Evenly spaced angles for a radial volley, starting at `offset`. */
export function radialAngles(count: number, offset = 0): number[] {
  return Array.from({ length: count }, (_, i) => offset + (i * 2 * Math.PI) / count)
}

/** Moves `from` toward `to` by at most `step`; returns the new point. */
export function stepToward(from: Point, to: Point, step: number): Point {
  const dx = to.x - from.x
  const dy = to.y - from.y
  const d = Math.hypot(dx, dy)
  if (d <= step || d === 0) return { x: to.x, y: to.y }
  return { x: from.x + (dx / d) * step, y: from.y + (dy / d) * step }
}

export function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v))
}
```

- [ ] **Step 4: Run it to verify it passes**

Run: `npx vitest run tests/battle/geometry.test.ts && npx tsc --noEmit && npm run lint`
Expected: PASS (8 tests); no type or lint errors.

- [ ] **Step 5: Commit**

```bash
git add src/battle/constants.ts src/battle/geometry.ts tests/battle/geometry.test.ts
git commit -m "feat(battle): add engine-free targeting geometry and battle constants"
```

---

### Task 3: Spawner, enemy stats, player state, status effects, result mapping

**Files:**
- Create: `src/battle/spawner.ts`, `src/battle/enemies.ts`, `src/battle/player.ts`, `src/battle/status.ts`, `src/battle/result.ts`
- Test: `tests/battle/spawner.test.ts`, `tests/battle/enemies.test.ts`, `tests/battle/player.test.ts`, `tests/battle/result.test.ts`

**Interfaces:**
- Consumes: `STAGES`, `EnemyId`, `SpawnRule`, `EnemyDef` (core data), `WAVE_COUNT`, `PlayerLoadout`, `RunCommand`.
- Produces:
  - `createSpawner(rules, maxAlive): { tick(dt, alive): EnemyId[] }` — fixed intervals, spawns over the cap are dropped.
  - `type Round = { kind: 'wave'; index } | { kind: 'boss' }`, `enemyStats(stageId, round, enemyId): EnemyStats`, `coinDrop(stats, roll)`, `crossedThresholds(before, after, thresholds)`.
  - `PlayerState`, `createPlayerState(player)`, `mitigated(raw, armor)`, `hurt(state, raw)`, `tickPlayer(state, dt)`, `isDead(state)`.
  - `Burn`, `applyBurn`, `tickBurn`, `tickCooldown(timer, cooldown, dt)`.
  - `type BattleResult = { kind: 'cleared'; coins } | { kind: 'died' } | { kind: 'abandoned' }`, `toRunCommand(round, result): RunCommand`.

- [ ] **Step 1: Write the failing tests**

`tests/battle/spawner.test.ts`:
```ts
import { describe, expect, it } from 'vitest'
import { createSpawner } from '../../src/battle/spawner'

describe('createSpawner', () => {
  it('spawns each rule on its own interval', () => {
    const s = createSpawner([{ enemyId: 'goblin', every: 1 }, { enemyId: 'imp', every: 2.5 }], 100)
    const spawned: string[] = []
    for (let i = 0; i < 10; i++) spawned.push(...s.tick(0.5, 0))
    expect(spawned.filter((id) => id === 'goblin')).toHaveLength(5)
    expect(spawned.filter((id) => id === 'imp')).toHaveLength(2)
  })

  it('handles a large time step', () => {
    expect(createSpawner([{ enemyId: 'goblin', every: 1 }], 100).tick(3.2, 0)).toHaveLength(3)
  })

  it('drops spawns above the alive cap instead of queueing them', () => {
    const s = createSpawner([{ enemyId: 'goblin', every: 1 }], 2)
    expect(s.tick(3, 1)).toHaveLength(1)
    expect(s.tick(1, 0)).toHaveLength(1)
  })
})
```

`tests/battle/enemies.test.ts`:
```ts
import { describe, expect, it } from 'vitest'
import { coinDrop, crossedThresholds, enemyStats } from '../../src/battle/enemies'
import { STAGES } from '../../src/core/data/stages'

describe('enemyStats', () => {
  it('scales HP by wave and stage', () => {
    expect(enemyStats('forest', { kind: 'wave', index: 1 }, 'goblin').maxHp).toBe(14)
    expect(enemyStats('forest', { kind: 'wave', index: 3 }, 'goblin').maxHp).toBe(21)
    expect(enemyStats('crypt', { kind: 'wave', index: 1 }, 'skeleton').maxHp).toBe(27)
  })

  it('uses boss HP for the boss and the minion multiplier for its minions', () => {
    const boss = enemyStats('forest', { kind: 'boss' }, 'giant-slime')
    expect(boss).toMatchObject({ maxHp: STAGES.forest.boss.hp, boss: true })
    expect(enemyStats('forest', { kind: 'boss' }, 'goblin')).toMatchObject({ maxHp: 28, boss: false })
  })

  it('rejects enemies from another stage', () => {
    expect(() => enemyStats('forest', { kind: 'wave', index: 1 }, 'skeleton')).toThrow()
  })

  it('drops coins by chance and amount', () => {
    expect(coinDrop({ coinChance: 0.3, coinAmount: 1 }, 0.29)).toBe(1)
    expect(coinDrop({ coinChance: 0.3, coinAmount: 1 }, 0.3)).toBe(0)
    expect(coinDrop({ coinChance: 1, coinAmount: 5 }, 0.99)).toBe(5)
  })

  it('counts crossed HP thresholds once each', () => {
    expect(crossedThresholds(1, 0.6, [0.5, 0.25])).toBe(0)
    expect(crossedThresholds(0.6, 0.5, [0.5, 0.25])).toBe(1)
    expect(crossedThresholds(0.6, 0.1, [0.5, 0.25])).toBe(2)
    expect(crossedThresholds(0.5, 0.4, [0.5, 0.25])).toBe(0)
  })
})
```

`tests/battle/player.test.ts`:
```ts
import { describe, expect, it } from 'vitest'
import { PLAYER_IFRAMES } from '../../src/battle/constants'
import { createPlayerState, hurt, isDead, mitigated, tickPlayer } from '../../src/battle/player'
import { applyBurn, tickBurn, tickCooldown } from '../../src/battle/status'

const loadout = { maxHp: 100, armor: 3, regen: 1, moveSpeed: 80, magnetRadius: 40, coinBonus: 0 }

describe('player state', () => {
  it('applies armor with a minimum of 1', () => {
    expect(mitigated(10, 3)).toBe(7)
    expect(mitigated(2, 3)).toBe(1)
  })

  it('takes one hit per i-frame window', () => {
    const p = createPlayerState(loadout)
    expect(hurt(p, 10)).toBe(7)
    expect(hurt(p, 10)).toBe(0)
    tickPlayer(p, PLAYER_IFRAMES)
    expect(hurt(p, 10)).toBe(7)
    expect(p.hp).toBeCloseTo(86.5) // 100 - 7 - 7 + regen 1/s × 0.5 s
  })

  it('regenerates up to max HP and dies at 0', () => {
    const p = createPlayerState(loadout)
    p.hp = 99.5
    tickPlayer(p, 2)
    expect(p.hp).toBe(100)
    p.hp = 5
    hurt(p, 50)
    expect(isDead(p)).toBe(true)
    tickPlayer(p, 10)
    expect(p.hp).toBe(0)
  })
})

describe('status effects', () => {
  it('burns for its duration and refreshes instead of stacking', () => {
    let burn = applyBurn(null, 3, 3)
    const first = tickBurn(burn, 1)
    expect(first.damage).toBeCloseTo(3)
    burn = applyBurn(first.burn, 3, 3)
    expect(burn).toEqual({ dps: 3, remaining: 3 })
    const end = tickBurn({ dps: 3, remaining: 0.5 }, 1)
    expect(end).toEqual({ damage: 1.5, burn: null })
  })

  it('fires on cooldown, including several times for a long frame', () => {
    const t = { left: 0 }
    expect(tickCooldown(t, 1, 0.016)).toBe(1)
    expect(tickCooldown(t, 1, 0.5)).toBe(0)
    expect(tickCooldown(t, 1, 2.6)).toBe(3)
  })
})
```

`tests/battle/result.test.ts`:
```ts
import { describe, expect, it } from 'vitest'
import { toRunCommand } from '../../src/battle/result'

describe('toRunCommand', () => {
  it('maps wave outcomes', () => {
    expect(toRunCommand({ kind: 'wave', index: 2 }, { kind: 'cleared', coins: 9 })).toEqual({ type: 'waveEnded', coins: 9, alive: true })
    expect(toRunCommand({ kind: 'wave', index: 2 }, { kind: 'died' })).toEqual({ type: 'waveEnded', coins: 0, alive: false })
  })

  it('maps boss outcomes', () => {
    expect(toRunCommand({ kind: 'boss' }, { kind: 'cleared', coins: 3 })).toEqual({ type: 'bossEnded', coins: 3, win: true })
    expect(toRunCommand({ kind: 'boss' }, { kind: 'died' })).toEqual({ type: 'bossEnded', coins: 0, win: false })
  })

  it('maps quitting from the pause menu to abandon', () => {
    expect(toRunCommand({ kind: 'boss' }, { kind: 'abandoned' })).toEqual({ type: 'abandon' })
  })
})
```

- [ ] **Step 2: Run them to verify they fail**

Run: `npx vitest run tests/battle`
Expected: FAIL — cannot resolve the new `src/battle/*` modules (geometry tests still pass).

- [ ] **Step 3: Write the implementation**

`src/battle/spawner.ts`:
```ts
import type { EnemyId, SpawnRule } from '../core/data/stages'

export interface Spawner {
  /** Advances time by `dt` seconds and returns the enemies to spawn now. `alive` = enemies currently on the field. */
  tick(dt: number, alive: number): EnemyId[]
}

/**
 * Deterministic spawner: each rule fires every `rule.every` seconds (first spawn after one interval).
 * Spawns that would exceed `maxAlive` are dropped, not queued, so a stalled player is not buried later.
 */
export function createSpawner(rules: readonly SpawnRule[], maxAlive: number): Spawner {
  const timers = rules.map(() => 0)
  return {
    tick(dt, alive) {
      const out: EnemyId[] = []
      rules.forEach((rule, i) => {
        let t = (timers[i] ?? 0) + dt
        while (t >= rule.every) {
          t -= rule.every
          if (alive + out.length < maxAlive) out.push(rule.enemyId)
        }
        timers[i] = t
      })
      return out
    },
  }
}
```

`src/battle/enemies.ts`:
```ts
import { WAVE_COUNT } from '../core/constants'
import { STAGES, type EnemyDef, type EnemyId } from '../core/data/stages'
import type { StageId } from '../core/types'

export type Round = { kind: 'wave'; index: number } | { kind: 'boss' }

export interface EnemyStats {
  id: EnemyId
  maxHp: number
  speed: number
  damage: number
  coinChance: number
  coinAmount: number
  ranged: boolean
  boss: boolean
}

/** Concrete stats of one enemy in a round: table HP × wave multiplier × stage scale (bosses use their own HP). */
export function enemyStats(stageId: StageId, round: Round, enemyId: EnemyId): EnemyStats {
  const stage = STAGES[stageId]
  const def: EnemyDef | undefined = stage.enemies[enemyId]
  if (!def) throw new Error(`Enemy ${enemyId} is not in stage ${stageId}`)
  const isBoss = round.kind === 'boss' && enemyId === stage.boss.enemyId
  let maxHp: number
  if (isBoss) maxHp = stage.boss.hp
  else if (round.kind === 'boss') maxHp = def.hp * stage.boss.minionHpMult * stage.hpScale
  else {
    const wave = stage.waves[Math.min(round.index, WAVE_COUNT) - 1]
    if (!wave) throw new Error(`No wave ${round.index} in ${stageId}`)
    maxHp = def.hp * wave.hpMult * stage.hpScale
  }
  return {
    id: enemyId,
    maxHp: Math.round(maxHp),
    speed: def.speed,
    damage: def.damage,
    coinChance: def.coinChance,
    coinAmount: def.coinAmount,
    ranged: def.ranged,
    boss: isBoss,
  }
}

/** Coins dropped by one kill, given a random number in [0, 1). */
export function coinDrop(stats: Pick<EnemyStats, 'coinChance' | 'coinAmount'>, roll: number): number {
  return roll < stats.coinChance ? stats.coinAmount : 0
}

/** How many HP thresholds (e.g. [0.5, 0.25]) were crossed going from `before` to `after` (fractions of max HP). */
export function crossedThresholds(before: number, after: number, thresholds: readonly number[]): number {
  return thresholds.filter((t) => before > t && after <= t).length
}
```

`src/battle/player.ts`:
```ts
import type { PlayerLoadout } from '../core/bag/loadout'
import { PLAYER_IFRAMES } from './constants'

export interface PlayerState {
  hp: number
  maxHp: number
  armor: number
  regen: number
  /** Seconds of invulnerability left. */
  iframes: number
}

export function createPlayerState(player: PlayerLoadout): PlayerState {
  return { hp: player.maxHp, maxHp: player.maxHp, armor: player.armor, regen: player.regen, iframes: 0 }
}

/** Contact damage after armor; never below 1. */
export function mitigated(raw: number, armor: number): number {
  return Math.max(1, raw - armor)
}

/** Applies a hit unless invulnerable. Returns the damage taken (0 when blocked by i-frames). */
export function hurt(state: PlayerState, raw: number): number {
  if (state.iframes > 0 || state.hp <= 0) return 0
  const dmg = mitigated(raw, state.armor)
  state.hp = Math.max(0, state.hp - dmg)
  state.iframes = PLAYER_IFRAMES
  return dmg
}

/** Advances i-frames and regeneration by `dt` seconds. */
export function tickPlayer(state: PlayerState, dt: number): void {
  state.iframes = Math.max(0, state.iframes - dt)
  if (state.hp > 0) state.hp = Math.min(state.maxHp, state.hp + state.regen * dt)
}

export function isDead(state: PlayerState): boolean {
  return state.hp <= 0
}
```

`src/battle/status.ts`:
```ts
/** Damage-over-time burn. Re-applying refreshes the duration; it does not stack. */
export interface Burn {
  dps: number
  remaining: number
}

export function applyBurn(current: Burn | null, dps: number, duration: number): Burn {
  return { dps: Math.max(current?.dps ?? 0, dps), remaining: duration }
}

/** Advances a burn by `dt`; returns the damage dealt this tick and the burn left (null when expired). */
export function tickBurn(burn: Burn | null, dt: number): { damage: number; burn: Burn | null } {
  if (!burn) return { damage: 0, burn: null }
  const used = Math.min(dt, burn.remaining)
  const remaining = burn.remaining - used
  return { damage: burn.dps * used, burn: remaining > 0 ? { dps: burn.dps, remaining } : null }
}

/** Fires a weapon on its cooldown. Returns how many attacks happened during `dt` (usually 0 or 1). */
export function tickCooldown(timer: { left: number }, cooldown: number, dt: number): number {
  timer.left -= dt
  let fired = 0
  while (timer.left <= 0) {
    fired += 1
    timer.left += cooldown
  }
  return fired
}
```

`src/battle/result.ts`:
```ts
import type { RunCommand } from '../core/types'
import type { Round } from './enemies'

/** What a battle reports back. Coins are raw (core adds the lucky pendant bonus). */
export type BattleResult = { kind: 'cleared'; coins: number } | { kind: 'died' } | { kind: 'abandoned' }

/** Converts a battle outcome into the run command that records it. Losses report 0 coins. */
export function toRunCommand(round: Round, result: BattleResult): RunCommand {
  if (result.kind === 'abandoned') return { type: 'abandon' }
  const won = result.kind === 'cleared'
  const coins = result.kind === 'cleared' ? result.coins : 0
  return round.kind === 'boss' ? { type: 'bossEnded', coins, win: won } : { type: 'waveEnded', coins, alive: won }
}
```

- [ ] **Step 4: Run them to verify they pass**

Run: `npm test && npx tsc --noEmit && npm run lint`
Expected: 103 tests PASS (79 + 24); no type or lint errors.

- [ ] **Step 5: Commit**

```bash
git add src/battle tests/battle
git commit -m "feat(battle): add spawner, enemy stats, player state, burn and result mapping"
```

---

### Task 4: Assets and credits

**Files:**
- Create: `scripts/copy-assets.ts`, `src/game/assets.ts`, `src/game/view.ts`, `CREDITS.md`
- Create (generated, committed): `public/assets/0x72/*.png` (74 files)

**Interfaces:**
- Consumes: `CharacterId`, `WeaponId`, `EnemyId`.
- Produces: `ANIMATIONS`, `IMAGES`, `CHARACTER_ANIMS`, `ENEMY_ART` (`{ anim, scale, radius }` per enemy), `WEAPON_ART`, `preloadAssets(load)`, `createAnimations(anims)`; `VIEW_W=360`, `VIEW_H=640`, `FONT`, `TEXT_STYLE`, `COLORS`.

- [ ] **Step 1: Write the files**

`src/game/view.ts`:
```ts
/** Logical screen size (portrait). Phaser scales it to the window with Scale.FIT. */
export const VIEW_W = 360
export const VIEW_H = 640
export const FONT = 'Galmuri9'
export const TEXT_STYLE = { fontFamily: FONT, fontSize: '10px', color: '#f4f4f4' } as const
export const COLORS = {
  ink: 0x1a1c2c,
  panel: 0x1b2148,
  hp: 0xef7d57,
  hpBack: 0x3b4252,
  boss: 0xb13e53,
  gold: 0xffcd75,
  white: 0xf4f4f4,
  muted: 0x94b0c2,
  fire: 0xef7d57,
  lightning: 0x73eff7,
} as const
```

`src/game/assets.ts`:
```ts
import type Phaser from 'phaser'
import type { CharacterId, WeaponId } from '../core/types'
import type { EnemyId } from '../core/data/stages'

const BASE = 'assets/0x72/'
const FRAMES = [0, 1, 2, 3] as const

/** 0x72 animations: texture keys are `${name}_f0..f3`, animation key is `name`. */
export const ANIMATIONS = [
  'knight_m_idle_anim', 'knight_m_run_anim', 'elf_m_idle_anim', 'elf_m_run_anim',
  'swampy_anim', 'imp_run_anim', 'goblin_run_anim', 'orc_warrior_run_anim', 'skelet_run_anim',
  'tiny_zombie_run_anim', 'necromancer_anim', 'big_zombie_run_anim', 'big_demon_run_anim', 'coin_anim',
] as const

export const IMAGES = [
  'weapon_knife', 'weapon_knight_sword', 'weapon_bow', 'weapon_arrow', 'weapon_spear', 'weapon_throwing_axe',
  'weapon_big_hammer', 'weapon_red_magic_staff',
  'floor_1', 'floor_2', 'floor_3', 'floor_4', 'floor_5', 'floor_6', 'floor_7', 'floor_8', 'wall_mid', 'wall_top_mid',
] as const

export const CHARACTER_ANIMS: Readonly<Record<CharacterId, { idle: string; run: string }>> = {
  squire: { idle: 'knight_m_idle_anim', run: 'knight_m_run_anim' },
  hunter: { idle: 'elf_m_idle_anim', run: 'elf_m_run_anim' },
}

/** Animation, display scale and body radius (world px) per enemy. */
export const ENEMY_ART: Readonly<Record<EnemyId, { anim: string; scale: number; radius: number }>> = {
  slime: { anim: 'swampy_anim', scale: 1, radius: 6 },
  imp: { anim: 'imp_run_anim', scale: 1, radius: 5 },
  goblin: { anim: 'goblin_run_anim', scale: 1, radius: 6 },
  orc: { anim: 'orc_warrior_run_anim', scale: 1.25, radius: 8 },
  'giant-slime': { anim: 'swampy_anim', scale: 3, radius: 18 },
  skeleton: { anim: 'skelet_run_anim', scale: 1, radius: 6 },
  zombie: { anim: 'tiny_zombie_run_anim', scale: 1, radius: 5 },
  necromancer: { anim: 'necromancer_anim', scale: 1, radius: 6 },
  'big-zombie': { anim: 'big_zombie_run_anim', scale: 1, radius: 12 },
  'big-demon': { anim: 'big_demon_run_anim', scale: 2, radius: 22 },
}

/** Battle sprite of each weapon (lightning orb has none: it draws chain lines). */
export const WEAPON_ART: Readonly<Record<WeaponId, string | null>> = {
  dagger: 'weapon_knife',
  longsword: 'weapon_knight_sword',
  bow: 'weapon_bow',
  spear: 'weapon_spear',
  'throwing-axe': 'weapon_throwing_axe',
  'great-hammer': 'weapon_big_hammer',
  'fire-staff': 'weapon_red_magic_staff',
  'lightning-orb': null,
}

export function preloadAssets(load: Phaser.Loader.LoaderPlugin): void {
  for (const name of ANIMATIONS) for (const f of FRAMES) load.image(`${name}_f${f}`, `${BASE}${name}_f${f}.png`)
  for (const name of IMAGES) load.image(name, `${BASE}${name}.png`)
}

export function createAnimations(anims: Phaser.Animations.AnimationManager): void {
  for (const name of ANIMATIONS) {
    if (anims.exists(name)) continue
    anims.create({ key: name, frames: FRAMES.map((f) => ({ key: `${name}_f${f}` })), frameRate: 8, repeat: -1 })
  }
}
```

`scripts/copy-assets.ts`:
```ts
/**
 * Copies the 0x72 DungeonTileset II frames the game uses into public/assets/0x72.
 * Usage: node scripts/copy-assets.ts <path-to-0x72_DungeonTilesetII_v1.7/frames>
 */
import { copyFileSync, existsSync, mkdirSync } from 'node:fs'
import { join } from 'node:path'
import { ANIMATIONS, IMAGES } from '../src/game/assets.ts'

const source = process.argv[2]
if (!source || !existsSync(source)) {
  console.error('usage: node scripts/copy-assets.ts <0x72 frames folder>')
  process.exit(1)
}
const target = join('public', 'assets', '0x72')
mkdirSync(target, { recursive: true })
const files = [...ANIMATIONS.flatMap((name) => [0, 1, 2, 3].map((f) => `${name}_f${f}.png`)), ...IMAGES.map((name) => `${name}.png`)]
for (const file of files) copyFileSync(join(source, file), join(target, file))
console.log(`copied ${files.length} files to ${target}`)
```

`CREDITS.md`:
```markdown
# Credits

All art is CC0 (public domain). Credit is not required; listed with thanks.

| Asset | Author | Source | License |
|---|---|---|---|
| 16x16 DungeonTileset II v1.7 (characters, monsters, weapons, coin, floor, walls) | 0x72 | https://0x72.itch.io/dungeontileset-ii | CC0 1.0 |
| Galmuri pixel font | quiple | https://github.com/quiple/galmuri | SIL Open Font License 1.1 |
```

- [ ] **Step 2: Copy the art**

The unzipped pack lives at `~/projects/0x72-dungeontileset-ii/0x72_DungeonTilesetII_v1.7/frames` (if missing, ask the human for the folder). Run:
```bash
node scripts/copy-assets.ts ~/projects/0x72-dungeontileset-ii/0x72_DungeonTilesetII_v1.7/frames
```
Expected: `copied 74 files to public/assets/0x72`.

- [ ] **Step 3: Verify**

Run: `ls public/assets/0x72 | wc -l && npx tsc --noEmit && npm run lint`
Expected: `74`; no type or lint errors.

- [ ] **Step 4: Commit**

```bash
git add scripts/copy-assets.ts src/game/assets.ts src/game/view.ts CREDITS.md public/assets/0x72
git commit -m "feat(game): add 0x72 battle art, asset registry and credits"
```

---

### Task 5: Battle world, weapons and scenes

**Files:**
- Create: `src/game/combat/world.ts`, `src/game/combat/weapons.ts`, `src/game/scenes/BootScene.ts`, `src/game/scenes/BattleScene.ts`, `src/game/scenes/BattleUiScene.ts`, `src/game/dev/devBattle.ts`, `src/main.ts`

**Interfaces:**
- Consumes: everything in `src/battle/`, `computeLoadout`, `createBag`, `CHARACTERS`, `STAGES`, `createRandom`, asset registry, view constants.
- Produces:
  - `interface BattleConfig { stageId; round: Round; characterId; loadout: Loadout; seed }`; scene key `'battle'` started with a `BattleConfig`; it launches `'battle-ui'`.
  - `BATTLE_ENDED = 'battle-ended'` emitted on `game.events` with a `BattleResult` 1.2 s after the round ends.
  - `BattleScene` public API used by the UI and tests: `move`, `setPaused(paused)`, `abandon()`, `hudState()`, `debugState()`, `debugSpawn(n)`, `debugSkip()`, `debugInvincible()`.
  - Dev harness URL params: `stage=forest|crypt`, `round=1..5|boss`, `char=squire|hunter`, `build=start|mid|strong`, `seed=N`; sets `window.__lastBattle = { result, command }` and (dev only) `window.__battle()`.

- [ ] **Step 1: Write the files**

`src/game/combat/world.ts`:
```ts
import Phaser from 'phaser'
import { ARENA_H, ARENA_W, COIN_MAGNET_SPEED, COIN_PICKUP_RADIUS, DEMON_VOLLEY_BULLETS, DEMON_VOLLEY_EVERY, ENEMY_BULLET_SPEED, ENEMY_RADIUS, ENEMY_SEPARATION, EXPLOSION_RADIUS, NECROMANCER_FIRE_EVERY, NECROMANCER_KEEP_DISTANCE, PLAYER_RADIUS, SLIME_SPLIT_COUNT, SLIME_SPLIT_THRESHOLDS, SPIN_HIT_COOLDOWN } from '../../battle/constants'
import { coinDrop, crossedThresholds, enemyStats, type EnemyStats, type Round } from '../../battle/enemies'
import { chainTargets, clamp, dist2, inCone, inLine, nearestIndex, radialAngles, withinRadius, type Point } from '../../battle/geometry'
import { hurt, type PlayerState } from '../../battle/player'
import { applyBurn, tickBurn, type Burn } from '../../battle/status'
import type { EnemyId } from '../../core/data/stages'
import type { StageId } from '../../core/types'
import { ENEMY_ART } from '../assets'
import { COLORS } from '../view'

export interface Enemy {
  sprite: Phaser.GameObjects.Sprite
  stats: EnemyStats
  hp: number
  burn: Burn | null
  radius: number
  fireTimer: number
  lastSpinHit: number
}

export type ProjectileKind = 'arrow' | 'axe' | 'fireball' | 'bullet'

export interface Projectile {
  sprite: Phaser.GameObjects.Image | Phaser.GameObjects.Arc
  kind: ProjectileKind
  vx: number
  vy: number
  damage: number
  burn: { dps: number; duration: number } | null
  traveled: number
  range: number
  returning: boolean
  hit: Set<Enemy>
}

interface Coin {
  sprite: Phaser.GameObjects.Sprite
  value: number
}

interface Spin {
  until: number
  damage: number
  range: number
  burn: { dps: number; duration: number } | null
  hammer: Phaser.GameObjects.Image
}

const MAX_DAMAGE_TEXTS = 40

/**
 * Everything that lives on the battlefield except the player sprite: enemies, projectiles, coins, spins.
 * Movement and collisions are plain distance checks (no physics engine) so behaviour is easy to reason about.
 */
export class BattleWorld {
  readonly enemies: Enemy[] = []
  private readonly projectiles: Projectile[] = []
  private readonly coins: Coin[] = []
  private readonly spins: Spin[] = []
  private damageTexts = 0
  /** Raw coins picked up this round. */
  collected = 0
  bossDefeated = false

  private readonly scene: Phaser.Scene
  private readonly stageId: StageId
  private readonly round: Round
  private readonly rand: () => number
  private readonly player: PlayerState
  private readonly magnetRadius: number

  constructor(options: { scene: Phaser.Scene; stageId: StageId; round: Round; rand: () => number; player: PlayerState; magnetRadius: number }) {
    this.scene = options.scene
    this.stageId = options.stageId
    this.round = options.round
    this.rand = options.rand
    this.player = options.player
    this.magnetRadius = options.magnetRadius
  }

  // --- spawning -------------------------------------------------------------

  spawnEnemy(enemyId: EnemyId, x: number, y: number): Enemy {
    const stats = enemyStats(this.stageId, this.round, enemyId)
    const art = ENEMY_ART[enemyId]
    const sprite = this.scene.add.sprite(x, y, `${art.anim}_f0`).setScale(art.scale).play(art.anim)
    const enemy: Enemy = { sprite, stats, hp: stats.maxHp, burn: null, radius: art.radius, fireTimer: 1 + this.rand(), lastSpinHit: -Infinity }
    this.enemies.push(enemy)
    return enemy
  }

  /** A point just outside the camera view, clamped inside the arena. */
  spawnPoint(view: Phaser.Geom.Rectangle): Point {
    const side = Math.floor(this.rand() * 4)
    const t = this.rand()
    const m = 24
    const x = side === 0 ? view.x - m : side === 1 ? view.right + m : view.x + t * view.width
    const y = side === 2 ? view.y - m : side === 3 ? view.bottom + m : view.y + t * view.height
    return { x: clamp(x, 8, ARENA_W - 8), y: clamp(y, 8, ARENA_H - 8) }
  }

  // --- queries used by weapons ----------------------------------------------

  positions(): Point[] {
    return this.enemies.map((e) => ({ x: e.sprite.x, y: e.sprite.y }))
  }

  nearest(origin: Point, range: number): Enemy | null {
    return this.enemies[nearestIndex(origin, this.positions(), range)] ?? null
  }

  inCone(origin: Point, angle: number, halfAngle: number, range: number): Enemy[] {
    return this.pick(inCone(origin, angle, halfAngle, range, this.positions()))
  }

  inLine(origin: Point, angle: number, length: number, halfWidth: number): Enemy[] {
    return this.pick(inLine(origin, angle, length, halfWidth, this.positions()))
  }

  within(center: Point, radius: number): Enemy[] {
    return this.pick(withinRadius(center, this.positions(), radius))
  }

  chain(origin: Point, range: number, hop: number, max: number): Enemy[] {
    return this.pick(chainTargets(origin, this.positions(), range, hop, max))
  }

  private pick(indices: number[]): Enemy[] {
    return indices.map((i) => this.enemies[i]).filter((e): e is Enemy => e !== undefined)
  }

  // --- damage ---------------------------------------------------------------

  damage(enemy: Enemy, amount: number, burn: { dps: number; duration: number } | null): void {
    if (enemy.hp <= 0) return
    const before = enemy.hp / enemy.stats.maxHp
    enemy.hp -= amount
    if (burn) enemy.burn = applyBurn(enemy.burn, burn.dps, burn.duration)
    this.flash(enemy)
    this.showDamage(enemy.sprite.x, enemy.sprite.y - 10 * enemy.sprite.scale, amount)
    if (enemy.stats.boss && enemy.stats.id === 'giant-slime') {
      const splits = crossedThresholds(before, Math.max(0, enemy.hp) / enemy.stats.maxHp, SLIME_SPLIT_THRESHOLDS)
      for (let s = 0; s < splits * SLIME_SPLIT_COUNT; s++) {
        const a = this.rand() * Math.PI * 2
        this.spawnEnemy('slime', enemy.sprite.x + Math.cos(a) * 20, enemy.sprite.y + Math.sin(a) * 20)
      }
    }
    if (enemy.hp <= 0) this.kill(enemy)
  }

  private kill(enemy: Enemy): void {
    const index = this.enemies.indexOf(enemy)
    if (index >= 0) this.enemies.splice(index, 1)
    const coins = coinDrop(enemy.stats, this.rand())
    if (coins > 0) this.dropCoin(enemy.sprite.x, enemy.sprite.y, coins)
    if (enemy.stats.boss) this.bossDefeated = true
    enemy.sprite.destroy()
  }

  private flash(enemy: Enemy): void {
    enemy.sprite.setTint(0xff6b6b)
    this.scene.time.delayedCall(60, () => {
      if (enemy.sprite.active) enemy.sprite.clearTint()
    })
  }

  private showDamage(x: number, y: number, amount: number): void {
    if (this.damageTexts >= MAX_DAMAGE_TEXTS) return
    this.damageTexts += 1
    const text = this.scene.add
      .text(x, y, String(Math.round(amount)), { fontFamily: 'GalmuriMono7', fontSize: '8px', color: '#ffffff', stroke: '#1a1c2c', strokeThickness: 2 })
      .setOrigin(0.5)
      .setDepth(5000)
    this.scene.tweens.add({
      targets: text,
      y: y - 10,
      alpha: 0,
      duration: 450,
      onComplete: () => {
        text.destroy()
        this.damageTexts -= 1
      },
    })
  }

  // --- projectiles, spins, effects -------------------------------------------

  addProjectile(p: Omit<Projectile, 'traveled' | 'returning' | 'hit'>): void {
    this.projectiles.push({ ...p, traveled: 0, returning: false, hit: new Set() })
  }

  addSpin(spin: Spin): void {
    this.spins.push(spin)
  }

  explode(x: number, y: number, damage: number, burn: { dps: number; duration: number } | null): void {
    for (const e of this.within({ x, y }, EXPLOSION_RADIUS)) this.damage(e, damage, burn)
    const ring = this.scene.add.circle(x, y, EXPLOSION_RADIUS, COLORS.fire, 0.45).setDepth(4000)
    this.scene.tweens.add({ targets: ring, alpha: 0, scale: 1.2, duration: 220, onComplete: () => ring.destroy() })
  }

  private dropCoin(x: number, y: number, value: number): void {
    const sprite = this.scene.add.sprite(x, y, 'coin_anim_f0').play('coin_anim').setDepth(1)
    this.coins.push({ sprite, value })
  }

  /** Picks up every coin left on the field (end of a cleared round). */
  collectAll(): void {
    for (const c of this.coins) {
      this.collected += c.value
      c.sprite.destroy()
    }
    this.coins.length = 0
  }

  /** Removes every enemy and projectile without rewards (round over). */
  clear(): void {
    for (const e of this.enemies) e.sprite.destroy()
    this.enemies.length = 0
    for (const p of this.projectiles) p.sprite.destroy()
    this.projectiles.length = 0
    for (const s of this.spins) s.hammer.destroy()
    this.spins.length = 0
  }

  // --- per-frame update -------------------------------------------------------

  update(dt: number, now: number, player: Point): void {
    this.moveEnemies(dt, player)
    this.tickEnemyStatus(dt, now, player)
    this.moveProjectiles(dt, player)
    this.updateSpins(now, player)
    this.updateCoins(dt, player)
  }

  private moveEnemies(dt: number, player: Point): void {
    const cell = 16
    const buckets = new Map<string, Enemy[]>()
    const key = (x: number, y: number) => `${Math.floor(x / cell)},${Math.floor(y / cell)}`
    for (const e of this.enemies) {
      const k = key(e.sprite.x, e.sprite.y)
      const list = buckets.get(k)
      if (list) list.push(e)
      else buckets.set(k, [e])
    }
    for (const e of this.enemies) {
      const s = e.sprite
      let dx = player.x - s.x
      let dy = player.y - s.y
      const d = Math.hypot(dx, dy) || 1
      let dir = 1
      if (e.stats.ranged && d < NECROMANCER_KEEP_DISTANCE) dir = -0.6
      dx = (dx / d) * e.stats.speed * dir
      dy = (dy / d) * e.stats.speed * dir
      // soft separation from neighbours in the 3x3 bucket block
      const cx = Math.floor(s.x / cell)
      const cy = Math.floor(s.y / cell)
      for (let ox = -1; ox <= 1; ox++) {
        for (let oy = -1; oy <= 1; oy++) {
          for (const o of buckets.get(`${cx + ox},${cy + oy}`) ?? []) {
            if (o === e) continue
            const sx = s.x - o.sprite.x
            const sy = s.y - o.sprite.y
            const sd = Math.hypot(sx, sy)
            const min = ENEMY_SEPARATION * Math.max(1, (e.radius + o.radius) / (2 * ENEMY_RADIUS))
            if (sd > 0 && sd < min) {
              dx += (sx / sd) * (min - sd) * 8
              dy += (sy / sd) * (min - sd) * 8
            }
          }
        }
      }
      s.x = clamp(s.x + dx * dt, 4, ARENA_W - 4)
      s.y = clamp(s.y + dy * dt, 4, ARENA_H - 4)
      s.setFlipX(player.x < s.x)
      s.setDepth(s.y)
      if (dist2(s, player) < (PLAYER_RADIUS + e.radius) ** 2) hurt(this.player, e.stats.damage)
    }
  }

  private tickEnemyStatus(dt: number, now: number, player: Point): void {
    for (const e of [...this.enemies]) {
      if (e.burn) {
        const r = tickBurn(e.burn, dt)
        e.burn = r.burn
        if (r.damage > 0) {
          e.hp -= r.damage
          if (e.hp <= 0) this.kill(e)
        }
      }
      if (!e.stats.ranged && !(e.stats.boss && e.stats.id === 'big-demon')) continue
      e.fireTimer -= dt
      if (e.fireTimer > 0) continue
      if (e.stats.boss) {
        e.fireTimer = DEMON_VOLLEY_EVERY
        for (const a of radialAngles(DEMON_VOLLEY_BULLETS, now)) this.enemyBullet(e, Math.cos(a), Math.sin(a))
      } else {
        e.fireTimer = NECROMANCER_FIRE_EVERY
        const d = Math.hypot(player.x - e.sprite.x, player.y - e.sprite.y) || 1
        this.enemyBullet(e, (player.x - e.sprite.x) / d, (player.y - e.sprite.y) / d)
      }
    }
  }

  private enemyBullet(from: Enemy, ux: number, uy: number): void {
    const sprite = this.scene.add.circle(from.sprite.x, from.sprite.y, 3, 0xb13e53).setStrokeStyle(1, 0x1a1c2c).setDepth(3000)
    this.projectiles.push({
      sprite, kind: 'bullet', vx: ux * ENEMY_BULLET_SPEED, vy: uy * ENEMY_BULLET_SPEED, damage: from.stats.damage,
      burn: null, traveled: 0, range: 400, returning: false, hit: new Set(),
    })
  }

  private moveProjectiles(dt: number, player: Point): void {
    for (const p of [...this.projectiles]) {
      if (p.kind === 'axe' && p.returning) {
        const d = Math.hypot(player.x - p.sprite.x, player.y - p.sprite.y) || 1
        const speed = Math.hypot(p.vx, p.vy)
        p.vx = ((player.x - p.sprite.x) / d) * speed
        p.vy = ((player.y - p.sprite.y) / d) * speed
        if (d < 8) {
          this.removeProjectile(p)
          continue
        }
      }
      const step = Math.hypot(p.vx, p.vy) * dt
      p.sprite.x += p.vx * dt
      p.sprite.y += p.vy * dt
      p.traveled += step
      if (p.kind === 'axe') p.sprite.rotation += 12 * dt
      if (p.kind === 'bullet') {
        if (dist2(p.sprite, player) < (PLAYER_RADIUS + 3) ** 2) {
          hurt(this.player, p.damage)
          this.removeProjectile(p)
        } else if (p.traveled >= p.range) this.removeProjectile(p)
        continue
      }
      const target = this.enemies.find((e) => !p.hit.has(e) && dist2(p.sprite, e.sprite) < (e.radius + 4) ** 2)
      if (target) {
        if (p.kind === 'fireball') {
          this.explode(p.sprite.x, p.sprite.y, p.damage, p.burn)
          this.removeProjectile(p)
          continue
        }
        p.hit.add(target)
        this.damage(target, p.damage, p.burn)
        if (p.kind === 'arrow') {
          this.removeProjectile(p)
          continue
        }
      }
      if (p.traveled >= p.range) {
        if (p.kind === 'axe' && !p.returning) {
          p.returning = true
          p.hit.clear()
        } else if (p.kind === 'fireball') {
          this.explode(p.sprite.x, p.sprite.y, p.damage, p.burn)
          this.removeProjectile(p)
        } else if (p.kind !== 'axe') this.removeProjectile(p)
      }
    }
  }

  private removeProjectile(p: Projectile): void {
    const i = this.projectiles.indexOf(p)
    if (i >= 0) this.projectiles.splice(i, 1)
    p.sprite.destroy()
  }

  private updateSpins(now: number, player: Point): void {
    for (const spin of [...this.spins]) {
      if (now >= spin.until) {
        spin.hammer.destroy()
        this.spins.splice(this.spins.indexOf(spin), 1)
        continue
      }
      const a = now * 10
      spin.hammer.setPosition(player.x + Math.cos(a) * spin.range * 0.7, player.y + Math.sin(a) * spin.range * 0.7).setRotation(a + Math.PI / 2)
      for (const e of this.within(player, spin.range)) {
        if (now - e.lastSpinHit < SPIN_HIT_COOLDOWN) continue
        e.lastSpinHit = now
        this.damage(e, spin.damage, spin.burn)
      }
    }
  }

  private updateCoins(dt: number, player: Point): void {
    for (const c of [...this.coins]) {
      const d2 = dist2(c.sprite, player)
      if (d2 <= COIN_PICKUP_RADIUS ** 2) {
        this.collected += c.value
        c.sprite.destroy()
        this.coins.splice(this.coins.indexOf(c), 1)
      } else if (d2 <= this.magnetRadius ** 2) {
        const d = Math.sqrt(d2)
        c.sprite.x += ((player.x - c.sprite.x) / d) * COIN_MAGNET_SPEED * dt
        c.sprite.y += ((player.y - c.sprite.y) / d) * COIN_MAGNET_SPEED * dt
      }
    }
  }
}
```

`src/game/combat/weapons.ts`:
```ts
import type Phaser from 'phaser'
import { ARC_HALF_ANGLE, BOOMERANG_SPEED, CHAIN_HOP_RANGE, CHAIN_MAX_TARGETS, PROJECTILE_SPEED, SPEAR_HALF_WIDTH, SPIN_DURATION } from '../../battle/constants'
import type { Point } from '../../battle/geometry'
import type { WeaponLoadout } from '../../core/bag/loadout'
import type { WeaponPattern } from '../../core/data/items'
import { WEAPON_ART } from '../assets'
import { COLORS } from '../view'
import type { BattleWorld } from './world'

export interface WeaponContext {
  scene: Phaser.Scene
  world: BattleWorld
  player: Point
  /** Scene time in seconds. */
  now: number
}

type Fire = (ctx: WeaponContext, w: WeaponLoadout) => void

const angleTo = (from: Point, to: Point): number => Math.atan2(to.y - from.y, to.x - from.x)

/** Short-lived weapon sprite that tweens from the player toward `angle`. */
function swing(ctx: WeaponContext, w: WeaponLoadout, angle: number, reach: number): void {
  const key = WEAPON_ART[w.weaponId]
  if (!key) return
  const img = ctx.scene.add.image(ctx.player.x, ctx.player.y, key).setRotation(angle + Math.PI / 2).setDepth(4000)
  ctx.scene.tweens.add({
    targets: img,
    x: ctx.player.x + Math.cos(angle) * reach,
    y: ctx.player.y + Math.sin(angle) * reach,
    alpha: 0.2,
    duration: 120,
    yoyo: true,
    onComplete: () => img.destroy(),
  })
}

const stab: Fire = (ctx, w) => {
  const target = ctx.world.nearest(ctx.player, w.range)
  if (!target) return
  swing(ctx, w, angleTo(ctx.player, target.sprite), w.range * 0.5)
  ctx.world.damage(target, w.damage, w.burn)
}

const arc: Fire = (ctx, w) => {
  const target = ctx.world.nearest(ctx.player, w.range)
  if (!target) return
  const angle = angleTo(ctx.player, target.sprite)
  for (const e of ctx.world.inCone(ctx.player, angle, ARC_HALF_ANGLE, w.range)) ctx.world.damage(e, w.damage, w.burn)
  const g = ctx.scene.add.graphics().setDepth(4000)
  g.fillStyle(COLORS.white, 0.35)
  g.slice(ctx.player.x, ctx.player.y, w.range, angle - ARC_HALF_ANGLE, angle + ARC_HALF_ANGLE, false)
  g.fillPath()
  ctx.scene.tweens.add({ targets: g, alpha: 0, duration: 160, onComplete: () => g.destroy() })
  swing(ctx, w, angle, w.range * 0.6)
}

const projectile: Fire = (ctx, w) => {
  const target = ctx.world.nearest(ctx.player, w.range)
  if (!target) return
  const angle = angleTo(ctx.player, target.sprite)
  const sprite = ctx.scene.add.image(ctx.player.x, ctx.player.y, 'weapon_arrow').setRotation(angle + Math.PI / 2).setDepth(3000)
  ctx.world.addProjectile({ sprite, kind: 'arrow', vx: Math.cos(angle) * PROJECTILE_SPEED, vy: Math.sin(angle) * PROJECTILE_SPEED, damage: w.damage, burn: w.burn, range: w.range })
}

const pierce: Fire = (ctx, w) => {
  const target = ctx.world.nearest(ctx.player, w.range)
  if (!target) return
  const angle = angleTo(ctx.player, target.sprite)
  for (const e of ctx.world.inLine(ctx.player, angle, w.range, SPEAR_HALF_WIDTH)) ctx.world.damage(e, w.damage, w.burn)
  swing(ctx, w, angle, w.range * 0.8)
}

const boomerang: Fire = (ctx, w) => {
  const target = ctx.world.nearest(ctx.player, w.range)
  if (!target) return
  const angle = angleTo(ctx.player, target.sprite)
  const sprite = ctx.scene.add.image(ctx.player.x, ctx.player.y, 'weapon_throwing_axe').setDepth(3000)
  ctx.world.addProjectile({ sprite, kind: 'axe', vx: Math.cos(angle) * BOOMERANG_SPEED, vy: Math.sin(angle) * BOOMERANG_SPEED, damage: w.damage, burn: w.burn, range: w.range })
}

const spin: Fire = (ctx, w) => {
  if (!ctx.world.nearest(ctx.player, w.range * 2)) return
  const hammer = ctx.scene.add.image(ctx.player.x, ctx.player.y, 'weapon_big_hammer').setDepth(4000)
  ctx.world.addSpin({ until: ctx.now + SPIN_DURATION, damage: w.damage, range: w.range, burn: w.burn, hammer })
}

const explosion: Fire = (ctx, w) => {
  const target = ctx.world.nearest(ctx.player, w.range)
  if (!target) return
  const angle = angleTo(ctx.player, target.sprite)
  const dist = Math.hypot(target.sprite.x - ctx.player.x, target.sprite.y - ctx.player.y)
  const sprite = ctx.scene.add.circle(ctx.player.x, ctx.player.y, 3, COLORS.fire).setDepth(3000)
  ctx.world.addProjectile({ sprite, kind: 'fireball', vx: Math.cos(angle) * PROJECTILE_SPEED, vy: Math.sin(angle) * PROJECTILE_SPEED, damage: w.damage, burn: w.burn, range: dist })
}

const chain: Fire = (ctx, w) => {
  const hits = ctx.world.chain(ctx.player, w.range, CHAIN_HOP_RANGE, CHAIN_MAX_TARGETS)
  if (hits.length === 0) return
  const g = ctx.scene.add.graphics().setDepth(4000)
  g.lineStyle(1, COLORS.lightning, 1)
  g.beginPath()
  g.moveTo(ctx.player.x, ctx.player.y)
  for (const e of hits) g.lineTo(e.sprite.x, e.sprite.y)
  g.strokePath()
  ctx.scene.tweens.add({ targets: g, alpha: 0, duration: 140, onComplete: () => g.destroy() })
  for (const e of hits) ctx.world.damage(e, w.damage, w.burn)
}

const FIRE: Readonly<Record<WeaponPattern, Fire>> = { stab, arc, projectile, pierce, boomerang, spin, explosion, chain }

export function fireWeapon(ctx: WeaponContext, weapon: WeaponLoadout): void {
  FIRE[weapon.pattern](ctx, weapon)
}
```

`src/game/scenes/BootScene.ts`:
```ts
import Phaser from 'phaser'
import { createAnimations, preloadAssets } from '../assets'

/** Loads assets and animations, then hands control to `onReady` (set via the game registry). */
export class BootScene extends Phaser.Scene {
  constructor() {
    super('boot')
  }

  preload(): void {
    preloadAssets(this.load)
  }

  create(): void {
    createAnimations(this.anims)
    const onReady = this.registry.get('onReady') as ((game: Phaser.Game) => void) | undefined
    onReady?.(this.game)
  }
}
```

`src/game/scenes/BattleScene.ts`:
```ts
import Phaser from 'phaser'
import { ARENA_H, ARENA_W, CAMERA_ZOOM } from '../../battle/constants'
import type { Round } from '../../battle/enemies'
import { createPlayerState, isDead, tickPlayer, type PlayerState } from '../../battle/player'
import type { BattleResult } from '../../battle/result'
import { createSpawner, type Spawner } from '../../battle/spawner'
import { tickCooldown } from '../../battle/status'
import type { Loadout } from '../../core/bag/loadout'
import { BOSS_TIME_LIMIT, WAVE_COUNT } from '../../core/constants'
import { STAGES } from '../../core/data/stages'
import { createRandom } from '../../core/rng'
import type { CharacterId, StageId } from '../../core/types'
import { CHARACTER_ANIMS } from '../assets'
import { fireWeapon } from '../combat/weapons'
import { BattleWorld } from '../combat/world'

export interface BattleConfig {
  stageId: StageId
  round: Round
  characterId: CharacterId
  loadout: Loadout
  seed: number
}

/** Emitted on `game.events` once the round is over (after the end banner). */
export const BATTLE_ENDED = 'battle-ended'

export interface HudState {
  hp: number
  maxHp: number
  label: string
  timeLeft: number
  coins: number
  bossHp: number | null
}

const MAX_DT = 0.05

export class BattleScene extends Phaser.Scene {
  private config!: BattleConfig
  private world!: BattleWorld
  private player!: Phaser.GameObjects.Sprite
  private state!: PlayerState
  private spawner!: Spawner
  private timers: { left: number }[] = []
  private keys!: Record<'up' | 'down' | 'left' | 'right' | 'w' | 'a' | 's' | 'd', Phaser.Input.Keyboard.Key>
  private elapsed = 0
  private over = false
  /** Joystick vector in [-1, 1], written by the UI scene. */
  move = { x: 0, y: 0 }
  paused = false

  constructor() {
    super('battle')
  }

  init(config: BattleConfig): void {
    this.config = config
    this.elapsed = 0
    this.over = false
    this.paused = false
    this.move = { x: 0, y: 0 }
  }

  create(): void {
    const { stageId, round, loadout, characterId, seed } = this.config
    const rand = createRandom(seed)
    this.drawFloor(rand)

    const anims = CHARACTER_ANIMS[characterId]
    this.player = this.add.sprite(ARENA_W / 2, ARENA_H / 2, `${anims.idle}_f0`).play(anims.idle)
    this.state = createPlayerState(loadout.player)
    this.world = new BattleWorld({ scene: this, stageId, round, rand, player: this.state, magnetRadius: loadout.player.magnetRadius })

    const stage = STAGES[stageId]
    const lastWave = stage.waves[WAVE_COUNT - 1]
    if (round.kind === 'boss') {
      this.spawner = createSpawner(stage.boss.minions, lastWave?.maxAlive ?? 200)
      this.world.spawnEnemy(stage.boss.enemyId, ARENA_W / 2, ARENA_H / 2 - 120)
      this.cameras.main.shake(300, 0.006)
    } else {
      const wave = stage.waves[round.index - 1]
      if (!wave) throw new Error(`No wave ${round.index}`)
      this.spawner = createSpawner(wave.spawns, wave.maxAlive)
    }
    this.timers = loadout.weapons.map((w) => ({ left: w.cooldown * 0.5 }))

    const camera = this.cameras.main
    camera.setBounds(0, 0, ARENA_W, ARENA_H).setZoom(CAMERA_ZOOM).startFollow(this.player, true, 0.2, 0.2)

    const keyboard = this.input.keyboard
    if (!keyboard) throw new Error('Keyboard plugin missing')
    const K = Phaser.Input.Keyboard.KeyCodes
    this.keys = {
      up: keyboard.addKey(K.UP), down: keyboard.addKey(K.DOWN), left: keyboard.addKey(K.LEFT), right: keyboard.addKey(K.RIGHT),
      w: keyboard.addKey(K.W), a: keyboard.addKey(K.A), s: keyboard.addKey(K.S), d: keyboard.addKey(K.D),
    }

    this.scene.launch('battle-ui', { battle: this })
    const onHidden = () => this.setPaused(true)
    this.game.events.on(Phaser.Core.Events.HIDDEN, onHidden)
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => this.game.events.off(Phaser.Core.Events.HIDDEN, onHidden))
  }

  private drawFloor(rand: () => number): void {
    const rt = this.add.renderTexture(0, 0, ARENA_W, ARENA_H).setOrigin(0).setDepth(-10)
    rt.beginDraw()
    for (let y = 0; y < ARENA_H; y += 16) for (let x = 0; x < ARENA_W; x += 16) rt.batchDraw(`floor_${1 + Math.floor(rand() * 8)}`, x, y)
    for (let x = 0; x < ARENA_W; x += 16) rt.batchDraw('wall_mid', x, 0)
    rt.endDraw()
  }

  setPaused(paused: boolean): void {
    if (this.over || this.paused === paused) return
    this.paused = paused
    if (paused) {
      this.tweens.pauseAll()
      this.anims.pauseAll()
    } else {
      this.tweens.resumeAll()
      this.anims.resumeAll()
    }
    this.events.emit('paused-changed', paused)
  }

  /** Pause menu "end run": the round ends as a loss. */
  abandon(): void {
    this.setPaused(false)
    this.finish({ kind: 'abandoned' })
  }

  hudState(): HudState {
    const round = this.config.round
    const stage = STAGES[this.config.stageId]
    const duration = round.kind === 'boss' ? BOSS_TIME_LIMIT : (stage.waves[round.index - 1]?.duration ?? 0)
    const boss = this.world.enemies.find((e) => e.stats.boss)
    return {
      hp: Math.ceil(this.state.hp),
      maxHp: this.state.maxHp,
      label: round.kind === 'boss' ? 'BOSS' : `W${round.index}`,
      timeLeft: Math.max(0, duration - this.elapsed),
      coins: this.world.collected,
      bossHp: boss ? Math.max(0, boss.hp) / boss.stats.maxHp : null,
    }
  }

  update(_time: number, deltaMs: number): void {
    if (this.over || this.paused) return
    const dt = Math.min(deltaMs / 1000, MAX_DT)
    this.elapsed += dt
    this.movePlayer(dt)
    tickPlayer(this.state, dt)

    for (const id of this.spawner.tick(dt, this.world.enemies.length)) {
      const p = this.world.spawnPoint(this.cameras.main.worldView)
      this.world.spawnEnemy(id, p.x, p.y)
    }
    const ctx = { scene: this, world: this.world, player: this.player, now: this.elapsed }
    this.config.loadout.weapons.forEach((w, i) => {
      const timer = this.timers[i]
      if (timer) for (let n = tickCooldown(timer, w.cooldown, dt); n > 0; n--) fireWeapon(ctx, w)
    })
    this.world.update(dt, this.elapsed, this.player)
    this.player.setAlpha(this.state.iframes > 0 ? 0.6 : 1)
    this.checkEnd()
  }

  private movePlayer(dt: number): void {
    const k = this.keys
    let x = this.move.x + (k.right.isDown || k.d.isDown ? 1 : 0) - (k.left.isDown || k.a.isDown ? 1 : 0)
    let y = this.move.y + (k.down.isDown || k.s.isDown ? 1 : 0) - (k.up.isDown || k.w.isDown ? 1 : 0)
    const len = Math.hypot(x, y)
    if (len > 1) {
      x /= len
      y /= len
    }
    const speed = this.config.loadout.player.moveSpeed
    this.player.x = Phaser.Math.Clamp(this.player.x + x * speed * dt, 8, ARENA_W - 8)
    this.player.y = Phaser.Math.Clamp(this.player.y + y * speed * dt, 16, ARENA_H - 8)
    this.player.setDepth(this.player.y)
    const anims = CHARACTER_ANIMS[this.config.characterId]
    if (len > 0.1) {
      this.player.play(anims.run, true)
      if (Math.abs(x) > 0.05) this.player.setFlipX(x < 0)
    } else this.player.play(anims.idle, true)
  }

  private checkEnd(): void {
    const round = this.config.round
    if (isDead(this.state)) return this.finish({ kind: 'died' })
    if (round.kind === 'boss') {
      if (this.world.bossDefeated) {
        this.world.collectAll()
        return this.finish({ kind: 'cleared', coins: this.world.collected })
      }
      if (this.elapsed >= BOSS_TIME_LIMIT) return this.finish({ kind: 'died' })
      return
    }
    const duration = STAGES[this.config.stageId].waves[round.index - 1]?.duration ?? 0
    if (this.elapsed >= duration) {
      this.world.collectAll()
      this.finish({ kind: 'cleared', coins: this.world.collected })
    }
  }

  private finish(result: BattleResult): void {
    if (this.over) return
    this.over = true
    this.world.clear()
    this.events.emit('battle-finishing', result)
    this.time.delayedCall(1200, () => this.game.events.emit(BATTLE_ENDED, result))
  }

  /** Dev/test hooks. */
  debugState(): { elapsed: number; enemies: number; hp: number; coins: number; over: boolean } {
    return { elapsed: this.elapsed, enemies: this.world.enemies.length, hp: this.state.hp, coins: this.world.collected, over: this.over }
  }

  debugSpawn(count: number): void {
    const ids = this.config.round.kind === 'boss' ? STAGES[this.config.stageId].boss.minions : (STAGES[this.config.stageId].waves[this.config.round.index - 1]?.spawns ?? [])
    for (let i = 0; i < count; i++) {
      const rule = ids[i % ids.length]
      if (!rule) return
      const p = this.world.spawnPoint(this.cameras.main.worldView)
      this.world.spawnEnemy(rule.enemyId, p.x, p.y)
    }
  }

  /** Ends the round as if its timer ran out (boss rounds end as a timeout loss). */
  debugSkip(): void {
    this.elapsed = 1e6
    this.state.iframes = 1e6
  }

  /** Makes the player ignore damage (performance tests). */
  debugInvincible(): void {
    this.state.iframes = 1e9
  }
}
```

`src/game/scenes/BattleUiScene.ts`:
```ts
import Phaser from 'phaser'
import type { BattleResult } from '../../battle/result'
import { COLORS, TEXT_STYLE, VIEW_W, VIEW_H } from '../view'
import type { BattleScene } from './BattleScene'

const STICK_RADIUS = 36

/** HUD, virtual joystick and pause menu, drawn at 1x on top of the zoomed battle camera. */
export class BattleUiScene extends Phaser.Scene {
  private battle!: BattleScene
  private hpBar!: Phaser.GameObjects.Graphics
  private bossBar!: Phaser.GameObjects.Graphics
  private label!: Phaser.GameObjects.Text
  private coins!: Phaser.GameObjects.Text
  private stick!: Phaser.GameObjects.Graphics
  private stickOrigin: { x: number; y: number; id: number } | null = null
  private menu: Phaser.GameObjects.Container | null = null

  constructor() {
    super('battle-ui')
  }

  init(data: { battle: BattleScene }): void {
    this.battle = data.battle
    this.stickOrigin = null
    this.menu = null
  }

  create(): void {
    this.add.rectangle(0, 0, VIEW_W, 28, COLORS.ink, 0.8).setOrigin(0)
    this.hpBar = this.add.graphics()
    this.bossBar = this.add.graphics()
    this.label = this.add.text(VIEW_W / 2, 8, '', TEXT_STYLE).setOrigin(0.5, 0)
    this.add.image(250, 14, 'coin_anim_f0').setScale(2)
    this.coins = this.add.text(260, 8, '0', TEXT_STYLE)
    const pause = this.add.text(VIEW_W - 10, 6, 'II', { ...TEXT_STYLE, fontSize: '12px' }).setOrigin(1, 0).setPadding(6, 2, 6, 2)
    pause.setInteractive({ useHandCursor: true }).on('pointerdown', () => this.openMenu())
    this.stick = this.add.graphics().setDepth(10)

    this.input.addPointer(1)
    this.input.on('pointerdown', (p: Phaser.Input.Pointer, over: Phaser.GameObjects.GameObject[]) => {
      if (over.length > 0 || this.menu || this.stickOrigin) return
      this.stickOrigin = { x: p.x, y: p.y, id: p.id }
    })
    this.input.on('pointermove', (p: Phaser.Input.Pointer) => {
      const o = this.stickOrigin
      if (!o || p.id !== o.id) return
      const dx = p.x - o.x
      const dy = p.y - o.y
      const len = Math.hypot(dx, dy)
      const k = len > STICK_RADIUS ? STICK_RADIUS / len : 1
      this.battle.move = { x: (dx * k) / STICK_RADIUS, y: (dy * k) / STICK_RADIUS }
    })
    const release = (p: Phaser.Input.Pointer) => {
      if (this.stickOrigin?.id !== p.id) return
      this.stickOrigin = null
      this.battle.move = { x: 0, y: 0 }
    }
    this.input.on('pointerup', release)
    this.input.on('pointerupoutside', release)
    this.input.keyboard?.on('keydown-ESC', () => (this.menu ? this.closeMenu() : this.openMenu()))

    this.battle.events.on('paused-changed', (paused: boolean) => {
      if (paused && !this.menu) this.openMenu()
    })
    this.battle.events.once('battle-finishing', (result: BattleResult) => this.banner(result))
  }

  update(): void {
    const s = this.battle.hudState()
    this.hpBar.clear().fillStyle(COLORS.hpBack).fillRect(8, 9, 100, 10).fillStyle(COLORS.hp).fillRect(8, 9, Math.round((100 * s.hp) / s.maxHp), 10)
    const sec = Math.ceil(s.timeLeft)
    this.label.setText(`${s.label}  ${Math.floor(sec / 60)}:${String(sec % 60).padStart(2, '0')}`)
    this.coins.setText(String(s.coins))
    this.bossBar.clear()
    if (s.bossHp !== null) this.bossBar.fillStyle(COLORS.hpBack).fillRect(40, 32, VIEW_W - 80, 6).fillStyle(COLORS.boss).fillRect(40, 32, Math.round((VIEW_W - 80) * s.bossHp), 6)
    this.stick.clear()
    const o = this.stickOrigin
    if (o) {
      this.stick.lineStyle(2, COLORS.white, 0.5).strokeCircle(o.x, o.y, STICK_RADIUS)
      this.stick.fillStyle(COLORS.white, 0.6).fillCircle(o.x + this.battle.move.x * STICK_RADIUS, o.y + this.battle.move.y * STICK_RADIUS, 12)
    }
  }

  private button(container: Phaser.GameObjects.Container, y: number, text: string, onClick: () => void): void {
    const bg = this.add.rectangle(VIEW_W / 2, y, 160, 30, COLORS.ink).setStrokeStyle(1, COLORS.white).setInteractive({ useHandCursor: true })
    bg.on('pointerdown', onClick)
    container.add([bg, this.add.text(VIEW_W / 2, y, text, TEXT_STYLE).setOrigin(0.5)])
  }

  private openMenu(): void {
    if (this.menu) return
    this.stickOrigin = null
    this.battle.move = { x: 0, y: 0 }
    this.battle.setPaused(true)
    const c = this.add.container(0, 0).setDepth(100)
    c.add(this.add.rectangle(0, 0, VIEW_W, VIEW_H, COLORS.ink, 0.75).setOrigin(0).setInteractive())
    c.add(this.add.rectangle(VIEW_W / 2, VIEW_H / 2, 240, 220, COLORS.panel).setStrokeStyle(1, COLORS.white))
    c.add(this.add.text(VIEW_W / 2, VIEW_H / 2 - 90, '일시정지', { ...TEXT_STYLE, fontFamily: 'Galmuri11', fontSize: '12px' }).setOrigin(0.5))
    c.add(this.add.text(VIEW_W / 2, VIEW_H / 2 - 55, '이동: 화면을 누르고 끌기 · WASD\n공격: 가방 속 무기가 자동으로', { ...TEXT_STYLE, color: '#94b0c2', align: 'center' }).setOrigin(0.5))
    this.button(c, VIEW_H / 2, '재개', () => this.closeMenu())
    this.button(c, VIEW_H / 2 + 40, '런 종료', () => this.confirmQuit(c))
    this.menu = c
  }

  private confirmQuit(c: Phaser.GameObjects.Container): void {
    c.destroy()
    const q = this.add.container(0, 0).setDepth(100)
    q.add(this.add.rectangle(0, 0, VIEW_W, VIEW_H, COLORS.ink, 0.75).setOrigin(0).setInteractive())
    q.add(this.add.rectangle(VIEW_W / 2, VIEW_H / 2, 260, 150, COLORS.panel).setStrokeStyle(1, COLORS.white))
    q.add(this.add.text(VIEW_W / 2, VIEW_H / 2 - 45, '런을 종료할까요?\n이 라운드에서 패배로 끝나요', { ...TEXT_STYLE, align: 'center' }).setOrigin(0.5))
    this.button(q, VIEW_H / 2 + 5, '종료', () => {
      q.destroy()
      this.menu = null
      this.battle.abandon()
    })
    this.button(q, VIEW_H / 2 + 45, '취소', () => {
      q.destroy()
      this.menu = null
      this.openMenu()
    })
    this.menu = q
  }

  private closeMenu(): void {
    this.menu?.destroy()
    this.menu = null
    this.battle.setPaused(false)
  }

  private banner(result: BattleResult): void {
    const text = result.kind === 'cleared' ? '라운드 클리어!' : result.kind === 'died' ? '쓰러졌다…' : '런 종료'
    this.add
      .text(VIEW_W / 2, VIEW_H / 2, text, { ...TEXT_STYLE, fontFamily: 'Galmuri11', fontSize: '16px', backgroundColor: '#1a1c2c', padding: { x: 10, y: 6 } })
      .setOrigin(0.5)
      .setDepth(200)
  }
}
```

`src/game/dev/devBattle.ts`:
```ts
import type Phaser from 'phaser'
import type { Round } from '../../battle/enemies'
import { toRunCommand, type BattleResult } from '../../battle/result'
import { createBag } from '../../core/bag/grid'
import { computeLoadout } from '../../core/bag/loadout'
import type { CharacterId, ItemId, PlacedItem, Star, StageId } from '../../core/types'
import { CHARACTERS } from '../../core/data/characters'
import { BATTLE_ENDED, type BattleConfig } from '../scenes/BattleScene'

type Build = 'start' | 'mid' | 'strong'
const item = (uid: string, itemId: ItemId, x: number, y: number, star: Star = 1, rot: 0 | 1 = 0): PlacedItem => ({ uid, itemId, star, paid: 0, x, y, rot })

const BUILDS: Readonly<Record<Exclude<Build, 'start'>, PlacedItem[]>> = {
  mid: [item('a', 'longsword', 0, 0), item('b', 'whetstone', 1, 0), item('c', 'dagger', 2, 0), item('d', 'bow', 3, 0), item('e', 'feather', 4, 0), item('f', 'life-ring', 0, 2)],
  strong: [
    item('a', 'longsword', 0, 0, 2), item('b', 'whetstone', 1, 0), item('c', 'fire-staff', 2, 0, 2), item('d', 'fire-charm', 3, 0),
    item('e', 'lightning-orb', 4, 0, 2), item('f', 'feather', 5, 0), item('g', 'spear', 0, 2, 2), item('h', 'great-hammer', 1, 2),
    item('i', 'throwing-axe', 2, 2, 2), item('j', 'bow', 3, 2, 2), item('k', 'leather-armor', 4, 2), item('l', 'herb', 2, 3),
  ],
}

/** Builds a battle from URL params: ?stage=forest|crypt&round=1..5|boss&char=squire|hunter&build=start|mid|strong&seed=N */
export function configFromUrl(search: string): BattleConfig {
  const q = new URLSearchParams(search)
  const stageId: StageId = q.get('stage') === 'crypt' ? 'crypt' : 'forest'
  const r = q.get('round') ?? '1'
  const round: Round = r === 'boss' ? { kind: 'boss' } : { kind: 'wave', index: Math.min(5, Math.max(1, Number(r) || 1)) }
  const characterId: CharacterId = q.get('char') === 'hunter' ? 'hunter' : 'squire'
  const build = (q.get('build') ?? 'start') as Build
  const bag = createBag(6, 5)
  bag.items = build === 'start' ? CHARACTERS[characterId].start.map((s, i) => item(`s${i}`, s.itemId, s.x, s.y, 1, s.rot === 1 ? 1 : 0)) : BUILDS[build] ?? []
  const loadout = computeLoadout(bag, characterId, { maxHp: 0, startCoins: 0, moveSpeed: 0 })
  return { stageId, round, characterId, loadout, seed: Number(q.get('seed') ?? 1) >>> 0 }
}

/** Dev harness: starts a battle from the URL and shows the result in a DOM overlay. */
export function startDevBattle(game: Phaser.Game): void {
  const config = configFromUrl(window.location.search)
  const overlay = document.getElementById('dev-result')
  const start = (seed: number) => {
    if (overlay) overlay.hidden = true
    game.scene.stop('battle-ui')
    game.scene.start('battle', { ...config, seed })
  }
  game.events.on(BATTLE_ENDED, (result: BattleResult) => {
    const command = toRunCommand(config.round, result)
    Object.assign(window, { __lastBattle: { result, command } })
    if (!overlay) return
    overlay.hidden = false
    overlay.textContent = `${JSON.stringify(result)} → ${JSON.stringify(command)} (클릭: 다시)`
    overlay.onclick = () => start(config.seed + 1)
  })
  if (import.meta.env.DEV) Object.assign(window, { __battle: () => game.scene.getScene('battle') })
  start(config.seed)
}
```

`src/main.ts`:
```ts
import Phaser from 'phaser'
import 'galmuri/dist/galmuri.css'
import { startDevBattle } from './game/dev/devBattle'
import { BattleScene } from './game/scenes/BattleScene'
import { BattleUiScene } from './game/scenes/BattleUiScene'
import { BootScene } from './game/scenes/BootScene'
import { VIEW_H, VIEW_W } from './game/view'

async function start(): Promise<void> {
  await Promise.all(['10px Galmuri9', '12px Galmuri11', '8px GalmuriMono7'].map((f) => document.fonts.load(f))).catch(() => undefined)
  new Phaser.Game({
    type: Phaser.AUTO,
    parent: 'app',
    width: VIEW_W,
    height: VIEW_H,
    backgroundColor: '#1a1c2c',
    pixelArt: true,
    roundPixels: true,
    scale: { mode: Phaser.Scale.FIT, autoCenter: Phaser.Scale.CENTER_BOTH },
    input: { activePointers: 2 },
    scene: [BootScene, BattleScene, BattleUiScene],
    callbacks: { preBoot: (game) => game.registry.set('onReady', startDevBattle) },
  })
}

void start()
```

- [ ] **Step 2: Typecheck, lint, unit tests, build**

Run: `npx tsc --noEmit && npm run lint && npm test && npm run build`
Expected: no type or lint errors; 103 tests PASS; `vite build` succeeds (a chunk-size warning for Phaser is expected).

- [ ] **Step 3: Look at it**

Start `npm run dev -- --port 5173 --strictPort` in the background, open `http://localhost:5173/?stage=forest&round=4&build=strong&seed=3` in a browser (or `npx playwright screenshot --viewport-size=390,693 --wait-for-timeout=6000 "<url>" /tmp/battle.png`). Expected: tiled dungeon floor, the knight in the middle, goblins/imps/slimes approaching, weapon effects (sword arc, arrows, spinning hammer, fire explosion ring, lightning lines), damage numbers, coins on the floor, HUD with HP bar, `W4 0:xx`, coin count and a pause button. Press `Esc`: the pause menu shows 조작법, 재개, 런 종료. Stop the server.

- [ ] **Step 4: Commit**

```bash
git add src/game src/main.ts
git commit -m "feat(game): playable battle with 8 weapon patterns, bosses, HUD, joystick and pause menu"
```

---

### Task 6: Playwright battle tests

**Files:**
- Create: `playwright.config.ts`, `e2e/battle.spec.ts`

**Interfaces:**
- Consumes: dev harness globals `window.__battle()` and `window.__lastBattle`.
- Produces: three e2e checks (spec §6.3): a wave runs, pauses (time frozen), resumes and reports `waveEnded`; the pause menu's 런 종료 reports `abandon`; 200+ enemies keep ≥ 50 fps.

- [ ] **Step 1: Write the files**

`playwright.config.ts`:
```ts
import { defineConfig } from '@playwright/test'

export default defineConfig({
  testDir: 'e2e',
  timeout: 60_000,
  use: {
    baseURL: 'http://localhost:5199',
    viewport: { width: 390, height: 693 },
    // Escape hatch when the machine has a different Chromium build than this Playwright version expects.
    launchOptions: process.env.PW_CHROMIUM ? { executablePath: process.env.PW_CHROMIUM } : {},
  },
  webServer: {
    command: 'npm run dev -- --port 5199 --strictPort',
    url: 'http://localhost:5199',
    reuseExistingServer: !process.env.CI,
  },
  projects: [{ name: 'chromium', use: { browserName: 'chromium' } }],
})
```

`e2e/battle.spec.ts`:
```ts
import { expect, test, type Page } from '@playwright/test'

type DebugState = { elapsed: number; enemies: number; hp: number; coins: number; over: boolean }
type DevWindow = Window & {
  __battle?: () => {
    debugState(): DebugState
    debugSpawn(n: number): void
    debugSkip(): void
    debugInvincible(): void
    game: { loop: { actualFps: number } }
  }
  __lastBattle?: { result: { kind: string }; command: { type: string; coins?: number; alive?: boolean } }
}

function collectErrors(page: Page): string[] {
  const errors: string[] = []
  page.on('console', (m) => {
    if (m.type() === 'error') errors.push(m.text())
  })
  page.on('pageerror', (e) => errors.push(e.message))
  return errors
}

async function open(page: Page, query: string): Promise<void> {
  await page.goto(`/?${query}`)
  await page.waitForFunction(() => (window as DevWindow).__battle?.()?.debugState !== undefined)
}

const elapsed = (page: Page) => page.evaluate(() => (window as DevWindow).__battle?.().debugState().elapsed ?? -1)

/** Clicks a point given in logical 360x640 game coordinates. */
async function tapGame(page: Page, x: number, y: number): Promise<void> {
  const box = await page.locator('canvas').boundingBox()
  if (!box) throw new Error('canvas not found')
  await page.mouse.click(box.x + (x / 360) * box.width, box.y + (y / 640) * box.height)
}

test('a wave runs, pauses, resumes and reports its coins', async ({ page }) => {
  const errors = collectErrors(page)
  await open(page, 'stage=forest&round=2&build=mid')
  await page.waitForTimeout(1000)
  expect(await elapsed(page)).toBeGreaterThan(0.5)

  await page.keyboard.press('Escape')
  await page.waitForTimeout(200)
  const frozen = await elapsed(page)
  await page.waitForTimeout(600)
  expect(await elapsed(page)).toBe(frozen)

  await tapGame(page, 180, 320) // 재개
  await page.waitForTimeout(400)
  expect(await elapsed(page)).toBeGreaterThan(frozen)

  await page.evaluate(() => (window as DevWindow).__battle?.().debugSkip())
  await page.waitForFunction(() => (window as DevWindow).__lastBattle !== undefined, null, { timeout: 5000 })
  const last = await page.evaluate(() => (window as DevWindow).__lastBattle)
  expect(last?.result.kind).toBe('cleared')
  expect(last?.command).toMatchObject({ type: 'waveEnded', alive: true })
  expect(errors).toEqual([])
})

test('ending the run from the pause menu reports abandon', async ({ page }) => {
  const errors = collectErrors(page)
  await open(page, 'stage=crypt&round=boss&build=strong')
  await page.waitForTimeout(500)
  await page.keyboard.press('Escape')
  await page.waitForTimeout(200)
  await tapGame(page, 180, 360) // 런 종료
  await page.waitForTimeout(200)
  await tapGame(page, 180, 325) // 종료
  await page.waitForFunction(() => (window as DevWindow).__lastBattle !== undefined, null, { timeout: 5000 })
  expect(await page.evaluate(() => (window as DevWindow).__lastBattle?.command)).toEqual({ type: 'abandon' })
  expect(errors).toEqual([])
})

test('keeps at least 50 fps with 200 enemies', async ({ page }) => {
  await open(page, 'stage=crypt&round=5&build=start')
  await page.evaluate(() => {
    const battle = (window as DevWindow).__battle?.()
    if (!battle) return
    battle.debugInvincible()
    battle.debugSpawn(220)
  })
  await page.waitForTimeout(1000)
  const result = await page.evaluate(async () => {
    const samples: number[] = []
    for (let i = 0; i < 15; i++) {
      await new Promise((r) => setTimeout(r, 330))
      samples.push((window as DevWindow).__battle?.().game.loop.actualFps ?? 0)
    }
    return { avg: samples.reduce((a, b) => a + b, 0) / samples.length, enemies: (window as DevWindow).__battle?.().debugState().enemies ?? 0 }
  })
  expect(result.enemies).toBeGreaterThanOrEqual(200)
  expect(result.avg).toBeGreaterThanOrEqual(50)
})
```

- [ ] **Step 2: Install the browser once**

Run: `npx playwright install chromium`
(If the download is not possible, set `PW_CHROMIUM` to an existing Chromium/headless-shell binary; the config passes it as `executablePath`.)

- [ ] **Step 3: Run**

Run: `npm run e2e`
Expected: `3 passed`. If the fps test fails on a slow machine, report the measured average instead of lowering the threshold.

- [ ] **Step 4: Full verification and commit**

Run: `npm run lint && npx tsc --noEmit && npm test && npm run build && npm run e2e`
Expected: all succeed (103 unit tests, 3 e2e).

```bash
git add playwright.config.ts e2e
git commit -m "test(e2e): cover battle pause/resume/result, abandon and 200-enemy fps"
```
