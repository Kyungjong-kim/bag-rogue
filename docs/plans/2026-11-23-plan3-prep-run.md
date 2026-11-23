# Bag Rogue — Plan 3: Prep Screen, Run Loop and Saving Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A whole run is playable end to end in the Phaser canvas: wave → prep (shop, staging, block-puzzle bag with drag/rotate/sell/merge previews) → next wave … → boss → result → new run. Runs and meta progress are saved to localStorage; reopening the page resumes a run in prep, and a run interrupted mid-round ends at that round.

**Architecture:** Three new engine-free layers, unit-tested like `src/core/`: `src/store/` (a generic `Store` around a reducer), `src/save/` (localStorage load/write with corrupt-save backup and a debouncer) and `src/flow/` (`GameSession`: owns the run and meta stores, decides the current step — idle, battle, prep or result — turns a run phase into a `BattleConfig`, records battle results and settles finished runs into meta). `src/prep/` holds the prep screen's engine-free logic (layout coordinates, drop preview by dry-running `applyRun`, Korean texts, loadout summary). Phaser side: `PrepScene`, a minimal `ResultScene` (Plan 4 replaces it with the React result screen), and `game/flow.ts` which maps steps to scenes. The battle dev harness moves behind `?dev=battle` (dev builds only).

**Tech Stack:** Phaser 3.90, Vite 7, TypeScript 5.9 (strict), Vitest 3, Playwright 1.65, Galmuri, 0x72 DungeonTileset II + Alex's 16x16 RPG Item Pack 1·2 (all CC0).

**Spec:** `docs/specs/2026-11-23-bag-rogue-design.md` (§2.1 rounds and interruption, §2.4 bag, §2.7 shop, §3.2 directories, §3.5 data flow, §3.7 errors, §4.4 prep screen, §4.6 asset mapping, §5 saving, §6.3 Playwright, §6.5 quality guards).

**Verified:** Every file below was run in a scratch copy of `main` before this plan was written: 139 Vitest tests pass (104 existing + 35 new), both `tsc` projects, ESLint and `vite build` are clean, and the 5 Playwright tests pass (4 existing battle tests + the new run test). Screenshots of the prep screen (idle, drag preview, summary change flash) and the result screen were checked by eye.

### Decisions taken while prototyping

| Topic | Plan | Why |
|---|---|---|
| Spec §3.2 "RunStore, MetaStore" | One generic `Store<S, C, E>` used for both | Both are "reducer + listeners"; no store-specific code was needed |
| Where the run loop lives | `GameSession` in `src/flow/` (engine-free) + `game/flow.ts` (scene switching) | Saving, resume, abandon-on-reload and settlement are unit-tested without Phaser |
| Result screen | Minimal Phaser `ResultScene` now; React screen in Plan 4 | Plan 3 must close the loop without React |
| Battle dev harness | Only with `?dev=battle` in dev builds; otherwise the real flow | Production must start the run loop |
| Drop preview | `previewDrop` runs `applyRun` on the current state and reads the events | The preview can never disagree with the rules |
| Item art in the bag | Weapons: their 0x72 battle sprite; accessories, bag piece, lightning orb: Alex icon from `public/assets/items/<itemId>.png`; centred at the largest integer scale that fits | Spec §4.6 |
| Rotate on touch | Rotate button, `R` key, or a second-finger tap while dragging | One-hand play on mobile |
| Type checking | `tsconfig.json` (app: `src`, `tests`, `vite/client` types) + `tsconfig.node.json` (`scripts`, `e2e`, config files, `node` types) | App code must not see Node globals |

## Global Constraints

- Commit after every task. **Commit messages must not contain a `Co-Authored-By` line.** Author must be `Kyungjong-kim <rudwhd4474@naver.com>` (check `git config user.email`; do not change git config).
- **Worktree setup for implementers:** do not `npm ci` / `npm install`. Run `ln -s "$(git rev-parse --path-format=absolute --git-common-dir)/../node_modules" node_modules` as the first command. No new packages in this plan.
- `src/{core,battle,store,save,flow,prep}/**` must not import `phaser` or `react` (ESLint enforces it after Task 1).
- No TypeScript enums or parameter properties. Node 24 runs `scripts/*.ts` directly (type stripping).
- Do not change any calibrated number in `src/core/data/*`, and do not change `src/core/**` or `src/battle/**` at all.
- Save keys: `bagrogue.meta.v1`, `bagrogue.run.v1`; corrupt saves are kept under `<key>_backup`. Run saves are debounced 300 ms during prep and written immediately when a run starts and when a wave/boss starts. Meta is written on every meta change. A run is deleted when it ends.
- A saved run in a wave or boss phase is ended with `abandon` on load (no mid-round resume): no coins for that round, notice `라운드 도중 종료되어 그 라운드에서 런이 끝났습니다`.
- View 360×640, `Scale.FIT`, `pixelArt: true`. Fonts: `Galmuri9` 10 px (UI), `Galmuri11` 12–16 px (titles).
- Playwright: if the bundled Chromium is missing, set `PW_CHROMIUM` to an existing Chromium/headless-shell binary (the config passes it as `executablePath`). Do not download browsers without asking.
- zsh: pass file lists as arrays, never unquoted `$VAR`.

## File Structure

```
tsconfig.json, tsconfig.node.json, package.json (scripts), eslint.config.js   Task 1
src/store/store.ts                Store<S, C, E>: getState, dispatch → events, subscribe
src/save/storage.ts               keys, browserStorage, loadMeta/loadRun (corrupt → backup), writeMeta/writeRun, clearRun, createDebouncer
src/flow/session.ts               GameSession, Step, RunChoice, RunOutcome, NOTICES
src/prep/layout.ts                prep screen coordinates and hit tests
src/prep/preview.ts               previewDrop, findOwned, linkedWeapons
src/prep/describe.ts              REJECT_MESSAGES, itemTitle, shapeLabel, itemLines
src/prep/summary.ts               loadoutSummary, summaryChanges
src/game/assets.ts                + ITEM_ICON_SOURCES, itemTexture, itemTint, icon preload
scripts/copy-item-icons.ts        copies the 10 Alex icons into public/assets/items
public/assets/items/*.png         committed CC0 icons (10 files, ~40 KB)
src/game/scenes/PrepScene.ts      shop, staging, bag drag/rotate/sell, previews, tooltip, toasts, summary flash
src/game/scenes/ResultScene.ts    minimal result + "새 런 시작"
src/game/flow.ts                  startFlow: Step → scene, BATTLE_ENDED → session.reportBattle
src/main.ts                       GameSession + flow; dev battle harness behind ?dev=battle
tests/store, tests/save, tests/flow, tests/prep
e2e/battle.spec.ts (?dev=battle), e2e/run.spec.ts
CREDITS.md                        + Alex's item packs
```

---

### Task 1: Split type checking and extend the engine-free lint rule

**Files:**
- Modify: `tsconfig.json`, `package.json` (scripts only), `eslint.config.js`
- Create: `tsconfig.node.json`

**Interfaces:**
- Produces: `npm run typecheck` checks both projects; `npm run build` runs it first. The ESLint `no-restricted-imports` block covers `src/{core,battle,store,save,flow,prep}/**/*.ts`.

- [ ] **Step 1: Write the files**

`tsconfig.json` (replace the whole file):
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
      "vite/client"
    ],
    "allowImportingTsExtensions": true
  },
  "include": [
    "src",
    "tests"
  ]
}
```

`tsconfig.node.json`:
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
      "node"
    ],
    "allowImportingTsExtensions": true
  },
  "include": [
    "e2e",
    "scripts",
    "vite.config.ts",
    "playwright.config.ts"
  ]
}
```

In `package.json`, change only these two scripts:
```json
    "typecheck": "tsc --noEmit -p tsconfig.json && tsc --noEmit -p tsconfig.node.json",
    "build": "npm run typecheck && vite build",
```

`eslint.config.js` (replace the whole file):
```js
import js from '@eslint/js'
import tseslint from 'typescript-eslint'

export default tseslint.config(
  { ignores: ['dist', 'node_modules', 'playwright-report', 'test-results', '.claude', '.superpowers'] },
  js.configs.recommended,
  ...tseslint.configs.recommended,
  {
    files: ['src/{core,battle,store,save,flow,prep}/**/*.ts'],
    rules: {
      'no-restricted-imports': [
        'error',
        {
          patterns: [
            { group: ['phaser', 'phaser/*'], message: 'rules, flow and prep logic must stay engine-free (tested without a renderer).' },
            { group: ['react', 'react/*', 'react-dom', 'react-dom/*'], message: 'rules, flow and prep logic must stay UI-free.' },
          ],
        },
      ],
    },
  },
)
```

- [ ] **Step 2: Verify**

Run: `npm run typecheck && npm run lint && npm test`
Expected: both `tsc` runs print nothing, ESLint is clean, 104 tests pass.

Check the rule fires for a new folder:
```bash
mkdir -p src/prep && printf "import Phaser from 'phaser'\nexport const x = Phaser\n" > src/prep/_probe.ts
npx eslint src/prep/_probe.ts   # Expected: 1 error "rules, flow and prep logic must stay engine-free ..."
rm src/prep/_probe.ts
```

- [ ] **Step 3: Commit**

```bash
git add tsconfig.json tsconfig.node.json package.json eslint.config.js
git commit -m "chore: split app and node type checking; keep store/save/flow/prep engine-free"
```

---

### Task 2: Store and localStorage saving

**Files:**
- Create: `src/store/store.ts`, `src/save/storage.ts`
- Test: `tests/flow/memoryStorage.ts` (helper, also used by Task 3), `tests/store/store.test.ts`, `tests/save/storage.test.ts`

**Interfaces:**
- Consumes: `parseMeta`, `parseRun`, `serialize` from `src/core/save.ts`.
- Produces: `Store<S, C, E>` (`getState()`, `dispatch(cmd): E[]` — notifies listeners with `(events, state)` after every command, rejections included, `subscribe(listener): () => void`); `META_KEY`, `RUN_KEY`, `backupKey`, `KeyValueStorage`, `Loaded<T>`, `browserStorage()`, `loadMeta`, `loadRun`, `writeMeta`, `writeRun`, `clearRun`, `Debouncer`, `createDebouncer(fn, ms)`.

- [ ] **Step 1: Write the failing tests**

Shared in-memory storage for the save and session tests:

`tests/flow/memoryStorage.ts`:
```ts
import type { KeyValueStorage } from '../../src/save/storage'

export class MemoryStorage implements KeyValueStorage {
  readonly map = new Map<string, string>()
  getItem(key: string): string | null {
    return this.map.get(key) ?? null
  }
  setItem(key: string, value: string): void {
    this.map.set(key, value)
  }
  removeItem(key: string): void {
    this.map.delete(key)
  }
}

export const throwingStorage: KeyValueStorage = {
  getItem: () => {
    throw new Error('blocked')
  },
  setItem: () => {
    throw new Error('blocked')
  },
  removeItem: () => {
    throw new Error('blocked')
  },
}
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
    expect(store.dispatch({ type: 'buyUpgrade', key: 'maxHp' })).toEqual([{ type: 'rejected', reason: 'notEnoughStars' }])
    expect(listener).toHaveBeenCalledWith([{ type: 'rejected', reason: 'notEnoughStars' }], store.getState())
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
})
```

`tests/save/storage.test.ts`:
```ts
import { afterEach, describe, expect, it, vi } from 'vitest'
import { createMeta } from '../../src/core/meta'
import { createRun } from '../../src/core/run'
import { serialize } from '../../src/core/save'
import { META_KEY, RUN_KEY, backupKey, clearRun, createDebouncer, loadMeta, loadRun, writeMeta, writeRun } from '../../src/save/storage'
import { MemoryStorage, throwingStorage } from '../flow/memoryStorage'

const run = () => createRun({ seed: 3, characterId: 'squire', stageId: 'forest', meta: createMeta() })

describe('storage', () => {
  it('reports empty, loaded and unavailable storage', () => {
    const s = new MemoryStorage()
    expect(loadMeta(s)).toEqual({ kind: 'empty' })
    writeMeta(s, createMeta())
    expect(loadMeta(s)).toEqual({ kind: 'loaded', data: createMeta() })
    expect(loadMeta(null)).toEqual({ kind: 'unavailable' })
    expect(loadMeta(throwingStorage)).toEqual({ kind: 'unavailable' })
  })

  it('backs up and removes a corrupt save', () => {
    const s = new MemoryStorage()
    s.setItem(RUN_KEY, '{broken')
    expect(loadRun(s)).toEqual({ kind: 'corrupt' })
    expect(s.getItem(backupKey(RUN_KEY))).toBe('{broken')
    expect(s.getItem(RUN_KEY)).toBeNull()
  })

  it('writes and clears the run', () => {
    const s = new MemoryStorage()
    const r = run()
    expect(writeRun(s, r)).toBe(true)
    expect(s.getItem(RUN_KEY)).toBe(serialize(r))
    clearRun(s)
    expect(s.getItem(RUN_KEY)).toBeNull()
    expect(s.getItem(META_KEY)).toBeNull()
  })

  it('never throws when storage is blocked', () => {
    expect(writeRun(throwingStorage, run())).toBe(false)
    expect(writeMeta(null, createMeta())).toBe(false)
    expect(() => clearRun(throwingStorage)).not.toThrow()
  })
})

describe('createDebouncer', () => {
  afterEach(() => {
    vi.useRealTimers()
  })

  it('runs once after the last schedule, flushes and cancels', () => {
    vi.useFakeTimers()
    const fn = vi.fn()
    const d = createDebouncer(fn, 300)
    d.schedule()
    d.schedule()
    vi.advanceTimersByTime(299)
    expect(fn).not.toHaveBeenCalled()
    vi.advanceTimersByTime(1)
    expect(fn).toHaveBeenCalledTimes(1)
    d.schedule()
    d.flush()
    expect(fn).toHaveBeenCalledTimes(2)
    d.schedule()
    d.cancel()
    vi.advanceTimersByTime(1000)
    expect(fn).toHaveBeenCalledTimes(2)
    d.flush()
    expect(fn).toHaveBeenCalledTimes(2)
  })
})
```

Run: `npx vitest run tests/store tests/save`
Expected: FAIL (modules not found).

- [ ] **Step 2: Implement**

`src/store/store.ts`:
```ts
import type { Result } from '../core/types'

export type Listener<S, E> = (events: E[], state: S) => void

/** Holds one reducer-driven state and notifies listeners after every command (rejections included). */
export class Store<S, C, E> {
  private state: S
  private readonly reduce: (state: S, command: C) => Result<S, E>
  private readonly listeners = new Set<Listener<S, E>>()

  constructor(initial: S, reduce: (state: S, command: C) => Result<S, E>) {
    this.state = initial
    this.reduce = reduce
  }

  getState(): S {
    return this.state
  }

  dispatch(command: C): E[] {
    const result = this.reduce(this.state, command)
    this.state = result.state
    for (const listener of [...this.listeners]) listener(result.events, this.state)
    return result.events
  }

  subscribe(listener: Listener<S, E>): () => void {
    this.listeners.add(listener)
    return () => {
      this.listeners.delete(listener)
    }
  }
}
```

`src/save/storage.ts`:
```ts
import { parseMeta, parseRun, serialize, type Parsed } from '../core/save'
import type { MetaState, RunState } from '../core/types'

export const META_KEY = 'bagrogue.meta.v1'
export const RUN_KEY = 'bagrogue.run.v1'
export const backupKey = (key: string): string => `${key}_backup`

export type KeyValueStorage = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>

export type Loaded<T> = { kind: 'empty' } | { kind: 'loaded'; data: T } | { kind: 'corrupt' } | { kind: 'unavailable' }

/** localStorage when it works (private mode or blocked storage can throw), else null. */
export function browserStorage(): KeyValueStorage | null {
  try {
    const storage = window.localStorage
    storage.setItem('bagrogue.probe', '1')
    storage.removeItem('bagrogue.probe')
    return storage
  } catch {
    return null
  }
}

function load<T>(storage: KeyValueStorage | null, key: string, parse: (text: string) => Parsed<T>): Loaded<T> {
  if (!storage) return { kind: 'unavailable' }
  let text: string | null
  try {
    text = storage.getItem(key)
  } catch {
    return { kind: 'unavailable' }
  }
  if (text === null) return { kind: 'empty' }
  const parsed = parse(text)
  if (parsed.ok) return { kind: 'loaded', data: parsed.data }
  try {
    storage.setItem(backupKey(key), text)
    storage.removeItem(key)
  } catch {
    // Storage refused the backup; the game still continues without it.
  }
  return { kind: 'corrupt' }
}

function write(storage: KeyValueStorage | null, key: string, data: MetaState | RunState): boolean {
  if (!storage) return false
  try {
    storage.setItem(key, serialize(data))
    return true
  } catch {
    return false
  }
}

export const loadMeta = (storage: KeyValueStorage | null): Loaded<MetaState> => load(storage, META_KEY, parseMeta)
export const loadRun = (storage: KeyValueStorage | null): Loaded<RunState> => load(storage, RUN_KEY, parseRun)
export const writeMeta = (storage: KeyValueStorage | null, meta: MetaState): boolean => write(storage, META_KEY, meta)
export const writeRun = (storage: KeyValueStorage | null, run: RunState): boolean => write(storage, RUN_KEY, run)

export function clearRun(storage: KeyValueStorage | null): void {
  try {
    storage?.removeItem(RUN_KEY)
  } catch {
    // Nothing else to do when storage is blocked.
  }
}

export interface Debouncer {
  schedule(): void
  flush(): void
  cancel(): void
}

/** Runs `fn` once, `delayMs` after the last schedule(); flush() runs a pending call now. */
export function createDebouncer(fn: () => void, delayMs: number): Debouncer {
  let timer: ReturnType<typeof setTimeout> | null = null
  return {
    schedule() {
      if (timer !== null) clearTimeout(timer)
      timer = setTimeout(() => {
        timer = null
        fn()
      }, delayMs)
    },
    flush() {
      if (timer === null) return
      clearTimeout(timer)
      timer = null
      fn()
    },
    cancel() {
      if (timer !== null) clearTimeout(timer)
      timer = null
    },
  }
}
```

- [ ] **Step 3: Verify and commit**

Run: `npx vitest run tests/store tests/save && npm run typecheck && npm run lint`
Expected: 7 tests pass; typecheck and lint clean.

```bash
git add src/store src/save tests/store tests/save tests/flow/memoryStorage.ts
git commit -m "feat(save): add a generic store and localStorage saving with corrupt-save backup"
```

---

### Task 3: GameSession — run loop, saving, resume and settlement

**Files:**
- Create: `src/flow/session.ts`
- Test: `tests/flow/session.test.ts` (uses `tests/flow/memoryStorage.ts` from Task 2)

**Interfaces:**
- Consumes: Task 2 (`Store`, storage functions); core `createRun`, `applyRun`, `summarizeRun`, `createMeta`, `applyMeta`, `computeLoadout`, `hashSeed`, `BOSS_REACHED`; battle `BattleConfig`, `Round`, `BattleResult`, `toRunCommand`.
- Produces: `RunChoice`, `RunOutcome { summary, starsGained, unlocked }`, `Step` (`idle` | `battle { config }` | `prep` | `result { outcome }`), `NOTICES`, `SessionOptions`, `GameSession` with `meta` (store), `notices: string[]`, `run` getter, `lastChoice`, `step()`, `startRun(choice?)`, `reportBattle(result)`, `dispatchPrep(cmd)`, `nextWave()`, `dismissResult()`, `flush()`.
- Battle seed: `hashSeed(run.seed, roundIndex)`, the boss uses `BOSS_REACHED` as its index.

- [ ] **Step 1: Write the failing tests**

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
    expect(step).toEqual({ kind: 'result', outcome: { summary: { stageId: 'forest', won: false, reached: 2, coinsEarned: 0, bestStar: 1 }, starsGained: 2, unlocked: [] } })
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
})
```

Run: `npx vitest run tests/flow`
Expected: FAIL (module not found).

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
import type { CharacterId, MetaCommand, MetaEvent, MetaState, RunCommand, RunEvent, RunState, RunSummary, StageId, UnlockId } from '../core/types'
import { clearRun, createDebouncer, loadMeta, loadRun, writeMeta, writeRun, type Debouncer, type KeyValueStorage } from '../save/storage'
import { Store } from '../store/store'

export interface RunChoice {
  characterId: CharacterId
  stageId: StageId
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
    const run = createRun({ seed: this.randomSeed(), characterId: choice.characterId, stageId: choice.stageId, meta: this.meta.getState() })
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
    return this.step()
  }

  /** Shop, bag and staging commands during prep. Returns the run events (including rejections). */
  dispatchPrep(command: RunCommand): RunEvent[] {
    return this.runStore?.dispatch(command) ?? []
  }

  /** Leaves prep for the next wave (or the boss). The run is saved immediately in its battle phase. */
  nextWave(): Step {
    this.runStore?.dispatch({ type: 'nextWave' })
    this.runSaver.flush()
    this.saveRunNow()
    return this.step()
  }

  dismissResult(): Step {
    this.outcome = null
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
    this.runSaver.cancel()
    this.unsubscribeRun?.()
    this.unsubscribeRun = null
    this.runStore = null
    clearRun(this.storage)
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
      loadout: computeLoadout(run.bag, run.characterId, this.meta.getState().upgrades),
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

- [ ] **Step 3: Verify and commit**

Run: `npx vitest run tests/flow && npm run typecheck && npm run lint`
Expected: 12 tests pass; typecheck and lint clean.

```bash
git add src/flow tests/flow/session.test.ts
git commit -m "feat(flow): add GameSession for the run loop, saving, resume and settlement"
```

---

### Task 4: Prep screen logic — layout, drop preview, texts, summary

**Files:**
- Create: `src/prep/layout.ts`, `src/prep/preview.ts`, `src/prep/describe.ts`, `src/prep/summary.ts`
- Test: `tests/prep/layout.test.ts`, `tests/prep/preview.test.ts`, `tests/prep/describe.test.ts`, `tests/prep/summary.test.ts`

**Interfaces:**
- Produces:
  - layout: `Rect`, `CELL=48`, `BOARD={x:36,y:258,w:288,h:240}`, `HEADER`, `REROLL`, `SELL`, `ROTATE`, `NEXT`, `SUMMARY_Y=506`, `STAGING_Y=200`, `cardRect(slot)`, `stagingRect(slot)`, `contains`, `boardCellAt`, `cellOrigin`, `anchorCell` (never returns `-0`), `stagingSlotAt`.
  - preview: `DropPreview { kind: 'place' | 'merge' | 'expand' | 'reject', reason, cells, star, links }`, `findOwned(run, uid)`, `previewDrop(run, uid, x, y, rot)`, `linkedWeapons(run, uid)`.
  - describe: `REJECT_MESSAGES` (Korean, every `RejectReason`), `itemTitle(id, star)` (e.g. `장검 ★3`), `shapeLabel(id)` (e.g. `1×2`), `itemLines(id, star)`.
  - summary: `LoadoutSummary { dps, armor, maxHp, regen }`, `loadoutSummary(run, upgrades)` (dps = rounded `effectiveDps`), `SummaryChange { label, better }`, `summaryChanges(before, after)`.

- [ ] **Step 1: Write the failing tests**

`tests/prep/layout.test.ts`:
```ts
import { describe, expect, it } from 'vitest'
import { BOARD, CELL, anchorCell, boardCellAt, cardRect, cellOrigin, contains, stagingRect, stagingSlotAt } from '../../src/prep/layout'

describe('prep layout', () => {
  it('maps screen points to board cells and back', () => {
    expect(boardCellAt(BOARD.x, BOARD.y)).toEqual({ x: 0, y: 0 })
    expect(boardCellAt(BOARD.x + CELL * 5 + 1, BOARD.y + CELL * 4 + 1)).toEqual({ x: 5, y: 4 })
    expect(boardCellAt(BOARD.x - 1, BOARD.y)).toBeNull()
    expect(boardCellAt(BOARD.x, BOARD.y + BOARD.h)).toBeNull()
    expect(cellOrigin({ x: 2, y: 1 })).toEqual({ x: BOARD.x + 2 * CELL, y: BOARD.y + CELL })
  })

  it('rounds a dragged item to the nearest anchor cell using the grab offset', () => {
    const o = cellOrigin({ x: 2, y: 1 })
    expect(anchorCell(o.x + 30, o.y + 70, 24, 24)).toEqual({ x: 2, y: 2 })
    expect(anchorCell(o.x + 20, o.y + 20, 24, 24)).toEqual({ x: 2, y: 1 })
    expect(Object.is(anchorCell(BOARD.x + 20, BOARD.y + 20, 24, 24).y, 0)).toBe(true) // never -0
  })

  it('keeps shop cards, staging slots and the board from overlapping', () => {
    const rects = [0, 1, 2, 3].map(cardRect)
    for (let i = 1; i < rects.length; i++) expect((rects[i - 1]?.x ?? 0) + (rects[i - 1]?.w ?? 0)).toBeLessThan(rects[i]?.x ?? 0)
    expect(stagingRect(0).y + CELL).toBeLessThan(BOARD.y)
    expect(stagingSlotAt(stagingRect(2).x + 5, stagingRect(2).y + 5)).toBe(2)
    expect(stagingSlotAt(0, 0)).toBe(-1)
    expect(contains({ x: 0, y: 0, w: 10, h: 10 }, 10, 5)).toBe(false)
    expect(() => cardRect(4)).toThrow()
  })
})
```

`tests/prep/preview.test.ts`:
```ts
import { describe, expect, it } from 'vitest'
import { createMeta } from '../../src/core/meta'
import { applyRun, createRun } from '../../src/core/run'
import type { ItemId, RunState } from '../../src/core/types'
import { linkedWeapons, previewDrop } from '../../src/prep/preview'

/** Squire run in prep 1 (longsword i1 at 0,0 vertical) with the given items bought into staging. */
function prepWith(...items: ItemId[]): RunState {
  let run = createRun({ seed: 1, characterId: 'squire', stageId: 'forest', meta: createMeta() })
  run = applyRun(run, { type: 'waveEnded', coins: 0, alive: true }).state
  run = { ...run, coins: 999, shop: { offers: [...items, ...Array(4).fill(null)].slice(0, 4), rerolls: 0 } }
  items.forEach((_, slot) => (run = applyRun(run, { type: 'buy', slot }).state))
  return run
}
const staged = (run: RunState, i: number): string => run.staging[i]?.uid ?? ''

describe('previewDrop', () => {
  it('previews a normal placement with its footprint', () => {
    const run = prepWith('great-hammer')
    expect(previewDrop(run, staged(run, 0), 1, 0, 1)).toMatchObject({ kind: 'place', cells: [{ x: 1, y: 0 }, { x: 2, y: 0 }, { x: 3, y: 0 }] })
  })

  it('previews rejections with the reducer reason', () => {
    const run = prepWith('great-hammer')
    expect(previewDrop(run, staged(run, 0), 0, 0, 0)).toMatchObject({ kind: 'reject', reason: 'blocked' })
    expect(previewDrop(run, staged(run, 0), 3, 1, 0)).toMatchObject({ kind: 'reject', reason: 'outOfBag' })
    expect(previewDrop(run, 'nope', 0, 0, 0)).toMatchObject({ kind: 'reject', reason: 'unknownItem' })
  })

  it('previews a merge with the resulting star and the target cells', () => {
    const run = prepWith('longsword')
    expect(previewDrop(run, staged(run, 0), 0, 1, 0)).toMatchObject({ kind: 'merge', star: 2, cells: [{ x: 0, y: 0 }, { x: 0, y: 1 }] })
  })

  it('previews a bag expansion', () => {
    const run = prepWith('bag-piece')
    expect(previewDrop(run, staged(run, 0), 4, 0, 0)).toMatchObject({ kind: 'expand', cells: [{ x: 4, y: 0 }, { x: 4, y: 1 }] })
  })

  it('lists weapons an adjacent accessory would boost', () => {
    const run = prepWith('whetstone', 'life-ring')
    expect(previewDrop(run, staged(run, 0), 1, 1, 0).links).toEqual(['i1'])
    expect(previewDrop(run, staged(run, 0), 2, 2, 0).links).toEqual([])
    expect(previewDrop(run, staged(run, 1), 1, 0, 0).links).toEqual([])
  })

  it('does not change the run it previews', () => {
    const run = prepWith('dagger')
    const before = structuredClone(run)
    previewDrop(run, staged(run, 0), 1, 0, 0)
    expect(run).toEqual(before)
  })
})

describe('linkedWeapons', () => {
  it('is empty for items not in the bag', () => {
    const run = prepWith('whetstone')
    expect(linkedWeapons(run, staged(run, 0))).toEqual([])
  })
})
```

`tests/prep/describe.test.ts`:
```ts
import { describe, expect, it } from 'vitest'
import { ITEMS } from '../../src/core/data/items'
import type { ItemId } from '../../src/core/types'
import { REJECT_MESSAGES, itemLines, itemTitle, shapeLabel } from '../../src/prep/describe'

describe('item descriptions', () => {
  it('titles items with their star', () => {
    expect(itemTitle('longsword')).toBe('장검')
    expect(itemTitle('longsword', 3)).toBe('장검 ★3')
  })

  it('describes weapons with star-scaled damage, cooldown, range and pattern', () => {
    expect(itemLines('longsword', 2)).toEqual(['피해 21.6 · 1초', '사거리 40', '앞쪽 120°를 벰'])
  })

  it('describes accessories and the bag piece', () => {
    expect(itemLines('whetstone')).toEqual(['닿은 무기 피해 +20%'])
    expect(itemLines('fire-charm')).toEqual(['닿은 무기 적중 시 화상 3초 (초당 3)'])
    expect(itemLines('bag-piece')).toEqual(['가방 칸 2개 추가', '가방 바깥에 맞닿게 놓기'])
    expect(shapeLabel('leather-armor')).toBe('2×2')
  })

  it('has a line for every item and a message for every reject reason', () => {
    for (const id of Object.keys(ITEMS) as ItemId[]) expect(itemLines(id).length).toBeGreaterThan(0)
    for (const text of Object.values(REJECT_MESSAGES)) expect(text.length).toBeGreaterThan(0)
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
    expect(loadoutSummary(run, createMeta().upgrades)).toEqual({ dps: Math.round((lw.damage / lw.cooldown) * lw.hits), armor: 0, maxHp: 100, regen: 0 })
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

Run: `npx vitest run tests/prep`
Expected: FAIL (modules not found).

- [ ] **Step 2: Implement**

`src/prep/layout.ts`:
```ts
import { BOARD_H, BOARD_W, SHOP_SLOTS, STAGING_SLOTS } from '../core/constants'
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
export const ROTATE: Rect = { x: 36, y: 530, w: 92, h: 36 }
export const NEXT: Rect = { x: 140, y: 530, w: 184, h: 36 }
export const SUMMARY_Y = 506
export const STAGING_Y = 200

export function cardRect(slot: number): Rect {
  if (slot < 0 || slot >= SHOP_SLOTS) throw new Error(`bad shop slot ${slot}`)
  return { x: 6 + slot * 88, y: 36, w: 82, h: 104 }
}

export function stagingRect(slot: number): Rect {
  if (slot < 0 || slot >= STAGING_SLOTS) throw new Error(`bad staging slot ${slot}`)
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

export function stagingSlotAt(x: number, y: number): number {
  for (let i = 0; i < STAGING_SLOTS; i++) if (contains(stagingRect(i), x, y)) return i
  return -1
}
```

`src/prep/preview.ts`:
```ts
import { areAdjacent, footprint, itemCells } from '../core/bag/grid'
import { ITEMS } from '../core/data/items'
import { applyRun } from '../core/run'
import type { Cell, OwnedItem, RejectReason, Rotation, RunState, Star } from '../core/types'

export interface DropPreview {
  kind: 'place' | 'merge' | 'expand' | 'reject'
  reason: RejectReason | null
  /** Cells to highlight: the footprint, or the merge target's cells. */
  cells: Cell[]
  /** Star after a merge. */
  star: Star | null
  /** Weapons an adjacent-effect accessory would touch at this spot. */
  links: string[]
}

export function findOwned(run: RunState, uid: string): OwnedItem | null {
  return run.staging.find((s) => s?.uid === uid) ?? run.bag.items.find((i) => i.uid === uid) ?? null
}

/** What dropping `uid` with its top-left at (x, y) would do, decided by running the real reducer. */
export function previewDrop(run: RunState, uid: string, x: number, y: number, rot: Rotation): DropPreview {
  const owned = findOwned(run, uid)
  if (!owned) return { kind: 'reject', reason: 'unknownItem', cells: [], star: null, links: [] }
  const cells = footprint(owned.itemId, x, y, rot)
  const { state, events } = applyRun(run, { type: 'place', uid, x, y, rot })
  for (const e of events) {
    if (e.type === 'rejected') return { kind: 'reject', reason: e.reason, cells, star: null, links: [] }
    if (e.type === 'merged') {
      const target = state.bag.items.find((i) => i.uid === e.uid)
      return { kind: 'merge', reason: null, cells: target ? itemCells(target) : cells, star: e.star, links: [] }
    }
    if (e.type === 'bagExpanded') return { kind: 'expand', reason: null, cells: e.cells, star: null, links: [] }
  }
  return { kind: 'place', reason: null, cells, star: null, links: linkedWeapons(state, uid) }
}

/** Uids of weapons adjacent to `uid` when it is an adjacent-effect accessory placed in `run`'s bag. */
export function linkedWeapons(run: RunState, uid: string): string[] {
  const item = run.bag.items.find((i) => i.uid === uid)
  if (!item) return []
  const def = ITEMS[item.itemId]
  if (def.kind !== 'accessory' || def.effect.scope !== 'adjacent') return []
  return run.bag.items.filter((o) => ITEMS[o.itemId].kind === 'weapon' && areAdjacent(item, o)).map((o) => o.uid)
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

function effectText(effect: AccessoryEffect): string {
  switch (effect.kind) {
    case 'damagePct':
      return `닿은 무기 피해 +${effect.value}%`
    case 'attackSpeedPct':
      return `닿은 무기 공격속도 +${effect.value}%`
    case 'burn':
      return `닿은 무기 적중 시 화상 ${effect.duration}초 (초당 ${effect.dps})`
    case 'armor':
      return `방어 +${effect.value}`
    case 'maxHp':
      return `최대 체력 +${effect.value}`
    case 'regen':
      return `체력 회복 +${effect.value}/초`
    case 'magnet':
      return `코인 끌어오는 범위 +${effect.value}`
    case 'coinPct':
      return `코인 획득 +${effect.value}%`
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
  if (def.kind === 'accessory') return [effectText(def.effect)]
  return ['가방 칸 2개 추가', '가방 바깥에 맞닿게 놓기']
}
```

`src/prep/summary.ts`:
```ts
import { computeLoadout } from '../core/bag/loadout'
import { effectiveDps } from '../core/balance'
import type { RunState, UpgradeKey } from '../core/types'

export interface LoadoutSummary {
  dps: number
  armor: number
  maxHp: number
  regen: number
}

/** Numbers for the prep screen's loadout line (same model as the balance simulation). */
export function loadoutSummary(run: RunState, upgrades: Record<UpgradeKey, number>): LoadoutSummary {
  const loadout = computeLoadout(run.bag, run.characterId, upgrades)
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

- [ ] **Step 3: Verify and commit**

Run: `npx vitest run tests/prep && npm run typecheck && npm run lint`
Expected: 16 tests pass; typecheck and lint clean.

```bash
git add src/prep tests/prep
git commit -m "feat(prep): add prep screen layout, drop preview, texts and loadout summary"
```

---

### Task 5: Item icons

**Files:**
- Modify: `src/game/assets.ts`, `CREDITS.md`
- Create: `scripts/copy-item-icons.ts`, `public/assets/items/*.png` (10 files, generated by the script)

**Interfaces:**
- Produces: `ITEM_ICON_SOURCES` (spec §4.6 table), `itemTexture(itemId)` (weapon battle sprite, else `icon-<itemId>`), `itemTint(itemId)` (`0x73eff7` for the lightning orb, else `null`); `preloadAssets` also loads `icon-<id>` from `assets/items/<id>.png`.

- [ ] **Step 1: Write the files**

`src/game/assets.ts` (replace the whole file):
```ts
import type Phaser from 'phaser'
import type { AccessoryId, CharacterId, ItemId, WeaponId } from '../core/types'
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

/**
 * Bag/shop icons from Alex's 16x16 RPG Item Pack 1 (`A1`, files `Item__NN.png`) and 2 (`A2`, `Item_NN.png`),
 * copied to `public/assets/items/<itemId>.png`. Weapons other than the lightning orb use their battle sprite.
 */
export const ITEM_ICON_SOURCES: Readonly<Record<AccessoryId | 'bag-piece' | 'lightning-orb', { pack: 'A1' | 'A2'; index: number }>> = {
  whetstone: { pack: 'A2', index: 60 },
  feather: { pack: 'A2', index: 70 },
  'fire-charm': { pack: 'A2', index: 35 },
  'leather-armor': { pack: 'A1', index: 56 },
  'life-ring': { pack: 'A1', index: 42 },
  herb: { pack: 'A2', index: 66 },
  'pull-necklace': { pack: 'A1', index: 32 },
  'lucky-pendant': { pack: 'A1', index: 33 },
  'bag-piece': { pack: 'A2', index: 32 },
  'lightning-orb': { pack: 'A1', index: 26 },
}

/** Texture key for an item in the bag, shop and staging. */
export function itemTexture(itemId: ItemId): string {
  const battle = (WEAPON_ART as Readonly<Record<string, string | null>>)[itemId]
  return battle ?? `icon-${itemId}`
}

/** Tint for item art (the lightning orb reuses an orange orb icon). */
export function itemTint(itemId: ItemId): number | null {
  return itemId === 'lightning-orb' ? 0x73eff7 : null
}

export function preloadAssets(load: Phaser.Loader.LoaderPlugin): void {
  for (const name of ANIMATIONS) for (const f of FRAMES) load.image(`${name}_f${f}`, `${BASE}${name}_f${f}.png`)
  for (const name of IMAGES) load.image(name, `${BASE}${name}.png`)
  for (const id of Object.keys(ITEM_ICON_SOURCES)) load.image(`icon-${id}`, `assets/items/${id}.png`)
}

export function createAnimations(anims: Phaser.Animations.AnimationManager): void {
  for (const name of ANIMATIONS) {
    if (anims.exists(name)) continue
    anims.create({ key: name, frames: FRAMES.map((f) => ({ key: `${name}_f${f}` })), frameRate: 8, repeat: -1 })
  }
}
```

`scripts/copy-item-icons.ts`:
```ts
/**
 * Copies the bag/shop icons from Alex's 16x16 RPG Item Pack 1 and 2 into public/assets/items/<itemId>.png.
 * Usage: node scripts/copy-item-icons.ts <pack-1 folder> <pack-2 folder>
 */
import { copyFileSync, existsSync, mkdirSync } from 'node:fs'
import { join } from 'node:path'
import { ITEM_ICON_SOURCES } from '../src/game/assets.ts'

const [pack1, pack2] = process.argv.slice(2)
if (!pack1 || !pack2 || !existsSync(pack1) || !existsSync(pack2)) {
  console.error('usage: node scripts/copy-item-icons.ts <16x16 RPG Item Pack folder> <16x16 RPG Item Pack 2 folder>')
  process.exit(1)
}
const target = join('public', 'assets', 'items')
mkdirSync(target, { recursive: true })
const entries = Object.entries(ITEM_ICON_SOURCES)
for (const [id, { pack, index }] of entries) {
  const nn = String(index).padStart(2, '0')
  const source = pack === 'A1' ? join(pack1, `Item__${nn}.png`) : join(pack2, `Item_${nn}.png`)
  copyFileSync(source, join(target, `${id}.png`))
}
console.log(`copied ${entries.length} icons to ${target}`)
```

`CREDITS.md` (replace the whole file):
```md
# Credits

All art is CC0 (public domain). Credit is not required; listed with thanks. The font is under the SIL Open Font License.

| Asset | Author | Source | License |
|---|---|---|---|
| 16x16 DungeonTileset II v1.7 (characters, monsters, weapons, coin, floor, walls) | 0x72 | https://0x72.itch.io/dungeontileset-ii | CC0 1.0 |
| 16x16 RPG Item Pack 1 and 2 (accessory, bag piece and lightning orb icons; 10 files) | Alex's Assets | https://alexs-assets.itch.io/16x16-rpg-item-pack, https://alexs-assets.itch.io/16x16-rpg-item-pack-2 | CC0 1.0 |
| Galmuri pixel font | quiple | https://github.com/quiple/galmuri | SIL Open Font License 1.1 |
```

- [ ] **Step 2: Copy the icons**

Run:
```bash
node scripts/copy-item-icons.ts "$HOME/projects/alex-rpg-item-pack/16x16 RPG Item Pack" "$HOME/projects/alex-rpg-item-pack-2/16x16 RPG Item Pack 2"
ls public/assets/items
```
Expected: `copied 10 icons to public/assets/items`; files `bag-piece.png feather.png fire-charm.png herb.png leather-armor.png life-ring.png lightning-orb.png lucky-pendant.png pull-necklace.png whetstone.png`.

- [ ] **Step 3: Verify and commit**

Run: `npm run typecheck && npm run lint && npm test`
Expected: clean; all tests pass.

```bash
git add src/game/assets.ts scripts/copy-item-icons.ts public/assets/items CREDITS.md
git commit -m "feat(assets): add accessory and bag piece icons from Alex's item packs"
```

---

### Task 6: Prep and result scenes, scene flow, entry point

**Files:**
- Create: `src/game/scenes/PrepScene.ts`, `src/game/scenes/ResultScene.ts`, `src/game/flow.ts`
- Modify: `src/main.ts`, `e2e/battle.spec.ts` (one line)

**Interfaces:**
- Consumes: Tasks 3–5; existing `BATTLE_ENDED`, `startDevBattle`, `COLORS`, `TEXT_STYLE`, `VIEW_W`, `VIEW_H`.
- Produces: scene keys `prep` and `result`; `startFlow(game, session)` which stores `session` and `goTo` in the game registry; dev globals `window.__session` and `window.__battle()` (dev builds only). `?dev=battle` (dev builds only) starts the Plan 2 battle harness instead of the flow.
- Prep interactions (spec §4.4): tap a shop card to buy; drag from staging or bag onto the board (green = place, red = reject, gold `★N` = merge, gold lines from an accessory to the weapons it boosts), onto the sell zone to sell, or from the bag back onto the staging row to unplace; tap a bag item to select it and rotate it with the button or `R`; while dragging, `R` or a second-finger tap rotates; long-press (450 ms) shows a tooltip; rejections show a toast; after each change the summary numbers that changed float up green (better) or red (worse).

- [ ] **Step 1: Write the files**

`src/game/scenes/PrepScene.ts`:
```ts
import Phaser from 'phaser'
import { itemCells, rotatedSize } from '../../core/bag/grid'
import { BOARD_H, BOARD_W, STAGING_SLOTS, WAVE_COUNT } from '../../core/constants'
import { ITEMS } from '../../core/data/items'
import { priceOf, rerollCost, sellRefund } from '../../core/shop'
import type { ItemId, PlacedItem, Rotation, RunEvent, RunState } from '../../core/types'
import type { GameSession, Step } from '../../flow/session'
import { REJECT_MESSAGES, itemLines, itemTitle, shapeLabel } from '../../prep/describe'
import { BOARD, CELL, NEXT, REROLL, ROTATE, SELL, STAGING_Y, SUMMARY_Y, anchorCell, boardCellAt, cardRect, cellOrigin, contains, stagingRect, stagingSlotAt, type Rect } from '../../prep/layout'
import { findOwned, previewDrop } from '../../prep/preview'
import { loadoutSummary, summaryChanges, type LoadoutSummary } from '../../prep/summary'
import { itemTexture, itemTint } from '../assets'
import { COLORS, TEXT_STYLE, VIEW_W } from '../view'

const LONG_PRESS_MS = 450
const DRAG_THRESHOLD = 6
const KIND_COLORS = {
  weapon: { fill: 0x405c8c, line: 0x96b4e6 },
  accessory: { fill: 0x786028, line: 0xf0c86e },
  bagPiece: { fill: 0x5d3a1a, line: 0xa0682f },
} as const
const MUTED = '#94b0c2'
const GOLD = '#ffcd75'

interface Press {
  uid: string
  from: 'staging' | 'bag'
  rot: Rotation
  /** Pointer offset from the item's top-left, in board pixels. */
  grabX: number
  grabY: number
  startX: number
  startY: number
  pointerId: number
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
  private tooltip: Phaser.GameObjects.Container | null = null
  private toasts = 0

  constructor() {
    super('prep')
  }

  create(): void {
    this.session = this.registry.get('session') as GameSession
    this.goTo = this.registry.get('goTo') as (step: Step) => void
    this.press = null
    this.selected = null
    this.tooltip = null
    this.toasts = 0
    this.cameras.main.setBackgroundColor(COLORS.ink)
    this.layer = this.add.container(0, 0)
    this.overlay = this.add.graphics().setDepth(50)
    this.overlayText = this.add.text(0, 0, '', { ...TEXT_STYLE, fontFamily: 'Galmuri11', fontSize: '14px', color: GOLD }).setOrigin(0.5).setDepth(52)
    this.input.on('pointerdown', (p: Phaser.Input.Pointer) => this.onDown(p))
    this.input.on('pointermove', (p: Phaser.Input.Pointer) => this.onMove(p))
    this.input.on('pointerup', (p: Phaser.Input.Pointer) => this.onUp(p))
    this.input.keyboard?.on('keydown-R', () => this.rotate())
    this.render()
    for (const notice of this.session.notices.splice(0)) this.toast(notice)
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
    add(this.add.image(VIEW_W - 60, 14, 'coin_anim_f0').setScale(2))
    text(VIEW_W - 48, 8, String(run.coins), { ...TEXT_STYLE, color: GOLD })

    run.shop.offers.forEach((itemId, slot) => this.renderCard(run, slot, itemId, add, text))

    const cost = rerollCost(run)
    this.button(REROLL, `새로고침 ${cost}`, run.coins >= cost, add, text)
    add(this.add.rectangle(SELL.x, SELL.y, SELL.w, SELL.h, 0x3b1b24).setOrigin(0).setStrokeStyle(1, 0xb13e53))
    text(SELL.x + SELL.w / 2, SELL.y + SELL.h / 2, '여기로 끌어 판매', { ...TEXT_STYLE, color: '#ef7d57' }).setOrigin(0.5)

    text(8, STAGING_Y + 16, '대기칸', { ...TEXT_STYLE, color: MUTED })
    for (let i = 0; i < STAGING_SLOTS; i++) {
      const r = stagingRect(i)
      add(this.add.rectangle(r.x, r.y, r.w, r.h, 0x1b2148).setOrigin(0).setStrokeStyle(1, 0x3b4252))
      const item = run.staging[i]
      if (item && item.uid !== this.press?.uid) {
        add(this.itemArt(item.itemId, 0, r))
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
    for (const item of run.bag.items) if (item.uid !== this.press?.uid) this.renderPlaced(item, add, text)

    const s = loadoutSummary(run, this.session.meta.getState().upgrades)
    text(VIEW_W / 2, SUMMARY_Y, `피해/초 ${s.dps}   방어 ${s.armor}   체력 ${s.maxHp}${s.regen > 0 ? `   회복 ${s.regen}/초` : ''}`, { ...TEXT_STYLE, color: MUTED }).setOrigin(0.5, 0)
    this.button(ROTATE, '회전 (R)', this.selected !== null, add, text)
    this.button(NEXT, index < WAVE_COUNT ? `다음 웨이브 ${index + 1} >` : '보스 전투 >', true, add, text)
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
    add(this.itemArt(item.itemId, item.rot, { x: o.x, y: o.y, w: w * CELL, h: h * CELL }))
    if (item.star > 1) text(o.x + w * CELL - 4, o.y + 4, `★${item.star}`, { ...TEXT_STYLE, color: GOLD }).setOrigin(1, 0)
  }

  /** Item art centred in `r`, rotated, at the largest integer scale that fits (min 1). */
  private itemArt(itemId: ItemId, rot: Rotation, r: Rect): Phaser.GameObjects.Image {
    const img = this.add.image(r.x + r.w / 2, r.y + r.h / 2, itemTexture(itemId)).setRotation((rot * Math.PI) / 2)
    const sideways = rot % 2 === 1
    const fw = sideways ? img.height : img.width
    const fh = sideways ? img.width : img.height
    img.setScale(Math.max(1, Math.floor(Math.min((r.w - 6) / fw, (r.h - 6) / fh))))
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
    if (this.press?.dragging && p.id !== this.press.pointerId) return this.rotate()
    if (this.press) return
    if (contains(NEXT, p.x, p.y)) return this.goTo(this.session.nextWave())
    if (contains(ROTATE, p.x, p.y)) return this.rotate()
    if (contains(REROLL, p.x, p.y)) return this.dispatch({ type: 'reroll' })
    for (let slot = 0; slot < run.shop.offers.length; slot++) {
      if (contains(cardRect(slot), p.x, p.y)) {
        const itemId = run.shop.offers[slot]
        if (itemId) this.dispatch({ type: 'buy', slot })
        return
      }
    }
    const stagingSlot = stagingSlotAt(p.x, p.y)
    const staged = stagingSlot >= 0 ? run.staging[stagingSlot] : null
    if (staged) return this.beginPress(p, staged.uid, 'staging', 0, CELL / 2, CELL / 2)
    const cell = boardCellAt(p.x, p.y)
    const placed = cell ? run.bag.items.find((i) => itemCells(i).some((c) => c.x === cell.x && c.y === cell.y)) : undefined
    if (placed) {
      this.selected = placed.uid
      const o = cellOrigin(placed)
      this.beginPress(p, placed.uid, 'bag', placed.rot, p.x - o.x, p.y - o.y)
      this.render()
    }
  }

  private beginPress(p: Phaser.Input.Pointer, uid: string, from: Press['from'], rot: Rotation, grabX: number, grabY: number): void {
    const press: Press = { uid, from, rot, grabX, grabY, startX: p.x, startY: p.y, pointerId: p.id, dragging: false, ghost: null, timer: null }
    press.timer = this.time.delayedCall(LONG_PRESS_MS, () => {
      if (this.press === press && !press.dragging) this.showTooltip(uid)
    })
    this.press = press
  }

  private onMove(p: Phaser.Input.Pointer): void {
    const press = this.press
    if (!press || p.id !== press.pointerId) return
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
    if (!press || p.id !== press.pointerId) return
    press.timer?.remove()
    this.hideTooltip()
    this.press = null
    press.ghost?.destroy()
    this.overlay.clear()
    this.overlayText.setText('')
    if (press.dragging) this.drop(press, p)
    else this.render()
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
    if (press.from === 'bag' && p.y >= STAGING_Y - 8 && p.y < BOARD.y - 4) return this.dispatch({ type: 'unplace', uid: press.uid })
    this.render()
  }

  /** Rotates the dragged item, or the selected bag item in place. */
  private rotate(): void {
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
      this.updateDrag(this.input.activePointer)
      return
    }
    const item = this.run?.bag.items.find((i) => i.uid === this.selected)
    if (item) this.dispatch({ type: 'place', uid: item.uid, x: item.x, y: item.y, rot: ((item.rot + 1) % 4) as Rotation })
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
    const img = this.itemArt(owned.itemId, press.rot, { x: 0, y: 0, w: w * CELL, h: h * CELL })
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
      if (owned) this.overlayText.setPosition(SELL.x + SELL.w / 2, SELL.y - 10).setText(`판매 +${sellRefund(owned)}`)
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

  // --- feedback ---------------------------------------------------------------

  private dispatch(command: Parameters<GameSession['dispatchPrep']>[0]): void {
    const before = this.summary()
    const events: RunEvent[] = this.session.dispatchPrep(command)
    for (const e of events) {
      if (e.type === 'rejected') this.toast(REJECT_MESSAGES[e.reason])
      if (e.type === 'sold' && this.selected === e.uid) this.selected = null
    }
    this.render()
    const after = this.summary()
    if (before && after) this.flashChanges(before, after)
  }

  private summary(): LoadoutSummary | null {
    const run = this.run
    return run ? loadoutSummary(run, this.session.meta.getState().upgrades) : null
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

  private showTooltip(uid: string): void {
    const run = this.run
    const owned = run && findOwned(run, uid)
    if (!owned) return
    this.hideTooltip()
    const c = this.add.container(0, 0).setDepth(70)
    const lines = itemLines(owned.itemId, owned.star)
    c.add(this.add.rectangle(10, 34, VIEW_W - 20, 34 + lines.length * 14, COLORS.panel, 0.97).setOrigin(0).setStrokeStyle(1, COLORS.white))
    c.add(this.add.text(20, 40, itemTitle(owned.itemId, owned.star), { ...TEXT_STYLE, fontFamily: 'Galmuri11', fontSize: '12px' }))
    lines.forEach((line, i) => c.add(this.add.text(20, 58 + i * 14, line, { ...TEXT_STYLE, color: MUTED })))
    c.add(this.add.text(VIEW_W - 20, 40, `판매 ${sellRefund(owned)}`, { ...TEXT_STYLE, color: GOLD }).setOrigin(1, 0))
    this.tooltip = c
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

`src/game/scenes/ResultScene.ts`:
```ts
import Phaser from 'phaser'
import { BOSS_REACHED } from '../../core/constants'
import { UNLOCKS } from '../../core/data/meta'
import { STAGES } from '../../core/data/stages'
import type { GameSession, RunOutcome, Step } from '../../flow/session'
import { COLORS, TEXT_STYLE, VIEW_H, VIEW_W } from '../view'

/** Minimal end-of-run screen (Plan 4 replaces it with the React result screen). */
export class ResultScene extends Phaser.Scene {
  private outcome!: RunOutcome

  constructor() {
    super('result')
  }

  init(data: { outcome: RunOutcome }): void {
    this.outcome = data.outcome
  }

  create(): void {
    const session = this.registry.get('session') as GameSession
    const goTo = this.registry.get('goTo') as (step: Step) => void
    const { summary, starsGained, unlocked } = this.outcome
    this.cameras.main.setBackgroundColor(COLORS.ink)
    const cx = VIEW_W / 2
    const title = summary.won ? '스테이지 클리어!' : '런 종료'
    this.add.text(cx, 150, title, { ...TEXT_STYLE, fontFamily: 'Galmuri11', fontSize: '16px', color: summary.won ? '#ffcd75' : '#f4f4f4' }).setOrigin(0.5)
    const reached = summary.won ? '보스 처치' : summary.reached >= BOSS_REACHED ? '보스에서 패배' : `웨이브 ${summary.reached}에서 패배`
    const lines = [
      `${STAGES[summary.stageId].name} · ${reached}`,
      `얻은 코인 ${summary.coinsEarned}`,
      `별 +${starsGained} (보유 ${session.meta.getState().stars})`,
      ...unlocked.map((id) => `새로 해금: ${UNLOCKS.find((u) => u.id === id)?.name ?? id}`),
      ...session.notices.splice(0),
    ]
    lines.forEach((line, i) => this.add.text(cx, 200 + i * 20, line, { ...TEXT_STYLE, color: line.startsWith('새로 해금') ? '#ffcd75' : '#94b0c2' }).setOrigin(0.5))
    const y = Math.min(VIEW_H - 120, 230 + lines.length * 20)
    const button = this.add.rectangle(cx, y, 180, 36, COLORS.panel).setStrokeStyle(1, COLORS.white).setInteractive({ useHandCursor: true })
    this.add.text(cx, y, '새 런 시작', TEXT_STYLE).setOrigin(0.5)
    button.on('pointerdown', () => goTo(session.startRun(session.lastChoice)))
  }
}
```

`src/game/flow.ts`:
```ts
import type Phaser from 'phaser'
import { BATTLE_ENDED } from '../battle/config'
import type { BattleResult } from '../battle/result'
import type { GameSession, Step } from '../flow/session'

const FLOW_SCENES = ['battle', 'prep', 'result'] as const

/**
 * Connects GameSession steps to Phaser scenes: one scene at a time, battles report back through
 * BATTLE_ENDED. Returns the `goTo` function the scenes call (also stored in the registry).
 */
export function startFlow(game: Phaser.Game, session: GameSession): (step: Step) => void {
  const goTo = (step: Step): void => {
    for (const key of FLOW_SCENES) if (game.scene.isActive(key) || game.scene.isPaused(key)) game.scene.stop(key)
    if (step.kind === 'idle') return goTo(session.startRun(session.lastChoice))
    if (step.kind === 'battle') game.scene.start('battle', step.config)
    else if (step.kind === 'prep') game.scene.start('prep')
    else game.scene.start('result', { outcome: step.outcome })
  }
  game.registry.set('session', session)
  game.registry.set('goTo', goTo)
  game.events.on(BATTLE_ENDED, (result: BattleResult) => goTo(session.reportBattle(result)))
  goTo(session.step())
  return goTo
}
```

`src/main.ts` (replace the whole file):
```ts
import Phaser from 'phaser'
import 'galmuri/dist/galmuri.css'
import { randomSeed } from './core/rng'
import { GameSession } from './flow/session'
import { startDevBattle } from './game/dev/devBattle'
import { startFlow } from './game/flow'
import { BattleScene } from './game/scenes/BattleScene'
import { BattleUiScene } from './game/scenes/BattleUiScene'
import { BootScene } from './game/scenes/BootScene'
import { PrepScene } from './game/scenes/PrepScene'
import { ResultScene } from './game/scenes/ResultScene'
import { VIEW_H, VIEW_W } from './game/view'
import { browserStorage } from './save/storage'

async function start(): Promise<void> {
  await Promise.all(['10px Galmuri9', '12px Galmuri11', '8px GalmuriMono7'].map((f) => document.fonts.load(f))).catch(() => undefined)
  const devBattle = import.meta.env.DEV && new URLSearchParams(window.location.search).get('dev') === 'battle'
  const session = new GameSession({ storage: browserStorage(), randomSeed })
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden') session.flush()
  })
  window.addEventListener('pagehide', () => session.flush())
  if (import.meta.env.DEV) Object.assign(window, { __session: session })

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
    scene: [BootScene, BattleScene, BattleUiScene, PrepScene, ResultScene],
    callbacks: {
      preBoot: (game) =>
        game.registry.set('onReady', (g: Phaser.Game) => {
          if (import.meta.env.DEV) Object.assign(window, { __battle: () => g.scene.getScene('battle') })
          if (devBattle) startDevBattle(g)
          else startFlow(g, session)
        }),
    },
  })
}

void start()
```

In `e2e/battle.spec.ts`, the battle tests now need the dev harness flag. Change the `goto` line in `open()`:
```ts
  await page.goto(`/?dev=battle&${query}`)
```

- [ ] **Step 2: Verify**

Run: `npm run typecheck && npm run lint && npm test && npm run build`
Expected: all clean; 139 tests pass; build succeeds (the existing chunk-size warning is fine).

Run: `npm run e2e`
Expected: the 4 existing battle tests pass.

- [ ] **Step 3: Commit**

```bash
git add src/game/scenes/PrepScene.ts src/game/scenes/ResultScene.ts src/game/flow.ts src/main.ts e2e/battle.spec.ts
git commit -m "feat(game): add the prep and result scenes and run the game through GameSession"
```

---

### Task 7: Playwright run test and full verification

**Files:**
- Create: `e2e/run.spec.ts`

**Interfaces:**
- Consumes: `window.__session`, `window.__battle()`, layout coordinates from Task 4 (card 0 centre `(49, 88)`, staging slot 0 centre `(116, 224)`, bag cell `(1,0)` centre `(108, 282)`, sell zone centre `(268, 162)`, next button centre `(232, 548)`).
- Produces: the spec §6.3 smoke test: buy → drag to bag → reload keeps the run → sell → next wave → reload mid-wave ends the run with the interrupted notice and deletes the run save. No console errors.

- [ ] **Step 1: Write the test**

`e2e/run.spec.ts`:
```ts
import { expect, test, type Page } from '@playwright/test'
import { createMeta } from '../src/core/meta'
import { applyRun, createRun } from '../src/core/run'
import { serialize } from '../src/core/save'
import type { RunState } from '../src/core/types'

type SessionWindow = Window & {
  __session?: {
    run: RunState | null
    notices: string[]
    step(): { kind: string }
  }
  __battle?: () => { debugState(): { elapsed: number } }
}

/** A run in its first prep phase with 60 coins and a known shop. */
function preparedRun(): string {
  let run: RunState = createRun({ seed: 7, characterId: 'squire', stageId: 'forest', meta: createMeta() })
  run = applyRun(run, { type: 'waveEnded', coins: 0, alive: true }).state
  run = { ...run, coins: 60, shop: { offers: ['dagger', 'whetstone', 'great-hammer', 'bag-piece'], rerolls: 0 } }
  return serialize(run)
}

function collectErrors(page: Page): string[] {
  const errors: string[] = []
  page.on('console', (m) => {
    if (m.type() === 'error') errors.push(m.text())
  })
  page.on('pageerror', (e) => errors.push(e.message))
  return errors
}

/** Converts logical 360x640 game coordinates to page coordinates. */
async function gamePoint(page: Page, x: number, y: number): Promise<{ x: number; y: number }> {
  const box = await page.locator('canvas').boundingBox()
  if (!box) throw new Error('canvas not found')
  return { x: box.x + (x / 360) * box.width, y: box.y + (y / 640) * box.height }
}

async function tapGame(page: Page, x: number, y: number): Promise<void> {
  const p = await gamePoint(page, x, y)
  await page.mouse.click(p.x, p.y)
}

async function dragGame(page: Page, from: [number, number], to: [number, number]): Promise<void> {
  const a = await gamePoint(page, ...from)
  const b = await gamePoint(page, ...to)
  await page.mouse.move(a.x, a.y)
  await page.mouse.down()
  await page.mouse.move(b.x, b.y, { steps: 8 })
  await page.mouse.up()
}

const run = (page: Page) => page.evaluate(() => (window as SessionWindow).__session?.run ?? null)
const stepKind = (page: Page) => page.evaluate(() => (window as SessionWindow).__session?.step().kind)

async function openPrep(page: Page): Promise<void> {
  await page.goto('/')
  await page.waitForFunction(() => (window as SessionWindow).__session?.step().kind === 'prep')
  await page.waitForTimeout(300) // let PrepScene finish create()
}

test('prep: buy, place, survive a reload, sell, start the next wave; a reload mid-wave ends the run', async ({ page }) => {
  const errors = collectErrors(page)
  // Seed the save once; reloads in this tab must see what the game wrote, not the seed.
  await page.addInitScript((text) => {
    if (sessionStorage.getItem('seeded')) return
    localStorage.setItem('bagrogue.run.v1', text)
    sessionStorage.setItem('seeded', '1')
  }, preparedRun())
  await openPrep(page)
  expect((await run(page))?.coins).toBe(60)

  await tapGame(page, 49, 88) // shop card 0: dagger, 6 coins
  await page.waitForTimeout(100)
  let state = await run(page)
  expect(state?.coins).toBe(54)
  expect(state?.staging.map((s) => s?.itemId ?? null)).toEqual(['dagger', null, null])

  await dragGame(page, [116, 224], [36 + 48 + 24, 258 + 24]) // staging slot 0 -> bag cell (1,0)
  await page.waitForTimeout(100)
  state = await run(page)
  expect(state?.staging).toEqual([null, null, null])
  expect(state?.bag.items.find((i) => i.itemId === 'dagger')).toMatchObject({ x: 1, y: 0 })

  await page.waitForTimeout(400) // debounced run save (300 ms)
  await page.reload()
  await openPrep(page)
  state = await run(page)
  expect(state?.coins).toBe(54)
  expect(state?.bag.items.find((i) => i.itemId === 'dagger')).toMatchObject({ x: 1, y: 0 })

  await dragGame(page, [36 + 48 + 24, 258 + 24], [268, 162]) // bag cell (1,0) -> sell zone
  await page.waitForTimeout(100)
  state = await run(page)
  expect(state?.coins).toBe(57)
  expect(state?.bag.items.some((i) => i.itemId === 'dagger')).toBe(false)

  await tapGame(page, 232, 548) // 다음 웨이브
  await page.waitForFunction(() => ((window as SessionWindow).__battle?.()?.debugState().elapsed ?? 0) > 0.3)
  expect(await stepKind(page)).toBe('battle')
  expect((await run(page))?.phase).toEqual({ type: 'wave', index: 2 })

  await page.reload()
  await page.waitForFunction(() => (window as SessionWindow).__session?.step().kind === 'result')
  const notices = await page.evaluate(() => (window as SessionWindow).__session?.notices ?? [])
  expect(notices).toContain('라운드 도중 종료되어 그 라운드에서 런이 끝났습니다')
  expect(await page.evaluate(() => localStorage.getItem('bagrogue.run.v1'))).toBeNull()
  expect(errors).toEqual([])
})
```

- [ ] **Step 2: Run**

Run: `npm run e2e`
Expected: `5 passed`.

- [ ] **Step 3: Full verification and commit**

Run: `npm run lint && npm run typecheck && npm test && npm run build && npm run e2e`
Expected: all succeed (139 unit tests, 5 e2e).

```bash
git add e2e/run.spec.ts
git commit -m "test(e2e): cover buying, placing, saving, selling and an interrupted wave"
```
