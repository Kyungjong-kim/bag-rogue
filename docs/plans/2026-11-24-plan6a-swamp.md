# Plan 6A: 스프라이트 격자 통일 + 늪지대 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Move every sprite to code pixel grids, then add the swamp stage (new enemies, green floor, mud puddles, giant frog boss with a tongue pull) between the forest and the crypt.

**Architecture:** Sprites become `{ palette, rows }` grids in `src/game/art/` (generated from the original PNGs by a script, plus hand-drawn ones) and are turned into canvas textures at boot under the same texture keys as before, so the rest of the game is unchanged. Stage themes are data on `StageDef` (`theme.floor` recolor, `theme.puddles`); puddle placement, tongue geometry and recoloring are engine-free pure functions with unit tests. Save format goes to v3 with a migration.

**Tech Stack:** TypeScript, Phaser 3.90, Vitest, Playwright, Node 24 (runs `.ts` scripts directly), `pngjs` (new dev dependency, scripts only).

**Spec:** `docs/specs/2026-11-24-theme-stages-design.md` (sections 1–6). Section 7 (orc fortress) is out of scope.

## Global Constraints

- Layering: `src/core`, `src/battle`, `src/flow`, `src/prep`, `src/menu` must not import `phaser` or `react`. Pure helpers live there or in `src/game/art/*.ts` files that import no Phaser (they are unit-tested under `tests/`).
- Texture keys stay exactly as today: animations `${name}_f0..f3` (animation key `name`), images by name (`weapon_knife`, `floor_1`…), item icons `icon-${id}`.
- New hand-drawn sprites use only colors that exist in the 0x72 palette; enemy sprites use a `#222222` 1px outline.
- `pngjs` is the only new dependency (dev only). Ask the user before running `npm install`.
- Commits: work on a branch, commit with `git -c user.name=Kyungjong-kim -c user.email=rudwhd4474@naver.com commit`, **no `Co-Authored-By` line**, merge to `main` with `git merge --ff-only`, delete the branch. Never push, never change git config.
- Browsers: use the installed Chromium via `PW_CHROMIUM=/Users/gimgyeongjong/Library/Caches/ms-playwright/chromium_headless_shell-1248/chrome-headless-shell-mac-arm64/chrome-headless-shell`. Do not download browsers.
- Every task ends green: `npm run typecheck && npm run lint && npm test`. Tasks touching rendering also run `npx playwright test`.
- Source packs (read-only, used by the converter): `/Users/gimgyeongjong/projects/0x72-dungeontileset-ii/0x72_DungeonTilesetII_v1.7/frames`, `/Users/gimgyeongjong/projects/alex-rpg-item-pack/16x16 RPG Item Pack`, `/Users/gimgyeongjong/projects/alex-rpg-item-pack-2/<its pack folder>` (check the folder name with `ls`).

## File Structure

| File | Responsibility |
|---|---|
| `src/game/art/grid.ts` (new) | `Sprite`/`Palette` types, `gridToRgba`, `bobFrames` (no Phaser) |
| `src/game/art/recolor.ts` (new) | HSV palette recolor for stage themes (no Phaser) |
| `src/game/art/gen/0x72.ts`, `gen/items.ts` (generated) | Grids + palettes converted from the PNG packs |
| `src/game/art/custom/swamp.ts` (new) | Hand-drawn frog, mushroom, puddles |
| `src/game/art/index.ts` (new) | `SPRITES` (all grids), `themeFloorKey` |
| `scripts/png-to-grid.ts` (new) | PNG → grid converter with round-trip check |
| `src/game/assets.ts` | Drop PNG preload; add `createTextures`; animations derived from `SPRITES`; new `ENEMY_ART` |
| `src/game/scenes/BootScene.ts` | Build textures in `create` |
| `src/core/types.ts`, `src/core/data/stages.ts`, `src/core/data/meta.ts`, `src/core/meta.ts`, `src/core/save.ts`, `src/core/run.ts` | `swamp` stage, unlock chain, theme data, save v3 |
| `src/battle/puddles.ts` (new) | Deterministic puddle placement, `inPuddle`, `MUD_SLOW` |
| `src/battle/bossAi.ts` | `tongue` attack timing, `tongueHits`, `pullTarget`, `pullPosition` |
| `src/battle/autopilot.ts` | Soft zones (puddles) |
| `src/game/combat/world.ts` | Tongue warn/fire, `onPlayerPull` |
| `src/game/scenes/BattleScene.ts` | Themed floor, puddles + slow, pull movement |
| `src/game/depth.ts` | `DEPTH.puddle` |
| `src/game/dev/devTraining.ts` | `?stage=` |
| `tests/game/art.test.ts`, `tests/battle/puddles.test.ts` (new), existing tests | Coverage |
| `e2e/sim/difficulty.spec.ts`, `e2e/menus.spec.ts`, `e2e/run.spec.ts` | v3 fixtures, swamp |
| docs | main spec + meta spec sections |

---

### Task 1: Grid format, converter, generated grids

**Files:**
- Create: `src/game/art/grid.ts`, `scripts/png-to-grid.ts`, `src/game/art/gen/0x72.ts` (generated), `src/game/art/gen/items.ts` (generated), `tests/game/art.test.ts`
- Modify: `package.json` (devDependency `pngjs`, `@types/pngjs`), `src/game/assets.ts:11-15` (add `slug_anim`, `tiny_slug_anim`, `muddy_anim` to `ANIMATIONS`)

**Interfaces:**
- Produces: `type Palette = Readonly<Record<string, string>>` (char → `#rrggbb`), `interface Sprite { palette: Palette; rows: readonly string[] }`, `gridToRgba(s: Sprite): { width: number; height: number; data: Uint8ClampedArray }`, `bobFrames(rows: readonly string[], top: number, bottom: number): string[][]`, `SPRITES_0X72: Readonly<Record<string, Sprite>>`, `PALETTE_0X72: Palette`, `SPRITES_ITEMS: Readonly<Record<string, Sprite>>` (keys `icon-${id}`).

- [ ] **Step 1: Ask the user to approve the dependency, then install**

Ask: "`pngjs@7.0.0`과 `@types/pngjs@6.0.5`를 개발 의존성으로 설치해도 될까?" After a yes:

```bash
npm install -D pngjs@7.0.0 @types/pngjs@6.0.5
```

- [ ] **Step 2: Write the failing grid tests**

`tests/game/art.test.ts`:

```ts
import { describe, expect, it } from 'vitest'
import { bobFrames, gridToRgba, type Sprite } from '../../src/game/art/grid'

const S: Sprite = { palette: { a: '#222222', w: '#fdf7ed' }, rows: ['.a', 'wa'] }

describe('sprite grids', () => {
  it('turns a grid into RGBA, "." transparent', () => {
    const { width, height, data } = gridToRgba(S)
    expect([width, height]).toEqual([2, 2])
    expect([...data.slice(0, 4)]).toEqual([0, 0, 0, 0])
    expect([...data.slice(4, 8)]).toEqual([0x22, 0x22, 0x22, 255])
    expect([...data.slice(8, 12)]).toEqual([0xfd, 0xf7, 0xed, 255])
  })

  it('rejects ragged rows and unknown characters', () => {
    expect(() => gridToRgba({ ...S, rows: ['.a', 'w'] })).toThrow(/row/)
    expect(() => gridToRgba({ ...S, rows: ['.x', 'wa'] })).toThrow(/x/)
  })

  it('makes a 4-frame bob: still, down 1px, still, up 1px (rows outside the band stay put)', () => {
    const rows = ['....', '.aa.', '.ww.', 'a..a']
    const [f0, f1, f2, f3] = bobFrames(rows, 1, 3)
    expect(f0).toEqual(rows)
    expect(f2).toEqual(rows)
    expect(f1).toEqual(['....', '....', '.aa.', 'awwa'])
    expect(f3).toEqual(['.aa.', '.ww.', '....', 'a..a'])
  })
})
```

`f1`: the band (rows 1–2) moves down one row; where a moved pixel is transparent the row underneath shows through, so `'.ww.'` over `'a..a'` gives `'awwa'`.

- [ ] **Step 3: Run to verify failure**

Run: `npx vitest run tests/game/art.test.ts`
Expected: FAIL — cannot find module `../../src/game/art/grid`.

- [ ] **Step 4: Implement `src/game/art/grid.ts`**

```ts
/** A sprite as a pixel grid: one character per pixel, "." is transparent, others index the palette. No Phaser. */
export type Palette = Readonly<Record<string, string>>

export interface Sprite {
  palette: Palette
  rows: readonly string[]
}

/** RGBA pixels of a grid (row-major), for canvas ImageData. */
export function gridToRgba(sprite: Sprite): { width: number; height: number; data: Uint8ClampedArray } {
  const height = sprite.rows.length
  const width = sprite.rows[0]?.length ?? 0
  const data = new Uint8ClampedArray(width * height * 4)
  sprite.rows.forEach((row, y) => {
    if (row.length !== width) throw new Error(`row ${y} is ${row.length} wide, expected ${width}`)
    for (let x = 0; x < width; x++) {
      const ch = row[x] ?? '.'
      if (ch === '.') continue
      const hex = sprite.palette[ch]
      if (!hex) throw new Error(`unknown palette character "${ch}" at ${x},${y}`)
      const i = (y * width + x) * 4
      data[i] = parseInt(hex.slice(1, 3), 16)
      data[i + 1] = parseInt(hex.slice(3, 5), 16)
      data[i + 2] = parseInt(hex.slice(5, 7), 16)
      data[i + 3] = 255
    }
  })
  return { width, height, data }
}

/** Rows `top..bottom-1` moved by `dy` px; moved pixels win over what was underneath. */
function shifted(rows: readonly string[], top: number, bottom: number, dy: number): string[] {
  const width = rows[0]?.length ?? 0
  const out = rows.map((r, y) => (y >= top && y < bottom ? '.'.repeat(width) : r))
  rows.slice(top, bottom).forEach((row, i) => {
    const y = top + i + dy
    const under = out[y]
    if (under === undefined) return
    out[y] = [...row].map((ch, x) => (ch === '.' ? (under[x] ?? '.') : ch)).join('')
  })
  return out
}

/** Four frames of a gentle bob: the body band dips 1px, then rises 1px (feet outside the band stay put). */
export function bobFrames(rows: readonly string[], top: number, bottom: number): string[][] {
  return [[...rows], shifted(rows, top, bottom, 1), [...rows], shifted(rows, top, bottom, -1)]
}
```

- [ ] **Step 5: Run the grid tests**

Run: `npx vitest run tests/game/art.test.ts`
Expected: PASS (3 tests).

- [ ] **Step 6: Add the swamp 0x72 animations to the converter list**

In `src/game/assets.ts`, extend `ANIMATIONS`:

```ts
export const ANIMATIONS = [
  'knight_m_idle_anim', 'knight_m_run_anim', 'elf_m_idle_anim', 'elf_m_run_anim',
  'swampy_anim', 'imp_run_anim', 'goblin_run_anim', 'orc_warrior_run_anim', 'skelet_run_anim',
  'tiny_zombie_run_anim', 'necromancer_anim', 'big_zombie_run_anim', 'big_demon_run_anim', 'coin_anim',
  'slug_anim', 'tiny_slug_anim', 'muddy_anim',
] as const
```

- [ ] **Step 7: Write the converter `scripts/png-to-grid.ts`**

```ts
/**
 * Converts the PNG sprites the game uses into code grids under src/game/art/gen. Which files: the lists in
 * src/game/assets.ts. Every grid is decoded again and compared with its PNG pixel by pixel; any difference,
 * or a half-transparent pixel, aborts the run.
 * Usage: node scripts/png-to-grid.ts <0x72 frames folder> <item pack 1 folder> <item pack 2 folder>
 */
import { existsSync, readFileSync, readdirSync, writeFileSync, mkdirSync } from 'node:fs'
import { join } from 'node:path'
import pngjs from 'pngjs'
import { ANIMATIONS, IMAGES, ITEM_ICON_SOURCES } from '../src/game/assets.ts'
import { gridToRgba, type Palette } from '../src/game/art/grid.ts'

const [frames, pack1, pack2] = process.argv.slice(2)
if (!frames || !pack1 || !pack2 || ![frames, pack1, pack2].every((p) => existsSync(p))) {
  console.error('usage: node scripts/png-to-grid.ts <0x72 frames> <item pack 1> <item pack 2>')
  process.exit(1)
}

const CHARS = 'abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789!#$%&()*+,-/:;<=>?@[]^_{|}~'
interface Png { width: number; height: number; data: Buffer }
const read = (file: string): Png => pngjs.PNG.sync.read(readFileSync(file))
const hexAt = (d: Buffer, i: number): string => `#${[d[i], d[i + 1], d[i + 2]].map((v) => (v ?? 0).toString(16).padStart(2, '0')).join('')}`

/** Palette from every pixel of `files`, in first-seen order. */
function paletteOf(files: string[]): Map<string, string> {
  const map = new Map<string, string>()
  for (const file of files) {
    const { data } = read(file)
    for (let i = 0; i < data.length; i += 4) {
      const a = data[i + 3]
      if (a !== 0 && a !== 255) throw new Error(`${file}: half-transparent pixel`)
      if (a === 0) continue
      const hex = hexAt(data, i)
      if (!map.has(hex)) {
        const ch = CHARS[map.size]
        if (!ch) throw new Error('palette larger than the character set')
        map.set(hex, ch)
      }
    }
  }
  return map
}

function rowsOf(file: string, chars: Map<string, string>): string[] {
  const { width, height, data } = read(file)
  const rows: string[] = []
  for (let y = 0; y < height; y++) {
    let row = ''
    for (let x = 0; x < width; x++) {
      const i = (y * width + x) * 4
      row += data[i + 3] === 0 ? '.' : (chars.get(hexAt(data, i)) ?? '?')
    }
    rows.push(row)
  }
  return rows
}

function checkRoundTrip(file: string, rows: string[], palette: Palette): void {
  const png = read(file)
  const { data } = gridToRgba({ palette, rows })
  for (let i = 0; i < png.data.length; i += 4) {
    const same = png.data[i + 3] === 0 ? data[i + 3] === 0 : [0, 1, 2, 3].every((k) => png.data[i + k] === data[i + k])
    if (!same) throw new Error(`${file}: pixel ${i / 4} differs after conversion`)
  }
}

function writeSet(path: string, header: string, constName: string, paletteName: string, palette: Palette, sprites: [string, string[]][]): void {
  const lines = [
    `// ${header}`,
    '// Generated by scripts/png-to-grid.ts — do not edit; change the lists in src/game/assets.ts and re-run.',
    "import type { Palette, Sprite } from '../grid'",
    '',
    `export const ${paletteName}: Palette = ${JSON.stringify(palette, null, 2)}`,
    '',
    `const P = ${paletteName}`,
    '',
    `export const ${constName}: Readonly<Record<string, Sprite>> = {`,
    ...sprites.map(([key, rows]) => `  ${JSON.stringify(key)}: { palette: P, rows: [\n${rows.map((r) => `    ${JSON.stringify(r)},`).join('\n')}\n  ] },`),
    '}',
    '',
  ]
  writeFileSync(path, lines.join('\n'))
}

const outDir = join('src', 'game', 'art', 'gen')
mkdirSync(outDir, { recursive: true })

// 0x72: the palette covers the whole pack, so hand-drawn sprites may use any of its colours.
const allFrames = readdirSync(frames).filter((f) => f.endsWith('.png')).sort().map((f) => join(frames, f))
const chars0x72 = paletteOf(allFrames)
const palette0x72: Palette = Object.fromEntries([...chars0x72].map(([hex, ch]) => [ch, hex]))
const wanted0x72 = [...ANIMATIONS.flatMap((name) => [0, 1, 2, 3].map((f) => `${name}_f${f}`)), ...IMAGES]
const sprites0x72 = wanted0x72.map((key): [string, string[]] => {
  const file = join(frames, `${key}.png`)
  const rows = rowsOf(file, chars0x72)
  checkRoundTrip(file, rows, palette0x72)
  return [key, rows]
})
writeSet(join(outDir, '0x72.ts'), '0x72 DungeonTileset II v1.7 (CC0)', 'SPRITES_0X72', 'PALETTE_0X72', palette0x72, sprites0x72)

// Item icons: their own palette.
const iconFiles = Object.entries(ITEM_ICON_SOURCES).map(([id, { pack, index }]): [string, string] => {
  const nn = String(index).padStart(2, '0')
  return [`icon-${id}`, pack === 'A1' ? join(pack1, `Item__${nn}.png`) : join(pack2, `Item_${nn}.png`)]
})
const charsItems = paletteOf(iconFiles.map(([, f]) => f))
const paletteItems: Palette = Object.fromEntries([...charsItems].map(([hex, ch]) => [ch, hex]))
const spritesItems = iconFiles.map(([key, file]): [string, string[]] => {
  const rows = rowsOf(file, charsItems)
  checkRoundTrip(file, rows, paletteItems)
  return [key, rows]
})
writeSet(join(outDir, 'items.ts'), "Alex's 16x16 RPG Item Pack 1 & 2 (CC0)", 'SPRITES_ITEMS', 'PALETTE_ITEMS', paletteItems, spritesItems)

console.log(`converted ${sprites0x72.length} 0x72 sprites (${chars0x72.size} colours) and ${spritesItems.length} icons (${charsItems.size} colours)`)
```

- [ ] **Step 8: Run the converter**

```bash
ls /Users/gimgyeongjong/projects/alex-rpg-item-pack-2
node scripts/png-to-grid.ts /Users/gimgyeongjong/projects/0x72-dungeontileset-ii/0x72_DungeonTilesetII_v1.7/frames "/Users/gimgyeongjong/projects/alex-rpg-item-pack/16x16 RPG Item Pack" "/Users/gimgyeongjong/projects/alex-rpg-item-pack-2/<folder from ls>"
```

Expected: `converted 86 0x72 sprites (… colours) and 10 icons (… colours)`, no error. (86 = 17 animations × 4 + 18 images.)

- [ ] **Step 9: Add generated-grid tests to `tests/game/art.test.ts`**

```ts
import { PALETTE_0X72, SPRITES_0X72 } from '../../src/game/art/gen/0x72'
import { SPRITES_ITEMS } from '../../src/game/art/gen/items'
import { ANIMATIONS, IMAGES, ITEM_ICON_SOURCES } from '../../src/game/assets'

describe('generated grids', () => {
  it('cover every listed animation frame, image and icon, and all decode', () => {
    for (const name of ANIMATIONS) for (const f of [0, 1, 2, 3]) expect(SPRITES_0X72[`${name}_f${f}`], `${name}_f${f}`).toBeDefined()
    for (const name of IMAGES) expect(SPRITES_0X72[name], name).toBeDefined()
    for (const id of Object.keys(ITEM_ICON_SOURCES)) expect(SPRITES_ITEMS[`icon-${id}`], id).toBeDefined()
    for (const s of [...Object.values(SPRITES_0X72), ...Object.values(SPRITES_ITEMS)]) expect(() => gridToRgba(s)).not.toThrow()
  })

  it('keeps the 0x72 outline colour in its palette', () => {
    expect(Object.values(PALETTE_0X72)).toContain('#222222')
  })
})
```

(`tests/game` already imports from `src/game/*` without Phaser; `assets.ts` only has `import type Phaser`, so this works in Vitest.)

- [ ] **Step 10: Run all checks**

Run: `npm run typecheck && npm run lint && npm test`
Expected: all PASS. If ESLint flags the generated files for line length or style, add `src/game/art/gen/**` to the ignore list in `eslint.config.js` (generated code), not per-line disables.

- [ ] **Step 11: Commit**

```bash
git checkout -b feat/sprite-grids
git add package.json package-lock.json scripts/png-to-grid.ts src/game/art tests/game/art.test.ts src/game/assets.ts eslint.config.js
git -c user.name=Kyungjong-kim -c user.email=rudwhd4474@naver.com commit -m "feat: sprite grids and a PNG-to-grid converter with round-trip check"
```

---

### Task 2: Boot from grids, remove PNGs

**Files:**
- Create: `src/game/art/index.ts`
- Modify: `src/game/assets.ts:82-94` (replace `preloadAssets`, derive animations), `src/game/scenes/BootScene.ts`
- Delete: `public/assets/0x72/`, `public/assets/items/`, `scripts/copy-assets.ts`, `scripts/copy-item-icons.ts`

**Interfaces:**
- Consumes: `SPRITES_0X72`, `SPRITES_ITEMS`, `gridToRgba` (Task 1).
- Produces: `SPRITES: Readonly<Record<string, Sprite>>` in `src/game/art/index.ts`; `createTextures(textures: Phaser.Textures.TextureManager, sprites?: Readonly<Record<string, Sprite>>): void` and `createAnimations(anims)` (now derived from `SPRITES`) in `assets.ts`.

- [ ] **Step 1: Capture the "before" screenshots**

On the current `main` build (still PNG-based), with the dev server running (`npm run dev -- --port 5199`), capture two deterministic screens into the scratchpad: the title screen and the first prep screen of a fresh forest run. Use this script (save as `<scratchpad>/shots.cjs`, run `node shots.cjs before`):

```js
const { chromium } = require('/Users/gimgyeongjong/projects/bag-rogue/node_modules/playwright')
;(async () => {
  const tag = process.argv[2]
  const b = await chromium.launch({ executablePath: process.env.PW_CHROMIUM })
  const p = await b.newPage({ viewport: { width: 390, height: 693 } })
  await p.addInitScript(() => { Math.random = () => 0.42 })
  await p.goto('http://localhost:5199/')
  await p.waitForTimeout(1500)
  await p.screenshot({ path: `${tag}_title.png` })
  await p.getByRole('button', { name: '시작' }).click()
  await p.getByRole('button', { name: '출발' }).click()
  await p.waitForTimeout(1500)
  await p.screenshot({ path: `${tag}_prep.png` })
  await b.close()
})()
```

- [ ] **Step 2: Create `src/game/art/index.ts`**

```ts
import { SPRITES_0X72 } from './gen/0x72'
import { SPRITES_ITEMS } from './gen/items'
import type { Sprite } from './grid'

/** Every sprite in the game by texture key. Keys must not collide across sets. */
export const SPRITES: Readonly<Record<string, Sprite>> = { ...SPRITES_0X72, ...SPRITES_ITEMS }
```

- [ ] **Step 3: Add a key-collision test to `tests/game/art.test.ts`**

```ts
import { SPRITES } from '../../src/game/art'

it('has no texture key in two sprite sets', () => {
  expect(Object.keys(SPRITES)).toHaveLength(Object.keys(SPRITES_0X72).length + Object.keys(SPRITES_ITEMS).length)
})
```

- [ ] **Step 4: Replace PNG loading in `src/game/assets.ts`**

Remove `const BASE = …` and `preloadAssets`. Replace `createAnimations` and add `createTextures`:

```ts
import { SPRITES } from './art'
import { gridToRgba, type Sprite } from './art/grid'

/** Turns sprite grids into canvas textures under their keys (skips keys that already exist). */
export function createTextures(textures: Phaser.Textures.TextureManager, sprites: Readonly<Record<string, Sprite>> = SPRITES): void {
  for (const [key, sprite] of Object.entries(sprites)) {
    if (textures.exists(key)) continue
    const { width, height, data } = gridToRgba(sprite)
    const canvas = textures.createCanvas(key, width, height)
    const ctx = canvas?.getContext()
    if (!canvas || !ctx) throw new Error(`Cannot create texture ${key}`)
    ctx.putImageData(new ImageData(data, width, height), 0, 0)
    canvas.refresh()
  }
}

/** One looping animation per `${name}_f0..f3` texture set. */
export function createAnimations(anims: Phaser.Animations.AnimationManager): void {
  for (const key of Object.keys(SPRITES)) {
    const name = key.endsWith('_f0') ? key.slice(0, -3) : null
    if (!name || anims.exists(name)) continue
    anims.create({ key: name, frames: FRAMES.map((f) => ({ key: `${name}_f${f}` })), frameRate: 8, repeat: -1 })
  }
}
```

Keep `ANIMATIONS`, `IMAGES`, `ITEM_ICON_SOURCES` (the converter reads them). Update the `ITEM_ICON_SOURCES` doc comment: icons are converted to `src/game/art/gen/items.ts` by `scripts/png-to-grid.ts`.

- [ ] **Step 5: Update `src/game/scenes/BootScene.ts`**

```ts
import Phaser from 'phaser'
import { createAnimations, createTextures } from '../assets'

/** Builds every texture from the sprite grids and the animations, then hands control to `onReady`. */
export class BootScene extends Phaser.Scene {
  constructor() {
    super('boot')
  }

  create(): void {
    createTextures(this.textures)
    createAnimations(this.anims)
    const onReady = this.registry.get('onReady') as ((game: Phaser.Game) => void) | undefined
    onReady?.(this.game)
  }
}
```

- [ ] **Step 6: Delete the PNGs and copy scripts**

```bash
git rm -r public/assets/0x72 public/assets/items scripts/copy-assets.ts scripts/copy-item-icons.ts
```

If `public/assets` is now empty, remove it too. `grep -rn "copy-assets\|copy-item-icons\|assets/0x72\|assets/items" src scripts docs/specs/2026-11-23-bag-rogue-design.md` — fix code references; doc references are handled in Task 9.

- [ ] **Step 7: Run checks and e2e**

Run: `npm run typecheck && npm run lint && npm test && npx playwright test`
Expected: all PASS (unit + 20 e2e, sim specs skipped).

- [ ] **Step 8: Capture "after" screenshots and compare**

With the dev server on this branch: `node shots.cjs after`, then compare:

```bash
node -e "const {PNG}=require('pngjs'),fs=require('fs');for(const s of ['title','prep']){const a=PNG.sync.read(fs.readFileSync('before_'+s+'.png')),b=PNG.sync.read(fs.readFileSync('after_'+s+'.png'));let d=0;for(let i=0;i<a.data.length;i++)if(a.data[i]!==b.data[i])d++;console.log(s,d)}"
```

Expected: `title 0` and `prep 0`. A non-zero count means a texture differs: open both images, find the area, fix, re-run.

- [ ] **Step 9: Commit**

```bash
git add -A
git -c user.name=Kyungjong-kim -c user.email=rudwhd4474@naver.com commit -m "feat: build every texture from sprite grids at boot; drop PNG assets"
```

---

### Task 3: Recolor and hand-drawn swamp sprites

**Files:**
- Create: `src/game/art/recolor.ts`, `src/game/art/custom/swamp.ts`
- Modify: `src/game/art/index.ts`, `tests/game/art.test.ts`

**Interfaces:**
- Produces: `interface Tint { hue: number; sat: number; val: number }` in `recolor.ts` (core gets a structurally identical `FloorTint` in Task 4, so core never imports game code), `recolorSprite(s: Sprite, tint: Tint): Sprite`, `OUTLINE = '#222222'`, `SPRITES_SWAMP` with keys `frog_anim_f0..f3`, `mushroom_anim_f0..f3`, `puddle_0`, `puddle_1`, `puddle_2`.

- [ ] **Step 1: Write failing tests (append to `tests/game/art.test.ts`)**

```ts
import { OUTLINE, recolorSprite } from '../../src/game/art/recolor'
import { SPRITES_SWAMP } from '../../src/game/art/custom/swamp'

describe('recolor', () => {
  it('keeps the outline and changes the other colours toward the hue', () => {
    const s = recolorSprite({ palette: { a: OUTLINE, b: '#775c55' }, rows: ['ab'] }, { hue: 0.28, sat: 0.9, val: 0.95 })
    expect(s.palette.a).toBe(OUTLINE)
    expect(s.palette.b).not.toBe('#775c55')
    const g = parseInt(s.palette.b?.slice(3, 5) ?? '00', 16)
    const r = parseInt(s.palette.b?.slice(1, 3) ?? '00', 16)
    expect(g).toBeGreaterThan(r) // green-ish
    expect(s.rows).toEqual(['ab'])
  })
})

describe('swamp sprites', () => {
  const colours = new Set(Object.values(PALETTE_0X72))
  const enemies = ['frog_anim', 'mushroom_anim']

  it('has four frames per enemy and three puddles, all decodable', () => {
    for (const name of enemies) for (const f of [0, 1, 2, 3]) expect(SPRITES_SWAMP[`${name}_f${f}`], `${name}_f${f}`).toBeDefined()
    for (const k of ['puddle_0', 'puddle_1', 'puddle_2']) expect(SPRITES_SWAMP[k], k).toBeDefined()
    for (const s of Object.values(SPRITES_SWAMP)) expect(() => gridToRgba(s)).not.toThrow()
  })

  it('uses only 0x72 colours', () => {
    for (const s of Object.values(SPRITES_SWAMP)) for (const hex of Object.values(s.palette)) expect(colours.has(hex), hex).toBe(true)
  })

  it('outlines enemy sprites: every opaque pixel next to transparency is the outline colour', () => {
    for (const name of enemies) {
      for (const f of [0, 1, 2, 3]) {
        const s = SPRITES_SWAMP[`${name}_f${f}`]
        if (!s) throw new Error(name)
        const at = (x: number, y: number) => s.rows[y]?.[x] ?? '.'
        s.rows.forEach((row, y) => [...row].forEach((ch, x) => {
          if (ch === '.') return
          const edge = [at(x - 1, y), at(x + 1, y), at(x, y - 1), at(x, y + 1)].includes('.')
          if (edge) expect(s.palette[ch], `${name}_f${f} ${x},${y}`).toBe(OUTLINE)
        }))
      }
    }
  })
})
```

- [ ] **Step 2: Run to verify failure**

Run: `npx vitest run tests/game/art.test.ts`
Expected: FAIL — missing modules.

- [ ] **Step 3: Implement `src/game/art/recolor.ts`**

```ts
import type { Sprite } from './grid'

/** The 0x72 outline colour; recolors leave it alone so themed art keeps its crisp edges. */
export const OUTLINE = '#222222'

/** Target hue (0..1), saturation multiplier and brightness multiplier. */
export interface Tint {
  hue: number
  sat: number
  val: number
}

function rgbToHsv(r: number, g: number, b: number): [number, number, number] {
  const max = Math.max(r, g, b)
  const min = Math.min(r, g, b)
  const d = max - min
  let h = 0
  if (d > 0) {
    if (max === r) h = ((g - b) / d) % 6
    else if (max === g) h = (b - r) / d + 2
    else h = (r - g) / d + 4
    h /= 6
    if (h < 0) h += 1
  }
  return [h, max === 0 ? 0 : d / max, max]
}

function hsvToRgb(h: number, s: number, v: number): [number, number, number] {
  const i = Math.floor(h * 6) % 6
  const f = h * 6 - Math.floor(h * 6)
  const p = v * (1 - s)
  const q = v * (1 - f * s)
  const t = v * (1 - (1 - f) * s)
  return ([[v, t, p], [q, v, p], [p, v, t], [p, q, v], [t, p, v], [v, p, q]] as const)[i] ?? [v, v, v]
}

/** One colour moved to the tint's hue (saturation lifted a little so greys pick it up). */
export function recolorHex(hex: string, tint: Tint): string {
  if (hex === OUTLINE) return hex
  const [h0, s0, v0] = rgbToHsv(parseInt(hex.slice(1, 3), 16) / 255, parseInt(hex.slice(3, 5), 16) / 255, parseInt(hex.slice(5, 7), 16) / 255)
  void h0
  const [r, g, b] = hsvToRgb(tint.hue, Math.min(1, s0 * tint.sat + 0.25), Math.min(1, v0 * tint.val))
  return `#${[r, g, b].map((c) => Math.round(c * 255).toString(16).padStart(2, '0')).join('')}`
}

/** Same grid, palette moved to the tint (stage themes). */
export function recolorSprite(sprite: Sprite, tint: Tint): Sprite {
  return { rows: sprite.rows, palette: Object.fromEntries(Object.entries(sprite.palette).map(([ch, hex]) => [ch, recolorHex(hex, tint)])) }
}
```

Remove the `void h0` line by destructuring `[, s0, v0]` if ESLint complains about unused variables.

- [ ] **Step 4: Implement `src/game/art/custom/swamp.ts`**

```ts
import type { Palette, Sprite } from '../grid'
import { bobFrames } from '../grid'

/**
 * Hand-drawn swamp sprites in the 0x72 style: #222222 outline, 2–3 tone shading, colours from the 0x72 palette.
 * a outline · d/m/l greens · w white · y belly · r/R cap reds · o/s stem · p/P mud
 */
const P: Palette = {
  a: '#222222', d: '#3d734f', m: '#4ba747', l: '#97da3f', w: '#fdf7ed', y: '#facb3e',
  r: '#da4e38', R: '#9f294e', o: '#d3bfa9', s: '#aa8d7a', p: '#3e5442', P: '#5c7a56',
}

const FROG = [
  '................',
  '................',
  '................',
  '................',
  '................',
  '.....aaa.aaa....',
  '....awwwawwwa...',
  '....awwaawwaa...',
  '....admmamaama..',
  '...admmmmmmmmma.',
  '...admlmmmmlmma.',
  '...admaaaaaaama.',
  '...addmyyyyymda.',
  '..aaddyyyyyydaa.',
  '.amdaaaaaaaaadma',
  '.aaaa......aaaa.',
]

const MUSHROOM = [
  '................',
  '................',
  '................',
  '.....aaaaaa.....',
  '...aarrrrrraa...',
  '..arrwrrrrwrra..',
  '.aRrrrrrrwwrrra.',
  '.aRwrrrrrrrrwra.',
  '.aRRRrrrrrrrrRa.',
  '.aaaaaaaaaaaaaa.',
  '....aooooooa....',
  '....asooaoaa....',
  '....asoooooa....',
  '....assooosa....',
  '....aoa..aoa....',
  '....aaa..aaa....',
]

/** Mud puddles: soft-edged (no outline), lighter rim, darker middle. Sizes 24×12, 32×16, 48×24. */
function puddle(w: number, h: number): string[] {
  const rows: string[] = []
  const cx = (w - 1) / 2
  const cy = (h - 1) / 2
  for (let y = 0; y < h; y++) {
    let row = ''
    for (let x = 0; x < w; x++) {
      const e = ((x - cx) / (w / 2)) ** 2 + ((y - cy) / (h / 2)) ** 2
      row += e > 1 ? '.' : e > 0.6 ? 'P' : 'p'
    }
    rows.push(row)
  }
  return rows
}

const frames = (name: string, rows: string[], top: number, bottom: number): [string, Sprite][] =>
  bobFrames(rows, top, bottom).map((f, i): [string, Sprite] => [`${name}_f${i}`, { palette: P, rows: f }])

export const SPRITES_SWAMP: Readonly<Record<string, Sprite>> = Object.fromEntries([
  ...frames('frog_anim', FROG, 5, 14),
  ...frames('mushroom_anim', MUSHROOM, 3, 14),
  ['puddle_0', { palette: P, rows: puddle(24, 12) }],
  ['puddle_1', { palette: P, rows: puddle(32, 16) }],
  ['puddle_2', { palette: P, rows: puddle(48, 24) }],
])
```

If the outline test fails for a frame (a bob shift can expose a non-outline pixel at the edge of the moved band), fix the grid so the band's edge rows are outline characters, then re-run.

- [ ] **Step 5: Register the swamp set in `src/game/art/index.ts`**

```ts
import { SPRITES_SWAMP } from './custom/swamp'
export const SPRITES: Readonly<Record<string, Sprite>> = { ...SPRITES_0X72, ...SPRITES_ITEMS, ...SPRITES_SWAMP }
```

Update the collision test count to include `Object.keys(SPRITES_SWAMP).length`.

- [ ] **Step 6: Run checks**

Run: `npm run typecheck && npm run lint && npm test`
Expected: PASS.

- [ ] **Step 7: Commit**

```bash
git add src/game/art tests/game/art.test.ts
git -c user.name=Kyungjong-kim -c user.email=rudwhd4474@naver.com commit -m "feat: palette recolor and hand-drawn frog, mushroom and puddle sprites"
```

Then finish the branch: `git checkout main && git merge --ff-only feat/sprite-grids && git branch -d feat/sprite-grids`.

---

### Task 4: Swamp stage data, unlock chain, save v3

**Files:**
- Modify: `src/core/types.ts:26,54,96,176`, `src/core/data/stages.ts`, `src/core/data/meta.ts:110-117`, `src/core/meta.ts:5-31`, `src/core/save.ts:9-41,96,122`, `src/core/run.ts:74`, `src/game/assets.ts` (`ENEMY_ART`), `src/battle/bossAi.ts:10-13` (only the attack list entry; the `tongue` attack itself comes in Task 7 — use `['slam', 'charge']` here)
- Test: `tests/core/meta.test.ts`, `tests/core/save.test.ts`, `tests/menu/select.test.ts`, `tests/menu/result.test.ts`, `tests/core/data.test.ts` (if it enumerates stages), `e2e/menus.spec.ts`, `e2e/sim/difficulty.spec.ts`

**Interfaces:**
- Produces: `StageId = 'forest' | 'swamp' | 'crypt'`; `UnlockId` gains `'swamp'`; `EnemyId` gains `'frog' | 'tiny-slug' | 'slug' | 'mushroom' | 'muddy' | 'giant-frog'`; `interface FloorTint { hue: number; sat: number; val: number }`; `StageDef.theme: { floor: FloorTint | null; puddles: boolean }`; `SAVE_VERSION = 3`.

- [ ] **Step 1: Update tests first**

`tests/core/meta.test.ts` — replace the unlock expectations:

```ts
    expect(unlocksFor(summary({ won: true, reached: 6 }))).toEqual(['hunter', 'swamp', 'lightning-orb'])
    expect(unlocksFor(summary({ stageId: 'swamp', won: true, reached: 6 }))).toEqual(['crypt', 'lightning-orb'])
    expect(unlocksFor(summary({ stageId: 'crypt', won: true, reached: 6 }))).toEqual(['lightning-orb', 'lucky-pendant'])
```

`tests/core/save.test.ts` — the v1 conversion now lands on v3 (add `swamp: 0`), and add a v2 → v3 test:

```ts
      data: { version: 3, stars: 3 + (5 + 10) + 5, gold: 0, level: 0, perks: [], unlocked: ['hunter'], best: { forest: 7, crypt: 0, swamp: 0 }, tutorial: { firstPrep: true, firstAccessory: false } },
```

```ts
  it('converts a v2 save: swamp record added, and opened if the crypt already was', () => {
    const v2 = { ...createMeta(), version: 2, unlocked: ['hunter', 'crypt'], best: { forest: 7, crypt: 3 } }
    const parsed = parseMeta(JSON.stringify(v2))
    expect(parsed.ok && parsed.data).toMatchObject({ version: 3, unlocked: ['hunter', 'crypt', 'swamp'], best: { forest: 7, crypt: 3, swamp: 0 } })
    const fresh = parseMeta(JSON.stringify({ ...v2, unlocked: [], best: { forest: 0, crypt: 0 } }))
    expect(fresh.ok && fresh.data.unlocked).toEqual([])
  })
```

and in the run-save block:

```ts
  it('converts a v2 run by bumping the version', () => {
    const run = JSON.parse(serialize(newRun())) as Record<string, unknown>
    const parsed = parseRun(JSON.stringify({ ...run, version: 2 }))
    expect(parsed.ok && parsed.data.version).toBe(3)
  })
```

(`newRun` comes from `tests/core/helpers`; `serialize` from `src/core/save`.) Any other literal `version: 2` / `best: { forest: …, crypt: … }` in these test files becomes `version: 3` / adds `swamp: 0`.

`tests/menu/select.test.ts`:

```ts
    expect(stageOptions(meta).map((s) => [s.id, s.locked, s.lockHint, s.best, s.cleared])).toEqual([
      ['forest', false, null, null, false],
      ['swamp', true, '숲길 클리어', null, false],
      ['crypt', true, '늪지대 클리어', null, false],
    ])
    const open = { ...meta, unlocked: ['hunter' as const, 'swamp' as const, 'crypt' as const], best: { forest: 7, swamp: 0, crypt: 3 } }
    expect(characterOptions(open).every((c) => !c.locked)).toBe(true)
    expect(stageOptions(open).map((s) => [s.locked, s.best, s.cleared])).toEqual([
      [false, '클리어', true],
      [false, null, false],
      [false, '최고 웨이브 3', false],
    ])
```

`tests/menu/result.test.ts`: `unlocked: ['hunter', 'swamp', 'throwing-axe']`, expected `unlocks: ['사냥꾼', '늪지대', '던지는 도끼']`.

- [ ] **Step 2: Run to verify failures**

Run: `npm test`
Expected: FAIL in meta/save/select/result tests (and type errors for `'swamp'`).

- [ ] **Step 3: Types**

`src/core/types.ts`:

```ts
export type StageId = 'forest' | 'swamp' | 'crypt'
export type UnlockId = 'hunter' | 'swamp' | 'crypt' | 'lightning-orb' | 'throwing-axe' | 'fire-charm' | 'lucky-pendant'
```

and both `version: 2` fields (RunState line 96, MetaState line 176) → `version: 3`. `src/core/run.ts:74` and `src/core/meta.ts:7` → `version: 3`; `createMeta().best` → `{ forest: 0, swamp: 0, crypt: 0 }`.

- [ ] **Step 4: Stage data in `src/core/data/stages.ts`**

Add the enemy ids:

```ts
export type EnemyId =
  | 'slime' | 'imp' | 'goblin' | 'orc' | 'giant-slime'
  | 'frog' | 'tiny-slug' | 'slug' | 'mushroom' | 'muddy' | 'giant-frog'
  | 'skeleton' | 'zombie' | 'necromancer' | 'big-zombie' | 'big-demon'
```

Add theme types and the field:

```ts
/** A stage's floor recolor (see the game's art/recolor): target hue 0..1, saturation and brightness multipliers. */
export interface FloorTint {
  hue: number
  sat: number
  val: number
}

export interface StageTheme {
  /** null = the original 0x72 floor. */
  floor: FloorTint | null
  /** Mud puddles on the field that slow the player (swamp). */
  puddles: boolean
}
```

`StageDef` gets `theme: StageTheme`. Forest and crypt get `theme: { floor: null, puddles: false }`. Insert the swamp **between** forest and crypt in `STAGES` (object order = select-screen order), and change the crypt's `unlock` stays `'crypt'`:

```ts
  swamp: {
    id: 'swamp',
    name: '늪지대',
    hpScale: 1.15,
    theme: { floor: { hue: 0.28, sat: 0.9, val: 0.95 }, puddles: true },
    enemies: {
      frog: enemy('frog', '개구리', 12, 60, 6),
      'tiny-slug': enemy('tiny-slug', '작은 민달팽이', 8, 70, 4),
      slug: enemy('slug', '민달팽이', 24, 30, 8),
      mushroom: enemy('mushroom', '버섯', 45, 22, 10),
      muddy: elite('muddy', '진흙 덩어리', 130, 34, 13),
      'giant-frog': boss('giant-frog', '거대 개구리', 1, 26, 16),
    },
    waves: [
      { duration: 30, hpMult: hpMult(1), maxAlive: 60, spawns: [{ enemyId: 'frog', every: 1.0 }, { enemyId: 'tiny-slug', every: 2.5 }] },
      { duration: 40, hpMult: hpMult(2), maxAlive: 90, spawns: [{ enemyId: 'frog', every: 0.8 }, { enemyId: 'tiny-slug', every: 1.5 }, { enemyId: 'slug', every: 3 }] },
      { duration: 50, hpMult: hpMult(3), maxAlive: 120, spawns: [{ enemyId: 'frog', every: 0.6 }, { enemyId: 'tiny-slug', every: 1.0 }, { enemyId: 'slug', every: 2 }, { enemyId: 'mushroom', every: 6 }] },
      { duration: 60, hpMult: hpMult(4), maxAlive: 160, spawns: [{ enemyId: 'frog', every: 0.5 }, { enemyId: 'tiny-slug', every: 0.8 }, { enemyId: 'slug', every: 1.5 }, { enemyId: 'mushroom', every: 4 }, { enemyId: 'muddy', every: 10 }] },
      { duration: 60, hpMult: hpMult(5), maxAlive: 200, spawns: [{ enemyId: 'frog', every: 0.4 }, { enemyId: 'tiny-slug', every: 0.6 }, { enemyId: 'slug', every: 1.2 }, { enemyId: 'mushroom', every: 3 }, { enemyId: 'muddy', every: 6 }] },
    ],
    boss: { enemyId: 'giant-frog', hp: 5000, minionHpMult: hpMult(5), minions: [{ enemyId: 'frog', every: 1.0 }, { enemyId: 'tiny-slug', every: 1.5 }] },
    unlock: 'swamp',
  },
```

- [ ] **Step 5: Unlocks**

`src/core/data/meta.ts` `UNLOCKS`:

```ts
  { id: 'hunter', name: '사냥꾼', condition: '숲길 클리어' },
  { id: 'swamp', name: '늪지대', condition: '숲길 클리어' },
  { id: 'crypt', name: '지하묘지', condition: '늪지대 클리어' },
```

`src/core/meta.ts` `unlocksFor`:

```ts
  if (summary.won && summary.stageId === 'forest') earned.push('hunter', 'swamp')
  if (summary.won && summary.stageId === 'swamp') earned.push('crypt')
```

- [ ] **Step 6: Save v3 in `src/core/save.ts`**

```ts
export const SAVE_VERSION = 3
```

Replace `migrateMeta` / `migrateRun`:

```ts
/**
 * Older meta saves step up one version at a time: v1 → v2 (refund removed upgrades), v2 → v3 (swamp stage).
 * Anything not shaped like its version is returned unchanged for the shape check to judge.
 */
export function migrateMeta(raw: unknown): unknown | null {
  if (!isRecord(raw)) return null
  if (raw.version === SAVE_VERSION) return raw
  if (raw.version !== 1 && raw.version !== 2) return null
  const v2 = raw.version === 1 ? metaV1ToV2(raw) : raw
  return isRecord(v2) && v2.version === 2 ? metaV2ToV3(v2) : v2
}

function metaV1ToV2(raw: Record<string, unknown>): unknown {
  const { upgrades, ...rest } = raw
  // Only a well-formed v1 save is converted; anything else stays v1 and fails the shape check as corrupt.
  if (!isInt(raw.stars) || raw.stars < 0 || !isRecord(upgrades) || !V1_UPGRADE_KEYS.every((k) => inRange(upgrades[k], 0, V1_UPGRADE_MAX))) return raw
  const refund = refundV1Upgrades(upgrades as Record<(typeof V1_UPGRADE_KEYS)[number], number>)
  return { ...rest, version: 2, stars: raw.stars + refund, gold: 0, level: 0, perks: [] }
}

/** v2 → v3: the swamp sits before the crypt, so a save that already opened the crypt opens the swamp too. */
function metaV2ToV3(raw: Record<string, unknown>): Record<string, unknown> {
  const best = isRecord(raw.best) ? { ...raw.best, swamp: 0 } : raw.best
  const unlocked = Array.isArray(raw.unlocked) && raw.unlocked.includes('crypt') && !raw.unlocked.includes('swamp') ? [...raw.unlocked, 'swamp'] : raw.unlocked
  return { ...raw, version: 3, best, unlocked }
}

/** v1 run → v3 (no modifiers before meta progress); v2 run → v3 (nothing else changed). */
export function migrateRun(raw: unknown): unknown | null {
  if (!isRecord(raw)) return null
  if (raw.version === SAVE_VERSION) return raw
  if (raw.version === 1) return { ...raw, version: SAVE_VERSION, mods: NO_MODS, startValue: 0 }
  if (raw.version === 2) return { ...raw, version: SAVE_VERSION }
  return null
}
```

In `isMetaState` and `isRunState`, `v.version === 2` → `v.version === SAVE_VERSION`.

- [ ] **Step 7: Enemy art and boss list**

`src/game/assets.ts` `ENEMY_ART` add:

```ts
  frog: { anim: 'frog_anim', scale: 1, radius: 6, color: 0x4ba747 },
  'tiny-slug': { anim: 'tiny_slug_anim', scale: 1, radius: 5, color: 0x4ba747 },
  slug: { anim: 'slug_anim', scale: 1, radius: 6, color: 0x4ba747 },
  mushroom: { anim: 'mushroom_anim', scale: 1, radius: 6, color: 0xda4e38 },
  muddy: { anim: 'muddy_anim', scale: 1.5, radius: 9, color: 0x775c55 },
  'giant-frog': { anim: 'frog_anim', scale: 3, radius: 18, color: 0x4ba747 },
```

`src/battle/bossAi.ts` `BOSS_ATTACKS` add `'giant-frog': ['slam', 'charge'],` (Task 7 replaces it).

- [ ] **Step 8: e2e fixtures**

`e2e/menus.spec.ts` `META`: `version: 3`, `unlocked: ['hunter', 'swamp', 'crypt']`, `best: { forest: 7, swamp: 0, crypt: 0 }`. `e2e/sim/difficulty.spec.ts` `ALL_UNLOCKED`: `version: 3`, add `'swamp'` to `unlocked`, `best: { forest: 7, swamp: 7, crypt: 0 }`. Search for other `version: 2` meta literals: `grep -rn "version: 2" e2e tests src`.

- [ ] **Step 9: Run checks**

Run: `npm run typecheck && npm run lint && npm test && npx playwright test`
Expected: PASS. (Balance tests still only loop forest/crypt; Task 8 adds the swamp.)

- [ ] **Step 10: Commit**

```bash
git checkout -b feat/swamp-stage
git add -A
git -c user.name=Kyungjong-kim -c user.email=rudwhd4474@naver.com commit -m "feat: swamp stage data between forest and crypt, unlock chain, save v3"
```

---

### Task 5: Themed floor

**Files:**
- Modify: `src/game/art/index.ts`, `src/game/assets.ts`, `src/game/scenes/BootScene.ts`, `src/game/scenes/BattleScene.ts:147-178` (`drawFloor`)
- Test: `tests/game/art.test.ts`

**Interfaces:**
- Consumes: `recolorSprite` (Task 3), `StageDef.theme.floor` (Task 4).
- Produces: `floorKey(n: number, stageId: StageId): string` and `themeSprites(): Record<string, Sprite>` in `src/game/art/index.ts`.

- [ ] **Step 1: Failing test**

```ts
import { floorKey, themeSprites } from '../../src/game/art'

describe('stage floors', () => {
  it('uses the original tiles without a theme and recolored ones with it', () => {
    expect(floorKey(3, 'forest')).toBe('floor_3')
    expect(floorKey(3, 'swamp')).toBe('floor_3@swamp')
    const sprites = themeSprites()
    for (let n = 1; n <= 8; n++) expect(sprites[`floor_${n}@swamp`]).toBeDefined()
    expect(sprites['floor_1@forest']).toBeUndefined()
  })
})
```

- [ ] **Step 2: Run** — `npx vitest run tests/game/art.test.ts` → FAIL (missing exports).

- [ ] **Step 3: Implement in `src/game/art/index.ts`**

```ts
import { STAGES } from '../../core/data/stages'
import type { StageId } from '../../core/types'
import { recolorSprite } from './recolor'

/** Floor tile texture for a stage: the original tile, or its recolor for a themed stage. */
export function floorKey(n: number, stageId: StageId): string {
  return STAGES[stageId].theme.floor ? `floor_${n}@${stageId}` : `floor_${n}`
}

/** Recolored floor tiles of every themed stage. */
export function themeSprites(): Record<string, Sprite> {
  const out: Record<string, Sprite> = {}
  for (const stage of Object.values(STAGES)) {
    const tint = stage.theme.floor
    if (!tint) continue
    for (let n = 1; n <= 8; n++) {
      const base = SPRITES[`floor_${n}`]
      if (base) out[`floor_${n}@${stage.id}`] = recolorSprite(base, tint)
    }
  }
  return out
}
```

- [ ] **Step 4: Build them at boot** — in `BootScene.create`, after `createTextures(this.textures)`: `createTextures(this.textures, themeSprites())` (import `themeSprites` from `../art`).

- [ ] **Step 5: Per-stage floor pattern in `BattleScene.drawFloor`**

Change the pattern key and the tile key:

```ts
    const key = `floor-pattern-${this.config.stageId}`
    if (!this.textures.exists(key)) {
      …
          const frame = this.textures.getFrame(floorKey(1 + Math.floor(rand() * 8), this.config.stageId))
      …
    }
```

(import `floorKey` from `../art`). Everything else in `drawFloor` stays.

- [ ] **Step 6: Run checks + visual check**

Run: `npm run typecheck && npm run lint && npm test && npx playwright test`. Then with the dev server: open `http://localhost:5199/?dev=battle&stage=swamp&round=1` — `devBattle.ts` only knows forest/crypt; extend its stage parse to `(['forest', 'swamp', 'crypt'] as const).find((s) => s === q.get('stage')) ?? 'forest'` — screenshot and confirm a green floor.

- [ ] **Step 7: Commit**

```bash
git add -A
git -c user.name=Kyungjong-kim -c user.email=rudwhd4474@naver.com commit -m "feat: themed stage floors (green swamp tiles)"
```

---

### Task 6: Mud puddles

**Files:**
- Create: `src/battle/puddles.ts`, `tests/battle/puddles.test.ts`
- Modify: `src/battle/autopilot.ts`, `tests/battle/autopilot.test.ts`, `src/game/depth.ts`, `tests/game/depth.test.ts`, `src/game/scenes/BattleScene.ts`

**Interfaces:**
- Produces: `PUDDLE_CELL = 160`, `PUDDLE_CHANCE = 0.35`, `MUD_SLOW = 0.6`, `PUDDLE_SAFE_RADIUS = 48`, `PUDDLE_SIZES` (`[{ rx: 12, ry: 6 }, { rx: 16, ry: 8 }, { rx: 24, ry: 12 }]`), `interface Puddle { key: string; x: number; y: number; rx: number; ry: number; variant: 0 | 1 | 2 }`, `puddlesIn(rect: { x: number; y: number; w: number; h: number }, seed: number): Puddle[]`, `inPuddle(p: Point, puddles: readonly Puddle[]): boolean`; `autopilotMove(..., zones, soft: readonly DangerZone[] = [])`; `DEPTH.puddle`.

- [ ] **Step 1: Failing tests `tests/battle/puddles.test.ts`**

```ts
import { describe, expect, it } from 'vitest'
import { PUDDLE_CELL, PUDDLE_CHANCE, PUDDLE_SAFE_RADIUS, inPuddle, puddlesIn } from '../../src/battle/puddles'

const AREA = { x: -4000, y: -4000, w: 8000, h: 8000 }

describe('mud puddles', () => {
  it('are the same for the same seed and area, different for another seed', () => {
    expect(puddlesIn(AREA, 7)).toEqual(puddlesIn(AREA, 7))
    expect(puddlesIn(AREA, 7)).not.toEqual(puddlesIn(AREA, 8))
  })

  it('fill about PUDDLE_CHANCE of the cells', () => {
    const cells = (AREA.w / PUDDLE_CELL) * (AREA.h / PUDDLE_CELL)
    const share = puddlesIn(AREA, 3).length / cells
    expect(share).toBeGreaterThan(PUDDLE_CHANCE - 0.07)
    expect(share).toBeLessThan(PUDDLE_CHANCE + 0.07)
  })

  it('never cover the start', () => {
    for (const seed of [1, 2, 3, 4, 5]) for (const p of puddlesIn(AREA, seed)) expect(Math.hypot(p.x, p.y)).toBeGreaterThanOrEqual(PUDDLE_SAFE_RADIUS + p.rx)
  })

  it('only return puddles overlapping the asked rectangle, with stable keys', () => {
    const small = puddlesIn({ x: 0, y: 0, w: 320, h: 320 }, 9)
    for (const p of small) expect(p.x + p.rx >= 0 && p.x - p.rx <= 320 && p.y + p.ry >= 0 && p.y - p.ry <= 320).toBe(true)
    const keys = new Set(puddlesIn(AREA, 9).map((p) => p.key))
    for (const p of small) expect(keys.has(p.key)).toBe(true)
  })

  it('test inside with the ellipse', () => {
    const p = [{ key: 'k', x: 0, y: 0, rx: 16, ry: 8, variant: 1 as const }]
    expect(inPuddle({ x: 15, y: 0 }, p)).toBe(true)
    expect(inPuddle({ x: 0, y: 9 }, p)).toBe(false)
    expect(inPuddle({ x: 12, y: 6 }, p)).toBe(false)
  })
})
```

- [ ] **Step 2: Run** — `npx vitest run tests/battle/puddles.test.ts` → FAIL.

- [ ] **Step 3: Implement `src/battle/puddles.ts`**

```ts
import type { Point } from './geometry'

/** Swamp mud: the field is cut into PUDDLE_CELL squares; a seeded hash decides each cell's puddle. */
export const PUDDLE_CELL = 160
export const PUDDLE_CHANCE = 0.35
/** Player speed multiplier while standing in mud (overlapping puddles count once). */
export const MUD_SLOW = 0.6
/** No puddle reaches within this distance of the start. */
export const PUDDLE_SAFE_RADIUS = 48
/** Ellipse half-axes of the three puddle sprites (24×12, 32×16, 48×24). */
export const PUDDLE_SIZES = [{ rx: 12, ry: 6 }, { rx: 16, ry: 8 }, { rx: 24, ry: 12 }] as const

export interface Puddle {
  key: string
  x: number
  y: number
  rx: number
  ry: number
  variant: 0 | 1 | 2
}

/** Integer hash → [0, 1) for cell (cx, cy), seed and salt. */
function hash(cx: number, cy: number, seed: number, salt: number): number {
  let h = (Math.imul(cx, 0x27d4eb2d) ^ Math.imul(cy, 0x165667b1) ^ Math.imul(seed + salt * 0x9e3779b9, 0x85ebca6b)) >>> 0
  h = Math.imul(h ^ (h >>> 15), 0x2c1b3c6d) >>> 0
  h = Math.imul(h ^ (h >>> 12), 0x297a2d39) >>> 0
  return ((h ^ (h >>> 15)) >>> 0) / 4294967296
}

function puddleOf(cx: number, cy: number, seed: number): Puddle | null {
  if (hash(cx, cy, seed, 0) >= PUDDLE_CHANCE) return null
  const variant = Math.min(2, Math.floor(hash(cx, cy, seed, 1) * 3)) as 0 | 1 | 2
  const { rx, ry } = PUDDLE_SIZES[variant]
  const x = cx * PUDDLE_CELL + rx + hash(cx, cy, seed, 2) * (PUDDLE_CELL - 2 * rx)
  const y = cy * PUDDLE_CELL + ry + hash(cx, cy, seed, 3) * (PUDDLE_CELL - 2 * ry)
  if (Math.hypot(x, y) < PUDDLE_SAFE_RADIUS + rx) return null
  return { key: `${cx},${cy}`, x: Math.round(x), y: Math.round(y), rx, ry, variant }
}

/** Puddles whose ellipse overlaps `rect` (world px). */
export function puddlesIn(rect: { x: number; y: number; w: number; h: number }, seed: number): Puddle[] {
  const out: Puddle[] = []
  const x0 = Math.floor(rect.x / PUDDLE_CELL)
  const y0 = Math.floor(rect.y / PUDDLE_CELL)
  const x1 = Math.floor((rect.x + rect.w) / PUDDLE_CELL)
  const y1 = Math.floor((rect.y + rect.h) / PUDDLE_CELL)
  for (let cy = y0; cy <= y1; cy++) {
    for (let cx = x0; cx <= x1; cx++) {
      const p = puddleOf(cx, cy, seed)
      if (p && p.x + p.rx >= rect.x && p.x - p.rx <= rect.x + rect.w && p.y + p.ry >= rect.y && p.y - p.ry <= rect.y + rect.h) out.push(p)
    }
  }
  return out
}

export function inPuddle(p: Point, puddles: readonly Puddle[]): boolean {
  return puddles.some((q) => ((p.x - q.x) / q.rx) ** 2 + ((p.y - q.y) / q.ry) ** 2 <= 1)
}
```

- [ ] **Step 4: Run puddle tests** → PASS. If the share test is off, check the hash, not the constants.

- [ ] **Step 5: Autopilot soft zones — test first (`tests/battle/autopilot.test.ts`)**

```ts
  it('drifts out of a soft zone (mud) without dropping everything else', () => {
    const p = { x: 100, y: 100 }
    const m = autopilotMove(p, [], [], 0, [], [{ x: 90, y: 100, r: 20 }])
    expect(m.x).toBeGreaterThan(0.3)
  })
```

Implement in `src/battle/autopilot.ts`: add the parameter `soft: readonly DangerZone[] = []` and, after the enemy loop and before the coin block:

```ts
  // Mud and other soft zones: a gentle push outward, weaker than enemies or boss warnings.
  for (const z of soft) {
    const dx = player.x - z.x
    const dy = player.y - z.y
    const d = Math.hypot(dx, dy)
    if (d >= z.r + AUTOPILOT_ZONE_MARGIN) continue
    x += d === 0 ? 0.8 : (dx / d) * 0.8
    y += d === 0 ? 0 : (dy / d) * 0.8
  }
```

Update the doc comment to mention soft zones.

- [ ] **Step 6: Depth** — `src/game/depth.ts`: add `puddle: -2.5 * BAND,` between `floor` and `coin`; extend `tests/game/depth.test.ts`: `expect(DEPTH.floor).toBeLessThan(DEPTH.puddle); expect(DEPTH.puddle).toBeLessThan(DEPTH.coin)`. Boss telegraphs use `DEPTH.coin - 1`, which is above puddles.

- [ ] **Step 7: BattleScene — draw puddles, slow the player, feed the bot**

Fields:

```ts
  private puddles: Puddle[] = []
  private puddleImages = new Map<string, Phaser.GameObjects.Image>()
```

In `init`: `this.puddles = []` and `this.puddleImages = new Map()`.

Method — call `this.syncPuddles()` in `step` right after the hit-stop block (before the autopilot and `movePlayer`, so movement sees this frame's puddles):

```ts
  /** Swamp only: keeps puddle sprites for the area around the view and the list used for mud slow. */
  private syncPuddles(): void {
    if (!STAGES[this.config.stageId].theme.puddles) return
    const v = this.cameras.main.worldView
    this.puddles = puddlesIn({ x: v.x - 64, y: v.y - 64, w: v.width + 128, h: v.height + 128 }, this.config.seed)
    const live = new Set(this.puddles.map((p) => p.key))
    for (const [key, img] of this.puddleImages) {
      if (live.has(key)) continue
      img.destroy()
      this.puddleImages.delete(key)
    }
    for (const p of this.puddles) {
      if (!this.puddleImages.has(p.key)) this.puddleImages.set(p.key, this.add.image(p.x, p.y, `puddle_${p.variant}`).setDepth(DEPTH.puddle))
    }
  }
```

In `movePlayer`, the speed line becomes:

```ts
    const speed = this.config.loadout.player.moveSpeed * (inPuddle(this.player, this.puddles) ? MUD_SLOW : 1)
```

Autopilot call in `step`:

```ts
    if (this.autopilot) this.move = autopilotMove(this.player, this.world.positions(), this.world.coinPositions(), this.elapsed, this.world.dangerZones(), this.puddles.map((p) => ({ x: p.x, y: p.y, r: p.rx })))
```

Imports: `STAGES` from `../../core/data/stages`, `MUD_SLOW, inPuddle, puddlesIn, type Puddle` from `../../battle/puddles`.

- [ ] **Step 8: Run checks + visual check**

`npm run typecheck && npm run lint && npm test && npx playwright test`. Then `?dev=battle&stage=swamp&round=1&bot=1`: screenshot shows puddles on the green floor; walking through one visibly slows the knight (compare 1 s of travel in and out of mud via `window.__battle().player` positions in a quick Playwright evaluate).

- [ ] **Step 9: Commit**

```bash
git add -A
git -c user.name=Kyungjong-kim -c user.email=rudwhd4474@naver.com commit -m "feat: swamp mud puddles slow the player; bot steers around them"
```

---

### Task 7: Giant frog tongue

**Files:**
- Modify: `src/battle/bossAi.ts`, `tests/battle/bossAi.test.ts`, `src/game/combat/world.ts` (`warn`, `fire`, constructor options), `src/game/scenes/BattleScene.ts`

**Interfaces:**
- Produces in `bossAi.ts`: `BossAttack` gains `'tongue'`; `BOSS_TIMING.tongueTelegraph = 0.7`, `BOSS_TIMING.tongueTelegraphEnraged = 0.55`; `TONGUE_LENGTH = 160`, `TONGUE_HALF_WIDTH = 5`, `TONGUE_DAMAGE = 0.8`, `TONGUE_PULL_TIME = 0.25`, `TONGUE_PULL_GAP = 20`; `tongueHits(from: Point, dir: Point, p: Point, playerRadius: number): boolean`; `pullTarget(from: Point, dir: Point, bossRadius: number): Point`; `pullPosition(from: Point, to: Point, t: number): Point`. World option `onPlayerPull?: (to: Point) => void`.

- [ ] **Step 1: Failing tests (`tests/battle/bossAi.test.ts`)**

```ts
import { TONGUE_HALF_WIDTH, TONGUE_LENGTH, pullPosition, pullTarget, tongueHits } from '../../src/battle/bossAi'

describe('giant frog tongue', () => {
  const from = { x: 0, y: 0 }
  const dir = { x: 1, y: 0 }

  it('warns for 0.7 s (0.55 enraged) and cycles slam, tongue, charge, tongue', () => {
    expect(telegraphTime('tongue', false)).toBeCloseTo(0.7)
    expect(telegraphTime('tongue', true)).toBeCloseTo(0.55)
    expect(BOSS_ATTACKS['giant-frog']).toEqual(['slam', 'tongue', 'charge', 'tongue'])
  })

  it('hits along its lane only', () => {
    expect(tongueHits(from, dir, { x: 100, y: TONGUE_HALF_WIDTH + 6 }, 6)).toBe(true)
    expect(tongueHits(from, dir, { x: 100, y: TONGUE_HALF_WIDTH + 7 }, 6)).toBe(false)
    expect(tongueHits(from, dir, { x: TONGUE_LENGTH + 1, y: 0 }, 6)).toBe(false)
    expect(tongueHits(from, dir, { x: -5, y: 0 }, 6)).toBe(false)
  })

  it('pulls the player to just in front of the boss, easing in', () => {
    expect(pullTarget(from, dir, 18)).toEqual({ x: 38, y: 0 })
    const a = { x: 120, y: 0 }
    const b = { x: 38, y: 0 }
    expect(pullPosition(a, b, 0)).toEqual(a)
    expect(pullPosition(a, b, 1)).toEqual(b)
    expect(pullPosition(a, b, 0.5).x).toBeLessThan(79) // ease-out: past halfway at half time
  })
})
```

- [ ] **Step 2: Run** → FAIL.

- [ ] **Step 3: Implement in `src/battle/bossAi.ts`**

```ts
export type BossAttack = 'charge' | 'slam' | 'ring' | 'spiral' | 'fan' | 'tongue'
```

`BOSS_ATTACKS['giant-frog'] = ['slam', 'tongue', 'charge', 'tongue']`. In `BOSS_TIMING` add:

```ts
  /** Warning before the giant frog's tongue (its lane is locked from the start). */
  tongueTelegraph: 0.7,
  tongueTelegraphEnraged: 0.55,
```

`telegraphTime` gains a line before the default return:

```ts
  if (attack === 'tongue') return enraged ? BOSS_TIMING.tongueTelegraphEnraged : BOSS_TIMING.tongueTelegraph
```

Geometry (add `import type { Point } from './geometry'`):

```ts
/** Tongue: a straight lane from the boss, locked when the warning starts. */
export const TONGUE_LENGTH = 160
export const TONGUE_HALF_WIDTH = 5
/** Damage relative to the boss's contact damage. */
export const TONGUE_DAMAGE = 0.8
/** Seconds the pull takes; the player cannot steer meanwhile. */
export const TONGUE_PULL_TIME = 0.25
/** The pull stops this far in front of the boss's body. */
export const TONGUE_PULL_GAP = 20

export function tongueHits(from: Point, dir: Point, p: Point, playerRadius: number): boolean {
  const along = (p.x - from.x) * dir.x + (p.y - from.y) * dir.y
  if (along < 0 || along > TONGUE_LENGTH) return false
  return Math.abs((p.x - from.x) * dir.y - (p.y - from.y) * dir.x) <= TONGUE_HALF_WIDTH + playerRadius
}

export function pullTarget(from: Point, dir: Point, bossRadius: number): Point {
  return { x: from.x + dir.x * (bossRadius + TONGUE_PULL_GAP), y: from.y + dir.y * (bossRadius + TONGUE_PULL_GAP) }
}

/** Where the pulled player is at progress t (0..1), easing out. */
export function pullPosition(from: Point, to: Point, t: number): Point {
  const k = 1 - (1 - Math.min(1, Math.max(0, t))) ** 2
  return { x: from.x + (to.x - from.x) * k, y: from.y + (to.y - from.y) * k }
}
```

- [ ] **Step 4: Run bossAi tests** → PASS.

- [ ] **Step 5: World — warning lane and firing**

Constructor option and field:

```ts
    /** The boss's tongue caught the player: pull them to `to` (the scene animates it). */
    onPlayerPull?: (to: Point) => void
```

```ts
  private readonly onPlayerPull: (to: Point) => void
  // constructor: this.onPlayerPull = options.onPlayerPull ?? (() => undefined)
```

In `warn`, a branch before the `else` (bullet glow):

```ts
    } else if (attack === 'tongue') {
      const d = Math.hypot(player.x - s.x, player.y - s.y) || 1
      e.aim = { x: (player.x - s.x) / d, y: (player.y - s.y) / d }
      g.lineStyle(TONGUE_HALF_WIDTH * 2, 0xe43b44, 0.3).lineBetween(s.x, s.y, s.x + e.aim.x * TONGUE_LENGTH, s.y + e.aim.y * TONGUE_LENGTH)
      const steps = Math.ceil(TONGUE_LENGTH / 10)
      for (let i = 0; i <= steps; i++) e.zones.push({ x: s.x + (e.aim.x * TONGUE_LENGTH * i) / steps, y: s.y + (e.aim.y * TONGUE_LENGTH * i) / steps, r: TONGUE_HALF_WIDTH + PLAYER_RADIUS })
```

In `fire`, after the slam block:

```ts
    if (attack === 'tongue' && e.aim) {
      this.lashTongue(s, e.aim)
      if (tongueHits(s, e.aim, player, PLAYER_RADIUS)) {
        const taken = hurt(this.player, e.stats.damage * TONGUE_DAMAGE)
        if (taken > 0) this.onPlayerHit(taken, { x: s.x, y: s.y })
        this.onPlayerPull(pullTarget(s, e.aim, e.radius))
      }
      return
    }
```

and the effect:

```ts
  /** The tongue shoots out along its lane at once and draws back over TONGUE_PULL_TIME. */
  private lashTongue(from: Point, dir: Point): void {
    const g = this.scene.add.graphics().setDepth(DEPTH.weaponFx)
    const draw = (len: number) => {
      g.clear()
      g.lineStyle(TONGUE_HALF_WIDTH * 2 + 2, 0x222222, 1).lineBetween(from.x, from.y, from.x + dir.x * len, from.y + dir.y * len)
      g.lineStyle(TONGUE_HALF_WIDTH * 2, 0xf78697, 1).lineBetween(from.x, from.y, from.x + dir.x * len, from.y + dir.y * len)
    }
    draw(TONGUE_LENGTH)
    this.scene.tweens.addCounter({ from: TONGUE_LENGTH, to: 0, duration: TONGUE_PULL_TIME * 1000, ease: 'Quad.easeIn', onUpdate: (t) => draw(t.getValue() ?? 0), onComplete: () => g.destroy() })
  }
```

Imports from `../../battle/bossAi`: `TONGUE_DAMAGE, TONGUE_HALF_WIDTH, TONGUE_LENGTH, TONGUE_PULL_TIME, pullTarget, tongueHits`.

- [ ] **Step 6: BattleScene — the pull**

```ts
  /** Tongue pull in progress: the player slides to `to` and cannot steer. */
  private pull: { from: Point; to: Point; t: number } | null = null
```

`init`: `this.pull = null`. World options: `onPlayerPull: (to) => (this.pull = { from: { x: this.player.x, y: this.player.y }, to, t: 0 }),`. At the top of `movePlayer`:

```ts
    if (this.pull) {
      this.pull.t = Math.min(1, this.pull.t + dt / TONGUE_PULL_TIME)
      const p = pullPosition(this.pull.from, this.pull.to, this.pull.t)
      this.player.setPosition(p.x, p.y).setDepth(entityDepth(p.y))
      if (this.pull.t >= 1) this.pull = null
      return
    }
```

Imports: `TONGUE_PULL_TIME, pullPosition` from `../../battle/bossAi`, `type Point` from `../../battle/geometry`.

- [ ] **Step 7: Run checks + visual check**

`npm run typecheck && npm run lint && npm test && npx playwright test`. Then `?dev=battle&stage=swamp&round=boss&build=mid` (no bot): stand still; within ~6 s the tongue warning lane appears, the pink tongue lashes, the knight is pulled next to the frog. Capture a burst of frames to confirm.

- [ ] **Step 8: Commit**

```bash
git add -A
git -c user.name=Kyungjong-kim -c user.email=rudwhd4474@naver.com commit -m "feat: giant frog boss tongue: lane warning, lash, pull"
```

---

### Task 8: Balance, sim and training room

**Files:**
- Modify: `tests/core/balance.test.ts`, `src/core/data/stages.ts` (tuning only), `e2e/sim/difficulty.spec.ts`, `src/game/dev/devTraining.ts`

- [ ] **Step 1: Extend the balance tests**

In `tests/core/balance.test.ts`: the mono-weapon loop becomes `for (const stageId of ['forest', 'swamp', 'crypt'] as const)` (rename the test title to "(forest, swamp and crypt)"), and add:

```ts
  it('the swamp sits between: greedy wins fewer runs than the forest and more than the crypt', () => {
    const wins = (stageId: StageId) => greedyRuns(stageId, ALL_UNLOCKED).filter((r) => r.won).length
    const forest = wins('forest')
    const swamp = wins('swamp')
    const crypt = wins('crypt')
    expect(swamp).toBeLessThan(forest)
    expect(swamp).toBeGreaterThan(crypt)
    expect(swamp).toBeGreaterThanOrEqual(25) // ~60–70% of 50 seeds is the target; 25 is the floor
  }, 120_000)
```

`ALL_UNLOCKED.unlocked` gains `'swamp'`.

- [ ] **Step 2: Run and tune**

Run: `npx vitest run tests/core/balance.test.ts`. If the swamp test fails, tune **only the swamp** in `src/core/data/stages.ts`: first `hpScale` (step 0.05), then `boss.hp` (step 250). Re-run until it passes and the mono-weapon ratios stay within 0.5–1.5×. Record the final greedy wins (forest/swamp/crypt out of 50) for the commit message.

- [ ] **Step 3: Browser sim**

`e2e/sim/difficulty.spec.ts`: `playOnce` stage parameter type becomes `'숲길' | '늪지대' | '지하묘지'`, and add inside the loop:

```ts
  test(`swamp run ${i}`, async ({ page }) => {
    test.setTimeout(16 * 60_000)
    console.log('RESULT', await playOnce(page, '늪지대', ALL_UNLOCKED))
  })
```

Run (dev server on 5199 reused): `RUNS=6 SPEED=4 PW_CHROMIUM=… npm run sim:difficulty`. Expected: the swamp clears no more often than the forest and reaches further than the crypt on average. Report the RESULT lines.

- [ ] **Step 4: Training room stage**

`src/game/dev/devTraining.ts`: read the stage from the URL and use it for the config:

```ts
  const stageParam = new URLSearchParams(window.location.search).get('stage')
  const stageId: StageId = (['forest', 'swamp', 'crypt'] as const).find((s) => s === stageParam) ?? 'forest'
```

and in `start`: `stageId,` instead of `stageId: 'forest',`. `BattleScene.refillTraining` already uses the stage's first wave.

- [ ] **Step 5: Run checks**

`npm run typecheck && npm run lint && npm test`.

- [ ] **Step 6: Commit**

```bash
git add -A
git -c user.name=Kyungjong-kim -c user.email=rudwhd4474@naver.com commit -m "balance: swamp between forest and crypt (greedy wins F/S/C = <numbers>/50); sim and training room know the swamp"
```

---

### Task 9: e2e and docs

**Files:**
- Modify: `e2e/menus.spec.ts` (or `e2e/run.spec.ts`, whichever already covers stage selection), `docs/specs/2026-11-23-bag-rogue-design.md`, `docs/specs/2026-11-23-meta-progression-design.md`

- [ ] **Step 1: e2e — swamp selection and battle start**

Add to the spec that covers stage selection (seed meta with `'swamp'` unlocked using the file's `seedMeta` helper):

```ts
test('the swamp is selectable once unlocked and its battle starts on a green floor with puddles', async ({ page }) => {
  await seedMeta(page, { ...META, unlocked: ['hunter', 'swamp'], best: { forest: 7, swamp: 0, crypt: 0 } })
  await page.goto('/')
  await page.getByRole('button', { name: '시작' }).click()
  await expect(page.getByRole('radio', { name: /지하묘지/ })).toBeDisabled()
  await page.getByRole('radio', { name: /늪지대/ }).click()
  await page.getByRole('button', { name: '출발' }).click()
  // first prep → start the battle the same way the other run tests do, then:
  await page.waitForFunction(() => (window as unknown as { __battle?: () => { debugState(): { elapsed: number } } }).__battle?.().debugState().elapsed > 1)
})
```

Adapt the "start the battle" step to the helper the existing run test uses (read `e2e/run.spec.ts` for the button sequence). If the locked radio is rendered differently (not `disabled`), assert the same way the existing lock test does.

- [ ] **Step 2: Docs**

`docs/specs/2026-11-23-bag-rogue-design.md`:
- Asset section (around "에셋 0x72 DungeonTileset II…", lines ~345 and ~510): sprites are code grids in `src/game/art` (generated by `scripts/png-to-grid.ts` from the packs, plus hand-drawn `art/custom`), textures built at boot; remove the PNG copy scripts; replace "이펙트만 코드로 그린다" with "스프라이트는 격자, 이펙트는 코드로 그린다".
- Stage table/list: add 늪지대 (enemies, theme, puddles, giant frog tongue) and the unlock chain 숲길 → 늪지대 → 지하묘지.
- Development tools line: `?dev=training&stage=…`.

`docs/specs/2026-11-23-meta-progression-design.md` §6 저장: meta/run v3, v2 → v3 rule (swamp record, opened with the crypt).

- [ ] **Step 3: Full verification**

`npm run typecheck && npm run lint && npm test && npx playwright test && npm run build`
Expected: all PASS, build succeeds.

- [ ] **Step 4: Commit and finish**

```bash
git add -A
git -c user.name=Kyungjong-kim -c user.email=rudwhd4474@naver.com commit -m "test, docs: swamp selection e2e; specs for sprite grids, swamp and save v3"
git checkout main && git merge --ff-only feat/swamp-stage && git branch -d feat/swamp-stage
```
