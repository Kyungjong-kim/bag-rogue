# Bag Rogue — Plan 5: Meta Progression (Gold Growth Levels + Star Breakthroughs) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Replace the three star upgrades with the progression designed in `docs/specs/2026-11-23-meta-progression-design.md`:
- Every run settles into **gold**: coins left plus the price of kept items — all of it on a clear, half on a loss.
- Gold raises a **growth level** (0–40). Each level adds a little damage, max HP, attack speed or armor, in turn.
- Levels 10, 20 and 30 are caps. A cap lifts when the player buys a **breakthrough perk** of that tier with **stars**.
- There are 3 tiers of 3 perks: extra start weapon, staging +1, start coins, bag +2 cells, free reroll, boss damage, last stand, accessory boost, better selling.

**Architecture:** Meta progress reaches a run through `RunState.mods: RunMods`, a snapshot taken at `createRun`. This keeps core functions pure: `computeLoadout`, `rerollCost`, `sellRefund` and `summarizeRun` read the run, never the meta. The settled gold is part of `RunSummary`, and `applyMeta(runFinished)` adds it.

Both saves move to v2:
- A v1 meta refunds the stars spent on the removed upgrades.
- A v1 run gets neutral mods.

In battle:
- Bosses take extra damage with the boss perk.
- The last stand leaves the player at 1 HP once per run. The wave reports `lastStandUsed`, which spends it.

The menus get a 성장 screen (tabs 성장 / 돌파 / 해금), a gold counter, an extra start weapon choice and gold on the result screen.

**Tech Stack:** unchanged (Phaser 3.90, React 19, ui-kit 0.3.0, Vite 7, TypeScript 5.9, Vitest 3, Playwright 1.65).

**Spec:** `docs/specs/2026-11-23-meta-progression-design.md` (all sections). Main spec §2.10 points to it.

**Verified:** Every file below was run in a scratch copy of `plan/meta-progression` before this plan was written:
- Vitest: 196 tests pass. Both `tsc` projects, ESLint and `vite build` are clean.
- Playwright: 19 tests pass; 8 bot probes are skipped by default.
- Screenshots checked by eye: title with the gold/star wallet, the 성장 and 돌파 tabs, and the select screen with the extra start weapon.
- Bot gold probe (`npm run sim:difficulty`, 4× speed, 6 runs per stage):
  - forest: 57–270 gold per run (median ≈ 170)
  - crypt: 14–29 (deaths at waves 3–4)
- Cumulative growth cost: Lv5 214, Lv10 703, Lv15 1,828, Lv20 4,398 gold. That is about 1–2 / 4 / 11 / 25 forest runs, which matches the design's pacing targets, so the curve is kept.

### Decisions taken while prototyping

| Topic | Plan | Why |
|---|---|---|
| Where meta reaches the run | `RunState.mods` snapshot at `createRun`; `computeLoadout(bag, characterId, mods)` | Core stays pure. A run in progress keeps the rules it started with. Balance bots read `run.mods` too |
| Removed upgrades | Max HP, start coins and move speed upgrades are gone. Move speed is now the character's alone | The design moves growth to the gold level and start coins to a perk |
| Last stand scope | Once per run: `PlayerState.lastStand`/`lastStandUsed`, `BattleResult.cleared.lastStandUsed` → `waveEnded.lastStandUsed` sets `run.mods.lastStand = false` | Design §4. A boss-round use needs no report (the run ends) |
| Staging size | `run.staging.length` is 3 or 4; layout supports up to `STAGING_SLOTS_MAX` | The perk changes it per run |
| Extra start weapon | Placed in the first bag spot that fits (upright, then turned), else staging. Only unlocked weapons; ignored without the perk | Design §4 |
| Storage key | Still `bagrogue.meta.v1` / `bagrogue.run.v1` (the key name); the content's `version` is 2 | Renaming keys would orphan saves |
| Screen kind | Keeps `'progress'`, shown as 성장 | Avoids churn in flow/e2e |

## Global Constraints

- **Commits.** Commit after every task. **Commit messages must not contain a `Co-Authored-By` line.** The author must be `Kyungjong-kim <rudwhd4474@naver.com>`; check `git config user.email` and do not change git config.
- **Worktree setup.** Do not `npm install`. Run `ln -s "$(git rev-parse --path-format=absolute --git-common-dir)/../node_modules" node_modules` first.
- **Exact numbers from the design.**
  - growth: `cost(L) = round(30 × 1.18^(L−1))`, levels 1–40, caps 10 / 20 / 30
  - stats per level, in turn: damage +2%, max HP +4, attack speed +1.5%, armor +0.5
  - perk costs: 15 / 30 / 50 stars
  - gold: clear = coins + paid; loss = coins + ⌊paid × 0.5⌋
  - sell rate 0.5, or 0.75 with the perk
  - accessory boost +20%, boss damage +20%, start coins +10, staging 4, bag +2 cells right of the top two rows
- **Import boundaries.** Engine-free folders stay engine-free, and `src/ui` must not import `phaser` or `src/game/**` (ESLint).
- **TypeScript.** No enums or parameter properties.
- **Playwright.** Use `PW_CHROMIUM` if the bundled Chromium is missing. Do not download browsers.
- **Intermediate states.** Tasks 1 and 2 change core and battle types that the rest of `src` uses. `npm run typecheck` only goes green again at Task 3. Tasks 1–2 verify with their own Vitest folders.

## File Structure

```
Task 1  src/core/{types,constants,meta,save,shop,run,balance}.ts, src/core/data/meta.ts, src/core/bag/loadout.ts
        tests/core/{meta,loadout,run,save,shop,balance}.test.ts
Task 2  src/battle/{player,result}.ts, src/game/combat/world.ts, src/game/scenes/BattleScene.ts, src/game/dev/devBattle.ts
        tests/battle/player.test.ts
Task 3  src/flow/session.ts, src/prep/{describe,layout,summary}.ts, src/game/scenes/PrepScene.ts,
        src/menu/{progress,result,select}.ts, src/ui/{App.tsx,MenuLayout.tsx},
        src/ui/screens/{GrowthScreen,ResultScreen,SelectScreen,TitleScreen}.tsx (ProgressScreen.tsx deleted)
        tests/flow/{screen,session}.test.ts, tests/menu/{progress,result,select}.test.ts, tests/prep/summary.test.ts, tests/store/store.test.ts
Task 4  e2e/menus.spec.ts, e2e/sim/difficulty.spec.ts; spec status update
```

---

### Task 1: Core — growth, perks, gold settlement, run modifiers, saves v2

**Files:** all Task 1 files above (whole-file replacements).

**Interfaces:**
- Produces:
  - types:
    - `PerkId`, `RunMods`
    - `MetaState v2 { version 2, stars, gold, level, perks, unlocked, best, tutorial }`
    - `RunState v2 { …, mods }`
    - `RunSummary.gold`
    - `MetaCommand levelUp | buyPerk { id }` (no `buyUpgrade`)
    - `MetaEvent goldChanged | leveledUp | perkBought`
    - `RejectReason notEnoughGold | levelCapped | levelTooLow | alreadyOwned`
    - `RunCommand waveEnded.lastStandUsed?`
  - data/meta:
    - growth: `GROWTH_MAX`, `GROWTH_CAPS`, `growthCost`, `GROWTH_STATS`, `growthStatOf`, `growthTotals`
    - perks: `PERKS`, `PERK_COST`, `perkDef`, `growthCap`
    - run modifiers: `runModsFor(meta)`, `NO_MODS`
    - saves: `refundV1Upgrades`
  - meta: `perkRequiredLevel`
  - run:
    - `RunOptions.startWeapon`, `settleGold(run, won)`, `summarizeRun(...).gold`
    - `createRun` applies the perks
    - `waveEnded` spends the last stand
  - shop: `rerollCost` (free first with the perk), `sellRefund(item, sellRate)`
  - loadout: `computeLoadout(bag, characterId, mods)`, `PlayerLoadout.bossDamagePct`, `PlayerLoadout.lastStand`, `coinBonusOf(bag, accessoryPct)`
  - balance: `Strategy = (run) => RunState`
  - save: `migrateMeta`, `migrateRun`, `SAVE_VERSION = 2`, run staging 3–4
  - constants: `STAGING_SLOTS_MAX = 4`

- [ ] **Step 1: Write the tests**

`tests/core/meta.test.ts`:
```ts
import { describe, expect, it } from 'vitest'
import { GROWTH_MAX, PERK_COST, growthCap, growthCost } from '../../src/core/data/meta'
import { applyMeta, createMeta, starsFor, unlocksFor } from '../../src/core/meta'
import type { RunSummary } from '../../src/core/types'

const summary = (patch: Partial<RunSummary> = {}): RunSummary => ({
  stageId: 'forest', won: false, reached: 3, coinsEarned: 40, bestStar: 1, gold: 0, ...patch,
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

describe('immutability', () => {
  it('leaves prev untouched after a successful applyMeta', () => {
    const prev = { ...createMeta(), gold: 100 }
    const before = structuredClone(prev)
    const result = applyMeta(prev, { type: 'levelUp' })
    expect(result.events.some((e) => e.type === 'rejected')).toBe(false)
    expect(prev).toEqual(before)
    const finished = applyMeta(prev, { type: 'runFinished', summary: summary({ won: true, reached: 6 }) })
    expect(finished.state).not.toBe(prev)
    expect(prev).toEqual(before)
  })

  it('returns the same prev object when rejected', () => {
    const prev = createMeta()
    const result = applyMeta(prev, { type: 'levelUp' })
    expect(result.state).toBe(prev)
    expect(result.events).toEqual([{ type: 'rejected', reason: 'notEnoughGold' }])
  })
})

describe('growth levels', () => {
  it('spends gold for each level, with costs rising 18% per level', () => {
    expect([1, 2, 10, 20].map(growthCost)).toEqual([30, 35, 133, 696])
    let state = { ...createMeta(), gold: 1000 }
    for (let level = 1; level <= 3; level++) {
      const result = applyMeta(state, { type: 'levelUp' })
      expect(result.events).toEqual([{ type: 'goldChanged', delta: -growthCost(level) }, { type: 'leveledUp', level }])
      state = result.state
    }
    expect(state.gold).toBe(1000 - 30 - 35 - 42)
  })

  it('stops at each tier cap until a perk of that tier is bought, and at the maximum', () => {
    expect([growthCap([]), growthCap(['stagingSlot']), growthCap(['stagingSlot', 'bossDamage']), growthCap(['startCoins', 'freeReroll', 'sellRate'])]).toEqual([10, 20, 30, 40])
    expect(growthCap(['bossDamage'])).toBe(10) // tier 2 without tier 1 does not lift the first cap
    const capped = { ...createMeta(), gold: 1e6, level: 10 }
    expect(applyMeta(capped, { type: 'levelUp' }).events).toEqual([{ type: 'rejected', reason: 'levelCapped' }])
    expect(applyMeta({ ...capped, perks: ['startCoins'] }, { type: 'levelUp' }).state.level).toBe(11)
    const maxed = { ...capped, level: GROWTH_MAX, perks: ['startCoins' as const, 'bagCells' as const, 'lastStand' as const] }
    expect(applyMeta(maxed, { type: 'levelUp' }).events).toEqual([{ type: 'rejected', reason: 'maxLevel' }])
  })
})

describe('breakthrough perks', () => {
  it('needs the tier level, enough stars and is bought once', () => {
    const low = { ...createMeta(), stars: 100, level: 9 }
    expect(applyMeta(low, { type: 'buyPerk', id: 'stagingSlot' }).events).toEqual([{ type: 'rejected', reason: 'levelTooLow' }])
    const ready = { ...low, level: 10 }
    const bought = applyMeta(ready, { type: 'buyPerk', id: 'stagingSlot' })
    expect(bought.events).toEqual([{ type: 'starsChanged', delta: -PERK_COST[1] }, { type: 'perkBought', id: 'stagingSlot' }])
    expect(bought.state.perks).toEqual(['stagingSlot'])
    expect(applyMeta(bought.state, { type: 'buyPerk', id: 'stagingSlot' }).events).toEqual([{ type: 'rejected', reason: 'alreadyOwned' }])
    expect(applyMeta({ ...ready, stars: 14 }, { type: 'buyPerk', id: 'startCoins' }).events).toEqual([{ type: 'rejected', reason: 'notEnoughStars' }])
    expect(applyMeta({ ...ready, level: 20 }, { type: 'buyPerk', id: 'bossDamage' }).state.stars).toBe(100 - PERK_COST[2])
  })

  it('adds the settled gold of a finished run', () => {
    const r = applyMeta(createMeta(), { type: 'runFinished', summary: summary({ gold: 57 }) })
    expect(r.state.gold).toBe(57)
    expect(r.events).toContainEqual({ type: 'goldChanged', delta: 57 })
  })

  it('marks tutorial hints as seen', () => {
    expect(applyMeta(createMeta(), { type: 'tutorialSeen', key: 'firstPrep' }).state.tutorial.firstPrep).toBe(true)
  })
})
```

`tests/core/loadout.test.ts`:
```ts
import { describe, expect, it } from 'vitest'
import { createBag } from '../../src/core/bag/grid'
import { computeLoadout } from '../../src/core/bag/loadout'
import { BASE_MAGNET_RADIUS, BASE_MOVE_SPEED } from '../../src/core/constants'
import { WEAPONS } from '../../src/core/data/items'
import { NO_MODS, runModsFor } from '../../src/core/data/meta'
import type { BagState, PlacedItem, Star } from '../../src/core/types'

const NO_UPGRADES = NO_MODS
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

  it('scales accessory effects by their star like weapon damage', () => {
    const near = computeLoadout(bagWith(placed('d', 'dagger', 0, 0), placed('w', 'whetstone', 1, 0, 2)), 'squire', NO_UPGRADES)
    expect(near.weapons[0]?.damage).toBeCloseTo(WEAPONS.dagger.damage * (1 + (20 * 1.8) / 100))
    const armor = computeLoadout(bagWith(placed('a', 'leather-armor', 0, 0, 3)), 'squire', NO_UPGRADES)
    expect(armor.player.armor).toBeCloseTo(3 * 3.2)
    const burns = computeLoadout(bagWith(placed('d', 'dagger', 1, 0), placed('c', 'fire-charm', 0, 0, 2), placed('e', 'fire-charm', 2, 0)), 'squire', NO_UPGRADES)
    expect(burns.weapons[0]?.burn?.dps).toBeCloseTo(3 * 1.8) // the strongest burn wins
  })

  it('scales damage by star', () => {
    const bag = bagWith(placed('a', 'dagger', 0, 0, 2), placed('b', 'dagger', 2, 0, 3))
    const [two, three] = computeLoadout(bag, 'squire', NO_UPGRADES).weapons
    expect(two?.damage).toBeCloseTo(WEAPONS.dagger.damage * 1.8)
    expect(three?.damage).toBeCloseTo(WEAPONS.dagger.damage * 3.2)
  })

  it('sums global accessories and the character base', () => {
    const bag = bagWith(
      placed('a', 'leather-armor', 0, 0),
      placed('r', 'life-ring', 2, 0),
      placed('h', 'herb', 3, 0),
      placed('n', 'pull-necklace', 2, 1),
      placed('p', 'lucky-pendant', 3, 1),
    )
    const { player } = computeLoadout(bag, 'hunter', NO_UPGRADES)
    expect(player).toMatchObject({ maxHp: 80 + 20, armor: 3, regen: 0.5, magnetRadius: BASE_MAGNET_RADIUS + 40 })
    expect(player.moveSpeed).toBeCloseTo(BASE_MOVE_SPEED * 1.1)
    expect(player.coinBonus).toBeCloseTo(0.1)
  })

  it('applies growth level stats and perks from the run modifiers', () => {
    const mods = runModsFor({ level: 8, perks: ['accessoryBoost', 'bossDamage', 'lastStand'] })
    // level 8: damage +4%, HP +8, attack speed +3%, armor +1
    const { weapons, player } = computeLoadout(bagWith(placed('d', 'dagger', 0, 0), placed('w', 'whetstone', 1, 0)), 'squire', mods)
    expect(weapons[0]?.damage).toBeCloseTo(WEAPONS.dagger.damage * (1 + (20 * 1.2) / 100) * 1.04)
    expect(weapons[0]?.cooldown).toBeCloseTo(WEAPONS.dagger.cooldown / 1.03)
    expect(player).toMatchObject({ maxHp: 100 + 8, armor: 1, bossDamagePct: 20, lastStand: true })
  })
})
```

`tests/core/run.test.ts`:
```ts
import { describe, expect, it } from 'vitest'
import { cellKey } from '../../src/core/bag/grid'
import { starsFor } from '../../src/core/meta'
import { BAG_PIECE, ITEMS, WEAPONS } from '../../src/core/data/items'
import { applyRun, createRun, summarizeRun } from '../../src/core/run'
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

  it('starts the hunter with bow and feather', () => {
    const run = createRun({ seed: 1, characterId: 'hunter', stageId: 'forest', meta: freshMeta() })
    expect(run.bag.cells).toHaveLength(12)
    expect(run.bag.items.map((i) => i.itemId)).toEqual(['bow', 'feather'])
    expect(run.mods).toMatchObject({ damagePct: 0, sellRate: 0.5, freeReroll: false, lastStand: false })
  })

  it('applies breakthrough perks to the start: coins, staging, bag cells and an extra weapon', () => {
    const meta = { ...freshMeta(), level: 20, perks: ['startCoins' as const, 'stagingSlot' as const, 'bagCells' as const, 'startWeapon' as const] }
    const run = createRun({ seed: 1, characterId: 'squire', stageId: 'forest', meta, startWeapon: 'dagger' })
    expect(run.coins).toBe(5 + 10)
    expect(run.staging).toHaveLength(4)
    expect(run.bag.cells).toEqual(expect.arrayContaining([cellKey(4, 0), cellKey(4, 1)]))
    expect(run.bag.items.map((i) => i.itemId)).toEqual(['longsword', 'dagger'])
    expect(run.bag.items[1]).toMatchObject({ paid: WEAPONS.dagger.price })
    expect(run.mods.damagePct).toBe(10) // level 20: five damage levels
    // without the perk, or with a locked weapon, nothing extra is added
    expect(createRun({ seed: 1, characterId: 'squire', stageId: 'forest', meta: freshMeta(), startWeapon: 'dagger' }).bag.items).toHaveLength(1)
    expect(createRun({ seed: 1, characterId: 'squire', stageId: 'forest', meta, startWeapon: 'throwing-axe' }).bag.items).toHaveLength(1)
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

  it('pays nothing for a lost boss fight', () => {
    const boss = { ...newRun(), phase: { type: 'boss' as const } }
    const lost = play(boss, { type: 'bossEnded', coins: 10, win: false })
    expect(lost.coins).toBe(boss.coins)
    expect(lost.coinsEarned).toBe(boss.coinsEarned)
    expect(lost.phase).toEqual({ type: 'lost', reached: 6 })
    const rejected = applyRun(boss, { type: 'bossEnded', coins: -1, win: false })
    expect(rejected.events).toEqual([{ type: 'rejected', reason: 'invalidAmount' }])
  })

  describe('abandon', () => {
    it('loses from a wave, a prep and the boss with the right reached value', () => {
      const wave2 = { ...newRun(), phase: { type: 'wave' as const, index: 2 } }
      const prep3 = { ...inPrep(), phase: { type: 'prep' as const, index: 3 } }
      const boss = { ...newRun(), phase: { type: 'boss' as const } }
      expect(play(wave2, { type: 'abandon' }).phase).toEqual({ type: 'lost', reached: 2 })
      expect(play(prep3, { type: 'abandon' }).phase).toEqual({ type: 'lost', reached: 3 })
      expect(play(boss, { type: 'abandon' }).phase).toEqual({ type: 'lost', reached: 6 })
    })

    it('changes no coins, emits phaseChanged and can be summarized', () => {
      const prep = inPrep(7)
      const result = applyRun(prep, { type: 'abandon' })
      expect(result.state.coins).toBe(7)
      expect(result.state.coinsEarned).toBe(prep.coinsEarned)
      expect(result.events).toEqual([{ type: 'phaseChanged', phase: { type: 'lost', reached: 1 } }])
      expect(summarizeRun(result.state)).toMatchObject({ stageId: 'forest', won: false, reached: 1, coinsEarned: 0, bestStar: 1 })
    })

    it('is rejected after the run is over, keeping the same state object', () => {
      const won = play({ ...newRun(), phase: { type: 'boss' as const } }, { type: 'bossEnded', coins: 0, win: true })
      const lost = play(newRun(), { type: 'abandon' })
      for (const done of [won, lost]) {
        const result = applyRun(done, { type: 'abandon' })
        expect(result.state).toBe(done)
        expect(result.events).toEqual([{ type: 'rejected', reason: 'wrongPhase' }])
      }
    })
  })

  it('rejects negative, fractional and NaN coin reports and keeps the same state object', () => {
    const wave = newRun()
    const boss = { ...newRun(), phase: { type: 'boss' as const } }
    for (const coins of [-1, 1.5, Number.NaN, Number.POSITIVE_INFINITY]) {
      const w = applyRun(wave, { type: 'waveEnded', coins, alive: true })
      expect(w.state).toBe(wave)
      expect(w.events).toEqual([{ type: 'rejected', reason: 'invalidAmount' }])
      const b = applyRun(boss, { type: 'bossEnded', coins, win: true })
      expect(b.state).toBe(boss)
      expect(b.events).toEqual([{ type: 'rejected', reason: 'invalidAmount' }])
    }
  })

  it('summarizes finished runs and nothing else', () => {
    const lost = play(newRun(), { type: 'waveEnded', coins: 3, alive: false })
    expect(summarizeRun(lost)).toMatchObject({ stageId: 'forest', won: false, reached: 1, coinsEarned: 0, bestStar: 1 })
    const boss = { ...newRun(), phase: { type: 'boss' as const } }
    const bossLost = play(boss, { type: 'bossEnded', coins: 4, win: false })
    expect(summarizeRun(bossLost)).toMatchObject({ stageId: 'forest', won: false, reached: 6, coinsEarned: 0, bestStar: 1 })
    const won = play(boss, { type: 'bossEnded', coins: 4, win: true })
    const summary = summarizeRun(won)
    expect(summary).toMatchObject({ stageId: 'forest', won: true, reached: 6, coinsEarned: 4, bestStar: 1 })
    expect(summary && starsFor(summary)).toBe(16)
    expect(summarizeRun(newRun())).toBeNull()
    expect(summarizeRun(inPrep())).toBeNull()
    expect(summarizeRun(boss)).toBeNull()
  })

  it('leaves prev untouched after a successful command', () => {
    const prev = inPrep()
    const before = structuredClone(prev)
    const result = applyRun(prev, { type: 'place', uid: 'i1', x: 1, y: 2, rot: 1 })
    expect(result.events.some((e) => e.type === 'rejected')).toBe(false)
    expect(prev).toEqual(before)
    expect(result.state).not.toBe(prev)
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

  it('lets the starting longsword be sold and the refund pay for a reroll', () => {
    const prep = { ...inPrep(0), phase: { type: 'prep' as const, index: 1 } }
    expect(applyRun(prep, { type: 'reroll' }).events).toEqual([{ type: 'rejected', reason: 'notEnoughCoins' }])
    const sold = play(prep, { type: 'sell', uid: 'i1' })
    expect(sold.coins).toBe(Math.floor(WEAPONS.longsword.price / 2))
    const rerolled = play(sold, { type: 'reroll' })
    expect(rerolled.coins).toBe(sold.coins - 1)
    expect(rerolled.shop.rerolls).toBe(1)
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

  it('merges two equal accessories too, without counting them as a star-3 weapon', () => {
    let run = bought(['whetstone', 'whetstone', 'dagger', 'dagger'], [0, 1])
    run = play(run, { type: 'place', uid: stagedUid(run, 0), x: 1, y: 0, rot: 0 })
    const target = run.bag.items.find((i) => i.itemId === 'whetstone')
    const { state, events } = applyRun(run, { type: 'place', uid: stagedUid(run, 1), x: 1, y: 0, rot: 0 })
    expect(events).toContainEqual({ type: 'merged', uid: target?.uid, star: 2 })
    expect(state.bag.items.filter((i) => i.itemId === 'whetstone')).toHaveLength(1)
    expect(state.bestStar).toBe(1)
  })

  it('does not merge different stars', () => {
    const starTwo = play(inPrep(), { type: 'unplace', uid: 'i1' })
    starTwo.staging[0] = { uid: 'i1', itemId: 'longsword', star: 2, paid: 20 }
    starTwo.bag.items.push({ uid: 'x', itemId: 'longsword', star: 1, paid: 10, x: 0, y: 0, rot: 0 })
    expect(applyRun(starTwo, { type: 'place', uid: 'i1', x: 0, y: 0, rot: 0 }).events).toEqual([{ type: 'rejected', reason: 'blocked' }])
  })

  it('does not merge two star-3 weapons', () => {
    const run = inPrep()
    run.bag.items.push({ uid: 'a', itemId: 'dagger', star: 3, paid: 12, x: 1, y: 0, rot: 0 })
    run.staging[0] = { uid: 'b', itemId: 'dagger', star: 3, paid: 12 }
    const result = applyRun(run, { type: 'place', uid: 'b', x: 1, y: 0, rot: 0 })
    expect(result.events).toEqual([{ type: 'rejected', reason: 'blocked' }])
    expect(result.state).toBe(run)
  })

  it('merges from bag to bag and removes the dragged item', () => {
    const run = inPrep()
    run.bag.items.push(
      { uid: 'a', itemId: 'dagger', star: 1, paid: price('dagger'), x: 1, y: 0, rot: 0 },
      { uid: 'b', itemId: 'dagger', star: 1, paid: price('dagger'), x: 2, y: 2, rot: 0 },
    )
    const { state, events } = applyRun(run, { type: 'place', uid: 'b', x: 1, y: 0, rot: 0 })
    expect(state.bag.items.map((i) => i.uid)).toEqual(['i1', 'a'])
    expect(state.bag.items.find((i) => i.uid === 'a')).toMatchObject({ star: 2, paid: 2 * price('dagger') })
    expect(events).toContainEqual({ type: 'merged', uid: 'a', star: 2 })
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

describe('gold settlement', () => {
  it('pays coins left plus the price of kept items: all on a clear, half on a loss', () => {
    const lost = play(inPrep(20), { type: 'abandon' })
    const swordPrice = WEAPONS.longsword.price
    expect(summarizeRun(lost)?.gold).toBe(20 + Math.floor(swordPrice * 0.5))
    let won = play(inPrep(20), { type: 'nextWave' })
    for (let i = 2; i <= 5; i++) won = play(won, { type: 'waveEnded', coins: 0, alive: true }, { type: 'nextWave' })
    won = play(won, { type: 'bossEnded', coins: 7, win: true })
    expect(summarizeRun(won)?.gold).toBe(won.coins + swordPrice)
  })

  it('spends the run\'s last stand when a wave reports it', () => {
    const run = { ...newRun(), mods: { ...newRun().mods, lastStand: true } }
    expect(applyRun(run, { type: 'waveEnded', coins: 0, alive: true, lastStandUsed: true }).state.mods.lastStand).toBe(false)
    expect(applyRun(run, { type: 'waveEnded', coins: 0, alive: true }).state.mods.lastStand).toBe(true)
  })
})
```

`tests/core/save.test.ts`:
```ts
import { describe, expect, it } from 'vitest'
import { applyMeta, createMeta } from '../../src/core/meta'
import { parseMeta, parseRun, serialize } from '../../src/core/save'
import { NO_MODS } from '../../src/core/data/meta'
import { inPrep } from './helpers'

describe('meta save', () => {
  it('round-trips', () => {
    const meta = applyMeta(createMeta(), { type: 'runFinished', summary: { stageId: 'forest', won: true, reached: 6, coinsEarned: 120, bestStar: 3, gold: 0 } }).state
    expect(parseMeta(serialize(meta))).toEqual({ ok: true, data: meta })
  })

  it('reports broken JSON, unknown versions and bad shapes', () => {
    expect(parseMeta('{oops')).toEqual({ ok: false, error: 'invalidJson' })
    expect(parseMeta(JSON.stringify({ ...createMeta(), version: 3 }))).toEqual({ ok: false, error: 'unsupportedVersion' })
    expect(parseMeta(JSON.stringify({ ...createMeta(), unlocked: ['dragon'] }))).toEqual({ ok: false, error: 'invalidShape' })
    expect(parseMeta(JSON.stringify({ ...createMeta(), level: 41 }))).toEqual({ ok: false, error: 'invalidShape' })
    expect(parseMeta(JSON.stringify({ ...createMeta(), perks: ['wings'] }))).toEqual({ ok: false, error: 'invalidShape' })
  })

  it('converts a v1 save: the removed upgrades refund their stars, growth starts at 0', () => {
    const v1 = {
      version: 1, stars: 3, upgrades: { maxHp: 2, startCoins: 0, moveSpeed: 1 }, unlocked: ['hunter'],
      best: { forest: 7, crypt: 0 }, tutorial: { firstPrep: true, firstAccessory: false },
    }
    expect(parseMeta(JSON.stringify(v1))).toEqual({
      ok: true,
      data: { version: 2, stars: 3 + (5 + 10) + 5, gold: 0, level: 0, perks: [], unlocked: ['hunter'], best: { forest: 7, crypt: 0 }, tutorial: { firstPrep: true, firstAccessory: false } },
    })
  })
})

describe('run save', () => {
  it('round-trips a run in prep', () => {
    const run = inPrep()
    expect(parseRun(serialize(run))).toEqual({ ok: true, data: run })
  })

  it('converts a v1 run (no modifiers) and accepts four staging slots', () => {
    const v1: Record<string, unknown> = { ...inPrep(), version: 1 }
    delete v1.mods
    const parsed = parseRun(JSON.stringify(v1))
    expect(parsed.ok && parsed.data.mods).toEqual(NO_MODS)
    expect(parseRun(serialize({ ...inPrep(), staging: [null, null, null, null] })).ok).toBe(true)
    expect(parseRun(serialize({ ...inPrep(), staging: [null, null, null, null, null] })).ok).toBe(false)
  })

  it('rejects missing fields, unknown items and cells off the board', () => {
    const raw = JSON.parse(serialize(inPrep()))
    expect(parseRun(JSON.stringify({ ...raw, coins: undefined }))).toEqual({ ok: false, error: 'invalidShape' })
    expect(parseRun(JSON.stringify({ ...raw, pool: ['laser'] }))).toEqual({ ok: false, error: 'invalidShape' })
    expect(parseRun(JSON.stringify({ ...raw, bag: { ...raw.bag, cells: ['9,9'] } }))).toEqual({ ok: false, error: 'invalidShape' })
    expect(parseRun(JSON.stringify({ ...raw, staging: [null] }))).toEqual({ ok: false, error: 'invalidShape' })
  })

  it('rejects inherited property names as ids', () => {
    const raw = JSON.parse(serialize(inPrep()))
    expect(parseRun(JSON.stringify({ ...raw, pool: ['constructor'] }))).toEqual({ ok: false, error: 'invalidShape' })
    expect(parseRun(JSON.stringify({ ...raw, characterId: 'toString' }))).toEqual({ ok: false, error: 'invalidShape' })
    expect(parseRun(JSON.stringify({ ...raw, stageId: '__proto__' }))).toEqual({ ok: false, error: 'invalidShape' })
  })
})

describe('save edge cases', () => {
  it('rejects unknown run versions and non-object roots for both parsers', () => {
    expect(parseRun(JSON.stringify({ ...inPrep(), version: 3 }))).toEqual({ ok: false, error: 'unsupportedVersion' })
    for (const text of ['null', '[]', '5']) {
      expect(parseRun(text)).toEqual({ ok: false, error: 'unsupportedVersion' })
      expect(parseMeta(text)).toEqual({ ok: false, error: 'unsupportedVersion' })
    }
  })

  it('round-trips terminal and boss phases', () => {
    for (const phase of [{ type: 'boss' }, { type: 'won' }, { type: 'lost', reached: 6 }] as const) {
      const run = { ...inPrep(), phase }
      expect(parseRun(serialize(run))).toEqual({ ok: true, data: run })
    }
  })

  it('rejects out-of-range phase indexes', () => {
    for (const phase of [{ type: 'wave', index: 6 }, { type: 'lost', reached: 7 }]) {
      expect(parseRun(JSON.stringify({ ...inPrep(), phase }))).toEqual({ ok: false, error: 'invalidShape' })
    }
  })
})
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

  it('matches the golden offers for seed 11, squire, forest, prep 1, no rerolls', () => {
    expect(rollOffers(inPrep())).toEqual(['herb', 'whetstone', 'longsword', 'life-ring'])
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

  it('refunds half of everything paid (three quarters with the perk), rounded down', () => {
    expect(sellRefund({ uid: 'a', itemId: 'dagger', star: 1, paid: 5 }, 0.5)).toBe(2)
    expect(sellRefund({ uid: 'a', itemId: 'dagger', star: 2, paid: 8 }, 0.5)).toBe(4)
    expect(sellRefund({ uid: 'a', itemId: 'dagger', star: 2, paid: 8 }, 0.75)).toBe(6)
  })

  it('makes the first reroll of each prep free with the perk', () => {
    const run = inPrep()
    const free = { ...run, mods: { ...run.mods, freeReroll: true } }
    expect(rerollCost(free)).toBe(0)
    expect(rerollCost({ ...free, shop: { ...free.shop, rerolls: 1 } })).toBe(2)
  })
})
```

`tests/core/balance.test.ts`:
```ts
import { describe, expect, it } from 'vitest'
import { computeLoadout } from '../../src/core/bag/loadout'
import { effectiveDps, estimateWave, greedyStrategy, monoWeaponStrategy, noSpendStrategy, simulateRun, singleTargetDps } from '../../src/core/balance'
import { ITEMS, WEAPONS } from '../../src/core/data/items'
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
    const loadout = computeLoadout(newRun().bag, 'squire', newRun().mods)
    const sword = WEAPONS.longsword
    expect(effectiveDps(loadout)).toBeCloseTo((sword.damage / sword.cooldown) * sword.hits)
    expect(singleTargetDps(loadout)).toBeCloseTo(sword.damage / sword.cooldown)
  })

  it('makes later waves harder for the same loadout', () => {
    const loadout = computeLoadout(newRun().bag, 'squire', newRun().mods)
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

  it(
    'no single weapon build is below 0.5x or above 1.5x of the greedy average (forest and crypt)',
    () => {
      for (const stageId of ['forest', 'crypt'] as const) {
        const greedy = greedyRuns(stageId, ALL_UNLOCKED)
        const average = greedy.reduce((sum, r) => sum + r.finalDps, 0) / greedy.length
        const weapons = availableItems(ALL_UNLOCKED.unlocked).filter((id): id is WeaponId => ITEMS[id].kind === 'weapon')
        for (const id of weapons) {
          const mono = SEEDS.map((seed) =>
            simulateRun({ seed, characterId: 'squire', stageId, meta: ALL_UNLOCKED, strategy: monoWeaponStrategy(id) }),
          )
          const ratio = mono.reduce((sum, r) => sum + r.finalDps, 0) / mono.length / average
          expect(ratio, `${stageId}/${id}`).toBeGreaterThanOrEqual(0.5)
          expect(ratio, `${stageId}/${id}`).toBeLessThanOrEqual(1.5)
        }
      }
    },
    120_000,
  )

  it('the crypt is harder: greedy bot wins 15-60% with everything unlocked', () => {
    const wins = greedyRuns('crypt', ALL_UNLOCKED).filter((r) => r.won).length
    expect(wins).toBeGreaterThanOrEqual(8)
    expect(wins).toBeLessThanOrEqual(30)
  })
})
```

Run: `npx vitest run tests/core`
Expected: FAIL (missing exports such as `growthCost`, `runModsFor`, `settleGold`).

- [ ] **Step 2: Implement**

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
export type PerkId =
  | 'startWeapon'
  | 'stagingSlot'
  | 'startCoins'
  | 'bagCells'
  | 'freeReroll'
  | 'bossDamage'
  | 'lastStand'
  | 'accessoryBoost'
  | 'sellRate'

/** Meta progress applied to one run, fixed at run start (growth level stats and breakthrough perks). */
export interface RunMods {
  damagePct: number
  attackSpeedPct: number
  maxHp: number
  armor: number
  /** Extra % on every accessory effect. */
  accessoryPct: number
  bossDamagePct: number
  /** The first reroll of each prep is free. */
  freeReroll: boolean
  /** Fraction of the paid price returned when selling. */
  sellRate: number
  /** "한 번 버티기" still available this run. */
  lastStand: boolean
}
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
  version: 2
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
  mods: RunMods
}

export type RunCommand =
  /** `lastStandUsed`: the battle spent the run's one "한 번 버티기". */
  | { type: 'waveEnded'; coins: number; alive: boolean; lastStandUsed?: boolean }
  | { type: 'nextWave' }
  | { type: 'bossEnded'; coins: number; win: boolean }
  /** Ends the run as lost from a wave, prep or boss phase (pause menu, or an app killed mid-wave). Pays nothing. */
  | { type: 'abandon' }
  | { type: 'buy'; slot: number }
  | { type: 'sell'; uid: string }
  | { type: 'reroll' }
  /**
   * Moves an item (staging or bag) onto the bag. For normal placement `(x, y)` is the item's
   * top-left anchor cell. When dropped on an equal weapon, `(x, y)` is the target cell that
   * triggers the merge.
   */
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
  | 'invalidAmount'
  | 'notEnoughGold'
  | 'levelCapped'
  | 'levelTooLow'
  | 'alreadyOwned'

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
  version: 2
  stars: number
  gold: number
  /** Growth level 0..GROWTH_MAX, bought with gold. */
  level: number
  /** Breakthrough perks bought with stars. */
  perks: PerkId[]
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
  /** Gold settled at the end: coins left + item value (full on a clear, half on a loss). */
  gold: number
}

export type MetaCommand =
  | { type: 'runFinished'; summary: RunSummary }
  | { type: 'levelUp' }
  | { type: 'buyPerk'; id: PerkId }
  | { type: 'tutorialSeen'; key: 'firstPrep' | 'firstAccessory' }

export type MetaEvent =
  | { type: 'starsChanged'; delta: number }
  | { type: 'unlocked'; id: UnlockId }
  | { type: 'goldChanged'; delta: number }
  | { type: 'leveledUp'; level: number }
  | { type: 'perkBought'; id: PerkId }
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
/** With the "대기칸 +1" perk. */
export const STAGING_SLOTS_MAX = 4
export const SHOP_SLOTS = 4
export const WAVE_COUNT = 5
/** `reached` value meaning "got to the boss"; a cleared stage records BOSS_REACHED + 1. */
export const BOSS_REACHED = 6
export const BOSS_TIME_LIMIT = 90
export const BASE_MOVE_SPEED = 80
export const BASE_MAGNET_RADIUS = 40
export const SHOP_WEIGHTS = { weapon: 0.55, accessory: 0.35, bagPiece: 0.1 } as const
```

`src/core/data/meta.ts`:
```ts
import type { ItemId, MetaState, PerkId, RunMods, UnlockId } from '../types'

export const BASE_START_COINS = 5
export const CLEAR_BONUS_STARS = 10

// --- growth levels (gold) -----------------------------------------------------

export const GROWTH_MAX = 40
/** Levels where growth stops until a breakthrough perk of that tier is bought. */
export const GROWTH_CAPS: readonly number[] = [10, 20, 30]

/** Gold to go from level L−1 to L (L ≥ 1). */
export function growthCost(level: number): number {
  return Math.round(30 * 1.18 ** (level - 1))
}

export type GrowthStat = 'damagePct' | 'maxHp' | 'attackSpeedPct' | 'armor'

/** Levels raise these in turn: level 1 damage, 2 HP, 3 attack speed, 4 armor, 5 damage … */
export const GROWTH_STATS: readonly { stat: GrowthStat; name: string; perLevel: number; unit: string }[] = [
  { stat: 'damagePct', name: '공격력', perLevel: 2, unit: '%' },
  { stat: 'maxHp', name: '최대 체력', perLevel: 4, unit: '' },
  { stat: 'attackSpeedPct', name: '공격속도', perLevel: 1.5, unit: '%' },
  { stat: 'armor', name: '방어', perLevel: 0.5, unit: '' },
]

export const growthStatOf = (level: number) => GROWTH_STATS[(level - 1) % GROWTH_STATS.length] ?? GROWTH_STATS[0]

/** Sum of all growth stats up to `level`. */
export function growthTotals(level: number): Record<GrowthStat, number> {
  const totals: Record<GrowthStat, number> = { damagePct: 0, maxHp: 0, attackSpeedPct: 0, armor: 0 }
  for (let l = 1; l <= level; l++) {
    const s = growthStatOf(l)
    if (s) totals[s.stat] += s.perLevel
  }
  return totals
}

// --- breakthrough perks (stars) -------------------------------------------------

export interface PerkDef {
  id: PerkId
  /** 1, 2 or 3: needs growth level GROWTH_CAPS[tier − 1]; the first perk bought in a tier lifts that cap. */
  tier: 1 | 2 | 3
  name: string
  description: string
}

export const PERK_COST: Readonly<Record<1 | 2 | 3, number>> = { 1: 15, 2: 30, 3: 50 }

export const PERKS: readonly PerkDef[] = [
  { id: 'startWeapon', tier: 1, name: '추가 시작 무기', description: '해금한 무기 하나를 골라 더 들고 시작' },
  { id: 'stagingSlot', tier: 1, name: '대기칸 +1', description: '대기칸 3칸 → 4칸' },
  { id: 'startCoins', tier: 1, name: '시작 코인 +10', description: '판을 코인 15개로 시작' },
  { id: 'bagCells', tier: 2, name: '시작 가방 +2칸', description: '가방 오른쪽 위에 2칸 추가' },
  { id: 'freeReroll', tier: 2, name: '무료 새로고침', description: '정비마다 첫 새로고침 무료' },
  { id: 'bossDamage', tier: 2, name: '보스 사냥꾼', description: '보스에게 주는 피해 +20%' },
  { id: 'lastStand', tier: 3, name: '한 번 버티기', description: '판마다 1회, 쓰러질 피해를 받아도 체력 1로 버팀' },
  { id: 'accessoryBoost', tier: 3, name: '장신구 강화', description: '모든 장신구 효과 +20%' },
  { id: 'sellRate', tier: 3, name: '좋은 흥정', description: '판매 가격 50% → 75%' },
]

export const perkDef = (id: PerkId): PerkDef => PERKS.find((p) => p.id === id) ?? (PERKS[0] as PerkDef)

/** Highest growth level reachable with these perks: 10, then +10 for each tier opened, up to GROWTH_MAX. */
export function growthCap(perks: readonly PerkId[]): number {
  let cap = GROWTH_CAPS[0] ?? GROWTH_MAX
  for (let tier = 1; tier <= GROWTH_CAPS.length; tier++) {
    if (!perks.some((p) => perkDef(p).tier === tier)) break
    cap = GROWTH_CAPS[tier] ?? GROWTH_MAX
  }
  return cap
}

/** Everything the meta progress changes inside one run, fixed when the run starts. */
export function runModsFor(meta: Pick<MetaState, 'level' | 'perks'>): RunMods {
  const g = growthTotals(meta.level)
  const has = (id: PerkId) => meta.perks.includes(id)
  return {
    damagePct: g.damagePct,
    attackSpeedPct: g.attackSpeedPct,
    maxHp: g.maxHp,
    armor: g.armor,
    accessoryPct: has('accessoryBoost') ? 20 : 0,
    bossDamagePct: has('bossDamage') ? 20 : 0,
    freeReroll: has('freeReroll'),
    sellRate: has('sellRate') ? 0.75 : 0.5,
    lastStand: has('lastStand'),
  }
}

export const NO_MODS: RunMods = runModsFor({ level: 0, perks: [] })

// --- unlocks -------------------------------------------------------------------

/** Items that start locked; everything else is in the shop pool from the first run. */
export const LOCKED_ITEMS: Readonly<Partial<Record<UnlockId, ItemId>>> = {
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

/** v1 saves: stars spent on the removed upgrades (level n cost 5 + 10 + … + 5n per upgrade) are refunded. */
export function refundV1Upgrades(upgrades: Record<string, number>): number {
  return Object.values(upgrades).reduce((sum, n) => sum + (5 * n * (n + 1)) / 2, 0)
}
```

`src/core/meta.ts`:
```ts
import { BOSS_REACHED } from './constants'
import { CLEAR_BONUS_STARS, GROWTH_MAX, PERK_COST, growthCap, growthCost, perkDef, GROWTH_CAPS } from './data/meta'
import type { MetaCommand, MetaEvent, MetaState, PerkId, RejectReason, Result, RunSummary, UnlockId } from './types'

export function createMeta(): MetaState {
  return {
    version: 2,
    stars: 0,
    gold: 0,
    level: 0,
    perks: [],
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
    case 'levelUp':
      return levelUp(state, events)
    case 'buyPerk':
      return buyPerk(state, command.id, events)
    case 'tutorialSeen':
      state.tutorial[command.key] = true
      return null
  }
}

function finishRun(state: MetaState, summary: RunSummary, events: MetaEvent[]): void {
  const stars = starsFor(summary)
  state.stars += stars
  events.push({ type: 'starsChanged', delta: stars })
  if (summary.gold > 0) {
    state.gold += summary.gold
    events.push({ type: 'goldChanged', delta: summary.gold })
  }
  const record = summary.won ? BOSS_REACHED + 1 : summary.reached
  state.best[summary.stageId] = Math.max(state.best[summary.stageId], record)
  for (const id of unlocksFor(summary)) {
    if (state.unlocked.includes(id)) continue
    state.unlocked.push(id)
    events.push({ type: 'unlocked', id })
  }
}

function levelUp(state: MetaState, events: MetaEvent[]): RejectReason | null {
  if (state.level >= GROWTH_MAX) return 'maxLevel'
  if (state.level >= growthCap(state.perks)) return 'levelCapped'
  const cost = growthCost(state.level + 1)
  if (state.gold < cost) return 'notEnoughGold'
  state.gold -= cost
  state.level += 1
  events.push({ type: 'goldChanged', delta: -cost })
  events.push({ type: 'leveledUp', level: state.level })
  return null
}

/** Breakthrough perks need the growth level of their tier's cap (10 / 20 / 30). */
export function perkRequiredLevel(id: PerkId): number {
  return GROWTH_CAPS[perkDef(id).tier - 1] ?? GROWTH_MAX
}

function buyPerk(state: MetaState, id: PerkId, events: MetaEvent[]): RejectReason | null {
  if (state.perks.includes(id)) return 'alreadyOwned'
  if (state.level < perkRequiredLevel(id)) return 'levelTooLow'
  const cost = PERK_COST[perkDef(id).tier]
  if (state.stars < cost) return 'notEnoughStars'
  state.stars -= cost
  state.perks.push(id)
  events.push({ type: 'starsChanged', delta: -cost })
  events.push({ type: 'perkBought', id })
  return null
}
```

`src/core/save.ts`:
```ts
import { BOARD_H, BOARD_W, STAGING_SLOTS, STAGING_SLOTS_MAX } from './constants'
import { CHARACTERS } from './data/characters'
import { isItemId } from './data/items'
import { GROWTH_MAX, NO_MODS, PERKS, UNLOCKS, refundV1Upgrades } from './data/meta'
import { STAGES } from './data/stages'
import type { MetaState, PerkId, RunState, UnlockId } from './types'

/** Current layout of both saves; v1 saves are converted on load. */
export const SAVE_VERSION = 2
export type ParseError = 'invalidJson' | 'unsupportedVersion' | 'invalidShape'
export type Parsed<T> = { ok: true; data: T } | { ok: false; error: ParseError }

const UNLOCK_IDS: readonly UnlockId[] = UNLOCKS.map((u) => u.id)
const PERK_IDS: readonly PerkId[] = PERKS.map((p) => p.id)

export function serialize(data: MetaState | RunState): string {
  return JSON.stringify(data)
}

/**
 * v1 meta → v2: the star upgrades are gone, so the stars spent on them come back; gold and growth start at 0.
 * Anything not shaped like v1 is returned unchanged for the shape check to judge.
 */
export function migrateMeta(raw: unknown): unknown | null {
  if (!isRecord(raw)) return null
  if (raw.version === SAVE_VERSION) return raw
  if (raw.version !== 1) return null
  const { upgrades, ...rest } = raw
  const refund = isRecord(upgrades) ? refundV1Upgrades(upgrades as Record<string, number>) : 0
  return { ...rest, version: 2, stars: (isInt(raw.stars) ? raw.stars : 0) + refund, gold: 0, level: 0, perks: [] }
}

/** v1 run → v2: runs saved before meta progress had no modifiers. */
export function migrateRun(raw: unknown): unknown | null {
  if (!isRecord(raw)) return null
  if (raw.version === SAVE_VERSION) return raw
  if (raw.version !== 1) return null
  return { ...raw, version: 2, mods: NO_MODS }
}

export function parseMeta(text: string): Parsed<MetaState> {
  return parseWith(text, migrateMeta, isMetaState)
}

export function parseRun(text: string): Parsed<RunState> {
  return parseWith(text, migrateRun, isRunState)
}

function parseWith<T>(text: string, migrate: (raw: unknown) => unknown | null, guard: (v: unknown) => v is T): Parsed<T> {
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
  const { perks, best, tutorial, unlocked } = v
  return (
    v.version === 2 &&
    isInt(v.stars) &&
    v.stars >= 0 &&
    isInt(v.gold) &&
    v.gold >= 0 &&
    inRange(v.level, 0, GROWTH_MAX) &&
    Array.isArray(perks) &&
    perks.every((id) => PERK_IDS.includes(id)) &&
    new Set(perks).size === perks.length &&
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
    v.version === 2 &&
    isInt(v.seed) &&
    typeof v.characterId === 'string' &&
    Object.hasOwn(CHARACTERS, v.characterId) &&
    typeof v.stageId === 'string' &&
    Object.hasOwn(STAGES, v.stageId) &&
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
    staging.length >= STAGING_SLOTS &&
    staging.length <= STAGING_SLOTS_MAX &&
    staging.every((s) => s === null || isOwned(s)) &&
    isRecord(shop) &&
    Array.isArray(shop.offers) &&
    shop.offers.every((o) => o === null || (typeof o === 'string' && isItemId(o))) &&
    isInt(shop.rerolls) &&
    isInt(v.bagPiecesBought) &&
    isInt(v.nextUid) &&
    isInt(v.coinsEarned) &&
    isStar(v.bestStar) &&
    isMods(v.mods)
  )
}

function isMods(v: unknown): boolean {
  if (!isRecord(v)) return false
  const num = (k: string) => typeof v[k] === 'number' && Number.isFinite(v[k]) && (v[k] as number) >= 0
  return (
    ['damagePct', 'attackSpeedPct', 'maxHp', 'armor', 'accessoryPct', 'bossDamagePct'].every(num) &&
    typeof v.freeReroll === 'boolean' &&
    typeof v.sellRate === 'number' &&
    v.sellRate > 0 &&
    v.sellRate <= 1 &&
    typeof v.lastStand === 'boolean'
  )
}
```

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

/** 1, 2, 3 … coins per prep; with the "무료 새로고침" perk the first one costs nothing. */
export function rerollCost(run: RunState): number {
  return run.mods.freeReroll && run.shop.rerolls === 0 ? 0 : 1 + run.shop.rerolls
}

/** Half the paid price (three quarters with the "좋은 흥정" perk). */
export function sellRefund(item: OwnedItem, sellRate: number): number {
  return Math.floor(item.paid * sellRate)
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
import { BOSS_REACHED, STAGING_SLOTS, STAGING_SLOTS_MAX, WAVE_COUNT } from './constants'
import { CHARACTERS } from './data/characters'
import { ITEMS, WEAPONS } from './data/items'
import { BASE_START_COINS, LOCKED_ITEMS, runModsFor } from './data/meta'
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
  RunSummary,
  StageId,
  UnlockId,
  WeaponId,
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

export interface RunOptions {
  seed: number
  characterId: CharacterId
  stageId: StageId
  meta: MetaState
  /** With the "추가 시작 무기" perk: an unlocked weapon to start with as well. */
  startWeapon?: WeaponId | null
}

export function createRun(options: RunOptions): RunState {
  const { meta } = options
  const character = CHARACTERS[options.characterId]
  const bag = createBag(character.bag.w, character.bag.h)
  // "시작 가방 +2칸": two cells right of the top two rows.
  if (meta.perks.includes('bagCells')) bag.cells.push(cellKey(character.bag.w, 0), cellKey(character.bag.w, 1))
  let nextUid = 1
  for (const start of character.start) {
    const def = ITEMS[start.itemId]
    const price = def.kind === 'bagPiece' ? def.basePrice : def.price
    bag.items.push({ uid: `i${nextUid++}`, itemId: start.itemId, star: 1, paid: price, x: start.x, y: start.y, rot: start.rot })
  }
  const staging = Array<OwnedItem | null>(meta.perks.includes('stagingSlot') ? STAGING_SLOTS_MAX : STAGING_SLOTS).fill(null)
  const extra = meta.perks.includes('startWeapon') ? options.startWeapon : null
  const pool = availableItems(meta.unlocked)
  if (extra && pool.includes(extra)) {
    const owned: OwnedItem = { uid: `i${nextUid++}`, itemId: extra, star: 1, paid: WEAPONS[extra].price }
    const spot = firstFit(bag, extra)
    if (spot) bag.items.push({ ...owned, ...spot })
    else staging[0] = owned
  }
  return {
    version: 2,
    seed: options.seed >>> 0,
    characterId: options.characterId,
    stageId: options.stageId,
    pool,
    phase: { type: 'wave', index: 1 },
    coins: BASE_START_COINS + (meta.perks.includes('startCoins') ? 10 : 0),
    bag,
    staging,
    shop: { offers: [], rerolls: 0 },
    bagPiecesBought: 0,
    nextUid,
    coinsEarned: 0,
    bestStar: 1,
    mods: runModsFor(meta),
  }
}

/** First spot (row by row, upright then turned) where the item fits in the bag, or null. */
function firstFit(bag: RunState['bag'], itemId: ItemId): { x: number; y: number; rot: Rotation } | null {
  for (const rot of [0, 1] as Rotation[]) {
    for (let y = 0; y < 8; y++) for (let x = 0; x < 8; x++) if (!checkItemPlacement(bag, itemId, x, y, rot)) return { x, y, rot }
  }
  return null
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
      return waveEnded(state, command.coins, command.alive, command.lastStandUsed === true, events)
    case 'nextWave':
      return nextWave(state, events)
    case 'bossEnded':
      return bossEnded(state, command.coins, command.win, events)
    case 'abandon':
      return abandon(state, events)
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
  const total = raw + Math.floor(raw * coinBonusOf(state.bag, state.mods.accessoryPct))
  state.coinsEarned += total
  addCoins(state, total, events)
}

const isValidCoins = (coins: number): boolean => Number.isInteger(coins) && coins >= 0

/** Settlement data for a finished run (won or lost); null while the run is still going. */
export function summarizeRun(run: RunState): RunSummary | null {
  const { phase } = run
  if (phase.type !== 'won' && phase.type !== 'lost') return null
  return {
    stageId: run.stageId,
    won: phase.type === 'won',
    reached: phase.type === 'won' ? BOSS_REACHED : phase.reached,
    coinsEarned: run.coinsEarned,
    bestStar: run.bestStar,
    gold: settleGold(run, phase.type === 'won'),
  }
}

/** Coins left + the price paid for every item kept (all of it on a clear, half on a loss). Bag pieces are spent. */
export function settleGold(run: RunState, won: boolean): number {
  const owned = [...run.bag.items, ...run.staging.filter((s): s is OwnedItem => s !== null)]
  const value = owned.reduce((sum, item) => sum + item.paid, 0)
  return run.coins + (won ? value : Math.floor(value * 0.5))
}

function waveEnded(state: RunState, coins: number, alive: boolean, lastStandUsed: boolean, events: RunEvent[]): RejectReason | null {
  if (state.phase.type !== 'wave') return 'wrongPhase'
  if (!isValidCoins(coins)) return 'invalidAmount'
  if (lastStandUsed) state.mods.lastStand = false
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
  if (!isValidCoins(coins)) return 'invalidAmount'
  if (win) earn(state, coins, events)
  setPhase(state, win ? { type: 'won' } : { type: 'lost', reached: BOSS_REACHED }, events)
  return null
}

function abandon(state: RunState, events: RunEvent[]): RejectReason | null {
  const { phase } = state
  if (phase.type === 'won' || phase.type === 'lost') return 'wrongPhase'
  setPhase(state, { type: 'lost', reached: phase.type === 'boss' ? BOSS_REACHED : phase.index }, events)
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
  const refund = sellRefund(found.item, state.mods.sellRate)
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
    ITEMS[src.itemId].kind !== 'bagPiece'
  ) {
    remove(state, found)
    target.star = (target.star + 1) as 2 | 3
    target.paid += src.paid
    // bestStar feeds the "무기 ★3" unlock, so only weapons count.
    if (ITEMS[target.itemId].kind === 'weapon' && target.star > state.bestStar) state.bestStar = target.star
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

`src/core/bag/loadout.ts`:
```ts
import { BASE_MAGNET_RADIUS, BASE_MOVE_SPEED } from '../constants'
import { CHARACTERS } from '../data/characters'
import { ITEMS, STAR_DAMAGE, type WeaponPattern } from '../data/items'
import type { BagState, CharacterId, RunMods, Star, WeaponId } from '../types'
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
  /**
   * Extra coin fraction, e.g. 0.2 = +20%. Display only: battle must report raw coins and core
   * applies the bonus in `waveEnded` / `bossEnded`.
   */
  coinBonus: number
  /** Extra damage against the boss (%). */
  bossDamagePct: number
  /** "한 번 버티기" available in this battle. */
  lastStand: boolean
}

export interface Loadout {
  weapons: WeaponLoadout[]
  player: PlayerLoadout
}

/** Accessory effect multiplier: its star, plus the "장신구 강화" perk. */
const accessoryPower = (star: Star, accessoryPct: number): number => STAR_DAMAGE[star] * (1 + accessoryPct / 100)

export function coinBonusOf(bag: BagState, accessoryPct = 0): number {
  let pct = 0
  for (const item of bag.items) {
    const def = ITEMS[item.itemId]
    if (def.kind === 'accessory' && def.effect.scope === 'global' && def.effect.kind === 'coinPct') pct += def.effect.value * accessoryPower(item.star, accessoryPct)
  }
  return pct / 100
}

/** The battle loadout of a bag, with the run's meta modifiers (growth level stats and perks). */
export function computeLoadout(bag: BagState, characterId: CharacterId, mods: RunMods): Loadout {
  const character = CHARACTERS[characterId]
  const player: PlayerLoadout = {
    maxHp: character.maxHp + mods.maxHp,
    armor: mods.armor,
    regen: 0,
    moveSpeed: BASE_MOVE_SPEED * (character.speedPct / 100),
    magnetRadius: BASE_MAGNET_RADIUS,
    coinBonus: coinBonusOf(bag, mods.accessoryPct),
    bossDamagePct: mods.bossDamagePct,
    lastStand: mods.lastStand,
  }
  for (const item of bag.items) {
    const def = ITEMS[item.itemId]
    if (def.kind !== 'accessory' || def.effect.scope !== 'global') continue
    const { kind } = def.effect
    const value = def.effect.value * accessoryPower(item.star, mods.accessoryPct)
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
      const power = accessoryPower(other.star, mods.accessoryPct)
      if (effect.kind === 'damagePct') damagePct += effect.value * power
      else if (effect.kind === 'attackSpeedPct') speedPct += effect.value * power
      else if (!burn || effect.dps * power > burn.dps) burn = { dps: effect.dps * power, duration: effect.duration }
    }
    weapons.push({
      uid: item.uid,
      weaponId: def.id,
      star: item.star,
      damage: def.damage * STAR_DAMAGE[item.star] * (1 + damagePct / 100) * (1 + mods.damagePct / 100),
      cooldown: def.cooldown / (1 + speedPct / 100) / (1 + mods.attackSpeedPct / 100),
      range: def.range,
      pattern: def.pattern,
      hits: def.hits,
      burn,
    })
  }
  return { weapons, player }
}
```

`src/core/balance.ts`:
```ts
import { checkBagPiecePlacement, checkItemPlacement, freeCellCount, itemAt } from './bag/grid'
import { computeLoadout, type Loadout } from './bag/loadout'
import { BOARD_H, BOARD_W, BOSS_REACHED, BOSS_TIME_LIMIT, WAVE_COUNT } from './constants'
import { ITEMS } from './data/items'
import { STAGES, type SpawnRule, type StageDef } from './data/stages'
import { applyRun, createRun, summarizeRun } from './run'
import { priceOf, rerollCost, rollOffers } from './shop'
import type { CharacterId, ItemId, MetaState, Rotation, RunCommand, RunState, StageId, WeaponId } from './types'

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
    coinWeighted += enemy.coinChance * enemy.coinAmount * rate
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
  if (!boss) throw new Error(`Bad boss data in ${stageId}`)
  const seconds = stage.boss.hp / Math.max(singleTargetDps(loadout), 0.001)
  const fight = Math.min(seconds, BOSS_TIME_LIMIT)
  const minions = pressure(stage, stage.boss.minions, stage.boss.minionHpMult, fight, loadout)
  const bossDamage = MODEL.BOSS_HIT_RATE * Math.max(1, boss.damage - loadout.player.armor) * fight
  const damageTaken = minions.damageTaken + bossDamage
  const alive = damageTaken < loadout.player.maxHp && seconds <= BOSS_TIME_LIMIT
  return { ...minions, alive, damageTaken, seconds }
}

// ---------------------------------------------------------------------------
// Bots: drive the real run reducer with the estimate model standing in for combat.

/** A prep decision maker for the simulation; meta progress reaches it through `run.mods`. */
export type Strategy = (run: RunState) => RunState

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
  const loadoutOf = (r: RunState) => computeLoadout(r.bag, r.characterId, r.mods)
  for (let guard = 0; guard < 50; guard++) {
    const phase = run.phase
    if (phase.type === 'wave') {
      const est = estimateWave(run.stageId, phase.index, loadoutOf(run))
      run = applyRun(run, { type: 'waveEnded', coins: est.coins, alive: est.alive }).state
    } else if (phase.type === 'prep') {
      run = options.strategy(run)
      run = applyRun(run, { type: 'nextWave' }).state
    } else if (phase.type === 'boss') {
      const est = estimateBoss(run.stageId, loadoutOf(run))
      run = applyRun(run, { type: 'bossEnded', coins: est.coins, win: est.alive }).state
    } else {
      break
    }
  }
  const summary = summarizeRun(run)
  return {
    won: summary?.won ?? false,
    reached: summary?.reached ?? BOSS_REACHED,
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
function score(run: RunState, nextWave: number): number {
  const loadout = computeLoadout(run.bag, run.characterId, run.mods)
  const est = nextWave <= WAVE_COUNT ? estimateWave(run.stageId, nextWave, loadout) : estimateBoss(run.stageId, loadout)
  const margin = Math.max(-1, Math.min(1, (loadout.player.maxHp - est.damageTaken) / loadout.player.maxHp))
  return effectiveDps(loadout) * (1.5 + margin)
}

function bestPlacement(run: RunState, uid: string, nextWave: number): RunState | null {
  let best: RunState | null = null
  let bestScore = Number.NEGATIVE_INFINITY
  for (const command of placements(run, uid)) {
    const next = applyRun(run, command).state
    const s = score(next, nextWave)
    if (s > bestScore) {
      best = next
      bestScore = s
    }
  }
  return best
}

/** Buys whatever raises the score most per coin; expands the bag when it is nearly full. */
export function greedyStrategy(filter: (itemId: ItemId) => boolean = () => true): Strategy {
  return (start) => {
    let run = start
    const nextWave = run.phase.type === 'prep' ? run.phase.index + 1 : WAVE_COUNT + 1
    for (let step = 0; step < 30; step++) {
      const base = score(run, nextWave)
      let choice: RunState | null = null
      let choiceValue = 0
      run.shop.offers.forEach((itemId, slot) => {
        if (!itemId || !filter(itemId) || priceOf(run, itemId) > run.coins) return
        const bought = applyRun(run, { type: 'buy', slot })
        const boughtEvent = bought.events.find((e) => e.type === 'bought')
        if (!boughtEvent || boughtEvent.type !== 'bought') return
        const placed = bestPlacement(bought.state, boughtEvent.uid, nextWave)
        if (!placed) return
        const value =
          itemId === 'bag-piece'
            ? freeCellCount(run.bag) < 2
              ? Number.MAX_SAFE_INTEGER
              : 0
            : (score(placed, nextWave) - base) / priceOf(run, itemId)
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

/** Greedy buyer that may only ever see (and buy) one weapon; accessories and bag pieces stay allowed. */
export function monoWeaponStrategy(weaponId: WeaponId): Strategy {
  const greedy = greedyStrategy((item) => item === weaponId || ITEMS[item].kind !== 'weapon')
  return (start) => {
    const pool = [weaponId, ...start.pool.filter((id) => ITEMS[id].kind === 'accessory')]
    const restricted: RunState = { ...start, pool }
    const run: RunState = { ...restricted, shop: { ...start.shop, offers: rollOffers(restricted) } }
    return greedy(run)
  }
}

export const noSpendStrategy: Strategy = (run) => run
```

- [ ] **Step 3: Verify and commit**

Run: `npx vitest run tests/core`
Expected: all pass, including the balance simulation. Other folders do not typecheck yet (Task 3).

```bash
git add src/core tests/core
git commit -m "feat(core): gold growth levels, star breakthrough perks, gold settlement and run modifiers (saves v2)"
```

---

### Task 2: Battle — boss damage perk and the run's last stand

**Files:** `src/battle/player.ts`, `src/battle/result.ts`, `src/game/combat/world.ts`, `src/game/scenes/BattleScene.ts`, `src/game/dev/devBattle.ts`, `tests/battle/player.test.ts`.

**Interfaces:**
- Consumes: Task 1 `PlayerLoadout.bossDamagePct` / `lastStand`, `NO_MODS`, `RunCommand.waveEnded.lastStandUsed`.
- Produces:
  - `PlayerState.lastStand` / `lastStandUsed`: `hurt` turns the first lethal hit into 1 HP.
  - `BattleResult.cleared.lastStandUsed?`, which `toRunCommand` passes on.
  - `BattleWorld` option `bossDamagePct`.
  - `floatNumber` option `label`.
  - BattleScene:
    - shows "버티기!" once
    - reports `lastStandUsed` when a round is cleared
    - resets the shown flag on `init`

- [ ] **Step 1: Write the test**

`tests/battle/player.test.ts`:
```ts
import { describe, expect, it } from 'vitest'
import { PLAYER_IFRAMES } from '../../src/battle/constants'
import { createPlayerState, hurt, isDead, mitigated, tickPlayer } from '../../src/battle/player'
import { applyBurn, tickBurn, tickCooldown } from '../../src/battle/status'

const loadout = { maxHp: 100, armor: 3, regen: 1, moveSpeed: 80, magnetRadius: 40, coinBonus: 0, bossDamagePct: 0, lastStand: false }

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

  it('"한 번 버티기" turns the first lethal hit into 1 HP, once', () => {
    const p = createPlayerState({ ...loadout, lastStand: true })
    p.hp = 5
    hurt(p, 20)
    expect(p).toMatchObject({ hp: 1, lastStand: false, lastStandUsed: true })
    tickPlayer(p, PLAYER_IFRAMES)
    hurt(p, 20)
    expect(isDead(p)).toBe(true)
  })
})
```

Run: `npx vitest run tests/battle/player.test.ts`
Expected: FAIL (last stand not implemented).

- [ ] **Step 2: Implement**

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
  /** "한 번 버티기" still available; `lastStandUsed` records that it fired. */
  lastStand: boolean
  lastStandUsed: boolean
}

export function createPlayerState(player: PlayerLoadout): PlayerState {
  return { hp: player.maxHp, maxHp: player.maxHp, armor: player.armor, regen: player.regen, iframes: 0, lastStand: player.lastStand, lastStandUsed: false }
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
  // "한 번 버티기": the first lethal hit of the run leaves 1 HP instead.
  if (state.hp <= 0 && state.lastStand) {
    state.hp = 1
    state.lastStand = false
    state.lastStandUsed = true
  }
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

`src/battle/result.ts`:
```ts
import type { RunCommand } from '../core/types'
import type { Round } from './enemies'

/** What a battle reports back. Coins are raw (core adds the lucky pendant bonus). */
/** `lastStandUsed`: the player survived a lethal hit with the run's one "한 번 버티기" this round. */
export type BattleResult = { kind: 'cleared'; coins: number; lastStandUsed?: boolean } | { kind: 'died' } | { kind: 'abandoned' }

/** Converts a battle outcome into the run command that records it. Losses report 0 coins. */
export function toRunCommand(round: Round, result: BattleResult): RunCommand {
  if (result.kind === 'abandoned') return { type: 'abandon' }
  const won = result.kind === 'cleared'
  const coins = result.kind === 'cleared' ? result.coins : 0
  if (round.kind === 'boss') return { type: 'bossEnded', coins, win: won }
  const lastStandUsed = result.kind === 'cleared' && result.lastStandUsed === true
  return lastStandUsed ? { type: 'waveEnded', coins, alive: won, lastStandUsed } : { type: 'waveEnded', coins, alive: won }
}
```

`src/game/combat/world.ts`:
```ts
import Phaser from 'phaser'
import { COIN_MAGNET_SPEED, COIN_PICKUP_RADIUS, DEMON_VOLLEY_BULLETS, DEMON_VOLLEY_EVERY, ENEMY_BULLET_SPEED, ENEMY_RADIUS, ENEMY_SEPARATION, EXPLOSION_RADIUS, NECROMANCER_FIRE_EVERY, NECROMANCER_KEEP_DISTANCE, PLAYER_RADIUS, SLIME_SPLIT_COUNT, SPAWN_MARGIN, SLIME_SPLIT_THRESHOLDS, SPIN_HIT_COOLDOWN } from '../../battle/constants'
import { coinDrop, crossedThresholds, enemyStats, type EnemyStats, type Round } from '../../battle/enemies'
import { isFarFromView, pointOutside, sideAhead, type Side, type ViewRect } from '../../battle/field'
import { chainTargets, dist2, inCone, inLine, nearestIndex, radialAngles, withinRadius, type Point } from '../../battle/geometry'
import { damageTier, hitStopFor, type DamageTier } from '../../battle/impact'
import { NO_KNOCK, addKnock, knockFrom, stepKnock, type Knock } from '../../battle/knockback'
import { hurt, type PlayerState } from '../../battle/player'
import { applyBurn, tickBurn, type Burn } from '../../battle/status'
import type { EnemyId } from '../../core/data/stages'
import type { StageId } from '../../core/types'
import { ENEMY_ART } from '../assets'
import { COLORS } from '../view'
import { DEPTH, entityDepth } from '../depth'

export interface Enemy {
  sprite: Phaser.GameObjects.Sprite
  stats: EnemyStats
  hp: number
  burn: Burn | null
  radius: number
  fireTimer: number
  lastSpinHit: number
  knock: Knock
  /** Art scale; the sprite's own scale changes while it squashes. */
  baseScale: number
  squashing: boolean
}

/** How a hit looks: spark colour and count, where it came from (knockback direction) and how hard it pushes. */
export interface HitStyle {
  color?: number
  /** Sparks for this hit; area weapons pass 0 because their own effect already shows the hit. */
  sparks?: number
  from?: Point
  knock?: number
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
  /** Spark colour for its hits. */
  color?: number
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
/** Enemy damage numbers by tier: bigger and warmer for big hits; the top tier pops in. */
const NUMBER_STYLE: Readonly<Record<DamageTier, { size: number; color: string; pop: boolean }>> = {
  0: { size: 8, color: '#ffffff', pop: false },
  1: { size: 10, color: '#ffcd75', pop: false },
  2: { size: 12, color: '#ef7d57', pop: true },
}
/** Default hit sparks per hit, and at most this many new sparks per frame so crowds stay readable. */
const SPARKS_PER_HIT = 3
const MAX_SPARKS_PER_FRAME = 18
/** Death bursts: particles per kill (bosses get a big one), and at most this many bursts per frame. */
const DEATH_PARTICLES = 8
const BOSS_DEATH_PARTICLES = 48
const MAX_DEATH_BURSTS_PER_FRAME = 5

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
  private sparks: Phaser.GameObjects.Particles.ParticleEmitter
  private sparksThisFrame = 0
  private deaths: Phaser.GameObjects.Particles.ParticleEmitter
  private deathsThisFrame = 0
  /** Player position from the last update: the default knockback source. */
  private lastPlayer: Point = { x: 0, y: 0 }
  /** Raw coins picked up this round. */
  collected = 0
  bossDefeated = false

  private readonly scene: Phaser.Scene
  private readonly stageId: StageId
  private readonly round: Round
  private readonly rand: () => number
  private readonly player: PlayerState
  private readonly magnetRadius: number
  /** Called with the damage actually taken (after armor; i-frame blocks are skipped) and where it came from. */
  private readonly onPlayerHit: (damage: number, from: Point) => void
  private readonly onImpact: (seconds: number, force: boolean) => void
  private readonly bossDamagePct: number

  constructor(options: {
    scene: Phaser.Scene
    stageId: StageId
    round: Round
    rand: () => number
    player: PlayerState
    magnetRadius: number
    onPlayerHit?: (damage: number, from: Point) => void
    /** Asks for a short freeze (hit-stop); `force` skips the cooldown. */
    onImpact?: (seconds: number, force: boolean) => void
    /** Extra damage against the boss (%), from the "보스 사냥꾼" perk. */
    bossDamagePct?: number
  }) {
    this.scene = options.scene
    this.stageId = options.stageId
    this.round = options.round
    this.rand = options.rand
    this.player = options.player
    this.magnetRadius = options.magnetRadius
    this.onPlayerHit = options.onPlayerHit ?? (() => undefined)
    this.onImpact = options.onImpact ?? (() => undefined)
    this.bossDamagePct = options.bossDamagePct ?? 0
    if (!this.scene.textures.exists('spark')) {
      const g = this.scene.make.graphics({}, false)
      g.fillStyle(0xffffff).fillRect(0, 0, 2, 2).generateTexture('spark', 2, 2)
      g.destroy()
    }
    this.sparks = this.scene.add
      .particles(0, 0, 'spark', { speed: { min: 50, max: 130 }, lifespan: 260, scale: { start: 1.5, end: 0 }, emitting: false, maxParticles: 500 })
      .setDepth(DEPTH.weaponFx)
    this.deaths = this.scene.add
      .particles(0, 0, 'spark', { speed: { min: 25, max: 110 }, lifespan: 380, scale: { start: 2, end: 0 }, emitting: false, maxParticles: 600 })
      .setDepth(DEPTH.weaponFx)
  }

  // --- spawning -------------------------------------------------------------

  spawnEnemy(enemyId: EnemyId, x: number, y: number): Enemy {
    const stats = enemyStats(this.stageId, this.round, enemyId)
    const art = ENEMY_ART[enemyId]
    const sprite = this.scene.add.sprite(x, y, `${art.anim}_f0`).setScale(art.scale).play(art.anim).setDepth(entityDepth(y))
    const enemy: Enemy = {
      sprite, stats, hp: stats.maxHp, burn: null, radius: art.radius, fireTimer: 1 + this.rand(), lastSpinHit: -Infinity,
      knock: NO_KNOCK, baseScale: art.scale, squashing: false,
    }
    this.enemies.push(enemy)
    return enemy
  }

  /** A point just outside the camera view, on the given side or a random one (the field has no edges). */
  spawnPoint(view: ViewRect, side: Side | null = null): Point {
    const s = side ?? (Math.floor(this.rand() * 4) as Side)
    return pointOutside(view, s, this.rand(), SPAWN_MARGIN)
  }

  // --- queries used by weapons ----------------------------------------------

  coinPositions(): Point[] {
    return this.coins.map((c) => ({ x: c.sprite.x, y: c.sprite.y }))
  }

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

  damage(enemy: Enemy, amount: number, burn: { dps: number; duration: number } | null, feedback = true, style: HitStyle = {}): void {
    if (enemy.hp <= 0) return
    if (enemy.stats.boss) amount *= 1 + this.bossDamagePct / 100
    const before = enemy.hp / enemy.stats.maxHp
    enemy.hp -= amount
    if (burn) enemy.burn = applyBurn(enemy.burn, burn.dps, burn.duration)
    if (feedback) {
      this.flash(enemy)
      this.floatNumber(enemy.sprite.x, enemy.sprite.y - 10 * enemy.baseScale, amount, NUMBER_STYLE[damageTier(amount)])
      this.spark(enemy.sprite.x, enemy.sprite.y, style.color ?? COLORS.white, style.sparks ?? SPARKS_PER_HIT)
      enemy.knock = addKnock(enemy.knock, knockFrom(style.from ?? this.lastPlayer, enemy.sprite, style.knock ?? 1, enemy.stats.boss))
      this.squash(enemy)
    }
    if (enemy.stats.boss && enemy.stats.id === 'giant-slime') {
      const splits = crossedThresholds(before, Math.max(0, enemy.hp) / enemy.stats.maxHp, SLIME_SPLIT_THRESHOLDS)
      for (let s = 0; s < splits * SLIME_SPLIT_COUNT; s++) {
        const a = this.rand() * Math.PI * 2
        this.spawnEnemy('slime', enemy.sprite.x + Math.cos(a) * 20, enemy.sprite.y + Math.sin(a) * 20)
      }
    }
    const killed = enemy.hp <= 0
    if (feedback || killed) {
      const stop = hitStopFor({ damage: amount, killed, boss: enemy.stats.boss, elite: enemy.stats.elite })
      if (stop > 0) this.onImpact(stop, killed && enemy.stats.boss)
    }
    if (killed) this.kill(enemy)
  }

  private kill(enemy: Enemy): void {
    const index = this.enemies.indexOf(enemy)
    if (index >= 0) this.enemies.splice(index, 1)
    const coins = coinDrop(enemy.stats, this.rand())
    if (coins > 0) this.dropCoin(enemy.sprite.x, enemy.sprite.y, coins)
    if (enemy.stats.boss) this.bossDefeated = true
    this.deathEffect(enemy)
  }

  /** The body flashes white and pops (scale up, fade) while a burst in its colour flies out. */
  private deathEffect(enemy: Enemy): void {
    const s = enemy.sprite
    const boss = enemy.stats.boss
    this.scene.tweens.killTweensOf(s)
    s.stop()
    s.setScale(enemy.baseScale).setTintFill(0xffffff)
    if (boss || this.deathsThisFrame < MAX_DEATH_BURSTS_PER_FRAME) {
      this.deathsThisFrame += 1
      this.deaths.particleTint = ENEMY_ART[enemy.stats.id].color
      this.deaths.emitParticleAt(s.x, s.y, boss ? BOSS_DEATH_PARTICLES : DEATH_PARTICLES)
    }
    if (boss) this.scene.cameras.main.shake(350, 0.01)
    this.scene.tweens.add({
      targets: s,
      scale: enemy.baseScale * (boss ? 1.6 : 1.35),
      alpha: 0,
      duration: boss ? 450 : 140,
      onComplete: () => s.destroy(),
    })
  }

  private spark(x: number, y: number, color: number, count: number): void {
    if (count <= 0 || this.sparksThisFrame >= MAX_SPARKS_PER_FRAME) return
    this.sparksThisFrame += count
    this.sparks.particleTint = color
    this.sparks.emitParticleAt(x, y, count)
  }

  /** A quick squash-and-stretch on hit (bosses only wobble). Skipped while one is already running. */
  private squash(enemy: Enemy): void {
    if (enemy.squashing) return
    enemy.squashing = true
    const k = enemy.stats.boss ? 0.06 : 0.22
    this.scene.tweens.add({
      targets: enemy.sprite,
      scaleX: enemy.baseScale * (1 + k),
      scaleY: enemy.baseScale * (1 - k),
      duration: 55,
      yoyo: true,
      onComplete: () => {
        enemy.squashing = false
        if (enemy.sprite.active) enemy.sprite.setScale(enemy.baseScale)
      },
    })
  }

  private flash(enemy: Enemy): void {
    enemy.sprite.setTint(0xff6b6b)
    this.scene.time.delayedCall(60, () => {
      if (enemy.sprite.active) enemy.sprite.clearTint()
    })
  }

  /** A rising damage number. Player hits pass `force` so they always show, even when the cap is reached. */
  floatNumber(x: number, y: number, amount: number, style: { color?: string; size?: number; prefix?: string; force?: boolean; pop?: boolean; label?: string } = {}): void {
    if (this.damageTexts >= MAX_DAMAGE_TEXTS && !style.force) return
    this.damageTexts += 1
    const text = this.scene.add
      .text(x, y, style.label ?? `${style.prefix ?? ''}${Math.round(amount)}`, {
        fontFamily: 'GalmuriMono7',
        fontSize: `${style.size ?? 8}px`,
        color: style.color ?? '#ffffff',
        stroke: '#1a1c2c',
        strokeThickness: 2,
      })
      .setOrigin(0.5)
      .setDepth(DEPTH.text)
    if (style.pop) {
      text.setScale(1.8)
      this.scene.tweens.add({ targets: text, scale: 1, duration: 120, ease: 'Back.easeOut' })
    }
    this.scene.tweens.add({
      targets: text,
      y: y - 10,
      alpha: 0,
      delay: style.pop ? 120 : 0,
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
    for (const e of this.within({ x, y }, EXPLOSION_RADIUS)) this.damage(e, damage, burn, true, { color: COLORS.fire, from: { x, y }, knock: 1.3, sparks: 0 })
    const ring = this.scene.add.circle(x, y, EXPLOSION_RADIUS, COLORS.fire, 0.45).setDepth(DEPTH.weaponFx)
    this.scene.tweens.add({ targets: ring, alpha: 0, scale: 1.2, duration: 220, onComplete: () => ring.destroy() })
  }

  private dropCoin(x: number, y: number, value: number): void {
    const sprite = this.scene.add.sprite(x, y, 'coin_anim_f0').play('coin_anim').setDepth(DEPTH.coin)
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

  /** `view` is the camera's world view; `heading` the player's move vector (enemies left behind reappear ahead). */
  update(dt: number, now: number, player: Point, view: ViewRect, heading: Point): void {
    this.lastPlayer = { x: player.x, y: player.y }
    this.sparksThisFrame = 0
    this.deathsThisFrame = 0
    this.relocateStragglers(view, heading)
    this.moveEnemies(dt, player)
    this.tickEnemyStatus(dt, now, player)
    this.moveProjectiles(dt, player)
    this.updateSpins(now, player)
    this.updateCoins(dt, player)
  }

  private relocateStragglers(view: ViewRect, heading: Point): void {
    for (const e of this.enemies) {
      if (!isFarFromView(e.sprite, view)) continue
      const p = this.spawnPoint(view, sideAhead(heading))
      e.sprite.setPosition(p.x, p.y)
    }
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
      const pushed = stepKnock(e.knock, dt)
      e.knock = pushed.knock
      s.x += dx * dt + pushed.dx
      s.y += dy * dt + pushed.dy
      s.setFlipX(player.x < s.x)
      s.setDepth(entityDepth(s.y))
      if (dist2(s, player) < (PLAYER_RADIUS + e.radius) ** 2) {
        const taken = hurt(this.player, e.stats.damage)
        if (taken > 0) this.onPlayerHit(taken, { x: s.x, y: s.y })
      }
    }
  }

  private tickEnemyStatus(dt: number, now: number, player: Point): void {
    for (const e of [...this.enemies]) {
      if (e.burn) {
        const r = tickBurn(e.burn, dt)
        e.burn = r.burn
        if (r.damage > 0) this.damage(e, r.damage, null, false)
        if (e.hp <= 0) continue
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
    const sprite = this.scene.add.circle(from.sprite.x, from.sprite.y, 3, 0xb13e53).setStrokeStyle(1, 0x1a1c2c).setDepth(DEPTH.projectile)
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
          const taken = hurt(this.player, p.damage)
          if (taken > 0) this.onPlayerHit(taken, { x: p.sprite.x, y: p.sprite.y })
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
        this.damage(target, p.damage, p.burn, true, { color: p.color, from: { x: p.sprite.x - p.vx, y: p.sprite.y - p.vy }, knock: 0.8 })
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
        this.damage(e, spin.damage, spin.burn, true, { knock: 1.4, sparks: 0 })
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

`src/game/scenes/BattleScene.ts`:
```ts
import Phaser from 'phaser'
import { autopilotMove } from '../../battle/autopilot'
import { bossIntroLeft, bossTimeLeft } from '../../battle/bossClock'
import { BOSS_ENTRY_MARGIN, CAMERA_ZOOM } from '../../battle/constants'
import { pointOutside } from '../../battle/field'
import { BATTLE_ENDED, type BattleConfig } from '../../battle/config'
import { HIT_STOP, NO_HIT_STOP, requestHitStop, tickHitStop, type HitStopState } from '../../battle/impact'
import { createPlayerState, isDead, tickPlayer, type PlayerState } from '../../battle/player'
import type { BattleResult } from '../../battle/result'
import { createSpawner, type Spawner } from '../../battle/spawner'
import { tickCooldown } from '../../battle/status'
import { WAVE_COUNT } from '../../core/constants'
import { STAGES } from '../../core/data/stages'
import { createRandom } from '../../core/rng'
import { CHARACTER_ANIMS } from '../assets'
import { VIEW_H, VIEW_W } from '../view'
import { fireWeapon } from '../combat/weapons'
import { BattleWorld } from '../combat/world'
import { DEPTH, entityDepth } from '../depth'

/** Side of the random floor pattern (world px) and how far the floor reaches past the view on each side. */
const FLOOR_PATTERN = 256
const FLOOR_SEED = 0x0f100d
const FLOOR_PAD = 32

export interface HudState {
  hp: number
  maxHp: number
  label: string
  timeLeft: number
  coins: number
  bossHp: number | null
  /** Seconds of boss warning left (boss rounds only; 0 otherwise). */
  bossIntro: number
}

const MAX_DT = 0.05

export class BattleScene extends Phaser.Scene {
  private config!: BattleConfig
  private world!: BattleWorld
  private player!: Phaser.GameObjects.Sprite
  private floor!: Phaser.GameObjects.TileSprite
  private state!: PlayerState
  private spawner!: Spawner
  private timers: { left: number }[] = []
  private keys!: Record<'up' | 'down' | 'left' | 'right' | 'w' | 'a' | 's' | 'd', Phaser.Input.Keyboard.Key>
  private elapsed = 0
  private over = false
  /** Dev bot drives the movement (`?bot=1`). */
  private autopilot = false
  private hitStop: HitStopState = NO_HIT_STOP
  /** Simulation steps per frame (dev `?speed=N`, 1 in normal play). */
  private devSpeed = 1
  private bossPending = false
  private lastStandShown = false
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
    this.hitStop = NO_HIT_STOP
    this.bossPending = false
    this.lastStandShown = false
  }

  create(): void {
    const { stageId, round, loadout, characterId, seed } = this.config
    const rand = createRandom(seed)
    this.autopilot = this.registry.get('autopilot') === true
    this.devSpeed = Math.max(1, Math.floor(Number(this.registry.get('devSpeed') ?? 1)))
    this.drawFloor()

    const anims = CHARACTER_ANIMS[characterId]
    this.player = this.add.sprite(0, 0, `${anims.idle}_f0`).play(anims.idle)
    this.state = createPlayerState(loadout.player)
    this.world = new BattleWorld({
      scene: this,
      stageId,
      round,
      rand,
      player: this.state,
      magnetRadius: loadout.player.magnetRadius,
      onPlayerHit: (damage) => this.onPlayerHit(damage),
      onImpact: (seconds, force) => (this.hitStop = requestHitStop(this.hitStop, seconds, this.elapsed, force)),
      bossDamagePct: loadout.player.bossDamagePct,
    })

    const stage = STAGES[stageId]
    const lastWave = stage.waves[WAVE_COUNT - 1]
    if (round.kind === 'boss') {
      this.spawner = createSpawner(stage.boss.minions, lastWave?.maxAlive ?? 200)
      // The boss appears after a warning (see step), so the round never opens with it on top of the player.
      this.bossPending = true
    } else {
      const wave = stage.waves[round.index - 1]
      if (!wave) throw new Error(`No wave ${round.index}`)
      this.spawner = createSpawner(wave.spawns, wave.maxAlive)
    }
    this.timers = loadout.weapons.map((w) => ({ left: w.cooldown * 0.5 }))

    const camera = this.cameras.main
    camera.setZoom(CAMERA_ZOOM).startFollow(this.player, true, 0.2, 0.2)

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
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      this.game.events.off(Phaser.Core.Events.HIDDEN, onHidden)
      this.scene.stop('battle-ui')
      // removeAllKeys on shutdown keeps the captures, which would keep preventDefault on arrows/WASD in the menus.
      this.input.keyboard?.removeCapture([K.UP, K.DOWN, K.LEFT, K.RIGHT, K.W, K.A, K.S, K.D])
      if (this.paused) this.anims.resumeAll()
    })
  }

  /**
   * Endless floor: a random 256 px tile pattern (made once per game from the 0x72 floor tiles, with its own
   * fixed seed so battle randomness is untouched) repeated by a TileSprite that follows the camera; its tile
   * offset equals its world position, so tiles stay put.
   */
  private drawFloor(): void {
    const key = 'floor-pattern'
    if (!this.textures.exists(key)) {
      // A canvas texture (TileSprite cannot repeat a RenderTexture-backed one).
      const rand = createRandom(FLOOR_SEED)
      const canvas = this.textures.createCanvas(key, FLOOR_PATTERN, FLOOR_PATTERN)
      const ctx = canvas?.getContext()
      if (!canvas || !ctx) throw new Error('Cannot create the floor texture')
      ctx.imageSmoothingEnabled = false
      for (let y = 0; y < FLOOR_PATTERN; y += 16) {
        for (let x = 0; x < FLOOR_PATTERN; x += 16) {
          const frame = this.textures.getFrame(`floor_${1 + Math.floor(rand() * 8)}`)
          ctx.drawImage(frame.source.image as CanvasImageSource, frame.cutX, frame.cutY, frame.cutWidth, frame.cutHeight, x, y, 16, 16)
        }
      }
      canvas.refresh()
    }
    const w = VIEW_W / CAMERA_ZOOM + 2 * FLOOR_PAD
    const h = VIEW_H / CAMERA_ZOOM + 2 * FLOOR_PAD
    // The player starts at (0, 0); centre the floor there until the camera reports its first view.
    this.floor = this.add.tileSprite(-w / 2, -h / 2, w, h, key).setOrigin(0).setDepth(DEPTH.floor).setTilePosition(-w / 2, -h / 2)
  }

  /** Keeps the floor under the camera; called every frame after the player moved. */
  private followFloor(): void {
    const view = this.cameras.main.worldView
    const x = Math.floor(view.x) - FLOOR_PAD
    const y = Math.floor(view.y) - FLOOR_PAD
    this.floor.setPosition(x, y).setTilePosition(x, y)
  }

  isOver(): boolean {
    return this.over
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
    const duration = stage.waves[round.kind === 'wave' ? round.index - 1 : 0]?.duration ?? 0
    const boss = this.world.enemies.find((e) => e.stats.boss)
    return {
      hp: Math.ceil(this.state.hp),
      maxHp: this.state.maxHp,
      label: round.kind === 'boss' ? 'BOSS' : `W${round.index}`,
      timeLeft: round.kind === 'boss' ? bossTimeLeft(this.elapsed) : Math.max(0, duration - this.elapsed),
      coins: this.world.collected,
      bossHp: boss ? Math.max(0, boss.hp) / boss.stats.maxHp : null,
      bossIntro: round.kind === 'boss' && this.bossPending ? bossIntroLeft(this.elapsed) : 0,
    }
  }

  update(_time: number, deltaMs: number): void {
    const dt = Math.min(deltaMs / 1000, MAX_DT)
    // Dev fast-forward (?speed=N): N fixed-size steps per frame, so collisions keep their usual precision.
    for (let i = 0; i < this.devSpeed && !this.over && !this.paused; i++) this.step(dt)
  }

  private step(dt: number): void {
    // Hit-stop: the battle holds still for a moment; effects keep drifting slowly so it reads as impact, not lag.
    if (this.hitStop.left > 0) {
      this.hitStop = tickHitStop(this.hitStop, dt)
      this.tweens.timeScale = 0.15
      return
    }
    this.tweens.timeScale = 1
    this.elapsed += dt
    if (this.autopilot) this.move = autopilotMove(this.player, this.world.positions(), this.world.coinPositions(), this.elapsed)
    this.movePlayer(dt)
    tickPlayer(this.state, dt)

    if (this.bossPending && bossIntroLeft(this.elapsed) <= 0) this.spawnBoss()
    if (!this.bossPending) {
      for (const id of this.spawner.tick(dt, this.world.enemies.length)) {
        const p = this.world.spawnPoint(this.cameras.main.worldView)
        this.world.spawnEnemy(id, p.x, p.y)
      }
    }
    const ctx = { scene: this, world: this.world, player: this.player, now: this.elapsed }
    this.config.loadout.weapons.forEach((w, i) => {
      const timer = this.timers[i]
      if (!timer) return
      for (let n = tickCooldown(timer, w.cooldown, dt); n > 0; n--) {
        if (!fireWeapon(ctx, w)) {
          timer.left = 0
          break
        }
      }
    })
    this.world.update(dt, this.elapsed, this.player, this.cameras.main.worldView, this.move)
    // Blink while invulnerable so a hit reads at a glance.
    this.player.setAlpha(this.state.iframes > 0 && Math.floor(this.elapsed * 16) % 2 === 0 ? 0.25 : 1)
    this.followFloor()
    this.checkEnd()
  }

  /** Player hit feedback: red damage number, red flash, short shake; the UI adds the edge flash and HP ghost. */
  private onPlayerHit(damage: number): void {
    if (this.state.lastStandUsed && !this.lastStandShown) {
      this.lastStandShown = true
      this.world.floatNumber(this.player.x, this.player.y - 28, 0, { color: '#ffcd75', size: 12, label: '버티기!', force: true, pop: true })
    }
    this.world.floatNumber(this.player.x, this.player.y - 16, damage, { color: '#ff5d5d', size: 10, prefix: '-', force: true })
    this.player.setTint(0xff3b3b)
    this.time.delayedCall(110, () => this.player.clearTint())
    this.cameras.main.shake(120, 0.006)
    this.hitStop = requestHitStop(this.hitStop, HIT_STOP.playerHit, this.elapsed)
    this.events.emit('player-hit', damage)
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
    this.player.x += x * speed * dt
    this.player.y += y * speed * dt
    this.player.setDepth(entityDepth(this.player.y))
    const anims = CHARACTER_ANIMS[this.config.characterId]
    if (len > 0.1) {
      this.player.play(anims.run, true)
      if (Math.abs(x) > 0.05) this.player.setFlipX(x < 0)
    } else this.player.play(anims.idle, true)
  }

  /** The boss walks in from just above the view; minions start spawning from now on. */
  private spawnBoss(): void {
    this.bossPending = false
    const p = pointOutside(this.cameras.main.worldView, 2, 0.5, BOSS_ENTRY_MARGIN)
    this.world.spawnEnemy(STAGES[this.config.stageId].boss.enemyId, p.x, p.y)
    this.cameras.main.shake(300, 0.006)
  }

  private checkEnd(): void {
    const round = this.config.round
    if (isDead(this.state)) return this.finish({ kind: 'died' })
    if (round.kind === 'boss') {
      if (this.world.bossDefeated) {
        this.world.collectAll()
        return this.finish({ kind: 'cleared', coins: this.world.collected, lastStandUsed: this.state.lastStandUsed })
      }
      if (!this.bossPending && bossTimeLeft(this.elapsed) <= 0) return this.finish({ kind: 'died' }, true)
      return
    }
    const duration = STAGES[this.config.stageId].waves[round.index - 1]?.duration ?? 0
    if (this.elapsed >= duration) {
      this.world.collectAll()
      this.finish({ kind: 'cleared', coins: this.world.collected, lastStandUsed: this.state.lastStandUsed })
    }
  }

  private finish(result: BattleResult, timedOut = false): void {
    if (this.over) return
    this.over = true
    this.tweens.timeScale = 1
    this.world.clear()
    if (timedOut) {
      this.cameras.main.shake(600, 0.01)
      this.cameras.main.flash(300, 177, 62, 83)
    }
    this.events.emit('battle-finishing', result, { timedOut })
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

`src/game/dev/devBattle.ts`:
```ts
import type Phaser from 'phaser'
import type { Round } from '../../battle/enemies'
import { toRunCommand, type BattleResult } from '../../battle/result'
import { createBag } from '../../core/bag/grid'
import { computeLoadout } from '../../core/bag/loadout'
import type { CharacterId, ItemId, PlacedItem, Star, StageId } from '../../core/types'
import { CHARACTERS } from '../../core/data/characters'
import { NO_MODS } from '../../core/data/meta'
import { BATTLE_ENDED, type BattleConfig } from '../../battle/config'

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
  const loadout = computeLoadout(bag, characterId, NO_MODS)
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
    // Bot mode keeps the battles coming so effects can be watched hands-free.
    if (game.registry.get('autopilot') === true) window.setTimeout(() => start(config.seed + Math.floor(Math.random() * 1000)), 2000)
  })
  if (import.meta.env.DEV) Object.assign(window, { __battle: () => game.scene.getScene('battle') })
  start(config.seed)
}
```

- [ ] **Step 3: Verify and commit**

Run: `npx vitest run tests/battle tests/core`
Expected: all pass.

```bash
git add src/battle src/game/combat/world.ts src/game/scenes/BattleScene.ts src/game/dev/devBattle.ts tests/battle/player.test.ts
git commit -m "feat(battle): boss damage perk and a once-per-run last stand"
```

---

### Task 3: Flow, prep and menus — the 성장 screen, gold, extra start weapon, 4 staging slots

**Files:** all Task 3 files above.

**Interfaces:**
- Consumes: Tasks 1–2.
- Produces:
  - session: `RunChoice.startWeapon`, `autoPrep(strategy: (run) => RunState)`, battle loadout from `run.mods`.
  - menu data:
    - `growthView`, `perkTiers`, `unlockRows`
    - `resultView().gold`
    - `startWeaponOptions(meta)`
  - `stagingSlotAt(x, y, count)`.
  - PrepScene:
    - loops `run.staging.length`
    - labels a free reroll `무료 새로고침`
    - shows sell values at `run.mods.sellRate`
  - UI:
    - `Gold` / `Wallet` header
    - `GrowthScreen` with tabs 성장 / 돌파 / 해금
    - title button `성장`
    - select radio group `추가 시작 무기` (only with the perk)
    - result `골드 +N`
  - Accessible names used by e2e:
    - `골드 N`, `별 N개`
    - `● N 올리기`, `돌파 필요`
    - perk buttons `<name> ★ <cost>`
    - text `Lv N`, `최대 Lv N`

- [ ] **Step 1: Write the tests**

`tests/flow/screen.test.ts`:
```ts
import { describe, expect, it } from 'vitest'
import { createScreenStore, screenFor } from '../../src/flow/screen'
import type { RunOutcome } from '../../src/flow/session'

const outcome: RunOutcome = { summary: { stageId: 'forest', won: false, reached: 2, coinsEarned: 9, bestStar: 1, gold: 0 }, starsGained: 2, unlocked: [] }

describe('screens', () => {
  it('maps flow steps to screens', () => {
    expect(screenFor({ kind: 'idle' })).toEqual({ kind: 'title' })
    expect(screenFor({ kind: 'prep' })).toEqual({ kind: 'game' })
    expect(screenFor({ kind: 'result', outcome })).toEqual({ kind: 'result', outcome })
  })

  it('holds the current screen and notifies on change', () => {
    const screens = createScreenStore()
    const seen: string[] = []
    screens.subscribe((_e, s) => seen.push(s.kind))
    screens.dispatch({ kind: 'select' })
    expect(screens.getState()).toEqual({ kind: 'select' })
    expect(seen).toEqual(['select'])
  })
})
```

`tests/flow/session.test.ts`:
```ts
import { describe, expect, it } from 'vitest'
import { createMeta } from '../../src/core/meta'
import { parseMeta, parseRun, serialize } from '../../src/core/save'
import type { RunState } from '../../src/core/types'
import { NOTICES, GameSession } from '../../src/flow/session'
import { META_KEY, RUN_KEY } from '../../src/save/storage'
import { MemoryStorage } from './memoryStorage'

const seeds = (...values: number[]) => {
  let i = 0
  return () => values[i++ % values.length] ?? 1
}
const session = (storage = new MemoryStorage()) => ({ storage, s: new GameSession({ storage, randomSeed: seeds(42, 43), runSaveDelayMs: 0 }) })
const savedRun = (storage: MemoryStorage): RunState | null => {
  const text = storage.getItem(RUN_KEY)
  const parsed = text ? parseRun(text) : null
  return parsed?.ok ? parsed.data : null
}

describe('GameSession', () => {
  it('starts idle, then a new run goes straight to wave 1 and is saved', () => {
    const { s, storage } = session()
    expect(s.step()).toEqual({ kind: 'idle' })
    const step = s.startRun()
    expect(step.kind).toBe('battle')
    if (step.kind !== 'battle') return
    expect(step.config).toMatchObject({ stageId: 'forest', characterId: 'squire', round: { kind: 'wave', index: 1 } })
    expect(step.config.loadout.weapons.map((w) => w.weaponId)).toEqual(['longsword'])
    expect(savedRun(storage)?.phase).toEqual({ type: 'wave', index: 1 })
  })

  it('uses a different battle seed per round', () => {
    const { s } = session()
    const first = s.startRun()
    s.reportBattle({ kind: 'cleared', coins: 0 })
    const second = s.nextWave()
    expect(first.kind === 'battle' && second.kind === 'battle' && first.config.seed !== second.config.seed).toBe(true)
  })

  it('goes to prep after a cleared wave and saves prep commands', () => {
    const { s, storage } = session()
    s.startRun()
    expect(s.reportBattle({ kind: 'cleared', coins: 9 })).toEqual({ kind: 'prep' })
    expect(s.run?.coins).toBe(14)
    s.dispatchPrep({ type: 'reroll' })
    s.flush()
    expect(savedRun(storage)?.shop.rerolls).toBe(1)
  })

  it('saves immediately when a cleared wave enters prep, without waiting for the debounce', () => {
    const storage = new MemoryStorage()
    const s = new GameSession({ storage, randomSeed: seeds(42), runSaveDelayMs: 60_000 })
    s.startRun()
    expect(savedRun(storage)?.phase).toEqual({ type: 'wave', index: 1 })
    s.reportBattle({ kind: 'cleared', coins: 9 })
    expect(savedRun(storage)?.phase).toEqual({ type: 'prep', index: 1 })
    expect(savedRun(storage)?.coins).toBe(14)
  })

  it('debounces prep commands but writes startRun and nextWave at once', () => {
    const storage = new MemoryStorage()
    const s = new GameSession({ storage, randomSeed: seeds(42), runSaveDelayMs: 60_000 })
    s.startRun()
    expect(savedRun(storage)).not.toBeNull()
    s.reportBattle({ kind: 'cleared', coins: 9 })
    s.dispatchPrep({ type: 'reroll' })
    expect(savedRun(storage)?.shop.rerolls).toBe(0)
    s.nextWave()
    expect(savedRun(storage)?.phase).toEqual({ type: 'wave', index: 2 })
    expect(savedRun(storage)?.shop.rerolls).toBe(1)
  })

  it('saves the run immediately in its battle phase on nextWave', () => {
    const { s, storage } = session()
    s.startRun()
    s.reportBattle({ kind: 'cleared', coins: 0 })
    const step = s.nextWave()
    expect(step.kind).toBe('battle')
    expect(savedRun(storage)?.phase).toEqual({ type: 'wave', index: 2 })
  })

  it('settles a lost run into meta, clears the run save and shows the result', () => {
    const { s, storage } = session()
    s.startRun()
    s.reportBattle({ kind: 'cleared', coins: 0 })
    s.nextWave()
    const step = s.reportBattle({ kind: 'died' })
    expect(step).toEqual({ kind: 'result', outcome: { summary: { stageId: 'forest', won: false, reached: 2, coinsEarned: 0, bestStar: 1, gold: 5 + 5 }, starsGained: 2, unlocked: [] } })
    expect(s.run).toBeNull()
    expect(storage.getItem(RUN_KEY)).toBeNull()
    const meta = parseMeta(storage.getItem(META_KEY) ?? '')
    expect(meta.ok && meta.data.stars).toBe(2)
    expect(s.dismissResult()).toEqual({ kind: 'idle' })
  })

  it('treats abandon from the pause menu as a loss at that round', () => {
    const { s } = session()
    s.startRun()
    const step = s.reportBattle({ kind: 'abandoned' })
    expect(step.kind === 'result' && step.outcome.summary).toMatchObject({ won: false, reached: 1 })
  })

  describe('abandonRun', () => {
    it('settles a run abandoned in prep at that prep', () => {
      const { s, storage } = session()
      s.startRun()
      s.reportBattle({ kind: 'cleared', coins: 4 })
      s.nextWave()
      s.reportBattle({ kind: 'cleared', coins: 6 })
      expect(s.run?.phase).toEqual({ type: 'prep', index: 2 })
      const coins = s.run?.coinsEarned
      const starsBefore = s.meta.getState().stars
      s.flush()
      expect(savedRun(storage)).not.toBeNull()
      const step = s.abandonRun()
      expect(step.kind).toBe('result')
      if (step.kind !== 'result') return
      expect(step.outcome.summary).toMatchObject({ won: false, reached: 2, coinsEarned: coins })
      expect(step.outcome.starsGained).toBeGreaterThan(0)
      expect(s.meta.getState().stars).toBe(starsBefore + step.outcome.starsGained)
      expect(s.run).toBeNull()
      expect(storage.getItem(RUN_KEY)).toBeNull()
      expect(s.dismissResult()).toEqual({ kind: 'idle' })
    })

    it('does nothing without a run', () => {
      const { s } = session()
      expect(s.abandonRun()).toEqual({ kind: 'idle' })
      expect(s.meta.getState().stars).toBe(0)
    })
  })

  it('records a boss win with clear stars and unlocks', () => {
    const { s } = session()
    s.startRun()
    for (let i = 1; i <= 5; i++) {
      s.reportBattle({ kind: 'cleared', coins: 0 })
      s.nextWave()
    }
    const step = s.reportBattle({ kind: 'cleared', coins: 7 })
    expect(step.kind === 'result' && step.outcome).toMatchObject({ summary: { won: true, reached: 6 }, starsGained: 16, unlocked: ['hunter', 'crypt', 'lightning-orb'] })
  })

  it('resumes a run saved in prep', () => {
    const { s: first, storage } = session()
    first.startRun()
    first.reportBattle({ kind: 'cleared', coins: 3 })
    first.flush()
    const { s: second } = session(storage)
    expect(second.step()).toEqual({ kind: 'prep' })
    expect(second.run?.coins).toBe(8)
    expect(second.notices).toEqual([])
  })

  it('ends a run interrupted mid-round as a loss at that round', () => {
    const { s: first, storage } = session()
    first.startRun()
    first.reportBattle({ kind: 'cleared', coins: 0 })
    first.nextWave()
    const { s: second } = session(storage)
    const step = second.step()
    expect(step.kind === 'result' && step.outcome.summary).toMatchObject({ won: false, reached: 2 })
    expect(second.notices).toEqual([NOTICES.interrupted])
    expect(storage.getItem(RUN_KEY)).toBeNull()
  })

  it('keeps meta and drops only the run when the run save is corrupt', () => {
    const storage = new MemoryStorage()
    storage.setItem(META_KEY, serialize({ ...createMeta(), stars: 9 }))
    storage.setItem(RUN_KEY, '{broken')
    const { s } = session(storage)
    expect(s.meta.getState().stars).toBe(9)
    expect(s.step()).toEqual({ kind: 'idle' })
    expect(s.notices).toEqual([NOTICES.runCorrupt])
  })

  it('starts fresh with a notice when meta is corrupt or storage is unavailable', () => {
    const storage = new MemoryStorage()
    storage.setItem(META_KEY, 'nope')
    expect(session(storage).s.notices).toEqual([NOTICES.metaCorrupt])
    expect(new GameSession({ storage: null, randomSeed: () => 1 }).notices).toEqual([NOTICES.unavailable])
  })

  it('remembers the last character and stage choice', () => {
    const { s } = session()
    s.startRun({ characterId: 'hunter', stageId: 'crypt' })
    expect(s.lastChoice).toEqual({ characterId: 'hunter', stageId: 'crypt' })
  })

  it('resets progress: drops the run and the saved meta', () => {
    const { s, storage } = session()
    s.meta.dispatch({ type: 'runFinished', summary: { stageId: 'forest', won: true, reached: 7, coinsEarned: 120, bestStar: 3, gold: 0 } })
    s.startRun()
    expect(s.meta.getState().stars).toBeGreaterThan(0)
    expect(s.resetProgress()).toEqual({ kind: 'idle' })
    expect(s.run).toBeNull()
    expect(s.meta.getState()).toEqual(createMeta())
    expect(storage.getItem(RUN_KEY)).toBeNull()
    const meta = parseMeta(storage.getItem(META_KEY) ?? '')
    expect(meta.ok && meta.data).toEqual(createMeta())
  })

  it('autoPrep lets a strategy shop, saves and starts the next round', () => {
    const { s, storage } = session()
    s.startRun()
    s.reportBattle({ kind: 'cleared', coins: 30 })
    const before = s.run
    const step = s.autoPrep((run) => ({ ...run, coins: run.coins - 7 }))
    expect(step.kind).toBe('battle')
    expect(s.run?.coins).toBe((before?.coins ?? 0) - 7)
    expect(s.run?.phase).toEqual({ type: 'wave', index: 2 })
    expect(savedRun(storage)?.phase).toEqual({ type: 'wave', index: 2 })
    expect(s.autoPrep((run) => run).kind).toBe('battle') // not in prep: no-op
  })
})
```

`tests/menu/progress.test.ts`:
```ts
import { describe, expect, it } from 'vitest'
import { createMeta } from '../../src/core/meta'
import { growthView, perkTiers, unlockRows } from '../../src/menu/progress'

describe('growth view', () => {
  it('shows the next gain, its cost and the totals so far', () => {
    const view = growthView({ ...createMeta(), level: 5, gold: 50 })
    expect(view).toMatchObject({ level: 5, max: 40, cap: 10, needsBreakthrough: false, nextCost: 69, canLevel: false, nextGain: '최대 체력 +4' })
    expect(view.totals).toEqual(['공격력 +4%', '최대 체력 +4', '공격속도 +1.5%', '방어 +0.5'])
  })

  it('asks for a breakthrough at the cap', () => {
    expect(growthView({ ...createMeta(), level: 10, gold: 9999 })).toMatchObject({ needsBreakthrough: true, nextCost: null, canLevel: false })
  })
})

describe('perk tiers', () => {
  it('lists the three tiers with level needs, cost and what can be bought', () => {
    const tiers = perkTiers({ ...createMeta(), level: 10, stars: 20, perks: ['startCoins'] })
    expect(tiers.map((t) => [t.tier, t.requiredLevel, t.cost, t.reached, t.opened])).toEqual([
      [1, 10, 15, true, true],
      [2, 20, 30, false, false],
      [3, 30, 50, false, false],
    ])
    expect(tiers[0]?.perks.map((p) => [p.id, p.owned, p.canBuy])).toEqual([
      ['startWeapon', false, true],
      ['stagingSlot', false, true],
      ['startCoins', true, false],
    ])
  })
})

describe('unlock rows', () => {
  it('lists every unlock with its condition', () => {
    const rows = unlockRows({ ...createMeta(), unlocked: ['lightning-orb'] })
    expect(rows).toHaveLength(6)
    expect(rows.filter((r) => r.unlocked).map((r) => r.id)).toEqual(['lightning-orb'])
  })
})
```

`tests/menu/result.test.ts`:
```ts
import { describe, expect, it } from 'vitest'
import { resultView } from '../../src/menu/result'

describe('resultView', () => {
  it('describes a loss and a win', () => {
    expect(resultView({ summary: { stageId: 'forest', won: false, reached: 3, coinsEarned: 41, bestStar: 2, gold: 0 }, starsGained: 3, unlocked: [] })).toEqual({
      won: false,
      title: '스테이지 실패',
      reached: '숲길 · 웨이브 3에서 패배',
      coins: 41,
      starsGained: 3,
      gold: 0,
      unlocks: [],
    })
    const win = resultView({ summary: { stageId: 'forest', won: true, reached: 7, coinsEarned: 130, bestStar: 3, gold: 0 }, starsGained: 17, unlocked: ['hunter', 'crypt', 'throwing-axe'] })
    expect(win).toMatchObject({ won: true, title: '스테이지 클리어!', reached: '숲길 · 보스 처치', unlocks: ['사냥꾼', '지하묘지', '던지는 도끼'] })
    expect(resultView({ summary: { stageId: 'crypt', won: false, reached: 6, coinsEarned: 80, bestStar: 2, gold: 0 }, starsGained: 6, unlocked: [] }).reached).toBe('지하묘지 · 보스에서 패배')
  })
})
```

`tests/menu/select.test.ts`:
```ts
import { describe, expect, it } from 'vitest'
import { createMeta } from '../../src/core/meta'
import { bestLabel, characterOptions, stageOptions, startWeaponOptions } from '../../src/menu/select'

describe('select options', () => {
  it('locks the hunter and the crypt until the forest is cleared', () => {
    const meta = createMeta()
    expect(characterOptions(meta)).toEqual([
      { id: 'squire', name: '견습 기사', stats: '체력 100 · 이동 100% · 장검', locked: false, lockHint: null },
      { id: 'hunter', name: '사냥꾼', stats: '체력 80 · 이동 110% · 활·깃털', locked: true, lockHint: '숲길 클리어' },
    ])
    expect(stageOptions(meta).map((s) => [s.id, s.locked, s.lockHint, s.best, s.cleared])).toEqual([
      ['forest', false, null, null, false],
      ['crypt', true, '숲길 클리어', null, false],
    ])
    const open = { ...meta, unlocked: ['hunter' as const, 'crypt' as const], best: { forest: 7, crypt: 3 } }
    expect(characterOptions(open).every((c) => !c.locked)).toBe(true)
    expect(stageOptions(open).map((s) => [s.locked, s.best, s.cleared])).toEqual([
      [false, '클리어', true],
      [false, '최고 웨이브 3', false],
    ])
  })

  it('labels best records', () => {
    expect([0, 1, 5, 6, 7].map(bestLabel)).toEqual([null, '최고 웨이브 1', '최고 웨이브 5', '보스 도달', '클리어'])
  })

  it('offers unlocked weapons as an extra start only with the perk', () => {
    expect(startWeaponOptions(createMeta())).toEqual([])
    const ids = startWeaponOptions({ ...createMeta(), perks: ['startWeapon'] }).map((w) => w.id)
    expect(ids).toContain('dagger')
    expect(ids).not.toContain('throwing-axe') // still locked
    expect(ids).not.toContain('whetstone') // accessories are not weapons
  })
})
```

`tests/prep/summary.test.ts`:
```ts
import { describe, expect, it } from 'vitest'
import { WEAPONS } from '../../src/core/data/items'
import { createMeta } from '../../src/core/meta'
import { createRun } from '../../src/core/run'
import { loadoutSummary, summaryChanges } from '../../src/prep/summary'

describe('loadoutSummary', () => {
  it('summarises the starting squire', () => {
    const run = createRun({ seed: 1, characterId: 'squire', stageId: 'forest', meta: createMeta() })
    const lw = WEAPONS.longsword
    expect(loadoutSummary(run)).toEqual({ dps: Math.round((lw.damage / lw.cooldown) * lw.hits), armor: 0, maxHp: 100, regen: 0 })
  })

  it('lists only the numbers that changed, signed', () => {
    const before = { dps: 36, armor: 0, maxHp: 100, regen: 0 }
    expect(summaryChanges(before, before)).toEqual([])
    expect(summaryChanges(before, { dps: 48, armor: 0, maxHp: 100, regen: 0.5 })).toEqual([
      { label: '피해/초 +12', better: true },
      { label: '회복 +0.5', better: true },
    ])
    expect(summaryChanges(before, { dps: 30, armor: 2, maxHp: 100, regen: 0 })).toEqual([
      { label: '피해/초 -6', better: false },
      { label: '방어 +2', better: true },
    ])
  })
})
```

`tests/store/store.test.ts`:
```ts
import { describe, expect, it, vi } from 'vitest'
import { applyMeta, createMeta } from '../../src/core/meta'
import { Store } from '../../src/store/store'

describe('Store', () => {
  it('applies commands, returns events and notifies listeners (rejections too)', () => {
    const store = new Store({ ...createMeta(), stars: 4 }, applyMeta)
    const listener = vi.fn()
    store.subscribe(listener)
    expect(store.dispatch({ type: 'levelUp' })).toEqual([{ type: 'rejected', reason: 'notEnoughGold' }])
    expect(listener).toHaveBeenCalledWith([{ type: 'rejected', reason: 'notEnoughGold' }], store.getState())
    store.dispatch({ type: 'tutorialSeen', key: 'firstPrep' })
    expect(store.getState().tutorial.firstPrep).toBe(true)
  })

  it('stops notifying after unsubscribe', () => {
    const store = new Store(createMeta(), applyMeta)
    const listener = vi.fn()
    store.subscribe(listener)()
    store.dispatch({ type: 'tutorialSeen', key: 'firstPrep' })
    expect(listener).not.toHaveBeenCalled()
  })

  it('replaces the state and notifies listeners without events', () => {
    const store = new Store(1, (n: number, by: number) => ({ state: n + by, events: [by] }))
    const seen: [number[], number][] = []
    store.subscribe((events, state) => seen.push([events, state]))
    store.replace(10)
    expect(store.getState()).toBe(10)
    expect(seen).toEqual([[[], 10]])
  })
})
```

- [ ] **Step 2: Implement**

`src/flow/session.ts`:
```ts
import type { BattleConfig } from '../battle/config'
import type { Round } from '../battle/enemies'
import { toRunCommand, type BattleResult } from '../battle/result'
import { computeLoadout } from '../core/bag/loadout'
import { BOSS_REACHED } from '../core/constants'
import { applyMeta, createMeta } from '../core/meta'
import { hashSeed } from '../core/rng'
import { applyRun, createRun, summarizeRun } from '../core/run'
import type { CharacterId, MetaCommand, MetaEvent, MetaState, RunCommand, RunEvent, RunState, RunSummary, StageId, UnlockId, WeaponId } from '../core/types'
import { clearRun, createDebouncer, loadMeta, loadRun, writeMeta, writeRun, type Debouncer, type KeyValueStorage } from '../save/storage'
import { Store } from '../store/store'

/** The run commands the prep screen may send; leaving prep goes through nextWave(), ending a run through reportBattle(). */
export type PrepCommand = Extract<RunCommand, { type: 'buy' | 'sell' | 'reroll' | 'place' | 'unplace' }>

export interface RunChoice {
  characterId: CharacterId
  stageId: StageId
  /** With the "추가 시작 무기" perk. */
  startWeapon?: WeaponId | null
}

export interface RunOutcome {
  summary: RunSummary
  starsGained: number
  unlocked: UnlockId[]
}

/** Where the app should be right now. */
export type Step =
  | { kind: 'idle' }
  | { kind: 'battle'; config: BattleConfig }
  | { kind: 'prep' }
  | { kind: 'result'; outcome: RunOutcome }

export const NOTICES = {
  metaCorrupt: '저장 데이터를 불러오지 못해 진행 기록을 새로 시작합니다',
  runCorrupt: '진행 중이던 런을 불러오지 못했습니다',
  unavailable: '저장소를 쓸 수 없어 진행 상황이 저장되지 않습니다',
  interrupted: '라운드 도중 종료되어 그 라운드에서 런이 끝났습니다',
} as const

export interface SessionOptions {
  storage: KeyValueStorage | null
  randomSeed: () => number
  /** Debounce for saving the run during prep (spec §5: 300 ms). */
  runSaveDelayMs?: number
}

const DEFAULT_CHOICE: RunChoice = { characterId: 'squire', stageId: 'forest' }

/**
 * Engine-free game flow: owns the meta and run stores, saves them, turns run phases into
 * battle configs, records battle results and settles finished runs into meta progress.
 */
export class GameSession {
  readonly meta: Store<MetaState, MetaCommand, MetaEvent>
  readonly notices: string[] = []
  private runStore: Store<RunState, RunCommand, RunEvent> | null = null
  private outcome: RunOutcome | null = null
  private choice: RunChoice = DEFAULT_CHOICE
  private readonly storage: KeyValueStorage | null
  private readonly randomSeed: () => number
  private readonly runSaver: Debouncer
  private unsubscribeRun: (() => void) | null = null

  constructor(options: SessionOptions) {
    this.storage = options.storage
    this.randomSeed = options.randomSeed
    this.runSaver = createDebouncer(() => this.saveRunNow(), options.runSaveDelayMs ?? 300)

    const meta = loadMeta(this.storage)
    if (meta.kind === 'corrupt') this.notices.push(NOTICES.metaCorrupt)
    if (meta.kind === 'unavailable') this.notices.push(NOTICES.unavailable)
    this.meta = new Store(meta.kind === 'loaded' ? meta.data : createMeta(), applyMeta)
    this.meta.subscribe((_events, state) => writeMeta(this.storage, state))

    const run = loadRun(this.storage)
    if (run.kind === 'corrupt') this.notices.push(NOTICES.runCorrupt)
    if (run.kind === 'loaded') this.resume(run.data)
  }

  get run(): RunState | null {
    return this.runStore?.getState() ?? null
  }

  get lastChoice(): RunChoice {
    return this.choice
  }

  step(): Step {
    const run = this.run
    if (!run) return this.outcome ? { kind: 'result', outcome: this.outcome } : { kind: 'idle' }
    const round = roundOf(run)
    if (round) return { kind: 'battle', config: this.battleConfig(run, round) }
    return { kind: 'prep' }
  }

  startRun(choice: RunChoice = this.choice): Step {
    this.choice = choice
    this.outcome = null
    const run = createRun({ seed: this.randomSeed(), characterId: choice.characterId, stageId: choice.stageId, meta: this.meta.getState(), startWeapon: choice.startWeapon ?? null })
    this.attachRun(run)
    this.saveRunNow()
    return this.step()
  }

  /** Records a finished battle round and returns the next step. */
  reportBattle(result: BattleResult): Step {
    const run = this.run
    const round = run && roundOf(run)
    if (!this.runStore || !round) return this.step()
    this.runStore.dispatch(toRunCommand(round, result))
    this.settleIfOver()
    // Entering prep is a save point (spec §5); settled runs are already cleared.
    if (this.run?.phase.type === 'prep') {
      this.runSaver.cancel()
      this.saveRunNow()
    }
    return this.step()
  }

  /** Shop, bag and staging commands during prep. Returns the run events (including rejections). */
  dispatchPrep(command: PrepCommand): RunEvent[] {
    return this.runStore?.dispatch(command) ?? []
  }

  /** Dev bot: lets a balance strategy shop and place for this prep, then starts the next round. */
  autoPrep(strategy: (run: RunState) => RunState): Step {
    const run = this.run
    if (!this.runStore || !run || run.phase.type !== 'prep') return this.step()
    this.runStore.replace(strategy(run))
    return this.nextWave()
  }

  /** Leaves prep for the next wave (or the boss). The run is saved immediately in its battle phase. */
  nextWave(): Step {
    this.runStore?.dispatch({ type: 'nextWave' })
    this.runSaver.cancel()
    this.saveRunNow()
    return this.step()
  }

  /** Prep → 스테이지 포기: ends the run as a loss at the current prep and settles it. No-op without a run. */
  abandonRun(): Step {
    if (!this.runStore) return this.step()
    this.runStore.dispatch({ type: 'abandon' })
    this.settleIfOver()
    return this.step()
  }

  dismissResult(): Step {
    this.outcome = null
    return this.step()
  }

  /** Settings → 모든 기록 삭제: drops the run and all meta progress (stars, gold, growth, perks, unlocks, records, tutorial). */
  resetProgress(): Step {
    this.detachRun()
    this.outcome = null
    clearRun(this.storage)
    this.meta.replace(createMeta())
    return this.step()
  }

  /** Writes any pending run save now (tab hidden / page closing). */
  flush(): void {
    this.runSaver.flush()
  }

  private resume(run: RunState): void {
    this.choice = { characterId: run.characterId, stageId: run.stageId }
    this.attachRun(run)
    if (run.phase.type === 'wave' || run.phase.type === 'boss') {
      // No mid-round resume (spec §2.1/§5): the round counts as lost where it was interrupted.
      this.notices.push(NOTICES.interrupted)
      this.runStore?.dispatch({ type: 'abandon' })
    }
    this.settleIfOver()
  }

  private attachRun(run: RunState): void {
    this.unsubscribeRun?.()
    const store = new Store(run, applyRun)
    this.unsubscribeRun = store.subscribe(() => this.runSaver.schedule())
    this.runStore = store
  }

  private settleIfOver(): void {
    const run = this.run
    const summary = run && summarizeRun(run)
    if (!summary) return
    const events = this.meta.dispatch({ type: 'runFinished', summary })
    let starsGained = 0
    const unlocked: UnlockId[] = []
    for (const e of events) {
      if (e.type === 'starsChanged') starsGained += e.delta
      if (e.type === 'unlocked') unlocked.push(e.id)
    }
    this.outcome = { summary, starsGained, unlocked }
    this.detachRun()
    clearRun(this.storage)
  }

  private detachRun(): void {
    this.runSaver.cancel()
    this.unsubscribeRun?.()
    this.unsubscribeRun = null
    this.runStore = null
  }

  private saveRunNow(): void {
    const run = this.run
    if (run) writeRun(this.storage, run)
  }

  private battleConfig(run: RunState, round: Round): BattleConfig {
    const index = round.kind === 'boss' ? BOSS_REACHED : round.index
    return {
      stageId: run.stageId,
      characterId: run.characterId,
      round,
      loadout: computeLoadout(run.bag, run.characterId, run.mods),
      seed: hashSeed(run.seed, index),
    }
  }
}

function roundOf(run: RunState): Round | null {
  if (run.phase.type === 'wave') return { kind: 'wave', index: run.phase.index }
  if (run.phase.type === 'boss') return { kind: 'boss' }
  return null
}
```

`src/prep/describe.ts`:
```ts
import { ITEMS, STAR_DAMAGE, type AccessoryEffect, type WeaponPattern } from '../core/data/items'
import type { ItemId, RejectReason, Star } from '../core/types'

export const REJECT_MESSAGES: Readonly<Record<RejectReason, string>> = {
  wrongPhase: '지금은 할 수 없어요',
  notEnoughCoins: '코인이 부족해요',
  stagingFull: '대기칸이 가득 찼어요',
  emptySlot: '이미 산 칸이에요',
  unknownItem: '알 수 없는 아이템이에요',
  outOfBag: '가방 밖에는 놓을 수 없어요',
  blocked: '다른 아이템과 겹쳐요',
  notTouchingBag: '가방 조각은 가방에 맞닿게 놓아야 해요',
  outOfBoard: '더 넓힐 수 없는 자리예요',
  bagPieceNotInStaging: '가방 조각은 대기칸에서 놓아요',
  maxLevel: '이미 최대 단계예요',
  notEnoughGold: '골드가 부족해요',
  levelCapped: '돌파해야 더 올릴 수 있어요',
  levelTooLow: '성장 레벨이 부족해요',
  alreadyOwned: '이미 가지고 있어요',
  notEnoughStars: '별이 부족해요',
  invalidAmount: '잘못된 코인 값이에요',
}

const PATTERN_TEXT: Readonly<Record<WeaponPattern, string>> = {
  stab: '가장 가까운 적을 찌름',
  arc: '앞쪽 120°를 벰',
  projectile: '화살을 쏨',
  pierce: '직선으로 관통',
  boomerang: '던졌다가 돌아오며 관통',
  spin: '몸 주위를 회전',
  explosion: '적 위치에 범위 폭발',
  chain: '적 4명까지 번개 연쇄',
}

/** One decimal at most: 36, 9.6, 5.4. */
const num = (v: number): number => Math.round(v * 10) / 10

function effectText(effect: AccessoryEffect, power: number): string {
  switch (effect.kind) {
    case 'damagePct':
      return `닿은 무기 피해 +${num(effect.value * power)}%`
    case 'attackSpeedPct':
      return `닿은 무기 공격속도 +${num(effect.value * power)}%`
    case 'burn':
      return `닿은 무기 적중 시 화상 ${effect.duration}초 (초당 ${num(effect.dps * power)})`
    case 'armor':
      return `방어 +${num(effect.value * power)}`
    case 'maxHp':
      return `최대 체력 +${num(effect.value * power)}`
    case 'regen':
      return `체력 회복 +${num(effect.value * power)}/초`
    case 'magnet':
      return `코인 끌어오는 범위 +${num(effect.value * power)}`
    case 'coinPct':
      return `코인 획득 +${num(effect.value * power)}%`
  }
}

export function itemTitle(itemId: ItemId, star: Star = 1): string {
  const name = ITEMS[itemId].name
  return star > 1 ? `${name} ★${star}` : name
}

export function shapeLabel(itemId: ItemId): string {
  const def = ITEMS[itemId]
  return `${def.w}×${def.h}`
}

/** Short lines for cards and the long-press tooltip. */
export function itemLines(itemId: ItemId, star: Star = 1): string[] {
  const def = ITEMS[itemId]
  if (def.kind === 'weapon') {
    const damage = Math.round(def.damage * STAR_DAMAGE[star] * 10) / 10
    return [`피해 ${damage} · ${def.cooldown}초`, `사거리 ${def.range}`, PATTERN_TEXT[def.pattern]]
  }
  if (def.kind === 'accessory') return [effectText(def.effect, STAR_DAMAGE[star])]
  return ['가방 칸 2개 추가', '가방 바깥에 맞닿게 놓기']
}
```

`src/prep/layout.ts`:
```ts
import { BOARD_H, BOARD_W, SHOP_SLOTS, STAGING_SLOTS, STAGING_SLOTS_MAX } from '../core/constants'
import type { Cell } from '../core/types'

/** Prep screen layout in logical 360×640 pixels (drawn at 1×). */
export interface Rect {
  x: number
  y: number
  w: number
  h: number
}

export const CELL = 48
export const BOARD = { x: 36, y: 258, w: BOARD_W * CELL, h: BOARD_H * CELL } as const
export const HEADER: Rect = { x: 0, y: 0, w: 360, h: 28 }
export const REROLL: Rect = { x: 6, y: 148, w: 164, h: 28 }
export const SELL: Rect = { x: 182, y: 148, w: 172, h: 28 }
/** 스테이지 포기: small header button left of the coin icon (x≈292). */
export const GIVE_UP: Rect = { x: 212, y: 3, w: 76, h: 22 }
/** Touch target for GIVE_UP: the full header height, still clear of the coin count. */
export const GIVE_UP_HIT: Rect = { x: 206, y: 0, w: 84, h: 28 }
export const QUIT_PANEL: Rect = { x: 50, y: 232, w: 260, h: 176 }
export const QUIT_CANCEL: Rect = { x: 66, y: 352, w: 110, h: 40 }
export const QUIT_CONFIRM: Rect = { x: 184, y: 352, w: 110, h: 40 }
export const ROTATE: Rect = { x: 36, y: 530, w: 92, h: 36 }
export const NEXT: Rect = { x: 140, y: 530, w: 184, h: 36 }
export const SUMMARY_Y = 506
export const STAGING_Y = 200

export function cardRect(slot: number): Rect {
  if (slot < 0 || slot >= SHOP_SLOTS) throw new Error(`bad shop slot ${slot}`)
  return { x: 6 + slot * 88, y: 36, w: 82, h: 104 }
}

export function stagingRect(slot: number): Rect {
  if (slot < 0 || slot >= STAGING_SLOTS_MAX) throw new Error(`bad staging slot ${slot}`)
  return { x: 92 + slot * 64, y: STAGING_Y, w: CELL, h: CELL }
}

export function contains(r: Rect, x: number, y: number): boolean {
  return x >= r.x && x < r.x + r.w && y >= r.y && y < r.y + r.h
}

/** Board cell under a screen point, or null outside the 6×5 board. */
export function boardCellAt(x: number, y: number): Cell | null {
  const cx = Math.floor((x - BOARD.x) / CELL)
  const cy = Math.floor((y - BOARD.y) / CELL)
  return cx >= 0 && cy >= 0 && cx < BOARD_W && cy < BOARD_H ? { x: cx, y: cy } : null
}

/** Top-left screen point of a board cell. */
export function cellOrigin(cell: Cell): { x: number; y: number } {
  return { x: BOARD.x + cell.x * CELL, y: BOARD.y + cell.y * CELL }
}

/**
 * Anchor (top-left) cell for a dragged item: the pointer minus where the item was grabbed,
 * rounded to the nearest cell. May be off the board; placement checks reject it.
 */
export function anchorCell(pointerX: number, pointerY: number, grabX: number, grabY: number): Cell {
  // `+ 0` turns the -0 that Math.round gives for small negatives into 0.
  return {
    x: Math.round((pointerX - grabX - BOARD.x) / CELL) + 0,
    y: Math.round((pointerY - grabY - BOARD.y) / CELL) + 0,
  }
}

/** Staging slot under (x, y) among the first `count` slots (3, or 4 with the perk), or -1. */
export function stagingSlotAt(x: number, y: number, count: number = STAGING_SLOTS): number {
  for (let i = 0; i < count; i++) if (contains(stagingRect(i), x, y)) return i
  return -1
}
```

`src/prep/summary.ts`:
```ts
import { computeLoadout } from '../core/bag/loadout'
import { effectiveDps } from '../core/balance'
import type { RunState } from '../core/types'

export interface LoadoutSummary {
  dps: number
  armor: number
  maxHp: number
  regen: number
}

/** Numbers for the prep screen's loadout line (same model as the balance simulation). */
export function loadoutSummary(run: RunState): LoadoutSummary {
  const loadout = computeLoadout(run.bag, run.characterId, run.mods)
  return {
    dps: Math.round(effectiveDps(loadout)),
    armor: loadout.player.armor,
    maxHp: loadout.player.maxHp,
    regen: loadout.player.regen,
  }
}

export interface SummaryChange {
  /** e.g. "피해/초 +12" or "방어 -1". */
  label: string
  better: boolean
}

const SUMMARY_LABELS: readonly [keyof LoadoutSummary, string][] = [
  ['dps', '피해/초'],
  ['armor', '방어'],
  ['maxHp', '체력'],
  ['regen', '회복'],
]

/** What changed between two summaries, for the brief green/red flash after a drop (spec §4.4). */
export function summaryChanges(before: LoadoutSummary, after: LoadoutSummary): SummaryChange[] {
  const changes: SummaryChange[] = []
  for (const [key, name] of SUMMARY_LABELS) {
    const diff = Math.round((after[key] - before[key]) * 10) / 10
    if (diff !== 0) changes.push({ label: `${name} ${diff > 0 ? '+' : ''}${diff}`, better: diff > 0 })
  }
  return changes
}
```

`src/game/scenes/PrepScene.ts`:
```ts
import Phaser from 'phaser'
import { greedyStrategy } from '../../core/balance'
import { itemCells, rotatedSize } from '../../core/bag/grid'
import { BOARD_H, BOARD_W, WAVE_COUNT } from '../../core/constants'
import { ITEMS } from '../../core/data/items'
import { priceOf, rerollCost, sellRefund } from '../../core/shop'
import type { ItemId, PlacedItem, Rotation, RunEvent, RunState } from '../../core/types'
import type { GameSession, PrepCommand, Step } from '../../flow/session'
import { REJECT_MESSAGES, itemLines, itemTitle, shapeLabel } from '../../prep/describe'
import { BOARD, CELL, GIVE_UP, GIVE_UP_HIT, NEXT, QUIT_CANCEL, QUIT_CONFIRM, QUIT_PANEL, REROLL, ROTATE, SELL, STAGING_Y, SUMMARY_Y, anchorCell, boardCellAt, cardRect, cellOrigin, contains, stagingRect, stagingSlotAt, type Rect } from '../../prep/layout'
import { ACCESSORY_HINT, FIRST_PREP_HINT, firstAccessoryBought, showFirstPrepHint } from '../../prep/hints'
import { findOwned, previewDrop } from '../../prep/preview'
import { nextRotation, rotateInBag } from '../../prep/rotate'
import { loadoutSummary, summaryChanges, type LoadoutSummary } from '../../prep/summary'
import { itemTexture, itemTint } from '../assets'
import { COLORS, TEXT_STYLE, VIEW_W } from '../view'

const LONG_PRESS_MS = 450
const DRAG_THRESHOLD = 6
const HOVER_MS = 300
/** Spec §4.6: one art pixel is 3 screen pixels for every block shape. */
const ART_SCALE = 3
const KIND_COLORS = {
  weapon: { fill: 0x405c8c, line: 0x96b4e6 },
  accessory: { fill: 0x786028, line: 0xf0c86e },
  bagPiece: { fill: 0x5d3a1a, line: 0xa0682f },
} as const
const MUTED = '#94b0c2'
const GOLD = '#ffcd75'

type HoverTarget = { kind: 'offer'; slot: number } | { kind: 'owned'; uid: string }

interface Press {
  uid: string
  from: 'staging' | 'bag'
  rot: Rotation
  /** Pointer offset from the item's top-left, in board pixels. */
  grabX: number
  grabY: number
  startX: number
  startY: number
  pointer: Phaser.Input.Pointer
  dragging: boolean
  ghost: Phaser.GameObjects.Container | null
  timer: Phaser.Time.TimerEvent | null
}

/** Shop, staging and the block-puzzle bag between rounds. All rules go through GameSession/core. */
export class PrepScene extends Phaser.Scene {
  private session!: GameSession
  private goTo!: (step: Step) => void
  private layer!: Phaser.GameObjects.Container
  private overlay!: Phaser.GameObjects.Graphics
  private overlayText!: Phaser.GameObjects.Text
  private press: Press | null = null
  private selected: string | null = null
  /** Rotation chosen for staged items (core keeps rotation only for placed ones); used when they are dragged. */
  private stagingRot = new Map<string, Rotation>()
  private tooltip: Phaser.GameObjects.Container | null = null
  private toasts = 0
  private hoverKey: string | null = null
  private hoverTimer: Phaser.Time.TimerEvent | null = null
  private hint: Phaser.GameObjects.Container | null = null
  private hintTween: Phaser.Tweens.Tween | null = null
  private hintSlot = -1
  private quitPanel: Phaser.GameObjects.Container | null = null

  constructor() {
    super('prep')
  }

  create(): void {
    this.session = this.registry.get('session') as GameSession
    this.goTo = this.registry.get('goTo') as (step: Step) => void
    this.press = null
    this.selected = null
    this.stagingRot = new Map()
    this.tooltip = null
    this.toasts = 0
    this.hoverKey = null
    this.hoverTimer = null
    this.hint = null
    this.hintTween = null
    this.hintSlot = -1
    this.quitPanel = null
    this.cameras.main.setBackgroundColor(COLORS.ink)
    this.layer = this.add.container(0, 0)
    this.overlay = this.add.graphics().setDepth(50)
    this.overlayText = this.add.text(0, 0, '', { ...TEXT_STYLE, fontFamily: 'Galmuri11', fontSize: '14px', color: GOLD }).setOrigin(0.5).setDepth(52)
    this.input.on('pointerdown', (p: Phaser.Input.Pointer) => this.onDown(p))
    this.input.on('pointermove', (p: Phaser.Input.Pointer) => this.onMove(p))
    this.input.on('pointerup', (p: Phaser.Input.Pointer) => this.onUp(p))
    // A release outside the canvas only fires this one; without it the press would never end.
    this.input.on('pointerupoutside', (p: Phaser.Input.Pointer) => this.onUp(p))
    this.input.on('gameout', () => this.clearHover())
    this.input.keyboard?.on('keydown-R', () => this.rotate())
    this.render()
    for (const notice of this.session.notices.splice(0)) this.toast(notice)
    if (this.registry.get('autopilot') === true) {
      this.toast('봇이 정비하는 중…')
      this.time.delayedCall(1500, () => this.goTo(this.session.autoPrep(greedyStrategy())))
    }
  }

  private get run(): RunState | null {
    return this.session.run
  }

  // --- rendering --------------------------------------------------------------

  private render(): void {
    const run = this.run
    this.layer.removeAll(true)
    if (!run || run.phase.type !== 'prep') return
    const index = run.phase.index
    const add = <T extends Phaser.GameObjects.GameObject>(o: T): T => {
      this.layer.add(o)
      return o
    }
    const text = (x: number, y: number, value: string, style: Phaser.Types.GameObjects.Text.TextStyle = TEXT_STYLE) => add(this.add.text(x, y, value, style))

    add(this.add.rectangle(0, 0, VIEW_W, 28, COLORS.panel).setOrigin(0))
    text(8, 8, index < WAVE_COUNT ? `정비 ${index}/${WAVE_COUNT}` : `정비 ${index}/${WAVE_COUNT} · 다음은 보스`)
    add(this.add.rectangle(GIVE_UP.x, GIVE_UP.y, GIVE_UP.w, GIVE_UP.h, 0x1a1c2c).setOrigin(0).setStrokeStyle(1, 0x3b4252))
    text(GIVE_UP.x + GIVE_UP.w / 2, GIVE_UP.y + GIVE_UP.h / 2, '스테이지 포기', { ...TEXT_STYLE, fontSize: '9px', color: MUTED }).setOrigin(0.5)
    add(this.add.image(VIEW_W - 60, 14, 'coin_anim_f0').setScale(2))
    text(VIEW_W - 48, 8, String(run.coins), { ...TEXT_STYLE, color: GOLD })

    run.shop.offers.forEach((itemId, slot) => this.renderCard(run, slot, itemId, add, text))

    const cost = rerollCost(run)
    this.button(REROLL, cost === 0 ? '무료 새로고침' : `새로고침 ${cost}`, run.coins >= cost, add, text)
    add(this.add.rectangle(SELL.x, SELL.y, SELL.w, SELL.h, 0x3b1b24).setOrigin(0).setStrokeStyle(1, 0xb13e53))
    text(SELL.x + SELL.w / 2, SELL.y + SELL.h / 2, '여기로 끌어 판매', { ...TEXT_STYLE, color: '#ef7d57' }).setOrigin(0.5)

    text(8, STAGING_Y + 16, '대기칸', { ...TEXT_STYLE, color: MUTED })
    for (let i = 0; i < run.staging.length; i++) {
      const r = stagingRect(i)
      const item = run.staging[i]
      const isSelected = item !== null && item !== undefined && item.uid === this.selected
      add(this.add.rectangle(r.x, r.y, r.w, r.h, 0x1b2148).setOrigin(0).setStrokeStyle(isSelected ? 2 : 1, isSelected ? 0xffcd75 : 0x3b4252))
      if (item && !(this.press?.dragging && item.uid === this.press.uid)) {
        add(this.itemArt(item.itemId, this.stagingRot.get(item.uid) ?? 0, r, ART_SCALE))
        if (item.star > 1) text(r.x + r.w - 2, r.y + 2, `★${item.star}`, { ...TEXT_STYLE, color: GOLD }).setOrigin(1, 0)
      }
    }

    const open = new Set(run.bag.cells)
    for (let y = 0; y < BOARD_H; y++) {
      for (let x = 0; x < BOARD_W; x++) {
        const o = cellOrigin({ x, y })
        const inBag = open.has(`${x},${y}`)
        add(this.add.rectangle(o.x + 1, o.y + 1, CELL - 2, CELL - 2, inBag ? 0x2b3463 : 0x1a1c2c).setOrigin(0).setStrokeStyle(1, inBag ? 0x3b4a80 : 0x262b40))
      }
    }
    for (const item of run.bag.items) if (!(this.press?.dragging && item.uid === this.press.uid)) this.renderPlaced(item, add, text)

    const s = loadoutSummary(run)
    text(VIEW_W / 2, SUMMARY_Y, `피해/초 ${s.dps}   방어 ${s.armor}   체력 ${s.maxHp}${s.regen > 0 ? `   회복 ${s.regen}/초` : ''}`, { ...TEXT_STYLE, color: MUTED }).setOrigin(0.5, 0)
    this.button(ROTATE, '회전 (R)', this.selected !== null, add, text)
    this.button(NEXT, index < WAVE_COUNT ? `다음 웨이브 ${index + 1} >` : '보스 전투 >', true, add, text)
    this.renderFirstPrepHint(run)
  }

  /** Spec §2.11: a finger gliding from the first staged item to the bag until the player places one. */
  private renderFirstPrepHint(run: RunState): void {
    const slot = run.staging.findIndex((s) => s !== null)
    const wanted = !this.press?.dragging && slot >= 0 && showFirstPrepHint(run, this.session.meta.getState())
    if (wanted && this.hint && this.hintSlot === slot) return // keep gliding; unrelated re-renders must not restart it
    this.removeHint()
    if (!wanted) return
    const from = stagingRect(slot)
    const to = cellOrigin({ x: 1, y: 1 })
    const c = this.add.container(0, 0).setDepth(65)
    const label = this.add.text(VIEW_W / 2, BOARD.y + BOARD.h - 12, FIRST_PREP_HINT, { ...TEXT_STYLE, color: GOLD, backgroundColor: '#1a1c2c', padding: { x: 4, y: 1 } }).setOrigin(0.5)
    const finger = this.add.circle(from.x + from.w / 2, from.y + from.h / 2, 7, COLORS.white, 0.85).setStrokeStyle(2, 0x1a1c2c)
    c.add([label, finger])
    this.hintTween = this.tweens.add({ targets: finger, x: to.x + CELL / 2, y: to.y + CELL / 2, duration: 900, delay: 250, hold: 250, repeat: -1, repeatDelay: 300, ease: 'Sine.easeInOut' })
    this.hint = c
    this.hintSlot = slot
  }

  private removeHint(): void {
    this.hintTween?.remove()
    this.hintTween = null
    this.hint?.destroy()
    this.hint = null
    this.hintSlot = -1
  }

  /** Spec §2.11: a one-time bubble over staging when the first accessory is bought. */
  private showAccessoryHint(): void {
    const bubble = this.add.text(VIEW_W / 2, STAGING_Y - 12, ACCESSORY_HINT, { ...TEXT_STYLE, color: '#1a1c2c', backgroundColor: '#ffcd75', padding: { x: 6, y: 3 } }).setOrigin(0.5).setDepth(66)
    this.tweens.add({ targets: bubble, alpha: 0, delay: 2500, duration: 400, onComplete: () => bubble.destroy() })
  }

  private renderCard(
    run: RunState,
    slot: number,
    itemId: ItemId | null,
    add: <T extends Phaser.GameObjects.GameObject>(o: T) => T,
    text: (x: number, y: number, v: string, s?: Phaser.Types.GameObjects.Text.TextStyle) => Phaser.GameObjects.Text,
  ): void {
    const r = cardRect(slot)
    add(this.add.rectangle(r.x, r.y, r.w, r.h, COLORS.panel).setOrigin(0).setStrokeStyle(1, itemId ? 0x5d6b9c : 0x262b40))
    if (!itemId) {
      text(r.x + r.w / 2, r.y + r.h / 2, '구매함', { ...TEXT_STYLE, color: MUTED }).setOrigin(0.5)
      return
    }
    add(this.itemArt(itemId, 0, { x: r.x, y: r.y + 4, w: r.w, h: 52 }))
    text(r.x + r.w / 2, r.y + 60, ITEMS[itemId].name, TEXT_STYLE).setOrigin(0.5, 0)
    const price = priceOf(run, itemId)
    text(r.x + r.w / 2 - 6, r.y + 76, String(price), { ...TEXT_STYLE, color: run.coins >= price ? GOLD : '#ef7d57' }).setOrigin(1, 0)
    add(this.add.image(r.x + r.w / 2 + 4, r.y + 82, 'coin_anim_f0'))
    text(r.x + r.w / 2, r.y + 90, shapeLabel(itemId), { ...TEXT_STYLE, color: MUTED }).setOrigin(0.5, 0)
  }

  private renderPlaced(
    item: PlacedItem,
    add: <T extends Phaser.GameObjects.GameObject>(o: T) => T,
    text: (x: number, y: number, v: string, s?: Phaser.Types.GameObjects.Text.TextStyle) => Phaser.GameObjects.Text,
  ): void {
    const colors = KIND_COLORS[ITEMS[item.itemId].kind]
    const g = add(this.add.graphics())
    for (const c of itemCells(item)) {
      const o = cellOrigin(c)
      g.fillStyle(colors.fill).fillRect(o.x + 3, o.y + 3, CELL - 6, CELL - 6)
    }
    const { w, h } = rotatedSize(item.itemId, item.rot)
    const o = cellOrigin(item)
    g.lineStyle(2, item.uid === this.selected ? 0xffcd75 : colors.line).strokeRect(o.x + 2, o.y + 2, w * CELL - 4, h * CELL - 4)
    add(this.itemArt(item.itemId, item.rot, { x: o.x, y: o.y, w: w * CELL, h: h * CELL }, ART_SCALE))
    if (item.star > 1) text(o.x + w * CELL - 4, o.y + 4, `★${item.star}`, { ...TEXT_STYLE, color: GOLD }).setOrigin(1, 0)
  }

  /** Item art centred in `r`, rotated, at the largest integer scale that fits (min 1, max `maxScale`). */
  private itemArt(itemId: ItemId, rot: Rotation, r: Rect, maxScale = Infinity): Phaser.GameObjects.Image {
    const img = this.add.image(r.x + r.w / 2, r.y + r.h / 2, itemTexture(itemId)).setRotation((rot * Math.PI) / 2)
    const sideways = rot % 2 === 1
    const fw = sideways ? img.height : img.width
    const fh = sideways ? img.width : img.height
    img.setScale(Math.max(1, Math.min(maxScale, Math.floor(Math.min((r.w - 6) / fw, (r.h - 6) / fh)))))
    const tint = itemTint(itemId)
    if (tint !== null) img.setTint(tint)
    return img
  }

  private button(
    r: Rect,
    label: string,
    enabled: boolean,
    add: <T extends Phaser.GameObjects.GameObject>(o: T) => T,
    text: (x: number, y: number, v: string, s?: Phaser.Types.GameObjects.Text.TextStyle) => Phaser.GameObjects.Text,
  ): void {
    add(this.add.rectangle(r.x, r.y, r.w, r.h, enabled ? COLORS.panel : 0x1a1c2c).setOrigin(0).setStrokeStyle(1, enabled ? COLORS.white : 0x3b4252))
    text(r.x + r.w / 2, r.y + r.h / 2, label, { ...TEXT_STYLE, color: enabled ? '#f4f4f4' : MUTED }).setOrigin(0.5)
  }

  // --- input -----------------------------------------------------------------

  private onDown(p: Phaser.Input.Pointer): void {
    const run = this.run
    if (!run) return
    this.clearHover()
    if (this.quitPanel) return this.onQuitDown(p)
    if (this.press?.dragging && p.id !== this.press.pointer.id) return this.rotate()
    if (this.press) return
    if (contains(NEXT, p.x, p.y)) return this.goTo(this.session.nextWave())
    if (contains(GIVE_UP_HIT, p.x, p.y)) return this.openQuit(run)
    if (contains(ROTATE, p.x, p.y)) return this.rotate()
    if (contains(REROLL, p.x, p.y)) return this.dispatch({ type: 'reroll' })
    for (let slot = 0; slot < run.shop.offers.length; slot++) {
      if (contains(cardRect(slot), p.x, p.y)) {
        const itemId = run.shop.offers[slot]
        if (itemId) this.dispatch({ type: 'buy', slot })
        return
      }
    }
    const stagingSlot = stagingSlotAt(p.x, p.y, run.staging.length)
    const staged = stagingSlot >= 0 ? run.staging[stagingSlot] : null
    if (staged) return this.beginPress(p, staged.uid, 'staging', this.stagingRot.get(staged.uid) ?? 0, CELL / 2, CELL / 2)
    const cell = boardCellAt(p.x, p.y)
    const placed = cell ? run.bag.items.find((i) => itemCells(i).some((c) => c.x === cell.x && c.y === cell.y)) : undefined
    if (placed) {
      this.selected = placed.uid
      const o = cellOrigin(placed)
      this.beginPress(p, placed.uid, 'bag', placed.rot, p.x - o.x, p.y - o.y)
      this.render()
      return
    }
    // Empty board cell or empty area: drop the selection.
    if (this.selected !== null) {
      this.selected = null
      this.render()
    }
  }

  private beginPress(p: Phaser.Input.Pointer, uid: string, from: Press['from'], rot: Rotation, grabX: number, grabY: number): void {
    const press: Press = { uid, from, rot, grabX, grabY, startX: p.x, startY: p.y, pointer: p, dragging: false, ghost: null, timer: null }
    press.timer = this.time.delayedCall(LONG_PRESS_MS, () => {
      if (this.press === press && !press.dragging) this.showOwnedTooltip(uid)
    })
    this.press = press
  }

  private onMove(p: Phaser.Input.Pointer): void {
    if (this.quitPanel) return
    const press = this.press
    if (!press) return this.onHover(p)
    if (p.id !== press.pointer.id) return
    if (!press.dragging) {
      if (Math.hypot(p.x - press.startX, p.y - press.startY) < DRAG_THRESHOLD) return
      press.dragging = true
      press.timer?.remove()
      this.hideTooltip()
      this.render()
      this.buildGhost()
    }
    this.updateDrag(p)
  }

  private onUp(p: Phaser.Input.Pointer): void {
    const press = this.press
    if (!press || p.id !== press.pointer.id) return
    press.timer?.remove()
    this.hideTooltip()
    this.press = null
    press.ghost?.destroy()
    this.overlay.clear()
    this.overlayText.setText('')
    // A cancelled touch (touchcancel) never drops anything.
    if (press.dragging && !p.wasCanceled) this.drop(press, p)
    else {
      // A tap on a staged item selects it, so it can be rotated before it is dragged into the bag.
      if (!press.dragging && press.from === 'staging') this.selected = press.uid
      this.render()
    }
  }

  private drop(press: Press, p: Phaser.Input.Pointer): void {
    if (contains(SELL, p.x, p.y)) {
      if (this.selected === press.uid) this.selected = null
      return this.dispatch({ type: 'sell', uid: press.uid })
    }
    if (boardCellAt(p.x, p.y)) {
      const a = anchorCell(p.x, p.y, press.grabX, press.grabY)
      return this.dispatch({ type: 'place', uid: press.uid, x: a.x, y: a.y, rot: press.rot })
    }
    if (press.from === 'bag' && p.y >= STAGING_Y - 8 && p.y < BOARD.y - 4) {
      this.stagingRot.set(press.uid, press.rot) // keep the orientation it had in the bag
      return this.dispatch({ type: 'unplace', uid: press.uid })
    }
    this.render()
  }

  /** Rotates the dragged item, or the selected bag item in place. */
  private rotate(): void {
    if (this.quitPanel) return
    const press = this.press
    if (press?.dragging) {
      press.rot = ((press.rot + 1) % 4) as Rotation
      const run = this.run
      const owned = run && findOwned(run, press.uid)
      if (owned) {
        const { w, h } = rotatedSize(owned.itemId, press.rot)
        press.grabX = Math.min(press.grabX, w * CELL - CELL / 2)
        press.grabY = Math.min(press.grabY, h * CELL - CELL / 2)
      }
      this.buildGhost()
      this.updateDrag(press.pointer)
      return
    }
    const run = this.run
    const uid = this.selected
    if (!run || !uid) return
    if (run.staging.some((s) => s?.uid === uid)) {
      this.stagingRot.set(uid, nextRotation(this.stagingRot.get(uid) ?? 0))
      return this.render()
    }
    // In the bag: turn in place, else nudge to the nearest spot that fits, else back to staging (turned).
    const r = rotateInBag(run, uid)
    if (r.kind === 'place') return this.dispatch({ type: 'place', uid, x: r.x, y: r.y, rot: r.rot })
    if (r.kind === 'staging') {
      this.stagingRot.set(uid, r.rot)
      this.dispatch({ type: 'unplace', uid })
      this.selected = uid
      this.toast('자리가 없어 대기칸으로 옮겼어요')
      return this.render()
    }
    this.toast(REJECT_MESSAGES.stagingFull)
  }

  private buildGhost(): void {
    const press = this.press
    const owned = press && this.run && findOwned(this.run, press.uid)
    if (!press || !owned) return
    press.ghost?.destroy()
    const { w, h } = rotatedSize(owned.itemId, press.rot)
    const colors = KIND_COLORS[ITEMS[owned.itemId].kind]
    const g = this.add.graphics()
    g.fillStyle(colors.fill, 0.7).fillRect(2, 2, w * CELL - 4, h * CELL - 4).lineStyle(2, colors.line).strokeRect(2, 2, w * CELL - 4, h * CELL - 4)
    const img = this.itemArt(owned.itemId, press.rot, { x: 0, y: 0, w: w * CELL, h: h * CELL }, ART_SCALE)
    press.ghost = this.add.container(0, 0, [g, img]).setDepth(60).setAlpha(0.9)
  }

  private updateDrag(p: Phaser.Input.Pointer): void {
    const press = this.press
    const run = this.run
    if (!press?.ghost || !run) return
    press.ghost.setPosition(p.x - press.grabX, p.y - press.grabY)
    this.overlay.clear()
    this.overlayText.setText('')
    if (contains(SELL, p.x, p.y)) {
      const owned = findOwned(run, press.uid)
      this.overlay.fillStyle(0xb13e53, 0.5).fillRect(SELL.x, SELL.y, SELL.w, SELL.h)
      if (owned) this.overlayText.setPosition(SELL.x + SELL.w / 2, SELL.y - 10).setText(`판매 +${sellRefund(owned, this.run?.mods.sellRate ?? 0.5)}`)
      return
    }
    if (!boardCellAt(p.x, p.y)) return
    const a = anchorCell(p.x, p.y, press.grabX, press.grabY)
    const preview = previewDrop(run, press.uid, a.x, a.y, press.rot)
    const color = preview.kind === 'reject' ? 0xb13e53 : preview.kind === 'merge' ? 0xffcd75 : 0x38b764
    this.overlay.fillStyle(color, 0.4)
    for (const c of preview.cells) {
      if (c.x < 0 || c.y < 0 || c.x >= BOARD_W || c.y >= BOARD_H) continue
      const o = cellOrigin(c)
      this.overlay.fillRect(o.x + 1, o.y + 1, CELL - 2, CELL - 2)
    }
    if (preview.kind === 'merge' && preview.star) {
      const o = cellOrigin(preview.cells[0] ?? a)
      this.overlayText.setPosition(o.x + CELL / 2, o.y - 10).setText(`★${preview.star}`)
    }
    const centerX = p.x - press.grabX + CELL / 2
    const centerY = p.y - press.grabY + CELL / 2
    this.overlay.lineStyle(2, 0xffcd75, 0.9)
    for (const uid of preview.links) {
      const target = run.bag.items.find((i) => i.uid === uid)
      if (!target) continue
      const { w, h } = rotatedSize(target.itemId, target.rot)
      const o = cellOrigin(target)
      this.overlay.lineBetween(centerX, centerY, o.x + (w * CELL) / 2, o.y + (h * CELL) / 2)
    }
  }

  // --- give up -----------------------------------------------------------------

  private openQuit(run: RunState): void {
    if (this.quitPanel || run.phase.type !== 'prep') return
    this.hideTooltip()
    const q = this.add.container(0, 0).setDepth(90)
    const P = QUIT_PANEL
    const mid = P.x + P.w / 2
    q.add(this.add.rectangle(0, 0, VIEW_W, 640, COLORS.ink, 0.8).setOrigin(0))
    q.add(this.add.rectangle(P.x, P.y, P.w, P.h, COLORS.panel).setOrigin(0).setStrokeStyle(1, COLORS.white))
    q.add(this.add.text(mid, P.y + 28, '스테이지를 포기할까요?', { ...TEXT_STYLE, fontFamily: 'Galmuri11', fontSize: '12px' }).setOrigin(0.5))
    q.add(this.add.text(mid, P.y + 76, `지금까지 도달한 정비 ${run.phase.index}까지로 정산됩니다`, { ...TEXT_STYLE, color: MUTED, align: 'center', wordWrap: { width: P.w - 32 } }).setOrigin(0.5))
    const button = (r: Rect, label: string, color: string): void => {
      q.add(this.add.rectangle(r.x, r.y, r.w, r.h, 0x1a1c2c).setOrigin(0).setStrokeStyle(1, COLORS.white))
      q.add(this.add.text(r.x + r.w / 2, r.y + r.h / 2, label, { ...TEXT_STYLE, color }).setOrigin(0.5))
    }
    button(QUIT_CANCEL, '취소', '#f4f4f4')
    button(QUIT_CONFIRM, '포기', '#ef7d57')
    this.quitPanel = q
  }

  private onQuitDown(p: Phaser.Input.Pointer): void {
    if (contains(QUIT_CONFIRM, p.x, p.y)) {
      this.quitPanel?.destroy()
      this.quitPanel = null
      this.goTo(this.session.abandonRun())
    } else if (contains(QUIT_CANCEL, p.x, p.y)) {
      this.quitPanel?.destroy()
      this.quitPanel = null
    }
  }

  // --- feedback ---------------------------------------------------------------

  private dispatch(command: PrepCommand): void {
    const before = this.summary()
    const fromStaging = command.type === 'place' && this.run?.staging.some((s) => s?.uid === command.uid) === true
    const events: RunEvent[] = this.session.dispatchPrep(command)
    const meta = this.session.meta.getState()
    if (fromStaging && !meta.tutorial.firstPrep && events.some((e) => e.type === 'placed' || e.type === 'merged')) {
      this.session.meta.dispatch({ type: 'tutorialSeen', key: 'firstPrep' })
    }
    if (firstAccessoryBought(events, meta)) {
      this.session.meta.dispatch({ type: 'tutorialSeen', key: 'firstAccessory' })
      this.showAccessoryHint()
    }
    for (const e of events) {
      if (e.type === 'rejected') this.toast(REJECT_MESSAGES[e.reason])
      if ((e.type === 'sold' || e.type === 'unplaced') && this.selected === e.uid) this.selected = null
    }
    if (this.selected !== null && !(this.run && findOwned(this.run, this.selected))) this.selected = null
    this.render()
    const after = this.summary()
    if (before && after) this.flashChanges(before, after)
  }

  private summary(): LoadoutSummary | null {
    const run = this.run
    return run ? loadoutSummary(run) : null
  }

  /** Floats the changed loadout numbers above the summary line: green when better, red when worse. */
  private flashChanges(before: LoadoutSummary, after: LoadoutSummary): void {
    const changes = summaryChanges(before, after)
    if (changes.length === 0) return
    const labels = changes.map((c) => this.add.text(0, SUMMARY_Y - 14, c.label, { ...TEXT_STYLE, color: c.better ? '#a7f070' : '#ef7d57' }).setDepth(60))
    const gap = 10
    const total = labels.reduce((w, l) => w + l.width, 0) + gap * (labels.length - 1)
    let x = (VIEW_W - total) / 2
    for (const label of labels) {
      label.setX(x)
      x += label.width + gap
    }
    this.tweens.add({ targets: labels, y: SUMMARY_Y - 26, alpha: 0, delay: 500, duration: 600, onComplete: () => labels.forEach((l) => l.destroy()) })
  }

  private showOwnedTooltip(uid: string): void {
    const run = this.run
    const owned = run && findOwned(run, uid)
    if (!owned) return
    this.showTooltip(itemTitle(owned.itemId, owned.star), itemLines(owned.itemId, owned.star), `판매 ${sellRefund(owned, this.run?.mods.sellRate ?? 0.5)}`)
  }

  private showOfferTooltip(slot: number): void {
    const run = this.run
    const itemId = run?.shop.offers[slot]
    if (!run || !itemId) return
    this.showTooltip(itemTitle(itemId, 1), itemLines(itemId, 1), `가격 ${priceOf(run, itemId)}`)
  }

  private showTooltip(title: string, lines: string[], right: string): void {
    this.hideTooltip()
    const c = this.add.container(0, 0).setDepth(70)
    c.add(this.add.rectangle(10, 34, VIEW_W - 20, 34 + lines.length * 14, COLORS.panel, 0.97).setOrigin(0).setStrokeStyle(1, COLORS.white))
    c.add(this.add.text(20, 40, title, { ...TEXT_STYLE, fontFamily: 'Galmuri11', fontSize: '12px' }))
    lines.forEach((line, i) => c.add(this.add.text(20, 58 + i * 14, line, { ...TEXT_STYLE, color: MUTED })))
    c.add(this.add.text(VIEW_W - 20, 40, right, { ...TEXT_STYLE, color: GOLD }).setOrigin(1, 0))
    this.tooltip = c
  }

  /** Mouse-only hover tooltip (spec §2.2); touch pointers use the long press. */
  private onHover(p: Phaser.Input.Pointer): void {
    if (this.quitPanel) return
    const target = p.wasTouch ? null : this.hoverTargetAt(p.x, p.y)
    const key = target ? (target.kind === 'offer' ? `offer:${target.slot}` : `owned:${target.uid}`) : null
    if (key === this.hoverKey) return
    this.clearHover()
    if (!target) return
    this.hoverKey = key
    this.hoverTimer = this.time.delayedCall(HOVER_MS, () => (target.kind === 'offer' ? this.showOfferTooltip(target.slot) : this.showOwnedTooltip(target.uid)))
  }

  private hoverTargetAt(x: number, y: number): HoverTarget | null {
    const run = this.run
    if (!run) return null
    for (let slot = 0; slot < run.shop.offers.length; slot++) {
      if (run.shop.offers[slot] && contains(cardRect(slot), x, y)) return { kind: 'offer', slot }
    }
    const staged = run.staging[stagingSlotAt(x, y, run.staging.length)]
    if (staged) return { kind: 'owned', uid: staged.uid }
    const cell = boardCellAt(x, y)
    const placed = cell ? run.bag.items.find((i) => itemCells(i).some((c) => c.x === cell.x && c.y === cell.y)) : undefined
    return placed ? { kind: 'owned', uid: placed.uid } : null
  }

  private clearHover(): void {
    this.hoverTimer?.remove()
    this.hoverTimer = null
    if (this.hoverKey !== null) this.hideTooltip()
    this.hoverKey = null
  }

  private hideTooltip(): void {
    this.tooltip?.destroy()
    this.tooltip = null
  }

  private toast(message: string): void {
    const y = 600 - this.toasts * 16
    this.toasts += 1
    const label = this.add.text(VIEW_W / 2, y, message, { ...TEXT_STYLE, backgroundColor: '#1a1c2c', padding: { x: 6, y: 2 } }).setOrigin(0.5).setDepth(80)
    this.tweens.add({
      targets: label,
      alpha: 0,
      delay: 1500,
      duration: 400,
      onComplete: () => {
        label.destroy()
        this.toasts -= 1
      },
    })
  }
}
```

`src/menu/progress.ts`:
```ts
import { GROWTH_MAX, GROWTH_STATS, PERK_COST, PERKS, UNLOCKS, growthCap, growthCost, growthStatOf, growthTotals } from '../core/data/meta'
import { perkRequiredLevel } from '../core/meta'
import type { MetaState, PerkId, UnlockId } from '../core/types'

export interface GrowthView {
  level: number
  max: number
  /** Highest level reachable before the next breakthrough. */
  cap: number
  /** At the cap and waiting for a breakthrough perk. */
  needsBreakthrough: boolean
  /** Gold for the next level, or null at the maximum / cap. */
  nextCost: number | null
  canLevel: boolean
  /** What the next level adds, e.g. "공격력 +2%". */
  nextGain: string | null
  /** Totals so far, e.g. ["공격력 +6%", "최대 체력 +8", …]. */
  totals: string[]
}

const fmt = (v: number): string => String(Math.round(v * 10) / 10)

export function growthView(meta: MetaState): GrowthView {
  const cap = growthCap(meta.perks)
  const atCap = meta.level >= cap
  const nextCost = meta.level < GROWTH_MAX && !atCap ? growthCost(meta.level + 1) : null
  const next = meta.level < GROWTH_MAX ? growthStatOf(meta.level + 1) : null
  const totals = growthTotals(meta.level)
  return {
    level: meta.level,
    max: GROWTH_MAX,
    cap,
    needsBreakthrough: atCap && meta.level < GROWTH_MAX,
    nextCost,
    canLevel: nextCost !== null && meta.gold >= nextCost,
    nextGain: next ? `${next.name} +${fmt(next.perLevel)}${next.unit}` : null,
    totals: GROWTH_STATS.map((s) => `${s.name} +${fmt(totals[s.stat])}${s.unit}`),
  }
}

export interface PerkRow {
  id: PerkId
  name: string
  description: string
  owned: boolean
  canBuy: boolean
}

export interface PerkTier {
  tier: 1 | 2 | 3
  requiredLevel: number
  cost: number
  /** The growth level reaches this tier's cap (its perks can be bought). */
  reached: boolean
  /** A perk of this tier is owned, which lifted the cap. */
  opened: boolean
  perks: PerkRow[]
}

export function perkTiers(meta: MetaState): PerkTier[] {
  return ([1, 2, 3] as const).map((tier) => {
    const defs = PERKS.filter((p) => p.tier === tier)
    const requiredLevel = defs[0] ? perkRequiredLevel(defs[0].id) : GROWTH_MAX
    const cost = PERK_COST[tier]
    const reached = meta.level >= requiredLevel
    return {
      tier,
      requiredLevel,
      cost,
      reached,
      opened: defs.some((d) => meta.perks.includes(d.id)),
      perks: defs.map((d) => {
        const owned = meta.perks.includes(d.id)
        return { id: d.id, name: d.name, description: d.description, owned, canBuy: !owned && reached && meta.stars >= cost }
      }),
    }
  })
}

export interface UnlockRow {
  id: UnlockId
  name: string
  condition: string
  unlocked: boolean
}

export function unlockRows(meta: MetaState): UnlockRow[] {
  return UNLOCKS.map((u) => ({ id: u.id, name: u.name, condition: u.condition, unlocked: meta.unlocked.includes(u.id) }))
}
```

`src/menu/result.ts`:
```ts
import { BOSS_REACHED } from '../core/constants'
import { UNLOCKS } from '../core/data/meta'
import { STAGES } from '../core/data/stages'
import type { RunOutcome } from '../flow/session'

export interface ResultView {
  won: boolean
  title: string
  /** e.g. "숲길 · 웨이브 3에서 패배" */
  reached: string
  coins: number
  starsGained: number
  gold: number
  unlocks: string[]
}

export function resultView(outcome: RunOutcome): ResultView {
  const { summary, starsGained, unlocked } = outcome
  const reached = summary.won ? '보스 처치' : summary.reached >= BOSS_REACHED ? '보스에서 패배' : `웨이브 ${summary.reached}에서 패배`
  return {
    won: summary.won,
    title: summary.won ? '스테이지 클리어!' : '스테이지 실패',
    reached: `${STAGES[summary.stageId].name} · ${reached}`,
    coins: summary.coinsEarned,
    starsGained,
    gold: summary.gold,
    unlocks: unlocked.map((id) => UNLOCKS.find((u) => u.id === id)?.name ?? id),
  }
}
```

`src/menu/select.ts`:
```ts
import { BOSS_REACHED } from '../core/constants'
import { CHARACTERS } from '../core/data/characters'
import { UNLOCKS } from '../core/data/meta'
import { STAGES } from '../core/data/stages'
import { ITEMS, WEAPONS } from '../core/data/items'
import { availableItems } from '../core/run'
import type { CharacterId, MetaState, StageId, UnlockId, WeaponId } from '../core/types'

export interface CharacterOption {
  id: CharacterId
  name: string
  /** e.g. "체력 100 · 이동 100% · 장검" */
  stats: string
  locked: boolean
  /** Unlock condition while locked, else null. */
  lockHint: string | null
}

export interface StageOption {
  id: StageId
  name: string
  locked: boolean
  lockHint: string | null
  /** Best result so far, e.g. "최고 웨이브 3", "보스 도달", "클리어", or null if never played. */
  best: string | null
  /** The stage boss has been beaten. */
  cleared: boolean
}

const isLocked = (meta: MetaState, unlock: UnlockId | null): boolean => unlock !== null && !meta.unlocked.includes(unlock)
const hintFor = (unlock: UnlockId | null): string | null => UNLOCKS.find((u) => u.id === unlock)?.condition ?? null

export function characterOptions(meta: MetaState): CharacterOption[] {
  return Object.values(CHARACTERS).map((c) => {
    const locked = isLocked(meta, c.unlock)
    const items = c.start.map((s) => ITEMS[s.itemId].name).join('·')
    return { id: c.id, name: c.name, stats: `체력 ${c.maxHp} · 이동 ${c.speedPct}% · ${items}`, locked, lockHint: locked ? hintFor(c.unlock) : null }
  })
}

export function bestLabel(best: number): string | null {
  if (best <= 0) return null
  if (best > BOSS_REACHED) return '클리어'
  if (best === BOSS_REACHED) return '보스 도달'
  return `최고 웨이브 ${best}`
}

export function stageOptions(meta: MetaState): StageOption[] {
  return Object.values(STAGES).map((s) => {
    const locked = isLocked(meta, s.unlock)
    return { id: s.id, name: s.name, locked, lockHint: locked ? hintFor(s.unlock) : null, best: bestLabel(meta.best[s.id]), cleared: meta.best[s.id] > BOSS_REACHED }
  })
}

export interface StartWeaponOption {
  id: WeaponId
  name: string
}

/** Weapons the "추가 시작 무기" perk may add (unlocked ones); empty without the perk. */
export function startWeaponOptions(meta: MetaState): StartWeaponOption[] {
  if (!meta.perks.includes('startWeapon')) return []
  return availableItems(meta.unlocked)
    .filter((id): id is WeaponId => ITEMS[id].kind === 'weapon')
    .map((id) => ({ id, name: WEAPONS[id].name }))
}
```

`src/ui/MenuLayout.tsx`:
```tsx
import { Button, Text } from '@kyungjong-kim/ui-kit'
import type { ReactNode } from 'react'

interface MenuLayoutProps {
  title: string
  /** Shown on the right of the title row, e.g. the star count. */
  aside?: ReactNode
  onBack?: () => void
  children: ReactNode
  footer?: ReactNode
}

/** Full-screen, phone-width column used by every menu screen. */
export function MenuLayout({ title, aside, onBack, children, footer }: MenuLayoutProps) {
  return (
    <div className="flex h-full justify-center overflow-y-auto bg-surface-subtlest text-[var(--color-text-primary)]">
      <main className="flex w-full max-w-[420px] flex-col gap-group-lg px-inline-lg py-stack-lg">
        <header className="flex items-center gap-group-sm">
          {onBack && (
            <Button variant="ghost" size="sm" onClick={onBack} aria-label="뒤로">
              {'<'}
            </Button>
          )}
          <Text as="h1" variant="typography-headline-md" className="flex-1">
            {title}
          </Text>
          {aside}
        </header>
        <div className="flex flex-1 flex-col gap-group-md">{children}</div>
        {footer && <footer className="flex flex-col gap-group-sm">{footer}</footer>}
      </main>
    </div>
  )
}

export function Stars({ count }: { count: number }) {
  return (
    <Text variant="typography-label-md-medium" className="text-[var(--color-text-warning-strong)]">
      <span role="img" aria-label={`별 ${count}개`}>
        ★ {count}
      </span>
    </Text>
  )
}

export function Gold({ amount }: { amount: number }) {
  return (
    <Text variant="typography-label-md-medium" className="text-[var(--color-text-secondary)]">
      <span role="img" aria-label={`골드 ${amount}`}>
        ● {amount}
      </span>
    </Text>
  )
}

/** Stars and gold side by side, for screen headers. */
export function Wallet({ stars, gold }: { stars: number; gold: number }) {
  return (
    <div className="flex items-center gap-group-sm">
      <Gold amount={gold} />
      <Stars count={stars} />
    </div>
  )
}
```

`src/ui/screens/GrowthScreen.tsx` (new; delete `src/ui/screens/ProgressScreen.tsx` with `git rm`):
```tsx
import { Badge, Button, Card, CardBody, Progress, Tabs, TabsContent, TabsList, TabsTrigger, Text } from '@kyungjong-kim/ui-kit'
import type { MetaState, PerkId } from '../../core/types'
import { growthView, perkTiers, unlockRows } from '../../menu/progress'
import { MenuLayout, Wallet } from '../MenuLayout'

interface GrowthScreenProps {
  meta: MetaState
  onLevelUp: () => void
  onBuyPerk: (id: PerkId) => void
  onBack: () => void
}

/** 성장 (gold levels), 돌파 (star perks) and 해금 (unlock list). */
export function GrowthScreen({ meta, onLevelUp, onBuyPerk, onBack }: GrowthScreenProps) {
  const growth = growthView(meta)
  return (
    <MenuLayout title="성장" aside={<Wallet stars={meta.stars} gold={meta.gold} />} onBack={onBack}>
      <Tabs defaultValue="growth" className="flex flex-col gap-group-md">
        <TabsList>
          <TabsTrigger value="growth">성장</TabsTrigger>
          <TabsTrigger value="perks">돌파</TabsTrigger>
          <TabsTrigger value="unlocks">해금</TabsTrigger>
        </TabsList>
        <TabsContent value="growth" className="flex flex-col gap-group-sm">
          <Card>
            <CardBody className="flex flex-col gap-group-sm">
              <div className="flex items-center justify-between">
                <Text variant="typography-headline-sm">Lv {growth.level}</Text>
                <Text variant="typography-label-md-base" className="text-[var(--color-text-secondary)]">
                  최대 Lv {growth.cap}
                </Text>
              </div>
              <Progress value={growth.level} max={growth.max} size="sm" label={`성장 ${growth.level}/${growth.max}`} />
              {growth.nextGain && <Text variant="typography-body-sm-base">다음 레벨: {growth.nextGain}</Text>}
              {growth.needsBreakthrough && (
                <Text variant="typography-body-sm-base" className="text-[var(--color-text-warning-strong)]">
                  돌파해야 더 올릴 수 있어요 (돌파 탭)
                </Text>
              )}
              <Button disabled={!growth.canLevel} onClick={onLevelUp}>
                {growth.nextCost === null ? (growth.needsBreakthrough ? '돌파 필요' : '최대 레벨') : `● ${growth.nextCost} 올리기`}
              </Button>
            </CardBody>
          </Card>
          <Card>
            <CardBody className="flex flex-col gap-group-xs">
              <Text variant="typography-label-lg-medium">누적 효과</Text>
              {growth.totals.map((line) => (
                <Text key={line} variant="typography-body-sm-base" className="text-[var(--color-text-secondary)]">
                  {line}
                </Text>
              ))}
            </CardBody>
          </Card>
        </TabsContent>
        <TabsContent value="perks" className="flex flex-col gap-group-sm">
          {perkTiers(meta).map((t) => (
            <Card key={t.tier}>
              <CardBody className="flex flex-col gap-group-sm">
                <div className="flex items-center justify-between">
                  <Text variant="typography-label-lg-medium">돌파 {t.tier} · Lv {t.requiredLevel}</Text>
                  <Badge variant={t.opened ? 'success' : t.reached ? 'warning' : 'outline'} size="sm">
                    {t.opened ? '돌파함' : t.reached ? '돌파 가능' : `Lv ${t.requiredLevel} 필요`}
                  </Badge>
                </div>
                {t.perks.map((p) => (
                  <div key={p.id} className="flex items-center justify-between gap-group-sm">
                    <div className="flex flex-col">
                      <Text variant="typography-label-md-medium">{p.name}</Text>
                      <Text variant="typography-caption" className="text-[var(--color-text-tertiary)]">
                        {p.description}
                      </Text>
                    </div>
                    {p.owned ? (
                      <Badge variant="success" size="sm">
                        보유
                      </Badge>
                    ) : (
                      <Button size="sm" variant="secondary" disabled={!p.canBuy} onClick={() => onBuyPerk(p.id)} aria-label={`${p.name} ★ ${t.cost}`}>
                        ★ {t.cost}
                      </Button>
                    )}
                  </div>
                ))}
              </CardBody>
            </Card>
          ))}
        </TabsContent>
        <TabsContent value="unlocks" className="flex flex-col gap-group-sm">
          {unlockRows(meta).map((u) => (
            <Card key={u.id}>
              <CardBody className="flex items-center justify-between gap-group-sm">
                <div className="flex flex-col">
                  <Text variant="typography-label-lg-medium">{u.name}</Text>
                  <Text variant="typography-caption" className="text-[var(--color-text-tertiary)]">
                    {u.condition}
                  </Text>
                </div>
                <Badge variant={u.unlocked ? 'success' : 'outline'} size="sm">
                  {u.unlocked ? '해금됨' : '잠김'}
                </Badge>
              </CardBody>
            </Card>
          ))}
        </TabsContent>
      </Tabs>
    </MenuLayout>
  )
}
```

`src/ui/screens/TitleScreen.tsx`:
```tsx
import { Button, Text } from '@kyungjong-kim/ui-kit'
import type { Screen } from '../../flow/screen'
import { Wallet } from '../MenuLayout'

interface TitleScreenProps {
  stars: number
  gold: number
  show: (screen: Screen) => void
}

export function TitleScreen({ stars, gold, show }: TitleScreenProps) {
  return (
    <div className="flex h-full items-center justify-center bg-surface-subtlest text-[var(--color-text-primary)]">
      <main className="flex w-full max-w-[320px] flex-col items-center gap-group-xl px-inline-lg">
        <div className="flex flex-col items-center gap-group-xs">
          <Text as="h1" variant="typography-display-sm">
            Bag Rogue
          </Text>
          <Text variant="typography-body-md-base" className="text-[var(--color-text-secondary)]">
            가방을 채우고, 살아남아라
          </Text>
          <Wallet stars={stars} gold={gold} />
        </div>
        <nav className="flex w-full flex-col gap-group-sm">
          <Button size="lg" onClick={() => show({ kind: 'select' })}>
            시작
          </Button>
          <Button size="lg" variant="secondary" onClick={() => show({ kind: 'progress' })}>
            성장
          </Button>
          <Button size="lg" variant="ghost" onClick={() => show({ kind: 'settings' })}>
            설정
          </Button>
        </nav>
      </main>
    </div>
  )
}
```

`src/ui/screens/SelectScreen.tsx`:
```tsx
import { Button, RadioGroup, RadioGroupItem } from '@kyungjong-kim/ui-kit'
import { useState } from 'react'
import type { CharacterId, MetaState, StageId, WeaponId } from '../../core/types'
import type { RunChoice } from '../../flow/session'
import { characterOptions, stageOptions, startWeaponOptions } from '../../menu/select'
import { MenuLayout, Wallet } from '../MenuLayout'

interface SelectScreenProps {
  meta: MetaState
  initial: RunChoice
  onStart: (choice: RunChoice) => void
  onBack: () => void
}

export function SelectScreen({ meta, initial, onStart, onBack }: SelectScreenProps) {
  const characters = characterOptions(meta)
  const stages = stageOptions(meta)
  const firstOpen = <T extends { id: string; locked: boolean }>(list: T[], wanted: string): string =>
    list.find((o) => o.id === wanted && !o.locked)?.id ?? list.find((o) => !o.locked)?.id ?? wanted
  const [characterId, setCharacterId] = useState(firstOpen(characters, initial.characterId) as CharacterId)
  const [stageId, setStageId] = useState(firstOpen(stages, initial.stageId) as StageId)
  const weapons = startWeaponOptions(meta)
  const NONE = 'none'
  const [startWeapon, setStartWeapon] = useState<string>(weapons.some((w) => w.id === initial.startWeapon) ? (initial.startWeapon ?? NONE) : NONE)
  const chosenWeapon = startWeapon === NONE ? null : (startWeapon as WeaponId)

  return (
    <MenuLayout
      title="모험 준비"
      aside={<Wallet stars={meta.stars} gold={meta.gold} />}
      onBack={onBack}
      footer={
        <Button size="lg" onClick={() => onStart({ characterId, stageId, startWeapon: chosenWeapon })}>
          출발
        </Button>
      }
    >
      <RadioGroup label="캐릭터" value={characterId} onValueChange={(v) => setCharacterId(v as CharacterId)}>
        {characters.map((c) => (
          <RadioGroupItem key={c.id} value={c.id} label={c.locked ? `${c.name} (잠김)` : c.name} helperText={c.locked ? `해금: ${c.lockHint}` : c.stats} disabled={c.locked} />
        ))}
      </RadioGroup>
      <RadioGroup label="스테이지" value={stageId} onValueChange={(v) => setStageId(v as StageId)}>
        {stages.map((s) => (
          <RadioGroupItem
            key={s.id}
            value={s.id}
            label={s.locked ? `${s.name} (잠김)` : s.name}
            helperText={s.locked ? `해금: ${s.lockHint}` : (s.best ?? undefined)}
            disabled={s.locked}
          />
        ))}
      </RadioGroup>
      {weapons.length > 0 && (
        <RadioGroup label="추가 시작 무기" value={startWeapon} onValueChange={setStartWeapon}>
          <RadioGroupItem value={NONE} label="없음" />
          {weapons.map((w) => (
            <RadioGroupItem key={w.id} value={w.id} label={w.name} />
          ))}
        </RadioGroup>
      )}
    </MenuLayout>
  )
}
```

`src/ui/screens/ResultScreen.tsx`:
```tsx
import { Badge, Button, Card, CardBody, Text } from '@kyungjong-kim/ui-kit'
import type { RunOutcome } from '../../flow/session'
import { resultView } from '../../menu/result'
import { MenuLayout } from '../MenuLayout'

interface ResultScreenProps {
  outcome: RunOutcome
  totalStars: number
  onAgain: () => void
  onTitle: () => void
}

export function ResultScreen({ outcome, totalStars, onAgain, onTitle }: ResultScreenProps) {
  const view = resultView(outcome)
  return (
    <MenuLayout
      title={view.title}
      footer={
        <>
          <Button size="lg" onClick={onAgain}>
            다시 하기
          </Button>
          <Button size="lg" variant="ghost" onClick={onTitle}>
            타이틀로
          </Button>
        </>
      }
    >
      <Card>
        <CardBody className="flex flex-col gap-group-sm">
          <Text variant="typography-body-md-medium">{view.reached}</Text>
          <Text variant="typography-body-sm-base" className="text-[var(--color-text-secondary)]">
            얻은 코인 {view.coins}
          </Text>
          <Text variant="typography-label-lg-medium" className="text-[var(--color-text-warning-strong)]">
            ★ +{view.starsGained} (보유 {totalStars}) · 골드 +{view.gold}
          </Text>
        </CardBody>
      </Card>
      {view.unlocks.length > 0 && (
        <Card>
          <CardBody className="flex flex-col gap-group-xs">
            <Text variant="typography-label-lg-medium">새로 해금</Text>
            <div className="flex flex-wrap gap-group-xs">
              {view.unlocks.map((name) => (
                <Badge key={name} variant="success">
                  {name}
                </Badge>
              ))}
            </div>
          </CardBody>
        </Card>
      )}
    </MenuLayout>
  )
}
```

`src/ui/App.tsx`:
```tsx
import { Toaster, toast } from '@kyungjong-kim/ui-kit'
import { useEffect } from 'react'
import type { Screen, ScreenStore } from '../flow/screen'
import type { GameSession, Step } from '../flow/session'
import { GrowthScreen } from './screens/GrowthScreen'
import { ResultScreen } from './screens/ResultScreen'
import { SelectScreen } from './screens/SelectScreen'
import { SettingsScreen } from './screens/SettingsScreen'
import { TitleScreen } from './screens/TitleScreen'
import { useStoreState } from './useStoreState'

export interface AppProps {
  session: GameSession
  screens: ScreenStore
  /** Moves the game to a flow step (starts scenes or shows a menu). */
  goTo: (step: Step) => void
}

/** React menus over the Phaser canvas. Renders nothing while the game (battle or prep) is on screen. */
export function App({ session, screens, goTo }: AppProps) {
  const screen = useStoreState(screens)
  const meta = useStoreState(session.meta)
  const inMenu = screen.kind !== 'game'

  useEffect(() => {
    if (inMenu) for (const notice of session.notices.splice(0)) toast(notice)
  }, [inMenu, session])

  const show = (next: Screen): void => {
    screens.dispatch(next)
  }
  const toTitle = () => show({ kind: 'title' })

  return (
    <>
      {inMenu && (
        <div className="pointer-events-auto h-full">
          {screen.kind === 'title' && <TitleScreen stars={meta.stars} gold={meta.gold} show={show} />}
          {screen.kind === 'select' && <SelectScreen meta={meta} initial={session.lastChoice} onStart={(choice) => goTo(session.startRun(choice))} onBack={toTitle} />}
          {screen.kind === 'progress' && (
            <GrowthScreen
              meta={meta}
              onLevelUp={() => session.meta.dispatch({ type: 'levelUp' })}
              onBuyPerk={(id) => session.meta.dispatch({ type: 'buyPerk', id })}
              onBack={toTitle}
            />
          )}
          {screen.kind === 'settings' && (
            <SettingsScreen
              onReset={() => {
                goTo(session.resetProgress())
                toast('모든 기록을 삭제했습니다')
              }}
              onBack={toTitle}
            />
          )}
          {screen.kind === 'result' && (
            <ResultScreen outcome={screen.outcome} totalStars={meta.stars} onAgain={() => goTo(session.startRun(session.lastChoice))} onTitle={() => goTo(session.dismissResult())} />
          )}
        </div>
      )}
      {/* Above the footer buttons, clear of the screen title. */}
      <Toaster position="bottom-center" offset={128} mobileOffset={{ bottom: 128 }} />
    </>
  )
}
```

- [ ] **Step 3: Verify and commit**

Run: `npm run typecheck && npm run lint && npm test && npm run build`
Expected: all clean; 196 tests pass.

```bash
git rm src/ui/screens/ProgressScreen.tsx
git add src/flow src/prep src/game/scenes/PrepScene.ts src/menu src/ui tests/flow tests/menu tests/prep/summary.test.ts tests/store
git commit -m "feat(ui): growth screen with levels and breakthroughs, gold wallet, extra start weapon, 4 staging slots"
```

---

### Task 4: End-to-end tests and full verification

**Files:** `e2e/menus.spec.ts`, `e2e/sim/difficulty.spec.ts`.

- [ ] **Step 1: Write the files**

`e2e/menus.spec.ts`:
```ts
import { expect, test, type Page } from '@playwright/test'

type MenuWindow = Window & {
  __session?: { run: { characterId: string; stageId: string; phase: { type: string } } | null; meta: { getState(): { stars: number; gold: number; level: number; perks: string[] } } }
  __screens?: { getState(): { kind: string } }
}

function collectErrors(page: Page): string[] {
  const errors: string[] = []
  page.on('console', (m) => {
    if (m.type() === 'error') errors.push(m.text())
  })
  page.on('pageerror', (e) => errors.push(e.message))
  return errors
}

const META = {
  version: 2,
  stars: 23,
  gold: 200,
  level: 9,
  perks: [] as string[],
  unlocked: ['hunter', 'crypt'],
  best: { forest: 7, crypt: 0 },
  tutorial: { firstPrep: true, firstAccessory: true },
}

/** Seeds the meta save once per tab (reloads keep what the game wrote). */
async function seedMeta(page: Page, meta: object): Promise<void> {
  await page.addInitScript((text) => {
    if (sessionStorage.getItem('seeded')) return
    localStorage.setItem('bagrogue.meta.v1', text)
    sessionStorage.setItem('seeded', '1')
  }, JSON.stringify(meta))
}

const screen = (page: Page) => page.evaluate(() => (window as MenuWindow).__screens?.getState().kind)

test('title → select → a run with the chosen character and stage', async ({ page }) => {
  const errors = collectErrors(page)
  await seedMeta(page, META)
  await page.goto('/')
  await expect(page.getByRole('heading', { name: 'Bag Rogue' })).toBeVisible()
  await expect(page.getByLabel('별 23개')).toBeVisible()

  await page.getByRole('button', { name: '시작' }).click()
  await page.getByRole('radio', { name: '사냥꾼' }).click()
  await page.getByRole('radio', { name: '지하묘지' }).click()
  await page.getByRole('button', { name: '출발' }).click()

  await page.waitForFunction(() => (window as MenuWindow).__screens?.getState().kind === 'game')
  const run = await page.evaluate(() => (window as MenuWindow).__session?.run)
  expect(run).toMatchObject({ characterId: 'hunter', stageId: 'crypt', phase: { type: 'wave' } })
  await expect(page.locator('#ui')).toBeEmpty()
  expect(errors).toEqual([])
})

test('locked characters and stages cannot be chosen', async ({ page }) => {
  await page.goto('/')
  await page.getByRole('button', { name: '시작' }).click()
  await expect(page.getByRole('radio', { name: '사냥꾼 (잠김)' })).toBeDisabled()
  await expect(page.getByRole('radio', { name: '지하묘지 (잠김)' })).toBeDisabled()
  await expect(page.getByText('해금: 숲길 클리어').first()).toBeVisible()
})

test('growth: gold raises the level to the cap, a breakthrough perk is bought with stars, both survive a reload', async ({ page }) => {
  const errors = collectErrors(page)
  await seedMeta(page, META)
  await page.goto('/')
  await expect(page.getByLabel('골드 200')).toBeVisible()
  await page.getByRole('button', { name: '성장' }).click()
  await page.getByRole('button', { name: '● 133 올리기' }).click() // Lv 9 → 10 (the first cap)
  await expect(page.getByLabel('골드 67')).toBeVisible()
  await expect(page.getByRole('button', { name: '돌파 필요' })).toBeDisabled()
  await page.getByRole('tab', { name: '돌파' }).click()
  await page.getByRole('button', { name: '대기칸 +1 ★ 15' }).click()
  await expect(page.getByLabel('별 8개')).toBeVisible()
  await page.reload()
  await page.getByRole('button', { name: '성장' }).click()
  await expect(page.getByText('Lv 10', { exact: true })).toBeVisible()
  await expect(page.getByText('최대 Lv 20')).toBeVisible()
  const meta = await page.evaluate(() => (window as MenuWindow).__session?.meta.getState())
  expect(meta).toMatchObject({ stars: 8, gold: 67, level: 10, perks: ['stagingSlot'] })
  await page.getByRole('tab', { name: '해금' }).click()
  await expect(page.getByText('해금됨')).toHaveCount(2)
  expect(errors).toEqual([])
})

test('with the extra start weapon perk, the chosen weapon starts in the bag', async ({ page }) => {
  const errors = collectErrors(page)
  await seedMeta(page, { ...META, level: 10, perks: ['startWeapon'] })
  await page.goto('/')
  await page.getByRole('button', { name: '시작' }).click()
  await page.getByRole('radio', { name: '단검' }).click()
  await page.getByRole('button', { name: '출발' }).click()
  await page.waitForFunction(() => (window as MenuWindow).__screens?.getState().kind === 'game')
  const items = await page.evaluate(() => ((window as MenuWindow).__session?.run as unknown as { bag: { items: { itemId: string }[] } }).bag.items.map((i) => i.itemId))
  expect(items).toEqual(['longsword', 'dagger'])
  expect(errors).toEqual([])
})

test('settings → 모든 기록 삭제 asks first, then wipes progress', async ({ page }) => {
  await seedMeta(page, META)
  await page.goto('/')
  await page.getByRole('button', { name: '설정' }).click()
  await page.getByRole('button', { name: '모든 기록 삭제' }).click()
  await page.getByRole('button', { name: '취소' }).click()
  expect(await page.evaluate(() => (window as MenuWindow).__session?.meta.getState().stars)).toBe(23)

  await page.getByRole('button', { name: '모든 기록 삭제' }).click()
  await page.getByRole('button', { name: '삭제' }).click()
  expect(await screen(page)).toBe('title')
  await expect(page.getByLabel('별 0개')).toBeVisible()
  const saved = await page.evaluate(() => JSON.parse(localStorage.getItem('bagrogue.meta.v1') ?? '{}') as { stars?: number; unlocked?: string[] })
  expect(saved).toMatchObject({ stars: 0, unlocked: [] })
})

test('a corrupt meta save shows a notice on the title screen', async ({ page }) => {
  await page.addInitScript(() => {
    if (sessionStorage.getItem('seeded')) return
    localStorage.setItem('bagrogue.meta.v1', '{not json')
    sessionStorage.setItem('seeded', '1')
  })
  await page.goto('/')
  await expect(page.getByText('저장 데이터를 불러오지 못해 진행 기록을 새로 시작합니다')).toBeVisible()
  expect(await page.evaluate(() => localStorage.getItem('bagrogue.meta.v1_backup'))).toBe('{not json')
})

test('menus and toasts use the pixel theme: stepped corners and the Galmuri font', async ({ page }) => {
  await page.addInitScript(() => {
    if (sessionStorage.getItem('seeded')) return
    localStorage.setItem('bagrogue.meta.v1', '{not json') // a load notice, so a toast shows
    sessionStorage.setItem('seeded', '1')
  })
  await page.goto('/')
  const start = page.getByRole('button', { name: '시작' })
  const toast = page.locator('[data-sonner-toast]')
  await expect(toast).toBeVisible()
  await expect(start).toHaveCSS('border-top-left-radius', '0px')
  await expect(start).toHaveCSS('clip-path', /^polygon\(0px 2px, 1px 2px, 1px 1px, 2px 1px/)
  await expect(start).toHaveCSS('font-family', /^Galmuri11/)
  await expect(toast).toHaveCSS('border-top-left-radius', '0px')
  await expect(toast).toHaveCSS('clip-path', /^polygon\(0px 3px, 1px 3px, 1px 1px, 3px 1px/)
  await expect(toast).toHaveCSS('font-family', /^Galmuri11/)
})
```

`e2e/sim/difficulty.spec.ts`:
```ts
import { test, type Page } from '@playwright/test'

type W = Window & {
  __screens?: { getState(): { kind: string; outcome?: { summary: { stageId: string; won: boolean; reached: number; coinsEarned: number } } } }
  __session?: { run: { phase: { type: string; index?: number } } | null }
}
const RUNS = Number(process.env.RUNS ?? 4)
const SPEED = Number(process.env.SPEED ?? 4)
const ALL_UNLOCKED = { version: 2, stars: 0, gold: 0, level: 0, perks: [], unlocked: ['hunter', 'crypt', 'lightning-orb', 'throwing-axe', 'fire-charm', 'lucky-pendant'], best: { forest: 7, crypt: 0 }, tutorial: { firstPrep: true, firstAccessory: true } }

async function playOnce(page: Page, stage: '숲길' | '지하묘지', meta: object | null): Promise<string> {
  if (meta) await page.addInitScript((t) => { if (!sessionStorage.getItem('m')) { sessionStorage.setItem('m', '1'); localStorage.setItem('bagrogue.meta.v1', t) } }, JSON.stringify(meta))
  await page.goto(`/?bot=1&speed=${SPEED}`)
  await page.getByRole('button', { name: '시작' }).click()
  await page.getByRole('radio', { name: stage }).click()
  await page.getByRole('button', { name: '출발' }).click()
  const t0 = Date.now()
  await page.waitForFunction(() => (window as W).__screens?.getState().kind === 'result', null, { timeout: 15 * 60_000, polling: 1000 })
  const s = await page.evaluate(() => (window as W).__screens?.getState().outcome?.summary)
  return JSON.stringify({ ...s, realSec: Math.round((Date.now() - t0) / 1000) })
}

/**
 * Difficulty probe: the bot plays whole runs (greedy prep, autopilot battles) at SPEED× and prints one RESULT
 * line per run. Not part of the normal e2e run — use `npm run sim:difficulty` (RUNS, SPEED env vars).
 */
test.skip(!process.env.SIM, 'difficulty probe; run with SIM=1 (npm run sim:difficulty)')
test.describe.configure({ mode: 'parallel' })
for (let i = 0; i < RUNS; i++) {
  test(`forest run ${i}`, async ({ page }) => {
    test.setTimeout(16 * 60_000)
    console.log('RESULT', await playOnce(page, '숲길', null))
  })
  test(`crypt run ${i}`, async ({ page }) => {
    test.setTimeout(16 * 60_000)
    console.log('RESULT', await playOnce(page, '지하묘지', ALL_UNLOCKED))
  })
}
```

- [ ] **Step 2: Full verification**

Run: `npm run lint && npm run typecheck && npm test && npm run build && npm run e2e`
Expected: all pass (196 unit; 19 e2e passed, 8 skipped).

- [ ] **Step 3: Commit**

```bash
git add e2e
git commit -m "test(e2e): growth levels, breakthroughs and the extra start weapon"
```

- [ ] **Step 4 (controller): spec status.** In the main spec §2.10, change "개편 예정" to "개편됨 (Plan 5)". Record the bot gold probe numbers in the design doc §8.

---

## After this plan

- Playtest: does a run feel like progress? Do the caps arrive at the right time?
- Plan 6 (requested by the user): stage themes (forest → crypt → dungeon → cavern → castle → hell gate → hell) with repeating difficulty tiers as the level rises. This needs its own brainstorming: the asset inventory, enemy rosters and the tier scaling formula.
- Later: a gold sink beyond the cap (cosmetics/BM), relic-style perks, hard mode.
