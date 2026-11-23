# Bag Rogue — Plan 1: Core Rules Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Build the engine-free rule layer of Bag Rogue — bag grid, loadout, shop, run state machine, meta progression, save validation — plus a balance simulation that proves the numbers hit the spec's targets.

**Architecture:** Pure TypeScript in `src/core/`. Every state change is a command passed to a pure reducer (`applyRun`, `applyMeta`) that returns `{ state, events }`; rejections come back as a `rejected` event with the previous state object untouched. Combat is not simulated frame by frame here: `core/balance.ts` estimates waves from DPS vs incoming enemy HP so bots can play whole runs through the real reducer.

**Tech Stack:** TypeScript 5.9 (strict), Vitest 3, ESLint 9 + typescript-eslint, npm, Node 24.

**Spec:** `docs/specs/2026-11-23-bag-rogue-design.md`

**Verified:** Every file below was run in a scratch copy before this plan was written — 61 tests pass, `tsc --noEmit` is clean, and the balance targets hold (forest greedy win 42/50, no-spend bot dies on wave 3, best single-weapon build 0.42× of average, crypt greedy win 15/50).

### Plan series

| Plan | Delivers | Depends on |
|---|---|---|
| **1. Core rules (this plan)** | `src/core/**` + tests | — |
| 2. Battle prototype | Phaser BattleScene: joystick, 8 weapon behaviours, enemies, bosses, pools, HUD; plays one wave from a fixed Loadout | 1 |
| 3. Prep screen + run loop | PrepScene (shop cards, staging, block-style bag drag/rotate/sell, link lines), stores, localStorage, wave↔prep loop | 1, 2 |
| 4. Menus, meta, polish | React + ui-kit screens (title, select, result, meta, settings), tutorial hints, CREDITS, Playwright smoke/perf, manual playtest | 1–3 |

## Global Constraints

- Work on branch `feat/core-rules` (create it from `main` after this plan is merged, or from `plan/core-rules`). Commit after every task.
- **Commit messages must not contain a `Co-Authored-By` line** (personal repository). Author must be `Kyungjong-kim <rudwhd4474@naver.com>` — check with `git config user.email` before the first commit.
- Exact dev dependencies: `typescript@5.9.3`, `vitest@3.2.7`, `eslint@9.39.5`, `@eslint/js@9.39.5`, `typescript-eslint@8.73.0`.
- `src/core/**` must not import `phaser` or `react` (ESLint enforces it).
- No TypeScript enums or parameter properties.
- Rejections never throw: reducers return `{ state: prev, events: [{ type: 'rejected', reason }] }` with the same `prev` object.
- Item shapes are rectangles only (1×1, 1×2, 1×3, 2×2). Odd rotations swap width and height.
- Shop offers depend only on `(seed, prep index, reroll count)`.
- Numbers (prices, enemy stats, waves, boss HP, coin chance 30%) are the calibrated values in the data files below; do not change them without re-running `tests/core/balance.test.ts`.
- zsh: pass file lists as arrays (`U=($(cmd)); tool "${U[@]}"`), never an unquoted `$VAR`.

## File Structure

```
package.json, tsconfig.json, vite.config.ts, eslint.config.js, .gitignore
src/core/
  types.ts            all shared types (ids, RunState, MetaState, commands, events, reasons)
  constants.ts        board size, slot counts, wave count, base speeds, shop weights
  rng.ts              nextRandom, hashSeed, createRandom, randomSeed
  data/items.ts       WEAPONS, ACCESSORIES, BAG_PIECE, ITEMS, STAR_DAMAGE, isItemId
  data/characters.ts  CHARACTERS
  data/stages.ts      STAGES (enemies, 5 waves, boss) per stage
  data/meta.ts        UPGRADES, UPGRADE_MAX, BASE_START_COINS, CLEAR_BONUS_STARS, LOCKED_ITEMS, UNLOCKS
  bag/grid.ts         cells, footprint, placement checks, bag pieces, adjacency
  bag/loadout.ts      computeLoadout, coinBonusOf
  shop.ts             priceOf, rerollCost, sellRefund, rollOffers
  run.ts              availableItems, createRun, applyRun
  meta.ts             createMeta, starsFor, unlocksFor, applyMeta
  balance.ts          DPS model, estimateWave/Boss, simulateRun, greedy/no-spend bots
  save.ts             serialize, migrate, parseMeta, parseRun, guards
tests/core/
  helpers.ts, rng, data, grid, loadout, shop, run, meta, balance, save (*.test.ts)
```

---

### Task 1: Scaffold, shared types, constants, RNG, data tables

**Files:**
- Create: `package.json`, `tsconfig.json`, `vite.config.ts`, `eslint.config.js`, `.gitignore`
- Create: `src/core/types.ts`, `src/core/constants.ts`, `src/core/rng.ts`, `src/core/data/items.ts`, `src/core/data/characters.ts`, `src/core/data/stages.ts`, `src/core/data/meta.ts`
- Test: `tests/core/rng.test.ts`, `tests/core/data.test.ts`

**Interfaces:**
- Produces: every type in `types.ts`; `BOARD_W=6`, `BOARD_H=5`, `STAGING_SLOTS=3`, `SHOP_SLOTS=4`, `WAVE_COUNT=5`, `BOSS_REACHED=6`, `BOSS_TIME_LIMIT=90`, `BASE_MOVE_SPEED=80`, `BASE_MAGNET_RADIUS=40`, `SHOP_WEIGHTS`; `nextRandom(state)`, `hashSeed(...parts)`, `createRandom(seed): () => number`, `randomSeed()`; `WEAPONS`, `ACCESSORIES`, `BAG_PIECE`, `ITEMS`, `STAR_DAMAGE`, `isItemId(id)`; `CHARACTERS`; `STAGES` with `EnemyDef`, `SpawnRule`, `WaveDef`, `BossDef`, `StageDef`; `UPGRADES`, `UPGRADE_MAX`, `BASE_START_COINS`, `CLEAR_BONUS_STARS`, `LOCKED_ITEMS`, `UNLOCKS`.

- [ ] **Step 1: Create the project files and install dev dependencies**

`package.json`:
```json
{
  "name": "bag-rogue",
  "private": true,
  "version": "0.1.0",
  "type": "module",
  "scripts": {
    "test": "vitest run",
    "test:watch": "vitest",
    "typecheck": "tsc --noEmit",
    "lint": "eslint ."
  }
}
```

Run:
```bash
npm install -D typescript@5.9.3 vitest@3.2.7 eslint@9.39.5 @eslint/js@9.39.5 typescript-eslint@8.73.0
```
Expected: finishes without `ERESOLVE`.

`tsconfig.json`:
```json
{
  "compilerOptions": {
    "target": "ES2022",
    "module": "ESNext",
    "moduleResolution": "Bundler",
    "lib": ["ES2022", "DOM"],
    "strict": true,
    "noUnusedLocals": true,
    "noUnusedParameters": true,
    "isolatedModules": true,
    "verbatimModuleSyntax": true,
    "esModuleInterop": true,
    "skipLibCheck": true,
    "noEmit": true
  },
  "include": ["src", "tests", "vite.config.ts"]
}
```

`vite.config.ts`:
```ts
import { defineConfig } from 'vitest/config'

export default defineConfig({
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
  { ignores: ['dist', 'node_modules', 'playwright-report', 'test-results'] },
  js.configs.recommended,
  ...tseslint.configs.recommended,
  {
    files: ['src/core/**/*.ts'],
    rules: {
      'no-restricted-imports': [
        'error',
        {
          paths: [
            { name: 'phaser', message: 'core must stay engine-free (rules are tested without a renderer).' },
            { name: 'react', message: 'core must stay UI-free.' },
          ],
        },
      ],
    },
  },
)
```

`.gitignore`:
```
node_modules
dist
playwright-report
test-results
```

- [ ] **Step 2: Write the failing tests**

`tests/core/rng.test.ts`:
```ts
import { describe, expect, it } from 'vitest'
import { createRandom, hashSeed, nextRandom } from '../../src/core/rng'

describe('rng', () => {
  it('nextRandom is deterministic and stays in [0, 1)', () => {
    expect(nextRandom(42)).toEqual(nextRandom(42))
    let state = 1
    for (let i = 0; i < 1000; i++) {
      const r = nextRandom(state)
      expect(r.value).toBeGreaterThanOrEqual(0)
      expect(r.value).toBeLessThan(1)
      state = r.state
    }
  })

  it('hashSeed depends on every part and on order', () => {
    expect(hashSeed(1, 2, 3)).toBe(hashSeed(1, 2, 3))
    expect(hashSeed(1, 2, 3)).not.toBe(hashSeed(1, 2, 4))
    expect(hashSeed(1, 2)).not.toBe(hashSeed(2, 1))
  })

  it('createRandom replays the same sequence for the same seed', () => {
    const a = createRandom(7)
    const b = createRandom(7)
    expect([a(), a(), a()]).toEqual([b(), b(), b()])
  })
})
```

`tests/core/data.test.ts`:
```ts
import { describe, expect, it } from 'vitest'
import { BOARD_H, BOARD_W, WAVE_COUNT } from '../../src/core/constants'
import { CHARACTERS } from '../../src/core/data/characters'
import { ACCESSORIES, ITEMS, WEAPONS } from '../../src/core/data/items'
import { STAGES } from '../../src/core/data/stages'

describe('data tables', () => {
  it('has 8 weapons and 8 accessories with keys matching ids', () => {
    expect(Object.keys(WEAPONS)).toHaveLength(8)
    expect(Object.keys(ACCESSORIES)).toHaveLength(8)
    for (const [key, def] of Object.entries(ITEMS)) expect(def.id).toBe(key)
  })

  it('uses only v1 shapes (1x1, 1x2, 1x3, 2x2)', () => {
    const allowed = new Set(['1x1', '1x2', '1x3', '2x2'])
    for (const def of Object.values(ITEMS)) expect(allowed.has(`${def.w}x${def.h}`), def.id).toBe(true)
  })

  it('gives every stage 5 waves of increasing length and known enemies', () => {
    for (const stage of Object.values(STAGES)) {
      expect(stage.waves).toHaveLength(WAVE_COUNT)
      expect(stage.waves.map((w) => w.duration)).toEqual([30, 40, 50, 60, 60])
      const ids = [...stage.waves.flatMap((w) => w.spawns), ...stage.boss.minions].map((s) => s.enemyId)
      for (const id of [...ids, stage.boss.enemyId]) expect(stage.enemies[id], `${stage.id}:${id}`).toBeDefined()
    }
  })

  it('fits each starting bag on the board with its starting items', () => {
    for (const c of Object.values(CHARACTERS)) {
      expect(c.bag.w).toBeLessThanOrEqual(BOARD_W)
      expect(c.bag.h).toBeLessThanOrEqual(BOARD_H)
      for (const s of c.start) {
        const def = ITEMS[s.itemId]
        expect(s.x + def.w).toBeLessThanOrEqual(c.bag.w)
        expect(s.y + def.h).toBeLessThanOrEqual(c.bag.h)
      }
    }
  })
})
```

- [ ] **Step 3: Run tests to verify they fail**

Run: `npx vitest run tests/core`
Expected: FAIL — `Failed to resolve import "../../src/core/rng"` and the data imports.

- [ ] **Step 4: Write the implementation**

`src/core/types.ts`:
```ts
export type Rotation = 0 | 1 | 2 | 3
export type Star = 1 | 2 | 3

export type WeaponId =
  | 'dagger'
  | 'longsword'
  | 'bow'
  | 'spear'
  | 'throwing-axe'
  | 'great-hammer'
  | 'fire-staff'
  | 'lightning-orb'
export type AccessoryId =
  | 'whetstone'
  | 'feather'
  | 'fire-charm'
  | 'leather-armor'
  | 'life-ring'
  | 'herb'
  | 'pull-necklace'
  | 'lucky-pendant'
export type ItemId = WeaponId | AccessoryId | 'bag-piece'
export type CharacterId = 'squire' | 'hunter'
export type StageId = 'forest' | 'crypt'
export type UpgradeKey = 'maxHp' | 'startCoins' | 'moveSpeed'
export type UnlockId = 'hunter' | 'crypt' | 'lightning-orb' | 'throwing-axe' | 'fire-charm' | 'lucky-pendant'

export interface Cell {
  x: number
  y: number
}

/** An item the player owns, in the staging area or in the bag. */
export interface OwnedItem {
  uid: string
  itemId: ItemId
  star: Star
  /** Total coins spent on this item, including merged copies. Sell refund is half of this. */
  paid: number
}

export interface PlacedItem extends OwnedItem {
  x: number
  y: number
  rot: Rotation
}

export interface BagState {
  /** Unlocked bag cells as "x,y" keys inside the 6x5 board. */
  cells: string[]
  items: PlacedItem[]
}

export interface ShopState {
  /** null = already bought this prep. */
  offers: (ItemId | null)[]
  rerolls: number
}

export type Phase =
  | { type: 'wave'; index: number }
  | { type: 'prep'; index: number }
  | { type: 'boss' }
  | { type: 'won' }
  | { type: 'lost'; reached: number }

export interface RunState {
  version: 1
  seed: number
  characterId: CharacterId
  stageId: StageId
  /** Items that can appear in the shop this run (decided by meta unlocks at run start). */
  pool: ItemId[]
  phase: Phase
  coins: number
  bag: BagState
  staging: (OwnedItem | null)[]
  shop: ShopState
  bagPiecesBought: number
  nextUid: number
  coinsEarned: number
  bestStar: Star
}

export type RunCommand =
  | { type: 'waveEnded'; coins: number; alive: boolean }
  | { type: 'nextWave' }
  | { type: 'bossEnded'; coins: number; win: boolean }
  | { type: 'buy'; slot: number }
  | { type: 'sell'; uid: string }
  | { type: 'reroll' }
  | { type: 'place'; uid: string; x: number; y: number; rot: Rotation }
  | { type: 'unplace'; uid: string }

export type RejectReason =
  | 'wrongPhase'
  | 'notEnoughCoins'
  | 'stagingFull'
  | 'emptySlot'
  | 'unknownItem'
  | 'outOfBag'
  | 'blocked'
  | 'notTouchingBag'
  | 'outOfBoard'
  | 'bagPieceNotInStaging'
  | 'maxLevel'
  | 'notEnoughStars'

export type RunEvent =
  | { type: 'phaseChanged'; phase: Phase }
  | { type: 'coinsChanged'; delta: number }
  | { type: 'bought'; uid: string; itemId: ItemId }
  | { type: 'sold'; uid: string; refund: number }
  | { type: 'rerolled'; cost: number }
  | { type: 'placed'; uid: string }
  | { type: 'merged'; uid: string; star: Star }
  | { type: 'bagExpanded'; cells: Cell[] }
  | { type: 'unplaced'; uid: string }
  | { type: 'rejected'; reason: RejectReason }

export interface MetaState {
  version: 1
  stars: number
  upgrades: Record<UpgradeKey, number>
  unlocked: UnlockId[]
  /** Best wave reached per stage: 1-5 waves, 6 = reached boss, 7 = cleared. */
  best: Record<StageId, number>
  tutorial: { firstPrep: boolean; firstAccessory: boolean }
}

export interface RunSummary {
  stageId: StageId
  won: boolean
  reached: number
  coinsEarned: number
  bestStar: Star
}

export type MetaCommand =
  | { type: 'runFinished'; summary: RunSummary }
  | { type: 'buyUpgrade'; key: UpgradeKey }
  | { type: 'tutorialSeen'; key: 'firstPrep' | 'firstAccessory' }

export type MetaEvent =
  | { type: 'starsChanged'; delta: number }
  | { type: 'unlocked'; id: UnlockId }
  | { type: 'upgraded'; key: UpgradeKey; level: number }
  | { type: 'rejected'; reason: RejectReason }

export interface Result<S, E> {
  state: S
  events: E[]
}
```

`src/core/constants.ts`:
```ts
export const BOARD_W = 6
export const BOARD_H = 5
export const STAGING_SLOTS = 3
export const SHOP_SLOTS = 4
export const WAVE_COUNT = 5
/** `reached` value meaning "got to the boss"; a cleared stage records BOSS_REACHED + 1. */
export const BOSS_REACHED = 6
export const BOSS_TIME_LIMIT = 90
export const BASE_MOVE_SPEED = 80
export const BASE_MAGNET_RADIUS = 40
export const SHOP_WEIGHTS = { weapon: 0.55, accessory: 0.35, bagPiece: 0.1 } as const
```

`src/core/rng.ts`:
```ts
/** mulberry32 step. `state` is a uint32; returns a value in [0, 1) and the next state. */
export function nextRandom(state: number): { value: number; state: number } {
  const next = (state + 0x6d2b79f5) >>> 0
  let t = next
  t = Math.imul(t ^ (t >>> 15), t | 1)
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
  return { value: ((t ^ (t >>> 14)) >>> 0) / 4294967296, state: next }
}

/** Mixes integers into one uint32 seed (FNV-1a over 32-bit words). */
export function hashSeed(...parts: number[]): number {
  let h = 2166136261
  for (const part of parts) {
    h ^= part >>> 0
    h = Math.imul(h, 16777619) >>> 0
  }
  return h >>> 0
}

/** Sequential random source built on nextRandom. */
export function createRandom(seed: number): () => number {
  let state = seed >>> 0
  return () => {
    const r = nextRandom(state)
    state = r.state
    return r.value
  }
}

export function randomSeed(): number {
  return Math.floor(Math.random() * 0xffffffff) >>> 0
}
```

`src/core/data/items.ts`:
```ts
import type { AccessoryId, ItemId, Star, WeaponId } from '../types'

export type WeaponPattern = 'stab' | 'arc' | 'projectile' | 'pierce' | 'boomerang' | 'spin' | 'explosion' | 'chain'

export interface WeaponDef {
  kind: 'weapon'
  id: WeaponId
  name: string
  w: number
  h: number
  price: number
  damage: number
  cooldown: number
  range: number
  pattern: WeaponPattern
  /** Average enemies hit per attack. Used only by the balance model. */
  hits: number
}

export type AccessoryEffect =
  | { scope: 'adjacent'; kind: 'damagePct'; value: number }
  | { scope: 'adjacent'; kind: 'attackSpeedPct'; value: number }
  | { scope: 'adjacent'; kind: 'burn'; dps: number; duration: number }
  | { scope: 'global'; kind: 'armor' | 'maxHp' | 'regen' | 'magnet' | 'coinPct'; value: number }

export interface AccessoryDef {
  kind: 'accessory'
  id: AccessoryId
  name: string
  w: number
  h: number
  price: number
  effect: AccessoryEffect
}

export interface BagPieceDef {
  kind: 'bagPiece'
  id: 'bag-piece'
  name: string
  w: number
  h: number
  basePrice: number
  priceStep: number
}

export type ItemDef = WeaponDef | AccessoryDef | BagPieceDef

export const WEAPONS: Readonly<Record<WeaponId, WeaponDef>> = {
  dagger: { kind: 'weapon', id: 'dagger', name: '단검', w: 1, h: 1, price: 4, damage: 6, cooldown: 0.4, range: 28, pattern: 'stab', hits: 1 },
  longsword: { kind: 'weapon', id: 'longsword', name: '장검', w: 1, h: 2, price: 10, damage: 14, cooldown: 1.0, range: 40, pattern: 'arc', hits: 2.5 },
  bow: { kind: 'weapon', id: 'bow', name: '활', w: 1, h: 2, price: 8, damage: 10, cooldown: 0.8, range: 160, pattern: 'projectile', hits: 1.2 },
  spear: { kind: 'weapon', id: 'spear', name: '창', w: 1, h: 2, price: 8, damage: 12, cooldown: 1.1, range: 90, pattern: 'pierce', hits: 2 },
  'throwing-axe': { kind: 'weapon', id: 'throwing-axe', name: '던지는 도끼', w: 1, h: 1, price: 9, damage: 8, cooldown: 1.4, range: 120, pattern: 'boomerang', hits: 2 },
  'great-hammer': { kind: 'weapon', id: 'great-hammer', name: '거대 망치', w: 1, h: 3, price: 12, damage: 9, cooldown: 2.5, range: 36, pattern: 'spin', hits: 6 },
  'fire-staff': { kind: 'weapon', id: 'fire-staff', name: '화염 지팡이', w: 1, h: 2, price: 12, damage: 18, cooldown: 1.8, range: 140, pattern: 'explosion', hits: 3 },
  'lightning-orb': { kind: 'weapon', id: 'lightning-orb', name: '번개 오브', w: 1, h: 1, price: 7, damage: 7, cooldown: 1.2, range: 120, pattern: 'chain', hits: 3 },
}

export const ACCESSORIES: Readonly<Record<AccessoryId, AccessoryDef>> = {
  whetstone: { kind: 'accessory', id: 'whetstone', name: '숫돌', w: 1, h: 1, price: 5, effect: { scope: 'adjacent', kind: 'damagePct', value: 20 } },
  feather: { kind: 'accessory', id: 'feather', name: '깃털', w: 1, h: 1, price: 5, effect: { scope: 'adjacent', kind: 'attackSpeedPct', value: 15 } },
  'fire-charm': { kind: 'accessory', id: 'fire-charm', name: '화염 부적', w: 1, h: 1, price: 7, effect: { scope: 'adjacent', kind: 'burn', dps: 3, duration: 3 } },
  'leather-armor': { kind: 'accessory', id: 'leather-armor', name: '가죽 갑옷', w: 2, h: 2, price: 8, effect: { scope: 'global', kind: 'armor', value: 3 } },
  'life-ring': { kind: 'accessory', id: 'life-ring', name: '생명의 반지', w: 1, h: 1, price: 6, effect: { scope: 'global', kind: 'maxHp', value: 20 } },
  herb: { kind: 'accessory', id: 'herb', name: '재생 약초', w: 1, h: 1, price: 5, effect: { scope: 'global', kind: 'regen', value: 0.5 } },
  'pull-necklace': { kind: 'accessory', id: 'pull-necklace', name: '끌림의 목걸이', w: 1, h: 1, price: 4, effect: { scope: 'global', kind: 'magnet', value: 40 } },
  'lucky-pendant': { kind: 'accessory', id: 'lucky-pendant', name: '행운의 펜던트', w: 1, h: 1, price: 6, effect: { scope: 'global', kind: 'coinPct', value: 10 } },
}

export const BAG_PIECE: BagPieceDef = { kind: 'bagPiece', id: 'bag-piece', name: '가방 조각', w: 1, h: 2, basePrice: 6, priceStep: 3 }

export const ITEMS: Readonly<Record<ItemId, ItemDef>> = { ...WEAPONS, ...ACCESSORIES, 'bag-piece': BAG_PIECE }

export const STAR_DAMAGE: Readonly<Record<Star, number>> = { 1: 1, 2: 1.8, 3: 3.2 }

export function isItemId(id: string): id is ItemId {
  return id in ITEMS
}
```

`src/core/data/characters.ts`:
```ts
import type { CharacterId, ItemId, Rotation, UnlockId } from '../types'

export interface CharacterDef {
  id: CharacterId
  name: string
  bag: { w: number; h: number }
  start: { itemId: ItemId; x: number; y: number; rot: Rotation }[]
  maxHp: number
  /** Percent of BASE_MOVE_SPEED. */
  speedPct: number
  unlock: UnlockId | null
}

export const CHARACTERS: Readonly<Record<CharacterId, CharacterDef>> = {
  squire: { id: 'squire', name: '견습 기사', bag: { w: 4, h: 3 }, start: [{ itemId: 'longsword', x: 0, y: 0, rot: 0 }], maxHp: 100, speedPct: 100, unlock: null },
  hunter: {
    id: 'hunter',
    name: '사냥꾼',
    bag: { w: 3, h: 4 },
    start: [
      { itemId: 'bow', x: 0, y: 0, rot: 0 },
      { itemId: 'feather', x: 1, y: 0, rot: 0 },
    ],
    maxHp: 80,
    speedPct: 110,
    unlock: 'hunter',
  },
}
```

`src/core/data/stages.ts`:
```ts
import type { StageId, UnlockId } from '../types'

export interface EnemyDef {
  id: string
  name: string
  hp: number
  speed: number
  damage: number
  /** Expected coins per kill (normal enemies drop 1 coin with this chance). */
  coin: number
  ranged: boolean
}

export interface SpawnRule {
  enemyId: string
  /** Seconds between spawns. */
  every: number
}

export interface WaveDef {
  duration: number
  hpMult: number
  maxAlive: number
  spawns: SpawnRule[]
}

export interface BossDef {
  enemyId: string
  hp: number
  minions: SpawnRule[]
}

export interface StageDef {
  id: StageId
  name: string
  /** Extra enemy HP multiplier on top of each wave's hpMult. */
  hpScale: number
  enemies: Readonly<Record<string, EnemyDef>>
  waves: WaveDef[]
  boss: BossDef
  unlock: UnlockId | null
}

const COIN_CHANCE = 0.3
const enemy = (id: string, name: string, hp: number, speed: number, damage: number, coin = COIN_CHANCE, ranged = false): EnemyDef => ({
  id, name, hp, speed, damage, coin, ranged,
})
const hpMult = (wave: number): number => 1 + 0.25 * (wave - 1)

export const STAGES: Readonly<Record<StageId, StageDef>> = {
  forest: {
    id: 'forest',
    name: '숲길',
    hpScale: 1,
    unlock: null,
    enemies: {
      slime: enemy('slime', '늪 슬라임', 22, 28, 8),
      imp: enemy('imp', '임프', 8, 75, 4),
      goblin: enemy('goblin', '고블린', 14, 45, 6),
      orc: enemy('orc', '오크 전사', 110, 38, 12, 5),
      'giant-slime': enemy('giant-slime', '거대 슬라임', 1, 24, 15, 0),
    },
    waves: [
      { duration: 30, hpMult: hpMult(1), maxAlive: 60, spawns: [{ enemyId: 'goblin', every: 1.0 }, { enemyId: 'imp', every: 2.5 }] },
      { duration: 40, hpMult: hpMult(2), maxAlive: 90, spawns: [{ enemyId: 'goblin', every: 0.8 }, { enemyId: 'imp', every: 1.5 }, { enemyId: 'slime', every: 3 }] },
      { duration: 50, hpMult: hpMult(3), maxAlive: 120, spawns: [{ enemyId: 'goblin', every: 0.6 }, { enemyId: 'imp', every: 1.0 }, { enemyId: 'slime', every: 2 }] },
      { duration: 60, hpMult: hpMult(4), maxAlive: 160, spawns: [{ enemyId: 'goblin', every: 0.5 }, { enemyId: 'imp', every: 0.8 }, { enemyId: 'slime', every: 1.5 }, { enemyId: 'orc', every: 10 }] },
      { duration: 60, hpMult: hpMult(5), maxAlive: 200, spawns: [{ enemyId: 'goblin', every: 0.4 }, { enemyId: 'imp', every: 0.6 }, { enemyId: 'slime', every: 1.2 }, { enemyId: 'orc', every: 6 }] },
    ],
    boss: { enemyId: 'giant-slime', hp: 5000, minions: [{ enemyId: 'goblin', every: 1.0 }, { enemyId: 'imp', every: 1.5 }] },
  },
  crypt: {
    id: 'crypt',
    name: '지하묘지',
    hpScale: 1.5,
    unlock: 'crypt',
    enemies: {
      skeleton: enemy('skeleton', '해골', 18, 45, 7),
      zombie: enemy('zombie', '꼬마 좀비', 10, 80, 5),
      necromancer: enemy('necromancer', '강령술사', 24, 30, 9, COIN_CHANCE, true),
      'big-zombie': enemy('big-zombie', '거대 좀비', 160, 35, 14, 5),
      'big-demon': enemy('big-demon', '대악마', 1, 30, 18, 0),
    },
    waves: [
      { duration: 30, hpMult: hpMult(1), maxAlive: 60, spawns: [{ enemyId: 'skeleton', every: 1.0 }, { enemyId: 'zombie', every: 2.5 }] },
      { duration: 40, hpMult: hpMult(2), maxAlive: 90, spawns: [{ enemyId: 'skeleton', every: 0.8 }, { enemyId: 'zombie', every: 1.5 }, { enemyId: 'necromancer', every: 4 }] },
      { duration: 50, hpMult: hpMult(3), maxAlive: 120, spawns: [{ enemyId: 'skeleton', every: 0.6 }, { enemyId: 'zombie', every: 1.0 }, { enemyId: 'necromancer', every: 3 }] },
      { duration: 60, hpMult: hpMult(4), maxAlive: 160, spawns: [{ enemyId: 'skeleton', every: 0.5 }, { enemyId: 'zombie', every: 0.8 }, { enemyId: 'necromancer', every: 2.5 }, { enemyId: 'big-zombie', every: 10 }] },
      { duration: 60, hpMult: hpMult(5), maxAlive: 200, spawns: [{ enemyId: 'skeleton', every: 0.4 }, { enemyId: 'zombie', every: 0.6 }, { enemyId: 'necromancer', every: 2 }, { enemyId: 'big-zombie', every: 6 }] },
    ],
    boss: { enemyId: 'big-demon', hp: 4500, minions: [{ enemyId: 'skeleton', every: 1.0 }, { enemyId: 'zombie', every: 1.5 }] },
  },
}
```

`src/core/data/meta.ts`:
```ts
import type { UnlockId, UpgradeKey } from '../types'

export const UPGRADE_MAX = 5

export interface UpgradeDef {
  key: UpgradeKey
  name: string
  perLevel: number
  /** Cost of buying level (current + 1). */
  cost: (current: number) => number
}

export const UPGRADES: Readonly<Record<UpgradeKey, UpgradeDef>> = {
  maxHp: { key: 'maxHp', name: '최대 체력', perLevel: 5, cost: (level) => 5 * (level + 1) },
  startCoins: { key: 'startCoins', name: '시작 코인', perLevel: 2, cost: (level) => 5 * (level + 1) },
  moveSpeed: { key: 'moveSpeed', name: '이동속도', perLevel: 3, cost: (level) => 5 * (level + 1) },
}

export const BASE_START_COINS = 5
export const CLEAR_BONUS_STARS = 10

/** Items that start locked; everything else is in the shop pool from the first run. */
export const LOCKED_ITEMS: Readonly<Partial<Record<UnlockId, string>>> = {
  'lightning-orb': 'lightning-orb',
  'throwing-axe': 'throwing-axe',
  'fire-charm': 'fire-charm',
  'lucky-pendant': 'lucky-pendant',
}

export interface UnlockRule {
  id: UnlockId
  name: string
  condition: string
}

export const UNLOCKS: readonly UnlockRule[] = [
  { id: 'hunter', name: '사냥꾼', condition: '숲길 클리어' },
  { id: 'crypt', name: '지하묘지', condition: '숲길 클리어' },
  { id: 'lightning-orb', name: '번개 오브', condition: '웨이브 5 도달' },
  { id: 'throwing-axe', name: '던지는 도끼', condition: '한 판에 코인 100개 획득' },
  { id: 'fire-charm', name: '화염 부적', condition: '무기 ★3 만들기' },
  { id: 'lucky-pendant', name: '행운의 펜던트', condition: '지하묘지 클리어' },
]
```

- [ ] **Step 5: Run tests, typecheck, lint**

Run: `npx vitest run tests/core && npx tsc --noEmit && npm run lint`
Expected: 7 tests PASS; no type or lint errors.

- [ ] **Step 6: Commit**

```bash
git add package.json package-lock.json tsconfig.json vite.config.ts eslint.config.js .gitignore src tests
git commit -m "chore: scaffold core with types, RNG and calibrated data tables"
```

---

### Task 2: Bag grid

**Files:**
- Create: `src/core/bag/grid.ts`
- Test: `tests/core/grid.test.ts`

**Interfaces:**
- Consumes: `BOARD_W`, `BOARD_H`, `ITEMS`, types.
- Produces: `cellKey(x, y): string`, `parseCellKey(key): Cell`, `createBag(w, h): BagState`, `rotatedSize(itemId, rot): { w; h }`, `footprint(itemId, x, y, rot): Cell[]`, `itemCells(item): Cell[]`, `itemAt(bag, x, y): PlacedItem | undefined`, `freeCellCount(bag): number`, `checkItemPlacement(bag, itemId, x, y, rot, ignoreUid?): RejectReason | null` (`'outOfBag' | 'blocked'`), `checkBagPiecePlacement(bag, x, y, rot): RejectReason | null` (`'outOfBoard' | 'blocked' | 'notTouchingBag'`), `areAdjacent(a, b): boolean`.

- [ ] **Step 1: Write the failing test**

`tests/core/grid.test.ts`:
```ts
import { describe, expect, it } from 'vitest'
import {
  areAdjacent,
  cellKey,
  checkBagPiecePlacement,
  checkItemPlacement,
  createBag,
  footprint,
  freeCellCount,
  itemAt,
  rotatedSize,
} from '../../src/core/bag/grid'
import type { BagState, PlacedItem } from '../../src/core/types'

const placed = (uid: string, itemId: PlacedItem['itemId'], x: number, y: number, rot: PlacedItem['rot'] = 0): PlacedItem => ({
  uid, itemId, star: 1, paid: 0, x, y, rot,
})
const bagWith = (...items: PlacedItem[]): BagState => ({ ...createBag(4, 3), items })

describe('shapes', () => {
  it('swaps width and height on odd rotations', () => {
    expect(rotatedSize('great-hammer', 0)).toEqual({ w: 1, h: 3 })
    expect(rotatedSize('great-hammer', 1)).toEqual({ w: 3, h: 1 })
    expect(rotatedSize('great-hammer', 2)).toEqual({ w: 1, h: 3 })
    expect(rotatedSize('leather-armor', 1)).toEqual({ w: 2, h: 2 })
  })

  it('lists footprint cells from the top-left corner', () => {
    expect(footprint('longsword', 2, 1, 1)).toEqual([{ x: 2, y: 1 }, { x: 3, y: 1 }])
  })
})

describe('item placement', () => {
  it('accepts a free spot inside the bag', () => {
    expect(checkItemPlacement(bagWith(), 'great-hammer', 3, 0, 0)).toBeNull()
  })

  it('rejects cells outside the bag', () => {
    expect(checkItemPlacement(bagWith(), 'great-hammer', 3, 1, 0)).toBe('outOfBag')
    expect(checkItemPlacement(bagWith(), 'great-hammer', 2, 0, 1)).toBe('outOfBag')
  })

  it('rejects overlap but lets an item move over its own cells', () => {
    const bag = bagWith(placed('a', 'longsword', 0, 0))
    expect(checkItemPlacement(bag, 'dagger', 0, 1, 0)).toBe('blocked')
    expect(checkItemPlacement(bag, 'longsword', 0, 1, 0, 'a')).toBeNull()
  })

  it('finds the item covering a cell and counts free cells', () => {
    const bag = bagWith(placed('a', 'longsword', 0, 0))
    expect(itemAt(bag, 0, 1)?.uid).toBe('a')
    expect(itemAt(bag, 1, 1)).toBeUndefined()
    expect(freeCellCount(bag)).toBe(10)
  })
})

describe('bag pieces', () => {
  it('must touch the bag from outside and stay on the board', () => {
    const bag = createBag(4, 3)
    expect(checkBagPiecePlacement(bag, 4, 0, 0)).toBeNull()
    expect(checkBagPiecePlacement(bag, 0, 3, 1)).toBeNull()
    expect(checkBagPiecePlacement(bag, 3, 0, 0)).toBe('blocked')
    expect(checkBagPiecePlacement(bag, 5, 0, 0)).toBe('notTouchingBag')
    expect(checkBagPiecePlacement(bag, 5, 4, 0)).toBe('outOfBoard')
    expect(bag.cells).toContain(cellKey(3, 2))
  })
})

describe('adjacency', () => {
  it('counts shared edges but not diagonals', () => {
    const sword = placed('s', 'longsword', 0, 0)
    expect(areAdjacent(sword, placed('w', 'whetstone', 1, 1))).toBe(true)
    expect(areAdjacent(sword, placed('w', 'whetstone', 0, 2))).toBe(true)
    expect(areAdjacent(sword, placed('w', 'whetstone', 1, 2))).toBe(false)
  })
})
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npx vitest run tests/core/grid.test.ts`
Expected: FAIL — `Failed to resolve import "../../src/core/bag/grid"`.

- [ ] **Step 3: Write the implementation**

`src/core/bag/grid.ts`:
```ts
import { BOARD_H, BOARD_W } from '../constants'
import { ITEMS } from '../data/items'
import type { BagState, Cell, ItemId, PlacedItem, RejectReason, Rotation } from '../types'

const NEIGHBORS: readonly (readonly [number, number])[] = [
  [1, 0],
  [-1, 0],
  [0, 1],
  [0, -1],
]

export const cellKey = (x: number, y: number): string => `${x},${y}`

export function parseCellKey(key: string): Cell {
  const [x, y] = key.split(',').map(Number)
  return { x: x ?? 0, y: y ?? 0 }
}

export function createBag(w: number, h: number): BagState {
  const cells: string[] = []
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) cells.push(cellKey(x, y))
  return { cells, items: [] }
}

/** Width/height after rotation. All v1 shapes are rectangles, so odd rotations swap the sides. */
export function rotatedSize(itemId: ItemId, rot: Rotation): { w: number; h: number } {
  const def = ITEMS[itemId]
  return rot % 2 === 0 ? { w: def.w, h: def.h } : { w: def.h, h: def.w }
}

export function footprint(itemId: ItemId, x: number, y: number, rot: Rotation): Cell[] {
  const { w, h } = rotatedSize(itemId, rot)
  const cells: Cell[] = []
  for (let dy = 0; dy < h; dy++) for (let dx = 0; dx < w; dx++) cells.push({ x: x + dx, y: y + dy })
  return cells
}

export function itemCells(item: PlacedItem): Cell[] {
  return footprint(item.itemId, item.x, item.y, item.rot)
}

export function itemAt(bag: BagState, x: number, y: number): PlacedItem | undefined {
  return bag.items.find((item) => itemCells(item).some((c) => c.x === x && c.y === y))
}

export function freeCellCount(bag: BagState): number {
  const used = bag.items.reduce((sum, item) => sum + itemCells(item).length, 0)
  return bag.cells.length - used
}

/** Can a normal item go here? `ignoreUid` lets an item move within the bag. */
export function checkItemPlacement(
  bag: BagState,
  itemId: ItemId,
  x: number,
  y: number,
  rot: Rotation,
  ignoreUid?: string,
): RejectReason | null {
  const open = new Set(bag.cells)
  const cells = footprint(itemId, x, y, rot)
  if (cells.some((c) => !open.has(cellKey(c.x, c.y)))) return 'outOfBag'
  const taken = new Set<string>()
  for (const item of bag.items) {
    if (item.uid === ignoreUid) continue
    for (const c of itemCells(item)) taken.add(cellKey(c.x, c.y))
  }
  if (cells.some((c) => taken.has(cellKey(c.x, c.y)))) return 'blocked'
  return null
}

/** A bag piece must sit on the board, outside the bag, touching it along an edge. */
export function checkBagPiecePlacement(bag: BagState, x: number, y: number, rot: Rotation): RejectReason | null {
  const cells = footprint('bag-piece', x, y, rot)
  if (cells.some((c) => c.x < 0 || c.y < 0 || c.x >= BOARD_W || c.y >= BOARD_H)) return 'outOfBoard'
  const open = new Set(bag.cells)
  if (cells.some((c) => open.has(cellKey(c.x, c.y)))) return 'blocked'
  const touching = cells.some((c) => NEIGHBORS.some(([dx, dy]) => open.has(cellKey(c.x + dx, c.y + dy))))
  return touching ? null : 'notTouchingBag'
}

/** Items are adjacent when any of their cells share an edge (diagonals do not count). */
export function areAdjacent(a: PlacedItem, b: PlacedItem): boolean {
  const other = new Set(itemCells(b).map((c) => cellKey(c.x, c.y)))
  return itemCells(a).some((c) => NEIGHBORS.some(([dx, dy]) => other.has(cellKey(c.x + dx, c.y + dy))))
}
```

- [ ] **Step 4: Run test to verify it passes**

Run: `npx vitest run tests/core/grid.test.ts && npm run lint`
Expected: PASS (8 tests); no lint errors.

- [ ] **Step 5: Commit**

```bash
git add src/core/bag/grid.ts tests/core/grid.test.ts
git commit -m "feat(core): add bag grid placement, bag pieces and adjacency"
```

---

### Task 3: Loadout

**Files:**
- Create: `src/core/bag/loadout.ts`
- Test: `tests/core/loadout.test.ts`

**Interfaces:**
- Consumes: `areAdjacent`, `ITEMS`, `STAR_DAMAGE`, `CHARACTERS`, `UPGRADES`, `BASE_MOVE_SPEED`, `BASE_MAGNET_RADIUS`.
- Produces: `interface WeaponLoadout { uid; weaponId; star; damage; cooldown; range; pattern; hits; burn: { dps; duration } | null }`, `interface PlayerLoadout { maxHp; armor; regen; moveSpeed; magnetRadius; coinBonus }`, `interface Loadout { weapons; player }`, `computeLoadout(bag, characterId, upgrades): Loadout`, `coinBonusOf(bag): number`. Plan 2's BattleScene consumes `Loadout` as-is.

- [ ] **Step 1: Write the failing test**

`tests/core/loadout.test.ts`:
```ts
import { describe, expect, it } from 'vitest'
import { createBag } from '../../src/core/bag/grid'
import { computeLoadout } from '../../src/core/bag/loadout'
import { BASE_MAGNET_RADIUS, BASE_MOVE_SPEED } from '../../src/core/constants'
import { WEAPONS } from '../../src/core/data/items'
import type { BagState, PlacedItem, Star } from '../../src/core/types'

const NO_UPGRADES = { maxHp: 0, startCoins: 0, moveSpeed: 0 }
const placed = (uid: string, itemId: PlacedItem['itemId'], x: number, y: number, star: Star = 1): PlacedItem => ({
  uid, itemId, star, paid: 0, x, y, rot: 0,
})
const bagWith = (...items: PlacedItem[]): BagState => ({ ...createBag(4, 3), items })

describe('computeLoadout', () => {
  it('uses base weapon stats with no accessories', () => {
    const { weapons } = computeLoadout(bagWith(placed('s', 'longsword', 0, 0)), 'squire', NO_UPGRADES)
    expect(weapons).toHaveLength(1)
    expect(weapons[0]).toMatchObject({ uid: 's', damage: WEAPONS.longsword.damage, cooldown: WEAPONS.longsword.cooldown, burn: null })
  })

  it('applies whetstone, feather and fire charm only to adjacent weapons, and stacks them', () => {
    const bag = bagWith(
      placed('s', 'longsword', 0, 0),
      placed('w1', 'whetstone', 1, 0),
      placed('w2', 'whetstone', 1, 1),
      placed('f', 'feather', 0, 2),
      placed('c', 'fire-charm', 2, 2),
      placed('d', 'dagger', 3, 0),
    )
    const [sword, dagger] = computeLoadout(bag, 'squire', NO_UPGRADES).weapons
    expect(sword?.damage).toBeCloseTo(WEAPONS.longsword.damage * 1.4)
    expect(sword?.cooldown).toBeCloseTo(WEAPONS.longsword.cooldown / 1.15)
    expect(sword?.burn).toBeNull()
    expect(dagger?.damage).toBe(WEAPONS.dagger.damage)
  })

  it('gives burn to a weapon next to a fire charm', () => {
    const bag = bagWith(placed('d', 'dagger', 0, 0), placed('c', 'fire-charm', 1, 0))
    expect(computeLoadout(bag, 'squire', NO_UPGRADES).weapons[0]?.burn).toEqual({ dps: 3, duration: 3 })
  })

  it('scales damage by star', () => {
    const bag = bagWith(placed('a', 'dagger', 0, 0, 2), placed('b', 'dagger', 2, 0, 3))
    const [two, three] = computeLoadout(bag, 'squire', NO_UPGRADES).weapons
    expect(two?.damage).toBeCloseTo(WEAPONS.dagger.damage * 1.8)
    expect(three?.damage).toBeCloseTo(WEAPONS.dagger.damage * 3.2)
  })

  it('sums global accessories, character base and upgrades', () => {
    const bag = bagWith(
      placed('a', 'leather-armor', 0, 0),
      placed('r', 'life-ring', 2, 0),
      placed('h', 'herb', 3, 0),
      placed('n', 'pull-necklace', 2, 1),
      placed('p', 'lucky-pendant', 3, 1),
    )
    const { player } = computeLoadout(bag, 'hunter', { maxHp: 2, startCoins: 0, moveSpeed: 5 })
    expect(player).toMatchObject({ maxHp: 80 + 10 + 20, armor: 3, regen: 0.5, magnetRadius: BASE_MAGNET_RADIUS + 40 })
    expect(player.moveSpeed).toBeCloseTo(BASE_MOVE_SPEED * 1.1 * 1.15)
    expect(player.coinBonus).toBeCloseTo(0.1)
  })
})
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npx vitest run tests/core/loadout.test.ts`
Expected: FAIL — `Failed to resolve import "../../src/core/bag/loadout"`.

- [ ] **Step 3: Write the implementation**

`src/core/bag/loadout.ts`:
```ts
import { BASE_MAGNET_RADIUS, BASE_MOVE_SPEED } from '../constants'
import { CHARACTERS } from '../data/characters'
import { ITEMS, STAR_DAMAGE, type WeaponPattern } from '../data/items'
import { UPGRADES } from '../data/meta'
import type { BagState, CharacterId, Star, UpgradeKey, WeaponId } from '../types'
import { areAdjacent } from './grid'

export interface WeaponLoadout {
  uid: string
  weaponId: WeaponId
  star: Star
  damage: number
  cooldown: number
  range: number
  pattern: WeaponPattern
  hits: number
  burn: { dps: number; duration: number } | null
}

export interface PlayerLoadout {
  maxHp: number
  armor: number
  regen: number
  moveSpeed: number
  magnetRadius: number
  /** Extra coin fraction, e.g. 0.2 = +20%. */
  coinBonus: number
}

export interface Loadout {
  weapons: WeaponLoadout[]
  player: PlayerLoadout
}

export function coinBonusOf(bag: BagState): number {
  let pct = 0
  for (const item of bag.items) {
    const def = ITEMS[item.itemId]
    if (def.kind === 'accessory' && def.effect.scope === 'global' && def.effect.kind === 'coinPct') pct += def.effect.value
  }
  return pct / 100
}

export function computeLoadout(bag: BagState, characterId: CharacterId, upgrades: Record<UpgradeKey, number>): Loadout {
  const character = CHARACTERS[characterId]
  const player: PlayerLoadout = {
    maxHp: character.maxHp + upgrades.maxHp * UPGRADES.maxHp.perLevel,
    armor: 0,
    regen: 0,
    moveSpeed:
      BASE_MOVE_SPEED * (character.speedPct / 100) * (1 + (upgrades.moveSpeed * UPGRADES.moveSpeed.perLevel) / 100),
    magnetRadius: BASE_MAGNET_RADIUS,
    coinBonus: coinBonusOf(bag),
  }
  for (const item of bag.items) {
    const def = ITEMS[item.itemId]
    if (def.kind !== 'accessory' || def.effect.scope !== 'global') continue
    const { kind, value } = def.effect
    if (kind === 'armor') player.armor += value
    else if (kind === 'maxHp') player.maxHp += value
    else if (kind === 'regen') player.regen += value
    else if (kind === 'magnet') player.magnetRadius += value
  }

  const weapons: WeaponLoadout[] = []
  for (const item of bag.items) {
    const def = ITEMS[item.itemId]
    if (def.kind !== 'weapon') continue
    let damagePct = 0
    let speedPct = 0
    let burn: WeaponLoadout['burn'] = null
    for (const other of bag.items) {
      if (other.uid === item.uid) continue
      const odef = ITEMS[other.itemId]
      if (odef.kind !== 'accessory' || odef.effect.scope !== 'adjacent' || !areAdjacent(item, other)) continue
      const effect = odef.effect
      if (effect.kind === 'damagePct') damagePct += effect.value
      else if (effect.kind === 'attackSpeedPct') speedPct += effect.value
      else burn = { dps: effect.dps, duration: effect.duration }
    }
    weapons.push({
      uid: item.uid,
      weaponId: def.id,
      star: item.star,
      damage: def.damage * STAR_DAMAGE[item.star] * (1 + damagePct / 100),
      cooldown: def.cooldown / (1 + speedPct / 100),
      range: def.range,
      pattern: def.pattern,
      hits: def.hits,
      burn,
    })
  }
  return { weapons, player }
}
```

- [ ] **Step 4: Run test to verify it passes**

Run: `npx vitest run tests/core/loadout.test.ts && npm run lint`
Expected: PASS (5 tests).

- [ ] **Step 5: Commit**

```bash
git add src/core/bag/loadout.ts tests/core/loadout.test.ts
git commit -m "feat(core): compute weapon and player loadout from the bag"
```

---

### Task 4: Shop and run reducer

**Files:**
- Create: `src/core/shop.ts`, `src/core/run.ts`, `src/core/meta.ts` (only `createMeta` is needed here; the full file lands in Task 5 — write the full file now, its tests come in Task 5)
- Create: `tests/core/helpers.ts`
- Test: `tests/core/shop.test.ts`, `tests/core/run.test.ts`

**Interfaces:**
- Consumes: grid, loadout (`coinBonusOf`), data tables, `createRandom`, `hashSeed`.
- Produces:
  - `priceOf(run, itemId)`, `rerollCost(run)`, `sellRefund(item)`, `rollOffers(run): ItemId[]`
  - `availableItems(unlocked): ItemId[]`, `createRun({ seed, characterId, stageId, meta }): RunState`, `applyRun(prev, command): Result<RunState, RunEvent>`
  - Merge rule: `place` onto a cell holding the same weapon with the same star (< 3) merges into star + 1 and adds `paid`.
  - Bag pieces must be placed from staging; they become bag cells and disappear.
  - Lucky pendant bonus is added in `waveEnded`/`bossEnded`: `raw + floor(raw × coinBonus)`.

- [ ] **Step 1: Write the test helpers and failing tests**

`tests/core/helpers.ts`:
```ts
import { createMeta } from '../../src/core/meta'
import { applyRun, createRun } from '../../src/core/run'
import type { RunCommand, RunState } from '../../src/core/types'

export const freshMeta = createMeta

export function newRun(patch: Partial<RunState> = {}): RunState {
  return { ...createRun({ seed: 11, characterId: 'squire', stageId: 'forest', meta: createMeta() }), ...patch }
}

/** Applies commands in order and fails loudly on the first rejection. */
export function play(state: RunState, ...commands: RunCommand[]): RunState {
  return commands.reduce((s, c) => {
    const result = applyRun(s, c)
    const rejected = result.events.find((e) => e.type === 'rejected')
    if (rejected) throw new Error(`${c.type} rejected: ${JSON.stringify(rejected)}`)
    return result.state
  }, state)
}

/** A run sitting in prep 1 with plenty of coins. */
export function inPrep(coins = 100): RunState {
  return { ...play(newRun(), { type: 'waveEnded', coins: 0, alive: true }), coins }
}
```

`tests/core/shop.test.ts`:
```ts
import { describe, expect, it } from 'vitest'
import { BAG_PIECE, ITEMS } from '../../src/core/data/items'
import { applyRun } from '../../src/core/run'
import { priceOf, rerollCost, rollOffers, sellRefund } from '../../src/core/shop'
import { inPrep } from './helpers'

describe('rollOffers', () => {
  it('is fixed by seed, prep index and reroll count', () => {
    const run = inPrep()
    expect(rollOffers(run)).toEqual(rollOffers(structuredClone(run)))
    expect(rollOffers({ ...run, shop: { ...run.shop, rerolls: 1 } })).not.toEqual(rollOffers(run))
  })

  it('only offers pool items or bag pieces', () => {
    const run = inPrep()
    for (let rerolls = 0; rerolls < 50; rerolls++) {
      for (const id of rollOffers({ ...run, shop: { offers: [], rerolls } })) {
        expect(id === 'bag-piece' || run.pool.includes(id)).toBe(true)
      }
    }
  })

  it('never offers locked items on a fresh profile', () => {
    expect(inPrep().pool).not.toContain('lightning-orb')
    expect(inPrep().pool).not.toContain('fire-charm')
  })
})

describe('prices', () => {
  it('raises the bag piece price for each one bought', () => {
    const run = inPrep()
    expect(priceOf(run, 'bag-piece')).toBe(BAG_PIECE.basePrice)
    expect(priceOf({ ...run, bagPiecesBought: 2 }, 'bag-piece')).toBe(BAG_PIECE.basePrice + 2 * BAG_PIECE.priceStep)
    expect(priceOf(run, 'dagger')).toBe(ITEMS.dagger.kind === 'weapon' ? ITEMS.dagger.price : -1)
  })

  it('reroll costs 1, 2, 3 and resets on the next prep', () => {
    let run = inPrep()
    expect(rerollCost(run)).toBe(1)
    run = applyRun(run, { type: 'reroll' }).state
    run = applyRun(run, { type: 'reroll' }).state
    expect(rerollCost(run)).toBe(3)
    expect(run.coins).toBe(100 - 1 - 2)
    run = applyRun(run, { type: 'nextWave' }).state
    run = applyRun(run, { type: 'waveEnded', coins: 0, alive: true }).state
    expect(rerollCost(run)).toBe(1)
  })

  it('refunds half of everything paid, rounded down', () => {
    expect(sellRefund({ uid: 'a', itemId: 'dagger', star: 1, paid: 5 })).toBe(2)
    expect(sellRefund({ uid: 'a', itemId: 'dagger', star: 2, paid: 8 })).toBe(4)
  })
})
```

`tests/core/run.test.ts`:
```ts
import { describe, expect, it } from 'vitest'
import { cellKey } from '../../src/core/bag/grid'
import { BAG_PIECE, ITEMS, WEAPONS } from '../../src/core/data/items'
import { applyRun, createRun } from '../../src/core/run'
import type { ItemId, RunState } from '../../src/core/types'
import { freshMeta, inPrep, newRun, play } from './helpers'

const withOffers = (run: RunState, offers: ItemId[]): RunState => ({ ...run, shop: { offers, rerolls: 0 } })
const price = (id: ItemId): number => {
  const def = ITEMS[id]
  return def.kind === 'bagPiece' ? def.basePrice : def.price
}
const stagedUid = (run: RunState, index = 0): string => {
  const item = run.staging[index]
  if (!item) throw new Error(`staging ${index} is empty`)
  return item.uid
}

describe('createRun', () => {
  it('starts the squire on wave 1 with a placed longsword and 5 coins', () => {
    const run = newRun()
    expect(run.phase).toEqual({ type: 'wave', index: 1 })
    expect(run.coins).toBe(5)
    expect(run.bag.cells).toHaveLength(12)
    expect(run.bag.items).toEqual([{ uid: 'i1', itemId: 'longsword', star: 1, paid: WEAPONS.longsword.price, x: 0, y: 0, rot: 0 }])
    expect(run.staging).toEqual([null, null, null])
  })

  it('applies the start-coin upgrade and the hunter loadout', () => {
    const meta = { ...freshMeta(), upgrades: { maxHp: 0, startCoins: 3, moveSpeed: 0 } }
    const run = createRun({ seed: 1, characterId: 'hunter', stageId: 'forest', meta })
    expect(run.coins).toBe(5 + 6)
    expect(run.bag.cells).toHaveLength(12)
    expect(run.bag.items.map((i) => i.itemId)).toEqual(['bow', 'feather'])
  })
})

describe('phases', () => {
  it('goes to prep with coins and a fresh shop after surviving a wave', () => {
    const { state, events } = applyRun(newRun(), { type: 'waveEnded', coins: 12, alive: true })
    expect(state.phase).toEqual({ type: 'prep', index: 1 })
    expect(state.coins).toBe(17)
    expect(state.coinsEarned).toBe(12)
    expect(state.shop.offers).toHaveLength(4)
    expect(events).toContainEqual({ type: 'phaseChanged', phase: { type: 'prep', index: 1 } })
  })

  it('adds the lucky pendant bonus to earned coins', () => {
    const run = newRun()
    run.bag.items.push({ uid: 'p', itemId: 'lucky-pendant', star: 1, paid: 6, x: 3, y: 0, rot: 0 })
    expect(applyRun(run, { type: 'waveEnded', coins: 25, alive: true }).state.coins).toBe(5 + 25 + 2)
  })

  it('loses when dying in a wave', () => {
    expect(applyRun(newRun(), { type: 'waveEnded', coins: 3, alive: false }).state.phase).toEqual({ type: 'lost', reached: 1 })
  })

  it('moves from prep to the next wave, and from prep 5 to the boss', () => {
    expect(play(inPrep(), { type: 'nextWave' }).phase).toEqual({ type: 'wave', index: 2 })
    expect(play({ ...inPrep(), phase: { type: 'prep', index: 5 } }, { type: 'nextWave' }).phase).toEqual({ type: 'boss' })
  })

  it('ends the run after the boss', () => {
    const boss = { ...newRun(), phase: { type: 'boss' as const } }
    expect(play(boss, { type: 'bossEnded', coins: 4, win: true }).phase).toEqual({ type: 'won' })
    expect(play(boss, { type: 'bossEnded', coins: 0, win: false }).phase).toEqual({ type: 'lost', reached: 6 })
  })

  it('rejects commands in the wrong phase and keeps the same state object', () => {
    const run = newRun()
    const result = applyRun(run, { type: 'buy', slot: 0 })
    expect(result.state).toBe(run)
    expect(result.events).toEqual([{ type: 'rejected', reason: 'wrongPhase' }])
    expect(applyRun(run, { type: 'nextWave' }).events).toEqual([{ type: 'rejected', reason: 'wrongPhase' }])
  })
})

describe('buy and sell', () => {
  it('moves the item to staging, pays and empties the offer', () => {
    const { state, events } = applyRun(withOffers(inPrep(), ['dagger', 'whetstone', 'bag-piece', 'bow']), { type: 'buy', slot: 0 })
    expect(state.coins).toBe(100 - price('dagger'))
    expect(state.staging[0]).toMatchObject({ itemId: 'dagger', star: 1, paid: price('dagger') })
    expect(state.shop.offers[0]).toBeNull()
    expect(events).toContainEqual({ type: 'bought', uid: stagedUid(state), itemId: 'dagger' })
  })

  it('counts bag pieces for pricing', () => {
    const state = play(withOffers(inPrep(), ['bag-piece', 'bag-piece', 'dagger', 'dagger']), { type: 'buy', slot: 0 }, { type: 'buy', slot: 1 })
    expect(state.bagPiecesBought).toBe(2)
    expect(state.coins).toBe(100 - BAG_PIECE.basePrice - (BAG_PIECE.basePrice + BAG_PIECE.priceStep))
  })

  it('rejects empty slots, missing coins and a full staging area', () => {
    const run = withOffers(inPrep(), ['dagger', 'dagger', 'dagger', 'dagger'])
    expect(applyRun(play(run, { type: 'buy', slot: 0 }), { type: 'buy', slot: 0 }).events).toEqual([{ type: 'rejected', reason: 'emptySlot' }])
    expect(applyRun({ ...run, coins: 1 }, { type: 'buy', slot: 0 }).events).toEqual([{ type: 'rejected', reason: 'notEnoughCoins' }])
    const full = play(run, { type: 'buy', slot: 0 }, { type: 'buy', slot: 1 }, { type: 'buy', slot: 2 })
    expect(applyRun(full, { type: 'buy', slot: 3 }).events).toEqual([{ type: 'rejected', reason: 'stagingFull' }])
  })

  it('sells from staging or bag for half the price', () => {
    const run = play(withOffers(inPrep(), ['dagger', 'dagger', 'dagger', 'dagger']), { type: 'buy', slot: 0 })
    const sold = play(run, { type: 'sell', uid: stagedUid(run) })
    expect(sold.coins).toBe(run.coins + Math.floor(price('dagger') / 2))
    expect(sold.staging[0]).toBeNull()
    const noSword = play(inPrep(), { type: 'sell', uid: 'i1' })
    expect(noSword.bag.items).toEqual([])
    expect(noSword.coins).toBe(100 + Math.floor(WEAPONS.longsword.price / 2))
  })
})

describe('placing', () => {
  const bought = (offers: ItemId[], slots: number[]): RunState =>
    play(withOffers(inPrep(), offers), ...slots.map((slot) => ({ type: 'buy' as const, slot })))

  it('places a staged item into free cells', () => {
    const run = bought(['great-hammer', 'dagger', 'dagger', 'dagger'], [0])
    const state = play(run, { type: 'place', uid: stagedUid(run), x: 1, y: 0, rot: 0 })
    expect(state.staging[0]).toBeNull()
    expect(state.bag.items.find((i) => i.itemId === 'great-hammer')).toMatchObject({ x: 1, y: 0, rot: 0 })
  })

  it('rejects overlap and cells outside the bag', () => {
    const run = bought(['great-hammer', 'dagger', 'dagger', 'dagger'], [0])
    const uid = stagedUid(run)
    expect(applyRun(run, { type: 'place', uid, x: 0, y: 0, rot: 1 }).events).toEqual([{ type: 'rejected', reason: 'blocked' }])
    expect(applyRun(run, { type: 'place', uid, x: 2, y: 0, rot: 1 }).events).toEqual([{ type: 'rejected', reason: 'outOfBag' }])
  })

  it('moves and rotates an item already in the bag', () => {
    const state = play(inPrep(), { type: 'place', uid: 'i1', x: 1, y: 2, rot: 1 })
    expect(state.bag.items[0]).toMatchObject({ x: 1, y: 2, rot: 1 })
  })

  it('merges two equal weapons into the next star', () => {
    let run = bought(['dagger', 'dagger', 'dagger', 'whetstone'], [0, 1])
    run = play(run, { type: 'place', uid: stagedUid(run, 0), x: 1, y: 0, rot: 0 })
    const { state, events } = applyRun(run, { type: 'place', uid: stagedUid(run, 1), x: 1, y: 0, rot: 0 })
    const dagger = state.bag.items.find((i) => i.itemId === 'dagger')
    expect(dagger).toMatchObject({ star: 2, paid: 2 * price('dagger') })
    expect(state.staging[1]).toBeNull()
    expect(state.bestStar).toBe(2)
    expect(events).toContainEqual({ type: 'merged', uid: dagger?.uid, star: 2 })
  })

  it('does not merge different stars or accessories', () => {
    let run = bought(['whetstone', 'whetstone', 'dagger', 'dagger'], [0, 1])
    run = play(run, { type: 'place', uid: stagedUid(run, 0), x: 1, y: 0, rot: 0 })
    expect(applyRun(run, { type: 'place', uid: stagedUid(run, 1), x: 1, y: 0, rot: 0 }).events).toEqual([
      { type: 'rejected', reason: 'blocked' },
    ])
    const starTwo = play(inPrep(), { type: 'unplace', uid: 'i1' })
    starTwo.staging[0] = { uid: 'i1', itemId: 'longsword', star: 2, paid: 20 }
    starTwo.bag.items.push({ uid: 'x', itemId: 'longsword', star: 1, paid: 10, x: 0, y: 0, rot: 0 })
    expect(applyRun(starTwo, { type: 'place', uid: 'i1', x: 0, y: 0, rot: 0 }).events).toEqual([{ type: 'rejected', reason: 'blocked' }])
  })

  it('turns a bag piece into new bag cells', () => {
    const run = bought(['bag-piece', 'dagger', 'dagger', 'dagger'], [0])
    const { state, events } = applyRun(run, { type: 'place', uid: stagedUid(run), x: 4, y: 0, rot: 0 })
    expect(state.bag.cells).toContain(cellKey(4, 0))
    expect(state.bag.cells).toContain(cellKey(4, 1))
    expect(state.bag.cells).toHaveLength(14)
    expect(state.staging[0]).toBeNull()
    expect(events).toContainEqual({ type: 'bagExpanded', cells: [{ x: 4, y: 0 }, { x: 4, y: 1 }] })
    expect(applyRun(run, { type: 'place', uid: stagedUid(run), x: 5, y: 0, rot: 0 }).events).toEqual([
      { type: 'rejected', reason: 'notTouchingBag' },
    ])
  })

  it('unplaces into staging and rejects when staging is full', () => {
    const state = play(inPrep(), { type: 'unplace', uid: 'i1' })
    expect(state.bag.items).toEqual([])
    expect(state.staging[0]).toEqual({ uid: 'i1', itemId: 'longsword', star: 1, paid: WEAPONS.longsword.price })
    const full = bought(['dagger', 'dagger', 'dagger', 'dagger'], [0, 1, 2])
    expect(applyRun(full, { type: 'unplace', uid: 'i1' }).events).toEqual([{ type: 'rejected', reason: 'stagingFull' }])
  })
})
```

- [ ] **Step 2: Run tests to verify they fail**

Run: `npx vitest run tests/core/shop.test.ts tests/core/run.test.ts`
Expected: FAIL — cannot resolve `../../src/core/meta`, `../../src/core/run`, `../../src/core/shop`.

- [ ] **Step 3: Write the implementation**

`src/core/shop.ts`:
```ts
import { SHOP_SLOTS, SHOP_WEIGHTS } from './constants'
import { ITEMS } from './data/items'
import { createRandom, hashSeed } from './rng'
import type { ItemId, OwnedItem, RunState } from './types'

export function priceOf(run: RunState, itemId: ItemId): number {
  const def = ITEMS[itemId]
  return def.kind === 'bagPiece' ? def.basePrice + def.priceStep * run.bagPiecesBought : def.price
}

export function rerollCost(run: RunState): number {
  return 1 + run.shop.rerolls
}

export function sellRefund(item: OwnedItem): number {
  return Math.floor(item.paid / 2)
}

/** Offers depend only on (seed, prep index, reroll count), so reloading cannot change them. */
export function rollOffers(run: RunState): ItemId[] {
  const prep = run.phase.type === 'prep' ? run.phase.index : 0
  const rand = createRandom(hashSeed(run.seed, prep, run.shop.rerolls))
  const weapons = run.pool.filter((id) => ITEMS[id].kind === 'weapon')
  const accessories = run.pool.filter((id) => ITEMS[id].kind === 'accessory')
  const pick = (list: ItemId[]): ItemId => list[Math.floor(rand() * list.length)] ?? 'bag-piece'
  return Array.from({ length: SHOP_SLOTS }, () => {
    const r = rand()
    if (r < SHOP_WEIGHTS.weapon || accessories.length === 0) return pick(weapons)
    if (r < SHOP_WEIGHTS.weapon + SHOP_WEIGHTS.accessory) return pick(accessories)
    return 'bag-piece'
  })
}
```

`src/core/run.ts`:
```ts
import { checkBagPiecePlacement, checkItemPlacement, createBag, footprint, itemAt, cellKey } from './bag/grid'
import { coinBonusOf } from './bag/loadout'
import { BOSS_REACHED, STAGING_SLOTS, WAVE_COUNT } from './constants'
import { CHARACTERS } from './data/characters'
import { ITEMS } from './data/items'
import { BASE_START_COINS, LOCKED_ITEMS, UPGRADES } from './data/meta'
import { priceOf, rerollCost, rollOffers, sellRefund } from './shop'
import type {
  CharacterId,
  ItemId,
  MetaState,
  OwnedItem,
  Phase,
  PlacedItem,
  RejectReason,
  Result,
  Rotation,
  RunCommand,
  RunEvent,
  RunState,
  StageId,
  UnlockId,
} from './types'

/** Weapons and accessories the shop may offer, given the player's unlocks. */
export function availableItems(unlocked: readonly UnlockId[]): ItemId[] {
  const locked = new Set<string>(
    (Object.entries(LOCKED_ITEMS) as [UnlockId, string][])
      .filter(([unlockId]) => !unlocked.includes(unlockId))
      .map(([, itemId]) => itemId),
  )
  return (Object.keys(ITEMS) as ItemId[]).filter((id) => ITEMS[id].kind !== 'bagPiece' && !locked.has(id))
}

export function createRun(options: { seed: number; characterId: CharacterId; stageId: StageId; meta: MetaState }): RunState {
  const character = CHARACTERS[options.characterId]
  const bag = createBag(character.bag.w, character.bag.h)
  let nextUid = 1
  for (const start of character.start) {
    const def = ITEMS[start.itemId]
    const price = def.kind === 'bagPiece' ? def.basePrice : def.price
    bag.items.push({ uid: `i${nextUid++}`, itemId: start.itemId, star: 1, paid: price, x: start.x, y: start.y, rot: start.rot })
  }
  return {
    version: 1,
    seed: options.seed >>> 0,
    characterId: options.characterId,
    stageId: options.stageId,
    pool: availableItems(options.meta.unlocked),
    phase: { type: 'wave', index: 1 },
    coins: BASE_START_COINS + options.meta.upgrades.startCoins * UPGRADES.startCoins.perLevel,
    bag,
    staging: Array<OwnedItem | null>(STAGING_SLOTS).fill(null),
    shop: { offers: [], rerolls: 0 },
    bagPiecesBought: 0,
    nextUid,
    coinsEarned: 0,
    bestStar: 1,
  }
}

export function applyRun(prev: RunState, command: RunCommand): Result<RunState, RunEvent> {
  const state = structuredClone(prev)
  const events: RunEvent[] = []
  const rejection = runCommand(state, command, events)
  if (rejection) return { state: prev, events: [{ type: 'rejected', reason: rejection }] }
  return { state, events }
}

function runCommand(state: RunState, command: RunCommand, events: RunEvent[]): RejectReason | null {
  switch (command.type) {
    case 'waveEnded':
      return waveEnded(state, command.coins, command.alive, events)
    case 'nextWave':
      return nextWave(state, events)
    case 'bossEnded':
      return bossEnded(state, command.coins, command.win, events)
    case 'buy':
      return buy(state, command.slot, events)
    case 'sell':
      return sell(state, command.uid, events)
    case 'reroll':
      return reroll(state, events)
    case 'place':
      return place(state, command.uid, command.x, command.y, command.rot, events)
    case 'unplace':
      return unplace(state, command.uid, events)
  }
}

function setPhase(state: RunState, phase: Phase, events: RunEvent[]): void {
  state.phase = phase
  events.push({ type: 'phaseChanged', phase })
}

function addCoins(state: RunState, delta: number, events: RunEvent[]): void {
  if (delta === 0) return
  state.coins += delta
  events.push({ type: 'coinsChanged', delta })
}

/** Battle reports raw coins; lucky pendants add their bonus here. */
function earn(state: RunState, raw: number, events: RunEvent[]): void {
  const total = raw + Math.floor(raw * coinBonusOf(state.bag))
  state.coinsEarned += total
  addCoins(state, total, events)
}

function waveEnded(state: RunState, coins: number, alive: boolean, events: RunEvent[]): RejectReason | null {
  if (state.phase.type !== 'wave') return 'wrongPhase'
  const index = state.phase.index
  if (!alive) {
    setPhase(state, { type: 'lost', reached: index }, events)
    return null
  }
  earn(state, coins, events)
  setPhase(state, { type: 'prep', index }, events)
  state.shop = { offers: [], rerolls: 0 }
  state.shop.offers = rollOffers(state)
  return null
}

function nextWave(state: RunState, events: RunEvent[]): RejectReason | null {
  if (state.phase.type !== 'prep') return 'wrongPhase'
  const index = state.phase.index
  setPhase(state, index < WAVE_COUNT ? { type: 'wave', index: index + 1 } : { type: 'boss' }, events)
  return null
}

function bossEnded(state: RunState, coins: number, win: boolean, events: RunEvent[]): RejectReason | null {
  if (state.phase.type !== 'boss') return 'wrongPhase'
  earn(state, coins, events)
  setPhase(state, win ? { type: 'won' } : { type: 'lost', reached: BOSS_REACHED }, events)
  return null
}

function buy(state: RunState, slot: number, events: RunEvent[]): RejectReason | null {
  if (state.phase.type !== 'prep') return 'wrongPhase'
  const itemId = state.shop.offers[slot]
  if (!itemId) return 'emptySlot'
  const price = priceOf(state, itemId)
  if (state.coins < price) return 'notEnoughCoins'
  const free = state.staging.indexOf(null)
  if (free < 0) return 'stagingFull'
  addCoins(state, -price, events)
  const uid = `i${state.nextUid++}`
  state.staging[free] = { uid, itemId, star: 1, paid: price }
  if (itemId === 'bag-piece') state.bagPiecesBought += 1
  state.shop.offers[slot] = null
  events.push({ type: 'bought', uid, itemId })
  return null
}

type Located = { where: 'staging'; index: number; item: OwnedItem } | { where: 'bag'; item: PlacedItem }

function locate(state: RunState, uid: string): Located | null {
  const index = state.staging.findIndex((item) => item?.uid === uid)
  const staged = state.staging[index]
  if (staged) return { where: 'staging', index, item: staged }
  const placed = state.bag.items.find((item) => item.uid === uid)
  return placed ? { where: 'bag', item: placed } : null
}

function remove(state: RunState, found: Located): void {
  if (found.where === 'staging') state.staging[found.index] = null
  else state.bag.items = state.bag.items.filter((item) => item.uid !== found.item.uid)
}

function sell(state: RunState, uid: string, events: RunEvent[]): RejectReason | null {
  if (state.phase.type !== 'prep') return 'wrongPhase'
  const found = locate(state, uid)
  if (!found) return 'unknownItem'
  const refund = sellRefund(found.item)
  remove(state, found)
  addCoins(state, refund, events)
  events.push({ type: 'sold', uid, refund })
  return null
}

function reroll(state: RunState, events: RunEvent[]): RejectReason | null {
  if (state.phase.type !== 'prep') return 'wrongPhase'
  const cost = rerollCost(state)
  if (state.coins < cost) return 'notEnoughCoins'
  addCoins(state, -cost, events)
  state.shop.rerolls += 1
  state.shop.offers = rollOffers(state)
  events.push({ type: 'rerolled', cost })
  return null
}

function place(state: RunState, uid: string, x: number, y: number, rot: Rotation, events: RunEvent[]): RejectReason | null {
  if (state.phase.type !== 'prep') return 'wrongPhase'
  const found = locate(state, uid)
  if (!found) return 'unknownItem'
  const src = found.item

  if (src.itemId === 'bag-piece') {
    if (found.where !== 'staging') return 'bagPieceNotInStaging'
    const reason = checkBagPiecePlacement(state.bag, x, y, rot)
    if (reason) return reason
    const cells = footprint('bag-piece', x, y, rot)
    state.bag.cells.push(...cells.map((c) => cellKey(c.x, c.y)))
    remove(state, found)
    events.push({ type: 'bagExpanded', cells })
    return null
  }

  const target = itemAt(state.bag, x, y)
  if (
    target &&
    target.uid !== uid &&
    target.itemId === src.itemId &&
    target.star === src.star &&
    target.star < 3 &&
    ITEMS[src.itemId].kind === 'weapon'
  ) {
    remove(state, found)
    target.star = (target.star + 1) as 2 | 3
    target.paid += src.paid
    if (target.star > state.bestStar) state.bestStar = target.star
    events.push({ type: 'merged', uid: target.uid, star: target.star })
    return null
  }

  const reason = checkItemPlacement(state.bag, src.itemId, x, y, rot, found.where === 'bag' ? uid : undefined)
  if (reason) return reason
  if (found.where === 'bag') {
    found.item.x = x
    found.item.y = y
    found.item.rot = rot
  } else {
    remove(state, found)
    state.bag.items.push({ ...src, x, y, rot })
  }
  events.push({ type: 'placed', uid })
  return null
}

function unplace(state: RunState, uid: string, events: RunEvent[]): RejectReason | null {
  if (state.phase.type !== 'prep') return 'wrongPhase'
  const found = locate(state, uid)
  if (!found || found.where !== 'bag') return 'unknownItem'
  const free = state.staging.indexOf(null)
  if (free < 0) return 'stagingFull'
  const { itemId, star, paid } = found.item
  remove(state, found)
  state.staging[free] = { uid, itemId, star, paid }
  events.push({ type: 'unplaced', uid })
  return null
}
```

`src/core/meta.ts`:
```ts
import { BOSS_REACHED } from './constants'
import { CLEAR_BONUS_STARS, UPGRADE_MAX, UPGRADES } from './data/meta'
import type { MetaCommand, MetaEvent, MetaState, RejectReason, Result, RunSummary, UnlockId, UpgradeKey } from './types'

export function createMeta(): MetaState {
  return {
    version: 1,
    stars: 0,
    upgrades: { maxHp: 0, startCoins: 0, moveSpeed: 0 },
    unlocked: [],
    best: { forest: 0, crypt: 0 },
    tutorial: { firstPrep: false, firstAccessory: false },
  }
}

export function starsFor(summary: RunSummary): number {
  return summary.reached + (summary.won ? CLEAR_BONUS_STARS : 0)
}

/** Unlocks earned by this run, in display order. */
export function unlocksFor(summary: RunSummary): UnlockId[] {
  const earned: UnlockId[] = []
  if (summary.won && summary.stageId === 'forest') earned.push('hunter', 'crypt')
  if (summary.reached >= 5) earned.push('lightning-orb')
  if (summary.coinsEarned >= 100) earned.push('throwing-axe')
  if (summary.bestStar >= 3) earned.push('fire-charm')
  if (summary.won && summary.stageId === 'crypt') earned.push('lucky-pendant')
  return earned
}

export function applyMeta(prev: MetaState, command: MetaCommand): Result<MetaState, MetaEvent> {
  const state = structuredClone(prev)
  const events: MetaEvent[] = []
  const rejection = runCommand(state, command, events)
  if (rejection) return { state: prev, events: [{ type: 'rejected', reason: rejection }] }
  return { state, events }
}

function runCommand(state: MetaState, command: MetaCommand, events: MetaEvent[]): RejectReason | null {
  switch (command.type) {
    case 'runFinished':
      finishRun(state, command.summary, events)
      return null
    case 'buyUpgrade':
      return buyUpgrade(state, command.key, events)
    case 'tutorialSeen':
      state.tutorial[command.key] = true
      return null
  }
}

function finishRun(state: MetaState, summary: RunSummary, events: MetaEvent[]): void {
  const stars = starsFor(summary)
  state.stars += stars
  events.push({ type: 'starsChanged', delta: stars })
  const record = summary.won ? BOSS_REACHED + 1 : summary.reached
  state.best[summary.stageId] = Math.max(state.best[summary.stageId], record)
  for (const id of unlocksFor(summary)) {
    if (state.unlocked.includes(id)) continue
    state.unlocked.push(id)
    events.push({ type: 'unlocked', id })
  }
}

function buyUpgrade(state: MetaState, key: UpgradeKey, events: MetaEvent[]): RejectReason | null {
  const level = state.upgrades[key]
  if (level >= UPGRADE_MAX) return 'maxLevel'
  const cost = UPGRADES[key].cost(level)
  if (state.stars < cost) return 'notEnoughStars'
  state.stars -= cost
  state.upgrades[key] = level + 1
  events.push({ type: 'starsChanged', delta: -cost })
  events.push({ type: 'upgraded', key, level: level + 1 })
  return null
}
```

- [ ] **Step 4: Run tests to verify they pass**

Run: `npx vitest run tests/core/shop.test.ts tests/core/run.test.ts && npx tsc --noEmit && npm run lint`
Expected: PASS (6 + 19 tests); no type or lint errors.

- [ ] **Step 5: Commit**

```bash
git add src/core/shop.ts src/core/run.ts src/core/meta.ts tests/core/helpers.ts tests/core/shop.test.ts tests/core/run.test.ts
git commit -m "feat(core): add shop and run state machine with merge and bag expansion"
```

---

### Task 5: Meta progression tests

**Files:**
- Test: `tests/core/meta.test.ts` (implementation `src/core/meta.ts` already written in Task 4)

**Interfaces:**
- Consumes: `applyMeta`, `createMeta`, `starsFor`, `unlocksFor`, `UPGRADES`.
- Produces: guarantees for Plan 4's result and meta screens: stars = `reached + (won ? 10 : 0)`, `best[stage]` = 7 when cleared, unlocks emitted once, upgrade costs 5/10/15/20/25 and max level 5.

- [ ] **Step 1: Write the test**

`tests/core/meta.test.ts`:
```ts
import { describe, expect, it } from 'vitest'
import { UPGRADES } from '../../src/core/data/meta'
import { applyMeta, createMeta, starsFor, unlocksFor } from '../../src/core/meta'
import type { RunSummary } from '../../src/core/types'

const summary = (patch: Partial<RunSummary> = {}): RunSummary => ({
  stageId: 'forest', won: false, reached: 3, coinsEarned: 40, bestStar: 1, ...patch,
})

describe('run settlement', () => {
  it('pays one star per wave reached plus a clear bonus', () => {
    expect(starsFor(summary({ reached: 3 }))).toBe(3)
    expect(starsFor(summary({ reached: 6, won: true }))).toBe(16)
  })

  it('unlocks by the documented conditions', () => {
    expect(unlocksFor(summary())).toEqual([])
    expect(unlocksFor(summary({ won: true, reached: 6 }))).toEqual(['hunter', 'crypt', 'lightning-orb'])
    expect(unlocksFor(summary({ reached: 5, coinsEarned: 100, bestStar: 3 }))).toEqual(['lightning-orb', 'throwing-axe', 'fire-charm'])
    expect(unlocksFor(summary({ stageId: 'crypt', won: true, reached: 6 }))).toEqual(['lightning-orb', 'lucky-pendant'])
  })

  it('records stars, best progress and new unlocks once', () => {
    const first = applyMeta(createMeta(), { type: 'runFinished', summary: summary({ won: true, reached: 6 }) })
    expect(first.state.stars).toBe(16)
    expect(first.state.best.forest).toBe(7)
    expect(first.events).toContainEqual({ type: 'unlocked', id: 'hunter' })
    const again = applyMeta(first.state, { type: 'runFinished', summary: summary({ reached: 2 }) })
    expect(again.state.best.forest).toBe(7)
    expect(again.events.some((e) => e.type === 'unlocked')).toBe(false)
  })
})

describe('upgrades', () => {
  it('costs 5, 10, 15... stars and stops at level 5', () => {
    let state = { ...createMeta(), stars: 100 }
    for (let level = 0; level < 5; level++) {
      const result = applyMeta(state, { type: 'buyUpgrade', key: 'maxHp' })
      expect(result.events).toContainEqual({ type: 'upgraded', key: 'maxHp', level: level + 1 })
      expect(result.state.stars).toBe(state.stars - UPGRADES.maxHp.cost(level))
      state = result.state
    }
    expect(state.stars).toBe(100 - 75)
    expect(applyMeta(state, { type: 'buyUpgrade', key: 'maxHp' }).events).toEqual([{ type: 'rejected', reason: 'maxLevel' }])
  })

  it('rejects when stars are short', () => {
    expect(applyMeta({ ...createMeta(), stars: 4 }, { type: 'buyUpgrade', key: 'moveSpeed' }).events).toEqual([
      { type: 'rejected', reason: 'notEnoughStars' },
    ])
  })

  it('marks tutorial hints as seen', () => {
    expect(applyMeta(createMeta(), { type: 'tutorialSeen', key: 'firstPrep' }).state.tutorial.firstPrep).toBe(true)
  })
})
```

- [ ] **Step 2: Run it**

Run: `npx vitest run tests/core/meta.test.ts`
Expected: PASS (6 tests). If any fail, fix `src/core/meta.ts` to match the spec §2.10 rules the test encodes.

- [ ] **Step 3: Commit**

```bash
git add tests/core/meta.test.ts
git commit -m "test(core): cover run settlement, unlocks and upgrades"
```

---

### Task 6: Balance model and bots

**Files:**
- Create: `src/core/balance.ts`
- Test: `tests/core/balance.test.ts`

**Interfaces:**
- Consumes: `applyRun`, `createRun`, `computeLoadout`, grid checks, `priceOf`, `rerollCost`, `STAGES`, `ITEMS`.
- Produces: `MODEL`, `effectiveDps(loadout)`, `singleTargetDps(loadout)`, `estimateWave(stageId, index, loadout): Estimate`, `estimateBoss(stageId, loadout)`, `type Strategy`, `simulateRun({ seed, characterId, stageId, meta, strategy }): SimResult`, `greedyStrategy(filter?)`, `noSpendStrategy`.

Model summary (also in the code comments): incoming enemy HP/s ÷ player area DPS = pressure `p`; contact hits per second = `0.25 × p²` (cap 4); damage per hit = average contact damage − armor (min 1); damage taken over the wave minus regen must stay below max HP. Boss: time to kill = boss HP ÷ single-target DPS, must be ≤ 90 s, plus minion and boss contact damage.

- [ ] **Step 1: Write the failing test**

`tests/core/balance.test.ts`:
```ts
import { describe, expect, it } from 'vitest'
import { computeLoadout } from '../../src/core/bag/loadout'
import { effectiveDps, estimateWave, greedyStrategy, noSpendStrategy, simulateRun, singleTargetDps } from '../../src/core/balance'
import { ITEMS } from '../../src/core/data/items'
import { createMeta } from '../../src/core/meta'
import { availableItems } from '../../src/core/run'
import type { MetaState, StageId, WeaponId } from '../../src/core/types'
import { newRun } from './helpers'

const SEEDS = Array.from({ length: 50 }, (_, i) => i + 1)
const ALL_UNLOCKED: MetaState = {
  ...createMeta(),
  unlocked: ['hunter', 'crypt', 'lightning-orb', 'throwing-axe', 'fire-charm', 'lucky-pendant'],
}

function greedyRuns(stageId: StageId, meta: MetaState) {
  return SEEDS.map((seed) => simulateRun({ seed, characterId: 'squire', stageId, meta, strategy: greedyStrategy() }))
}

describe('balance model', () => {
  it('computes area and single-target DPS from the loadout', () => {
    const loadout = computeLoadout(newRun().bag, 'squire', createMeta().upgrades)
    expect(effectiveDps(loadout)).toBeCloseTo(14 * 2.5)
    expect(singleTargetDps(loadout)).toBeCloseTo(14)
  })

  it('makes later waves harder for the same loadout', () => {
    const loadout = computeLoadout(newRun().bag, 'squire', createMeta().upgrades)
    const taken = [1, 2, 3].map((wave) => estimateWave('forest', wave, loadout).damageTaken)
    expect(taken[0]).toBeLessThan(taken[1] ?? 0)
    expect(taken[1]).toBeLessThan(taken[2] ?? 0)
  })
})

describe('balance targets (spec 2.12)', () => {
  it('greedy bot clears the forest in 60-90% of runs on a fresh profile', () => {
    const wins = greedyRuns('forest', createMeta()).filter((r) => r.won).length
    expect(wins).toBeGreaterThanOrEqual(30)
    expect(wins).toBeLessThanOrEqual(45)
  })

  it('a bot that never shops dies on wave 3 or 4', () => {
    for (const seed of SEEDS.slice(0, 5)) {
      const result = simulateRun({ seed, characterId: 'squire', stageId: 'forest', meta: createMeta(), strategy: noSpendStrategy })
      expect(result.won).toBe(false)
      expect([3, 4]).toContain(result.reached)
    }
  })

  it('no single weapon build beats the average greedy build by more than 1.5x', () => {
    const greedy = greedyRuns('forest', ALL_UNLOCKED)
    const average = greedy.reduce((sum, r) => sum + r.finalDps, 0) / greedy.length
    const weapons = availableItems(ALL_UNLOCKED.unlocked).filter((id): id is WeaponId => ITEMS[id].kind === 'weapon')
    for (const id of weapons) {
      const mono = SEEDS.map((seed) =>
        simulateRun({ seed, characterId: 'squire', stageId: 'forest', meta: ALL_UNLOCKED, strategy: greedyStrategy((item) => item === id || item === 'bag-piece') }),
      )
      const monoAverage = mono.reduce((sum, r) => sum + r.finalDps, 0) / mono.length
      expect(monoAverage / average, id).toBeLessThanOrEqual(1.5)
    }
  })

  it('the crypt is harder: greedy bot wins 15-60% with everything unlocked', () => {
    const wins = greedyRuns('crypt', ALL_UNLOCKED).filter((r) => r.won).length
    expect(wins).toBeGreaterThanOrEqual(8)
    expect(wins).toBeLessThanOrEqual(30)
  })
})
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npx vitest run tests/core/balance.test.ts`
Expected: FAIL — cannot resolve `../../src/core/balance`.

- [ ] **Step 3: Write the implementation**

`src/core/balance.ts`:
```ts
import { checkBagPiecePlacement, checkItemPlacement, freeCellCount, itemAt } from './bag/grid'
import { computeLoadout, type Loadout } from './bag/loadout'
import { BOARD_H, BOARD_W, BOSS_TIME_LIMIT, WAVE_COUNT } from './constants'
import { ITEMS } from './data/items'
import { STAGES, type SpawnRule, type StageDef } from './data/stages'
import { createRun, applyRun } from './run'
import { priceOf, rerollCost } from './shop'
import type { CharacterId, ItemId, MetaState, Rotation, RunCommand, RunState, StageId, UpgradeKey } from './types'

/** Tuning constants of the approximate combat model. */
export const MODEL = {
  /** Contact hits per second = HIT_K * pressure^2, capped. Pressure = incoming enemy HP/s ÷ player DPS. */
  HIT_K: 0.25,
  HIT_CAP: 4,
  /** Boss contact hits per second. */
  BOSS_HIT_RATE: 0.2,
} as const

export function effectiveDps(loadout: Loadout): number {
  return loadout.weapons.reduce((sum, w) => sum + (w.damage / w.cooldown) * w.hits + (w.burn ? w.burn.dps * w.hits : 0), 0)
}

export function singleTargetDps(loadout: Loadout): number {
  return loadout.weapons.reduce((sum, w) => sum + w.damage / w.cooldown + (w.burn ? w.burn.dps : 0), 0)
}

export interface Estimate {
  alive: boolean
  kills: number
  coins: number
  damageTaken: number
}

function pressure(stage: StageDef, spawns: SpawnRule[], hpMult: number, seconds: number, loadout: Loadout): Estimate {
  let hpPerSec = 0
  let countPerSec = 0
  let damageWeighted = 0
  let coinWeighted = 0
  for (const rule of spawns) {
    const enemy = stage.enemies[rule.enemyId]
    if (!enemy) continue
    const rate = 1 / rule.every
    hpPerSec += enemy.hp * hpMult * stage.hpScale * rate
    countPerSec += rate
    damageWeighted += enemy.damage * rate
    coinWeighted += enemy.coin * rate
  }
  const dps = Math.max(effectiveDps(loadout), 0.001)
  const avgHp = hpPerSec / countPerSec
  const kills = Math.min(countPerSec * seconds, (dps * seconds) / avgHp)
  const p = hpPerSec / dps
  const hitsPerSec = Math.min(MODEL.HIT_CAP, MODEL.HIT_K * p * p)
  const damagePerHit = Math.max(1, damageWeighted / countPerSec - loadout.player.armor)
  const damageTaken = Math.max(0, (hitsPerSec * damagePerHit - loadout.player.regen) * seconds)
  return { alive: damageTaken < loadout.player.maxHp, kills, coins: Math.floor((kills * coinWeighted) / countPerSec), damageTaken }
}

export function estimateWave(stageId: StageId, index: number, loadout: Loadout): Estimate {
  const stage = STAGES[stageId]
  const wave = stage.waves[index - 1]
  if (!wave) throw new Error(`No wave ${index} in ${stageId}`)
  return pressure(stage, wave.spawns, wave.hpMult, wave.duration, loadout)
}

export function estimateBoss(stageId: StageId, loadout: Loadout): Estimate & { seconds: number } {
  const stage = STAGES[stageId]
  const boss = stage.enemies[stage.boss.enemyId]
  const lastWave = stage.waves[WAVE_COUNT - 1]
  if (!boss || !lastWave) throw new Error(`Bad boss data in ${stageId}`)
  const seconds = stage.boss.hp / Math.max(singleTargetDps(loadout), 0.001)
  const fight = Math.min(seconds, BOSS_TIME_LIMIT)
  const minions = pressure(stage, stage.boss.minions, lastWave.hpMult, fight, loadout)
  const bossDamage = MODEL.BOSS_HIT_RATE * Math.max(1, boss.damage - loadout.player.armor) * fight
  const damageTaken = minions.damageTaken + bossDamage
  const alive = damageTaken < loadout.player.maxHp && seconds <= BOSS_TIME_LIMIT
  return { ...minions, alive, damageTaken, seconds }
}

// ---------------------------------------------------------------------------
// Bots: drive the real run reducer with the estimate model standing in for combat.

export type Strategy = (run: RunState, upgrades: Record<UpgradeKey, number>) => RunState

export interface SimResult {
  won: boolean
  reached: number
  finalDps: number
  coinsEarned: number
}

export function simulateRun(options: {
  seed: number
  characterId: CharacterId
  stageId: StageId
  meta: MetaState
  strategy: Strategy
}): SimResult {
  let run = createRun(options)
  const upgrades = options.meta.upgrades
  const loadoutOf = (r: RunState) => computeLoadout(r.bag, r.characterId, upgrades)
  for (let guard = 0; guard < 50; guard++) {
    const phase = run.phase
    if (phase.type === 'wave') {
      const est = estimateWave(run.stageId, phase.index, loadoutOf(run))
      run = applyRun(run, { type: 'waveEnded', coins: est.coins, alive: est.alive }).state
    } else if (phase.type === 'prep') {
      run = options.strategy(run, upgrades)
      run = applyRun(run, { type: 'nextWave' }).state
    } else if (phase.type === 'boss') {
      const est = estimateBoss(run.stageId, loadoutOf(run))
      run = applyRun(run, { type: 'bossEnded', coins: est.coins, win: est.alive }).state
    } else {
      break
    }
  }
  const phase = run.phase
  return {
    won: phase.type === 'won',
    reached: phase.type === 'lost' ? phase.reached : 6,
    finalDps: effectiveDps(loadoutOf(run)),
    coinsEarned: run.coinsEarned,
  }
}

const ROTATIONS: readonly Rotation[] = [0, 1]

/** Every legal place command for a staged item (including merges). */
function placements(run: RunState, uid: string): RunCommand[] {
  const owned = run.staging.find((s) => s?.uid === uid)
  if (!owned) return []
  const commands: RunCommand[] = []
  for (let y = 0; y < BOARD_H; y++) {
    for (let x = 0; x < BOARD_W; x++) {
      for (const rot of ROTATIONS) {
        if (owned.itemId === 'bag-piece') {
          if (!checkBagPiecePlacement(run.bag, x, y, rot)) commands.push({ type: 'place', uid, x, y, rot })
          continue
        }
        const target = itemAt(run.bag, x, y)
        const merge = target && target.itemId === owned.itemId && target.star === owned.star && target.star < 3 && ITEMS[owned.itemId].kind === 'weapon'
        if (merge || !checkItemPlacement(run.bag, owned.itemId, x, y, rot)) commands.push({ type: 'place', uid, x, y, rot })
      }
    }
  }
  return commands
}

/** Score = DPS weighted by how safely the next fight goes. */
function score(run: RunState, upgrades: Record<UpgradeKey, number>, nextWave: number): number {
  const loadout = computeLoadout(run.bag, run.characterId, upgrades)
  const est = nextWave <= WAVE_COUNT ? estimateWave(run.stageId, nextWave, loadout) : estimateBoss(run.stageId, loadout)
  const margin = Math.max(-1, Math.min(1, (loadout.player.maxHp - est.damageTaken) / loadout.player.maxHp))
  return effectiveDps(loadout) * (1.5 + margin)
}

function bestPlacement(run: RunState, uid: string, upgrades: Record<UpgradeKey, number>, nextWave: number): RunState | null {
  let best: RunState | null = null
  let bestScore = Number.NEGATIVE_INFINITY
  for (const command of placements(run, uid)) {
    const next = applyRun(run, command).state
    const s = score(next, upgrades, nextWave)
    if (s > bestScore) {
      best = next
      bestScore = s
    }
  }
  return best
}

/** Buys whatever raises the score most per coin; expands the bag when it is nearly full. */
export function greedyStrategy(filter: (itemId: ItemId) => boolean = () => true): Strategy {
  return (start, upgrades) => {
    let run = start
    const nextWave = run.phase.type === 'prep' ? run.phase.index + 1 : WAVE_COUNT + 1
    for (let step = 0; step < 30; step++) {
      const base = score(run, upgrades, nextWave)
      let choice: RunState | null = null
      let choiceValue = 0
      run.shop.offers.forEach((itemId, slot) => {
        if (!itemId || !filter(itemId) || priceOf(run, itemId) > run.coins) return
        const bought = applyRun(run, { type: 'buy', slot })
        const boughtEvent = bought.events.find((e) => e.type === 'bought')
        if (!boughtEvent || boughtEvent.type !== 'bought') return
        const placed = bestPlacement(bought.state, boughtEvent.uid, upgrades, nextWave)
        if (!placed) return
        const value =
          itemId === 'bag-piece'
            ? freeCellCount(run.bag) < 2
              ? Number.MAX_SAFE_INTEGER
              : 0
            : (score(placed, upgrades, nextWave) - base) / priceOf(run, itemId)
        if (value > choiceValue) {
          choice = placed
          choiceValue = value
        }
      })
      if (choice) {
        run = choice
        continue
      }
      if (run.shop.rerolls < 2 && run.coins >= rerollCost(run) + 8) {
        run = applyRun(run, { type: 'reroll' }).state
        continue
      }
      break
    }
    return run
  }
}

export const noSpendStrategy: Strategy = (run) => run
```

- [ ] **Step 4: Run test to verify it passes**

Run: `npx vitest run tests/core/balance.test.ts`
Expected: PASS (6 tests, about 2 s). The pre-plan run gave forest 42/50 wins, no-spend death on wave 3, best single-weapon ratio 0.42, crypt 15/50. If a target fails after you changed any data value, revert that value; the knobs that move results most are `STAGES.forest.boss.hp` (5000 ≈ 72–84% wins; 6000 ≈ 46%) and `STAGES.crypt.boss.hp`.

- [ ] **Step 5: Commit**

```bash
git add src/core/balance.ts tests/core/balance.test.ts
git commit -m "feat(core): add balance model, bots and spec balance targets"
```

---

### Task 7: Save validation

**Files:**
- Create: `src/core/save.ts`
- Test: `tests/core/save.test.ts`

**Interfaces:**
- Consumes: `MetaState`, `RunState`, data tables.
- Produces: `SAVE_VERSION`, `type ParseError`, `type Parsed<T>`, `serialize(data)`, `migrate(raw)`, `parseMeta(text): Parsed<MetaState>`, `parseRun(text): Parsed<RunState>`, `isMetaState(v)`, `isRunState(v)`. Plan 3's storage adapter uses `parseMeta`/`parseRun` and backs up the raw text on failure.

- [ ] **Step 1: Write the failing test**

`tests/core/save.test.ts`:
```ts
import { describe, expect, it } from 'vitest'
import { applyMeta, createMeta } from '../../src/core/meta'
import { parseMeta, parseRun, serialize } from '../../src/core/save'
import { inPrep } from './helpers'

describe('meta save', () => {
  it('round-trips', () => {
    const meta = applyMeta(createMeta(), { type: 'runFinished', summary: { stageId: 'forest', won: true, reached: 6, coinsEarned: 120, bestStar: 3 } }).state
    expect(parseMeta(serialize(meta))).toEqual({ ok: true, data: meta })
  })

  it('reports broken JSON, unknown versions and bad shapes', () => {
    expect(parseMeta('{oops')).toEqual({ ok: false, error: 'invalidJson' })
    expect(parseMeta(JSON.stringify({ ...createMeta(), version: 2 }))).toEqual({ ok: false, error: 'unsupportedVersion' })
    expect(parseMeta(JSON.stringify({ ...createMeta(), unlocked: ['dragon'] }))).toEqual({ ok: false, error: 'invalidShape' })
    expect(parseMeta(JSON.stringify({ ...createMeta(), upgrades: { maxHp: 9, startCoins: 0, moveSpeed: 0 } }))).toEqual({ ok: false, error: 'invalidShape' })
  })
})

describe('run save', () => {
  it('round-trips a run in prep', () => {
    const run = inPrep()
    expect(parseRun(serialize(run))).toEqual({ ok: true, data: run })
  })

  it('rejects missing fields, unknown items and cells off the board', () => {
    const raw = JSON.parse(serialize(inPrep()))
    expect(parseRun(JSON.stringify({ ...raw, coins: undefined }))).toEqual({ ok: false, error: 'invalidShape' })
    expect(parseRun(JSON.stringify({ ...raw, pool: ['laser'] }))).toEqual({ ok: false, error: 'invalidShape' })
    expect(parseRun(JSON.stringify({ ...raw, bag: { ...raw.bag, cells: ['9,9'] } }))).toEqual({ ok: false, error: 'invalidShape' })
    expect(parseRun(JSON.stringify({ ...raw, staging: [null] }))).toEqual({ ok: false, error: 'invalidShape' })
  })
})
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npx vitest run tests/core/save.test.ts`
Expected: FAIL — cannot resolve `../../src/core/save`.

- [ ] **Step 3: Write the implementation**

`src/core/save.ts`:
```ts
import { BOARD_H, BOARD_W, STAGING_SLOTS } from './constants'
import { CHARACTERS } from './data/characters'
import { isItemId } from './data/items'
import { UPGRADE_MAX } from './data/meta'
import { STAGES } from './data/stages'
import type { MetaState, RunState, UnlockId } from './types'

export const SAVE_VERSION = 1
export type ParseError = 'invalidJson' | 'unsupportedVersion' | 'invalidShape'
export type Parsed<T> = { ok: true; data: T } | { ok: false; error: ParseError }

const UNLOCK_IDS: readonly UnlockId[] = ['hunter', 'crypt', 'lightning-orb', 'throwing-axe', 'fire-charm', 'lucky-pendant']

export function serialize(data: MetaState | RunState): string {
  return JSON.stringify(data)
}

/** Converts older layouts to the current one. Only v1 exists, so it is passed through. */
export function migrate(raw: unknown): unknown | null {
  return isRecord(raw) && raw.version === SAVE_VERSION ? raw : null
}

export function parseMeta(text: string): Parsed<MetaState> {
  return parseWith(text, isMetaState)
}

export function parseRun(text: string): Parsed<RunState> {
  return parseWith(text, isRunState)
}

function parseWith<T>(text: string, guard: (v: unknown) => v is T): Parsed<T> {
  let raw: unknown
  try {
    raw = JSON.parse(text)
  } catch {
    return { ok: false, error: 'invalidJson' }
  }
  const migrated = migrate(raw)
  if (migrated === null) return { ok: false, error: 'unsupportedVersion' }
  return guard(migrated) ? { ok: true, data: migrated } : { ok: false, error: 'invalidShape' }
}

function isRecord(v: unknown): v is Record<string, unknown> {
  return typeof v === 'object' && v !== null && !Array.isArray(v)
}

const isInt = (v: unknown): v is number => Number.isInteger(v)
const inRange = (v: unknown, min: number, max: number): boolean => isInt(v) && v >= min && v <= max
const isStar = (v: unknown): boolean => v === 1 || v === 2 || v === 3
const isRotation = (v: unknown): boolean => v === 0 || v === 1 || v === 2 || v === 3
const isCellKey = (v: unknown): boolean => {
  if (typeof v !== 'string') return false
  const m = /^(\d),(\d)$/.exec(v)
  return m !== null && Number(m[1]) < BOARD_W && Number(m[2]) < BOARD_H
}

function isOwned(v: unknown): boolean {
  return isRecord(v) && typeof v.uid === 'string' && typeof v.itemId === 'string' && isItemId(v.itemId) && isStar(v.star) && isInt(v.paid)
}

function isPlaced(v: unknown): boolean {
  return isOwned(v) && isRecord(v) && inRange(v.x, 0, BOARD_W - 1) && inRange(v.y, 0, BOARD_H - 1) && isRotation(v.rot)
}

function isPhase(v: unknown): boolean {
  if (!isRecord(v)) return false
  if (v.type === 'wave' || v.type === 'prep') return inRange(v.index, 1, 5)
  if (v.type === 'lost') return inRange(v.reached, 1, 6)
  return v.type === 'boss' || v.type === 'won'
}

export function isMetaState(v: unknown): v is MetaState {
  if (!isRecord(v)) return false
  const { upgrades, best, tutorial, unlocked } = v
  return (
    v.version === 1 &&
    isInt(v.stars) &&
    v.stars >= 0 &&
    isRecord(upgrades) &&
    ['maxHp', 'startCoins', 'moveSpeed'].every((k) => inRange(upgrades[k], 0, UPGRADE_MAX)) &&
    Array.isArray(unlocked) &&
    unlocked.every((id) => UNLOCK_IDS.includes(id)) &&
    isRecord(best) &&
    Object.keys(STAGES).every((k) => inRange(best[k], 0, 7)) &&
    isRecord(tutorial) &&
    typeof tutorial.firstPrep === 'boolean' &&
    typeof tutorial.firstAccessory === 'boolean'
  )
}

export function isRunState(v: unknown): v is RunState {
  if (!isRecord(v)) return false
  const { bag, staging, shop, pool } = v
  return (
    v.version === 1 &&
    isInt(v.seed) &&
    typeof v.characterId === 'string' &&
    v.characterId in CHARACTERS &&
    typeof v.stageId === 'string' &&
    v.stageId in STAGES &&
    Array.isArray(pool) &&
    pool.every((id) => typeof id === 'string' && isItemId(id)) &&
    isPhase(v.phase) &&
    isInt(v.coins) &&
    v.coins >= 0 &&
    isRecord(bag) &&
    Array.isArray(bag.cells) &&
    bag.cells.every(isCellKey) &&
    Array.isArray(bag.items) &&
    bag.items.every(isPlaced) &&
    Array.isArray(staging) &&
    staging.length === STAGING_SLOTS &&
    staging.every((s) => s === null || isOwned(s)) &&
    isRecord(shop) &&
    Array.isArray(shop.offers) &&
    shop.offers.every((o) => o === null || (typeof o === 'string' && isItemId(o))) &&
    isInt(shop.rerolls) &&
    isInt(v.bagPiecesBought) &&
    isInt(v.nextUid) &&
    isInt(v.coinsEarned) &&
    isStar(v.bestStar)
  )
}
```

- [ ] **Step 4: Full verification**

Run: `npm test && npx tsc --noEmit && npm run lint`
Expected: 9 test files, 61 tests PASS; no type or lint errors.

- [ ] **Step 5: Commit**

```bash
git add src/core/save.ts tests/core/save.test.ts
git commit -m "feat(core): validate and version meta and run saves"
```
