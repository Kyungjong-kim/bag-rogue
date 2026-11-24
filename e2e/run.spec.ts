import { expect, test, type Page } from '@playwright/test'
import { createMeta } from '../src/core/meta'
import { applyRun, createRun } from '../src/core/run'
import { serialize } from '../src/core/save'
import type { RunState } from '../src/core/types'
import { GIVE_UP, QUIT_CANCEL, QUIT_CONFIRM, type Rect } from '../src/prep/layout'

type SessionWindow = Window & {
  __session?: {
    run: RunState | null
    notices: string[]
    step(): { kind: string }
    meta: { getState(): { stars: number; tutorial: { firstPrep: boolean; firstAccessory: boolean } } }
  }
  __battle?: () => { debugState(): { elapsed: number } }
  __loadNotices?: string[]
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

  await dragGame(page, [116, 224], [36 + 2 * 48 + 24, 258 + 48 + 24]) // staging slot 0 -> bag cell (2,1), right of the sword in the centred bag
  await page.waitForTimeout(100)
  state = await run(page)
  expect(state?.staging).toEqual([null, null, null])
  expect(state?.bag.items.find((i) => i.itemId === 'dagger')).toMatchObject({ x: 2, y: 1 })

  await page.waitForTimeout(400) // debounced run save (300 ms)
  await page.reload()
  await openPrep(page)
  state = await run(page)
  expect(state?.coins).toBe(54)
  expect(state?.bag.items.find((i) => i.itemId === 'dagger')).toMatchObject({ x: 2, y: 1 })

  await dragGame(page, [36 + 2 * 48 + 24, 258 + 48 + 24], [268, 162]) // bag cell (2,1) -> sell zone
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
  const notices = await page.evaluate(() => (window as SessionWindow).__loadNotices ?? [])
  expect(notices).toContain('라운드 도중 종료되어 그 라운드에서 런이 끝났습니다')
  expect(await page.evaluate(() => localStorage.getItem('bagrogue.run.v1'))).toBeNull()

  await expect(page.getByRole('heading', { name: '스테이지 실패' })).toBeVisible()
  await page.getByRole('button', { name: '다시 하기' }).click()
  await page.waitForFunction(() => (window as SessionWindow).__session?.step().kind === 'battle')
  expect((await run(page))?.phase).toEqual({ type: 'wave', index: 1 })
  expect(errors).toEqual([])
})

test('prep: releasing a drag outside the canvas ends it instead of locking the screen', async ({ page }) => {
  const errors = collectErrors(page)
  await page.setViewportSize({ width: 900, height: 693 }) // letterbox bars left and right of the canvas
  await page.addInitScript((text) => localStorage.setItem('bagrogue.run.v1', text), preparedRun())
  await openPrep(page)

  await tapGame(page, 49, 88) // buy the dagger -> staging slot 0
  await page.waitForTimeout(100)
  expect((await run(page))?.coins).toBe(54)

  const from = await gamePoint(page, 116, 224)
  await page.mouse.move(from.x, from.y)
  await page.mouse.down()
  await page.mouse.move(from.x - 60, from.y, { steps: 4 })
  await page.mouse.move(8, from.y, { steps: 4 }) // inside the left bar, outside the canvas
  await page.mouse.up()
  await page.waitForTimeout(100)
  expect((await run(page))?.staging.map((s) => s?.itemId ?? null)).toEqual(['dagger', null, null])

  await tapGame(page, 137, 88) // shop card 1: whetstone, 5 coins
  await page.waitForTimeout(100)
  expect((await run(page))?.coins).toBe(49)
  expect(errors).toEqual([])
})

test('first prep: the bag hint stays until a staged item is placed; the first accessory shows its bubble once', async ({ page }) => {
  const errors = collectErrors(page)
  await page.addInitScript((text) => localStorage.setItem('bagrogue.run.v1', text), preparedRun())
  await openPrep(page)
  const tutorial = () => page.evaluate(() => (window as SessionWindow).__session?.meta.getState().tutorial)
  expect(await tutorial()).toEqual({ firstPrep: false, firstAccessory: false })

  await tapGame(page, 137, 88) // shop card 1: whetstone (accessory) -> staging slot 0
  await page.waitForTimeout(100)
  expect(await tutorial()).toEqual({ firstPrep: false, firstAccessory: true })

  await dragGame(page, [116, 224], [36 + 2 * 48 + 24, 258 + 48 + 24]) // staging slot 0 -> bag cell (2,1), right of the sword in the centred bag
  await page.waitForTimeout(100)
  expect(await tutorial()).toEqual({ firstPrep: true, firstAccessory: true })
  const saved = await page.evaluate(() => JSON.parse(localStorage.getItem('bagrogue.meta.v1') ?? '{}') as { tutorial?: object })
  expect(saved.tutorial).toEqual({ firstPrep: true, firstAccessory: true })
  expect(errors).toEqual([])
})

test('prep: 스테이지 포기 asks first; cancel keeps prep, confirm settles the run as a failure', async ({ page }) => {
  const errors = collectErrors(page)
  await page.addInitScript((text) => localStorage.setItem('bagrogue.run.v1', text), preparedRun())
  await openPrep(page)
  const stars = () => page.evaluate(() => (window as SessionWindow).__session?.meta.getState().stars ?? 0)
  const starsBefore = await stars()
  const center = (r: Rect): [number, number] => [r.x + r.w / 2, r.y + r.h / 2]

  await tapGame(page, ...center(GIVE_UP))
  await page.waitForTimeout(150)
  await tapGame(page, 49, 88) // a shop card behind the panel is ignored
  await page.waitForTimeout(100)
  expect((await run(page))?.coins).toBe(60)
  await tapGame(page, ...center(QUIT_CANCEL))
  await page.waitForTimeout(100)
  expect(await stepKind(page)).toBe('prep')
  await tapGame(page, 49, 88) // input works again
  await page.waitForTimeout(100)
  expect((await run(page))?.coins).toBe(54)

  await tapGame(page, ...center(GIVE_UP))
  await page.waitForTimeout(150)
  await tapGame(page, ...center(QUIT_CONFIRM))
  await expect(page.getByRole('heading', { name: '스테이지 실패' })).toBeVisible()
  expect(await stepKind(page)).toBe('result')
  expect(await page.evaluate(() => localStorage.getItem('bagrogue.run.v1'))).toBeNull()
  expect(await stars()).toBeGreaterThan(starsBefore)
  expect(errors).toEqual([])
})

test('battle key captures are released once the battle has ended into a menu', async ({ page }) => {
  const errors = collectErrors(page)
  await page.addInitScript((text) => {
    if (sessionStorage.getItem('seeded')) return
    localStorage.setItem('bagrogue.run.v1', text)
    sessionStorage.setItem('seeded', '1')
  }, preparedRun())
  await openPrep(page)
  await tapGame(page, 232, 548) // 다음 웨이브
  await page.waitForFunction(() => ((window as SessionWindow).__battle?.()?.debugState().elapsed ?? 0) > 0.3)
  await page.keyboard.press('Escape')
  await page.waitForTimeout(200)
  await tapGame(page, 180, 360) // 스테이지 포기
  await page.waitForTimeout(200)
  await tapGame(page, 180, 325) // 확인
  await expect(page.getByRole('heading', { name: '스테이지 실패' })).toBeVisible()

  const prevented = await page.evaluate(async () => {
    let result: boolean | null = null
    const record = (e: KeyboardEvent) => {
      result = e.defaultPrevented
    }
    // Bubble phase on window: runs after Phaser's document/window key listeners.
    window.addEventListener('keydown', record)
    document.body.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowDown', keyCode: 40, bubbles: true, cancelable: true }))
    window.removeEventListener('keydown', record)
    return result
  })
  expect(prevented).toBe(false)
  expect(errors).toEqual([])
})

test('prep: a staged item can be selected and rotated before it is dragged into the bag', async ({ page }) => {
  const errors = collectErrors(page)
  await page.addInitScript((text) => localStorage.setItem('bagrogue.run.v1', text), preparedRun())
  await openPrep(page)
  await tapGame(page, 49, 88) // buy the dagger -> staging slot 0
  await tapGame(page, 313, 88) // shop card 3: bag piece (1×2) -> staging slot 1
  await page.waitForTimeout(100)
  await tapGame(page, 92 + 64 + 24, 224) // tap staging slot 1: select the bag piece
  await tapGame(page, 82, 548) // 회전
  await page.waitForTimeout(100)
  // drag it so its (now 2×1) footprint lands just outside the bag's right edge (x 4..5, y 0)
  await dragGame(page, [92 + 64 + 24, 224], [36 + 4 * 48 + 24, 258 + 24])
  await page.waitForTimeout(150)
  const cells = await page.evaluate(() => (window as SessionWindow).__session?.run?.bag.cells ?? [])
  expect(cells).toEqual(expect.arrayContaining(['4,0', '5,0']))
  expect(errors).toEqual([])
})


test('prep: dropping an item on a same-shaped one swaps them, between staging and bag', async ({ page }) => {
  const errors = collectErrors(page)
  let seeded: RunState = createRun({ seed: 7, characterId: 'squire', stageId: 'forest', meta: createMeta() })
  seeded = applyRun(seeded, { type: 'waveEnded', coins: 0, alive: true }).state
  seeded = { ...seeded, coins: 60, shop: { offers: ['lightning-orb', 'throwing-axe', 'bow', 'dagger'], rerolls: 0 } }
  for (const slot of [0, 1, 2]) seeded = applyRun(seeded, { type: 'buy', slot }).state
  const axe = seeded.staging[1]?.uid ?? ''
  seeded = applyRun(seeded, { type: 'place', uid: axe, x: 2, y: 1, rot: 0 }).state // staging: orb, -, bow
  await page.addInitScript((text) => localStorage.setItem('bagrogue.run.v1', text), serialize(seeded))
  await openPrep(page)

  await dragGame(page, [116, 224], [36 + 2 * 48 + 24, 258 + 48 + 24]) // orb (slot 0) -> the axe at bag cell (2,1)
  await page.waitForTimeout(100)
  let state = await run(page)
  expect(state?.bag.items.find((i) => i.x === 2 && i.y === 1)?.itemId).toBe('lightning-orb')
  expect(state?.staging.map((s) => s?.itemId ?? null)).toEqual(['throwing-axe', null, 'bow'])

  await dragGame(page, [36 + 48 + 24, 258 + 48 + 24], [116 + 2 * 64, 224]) // the longsword at (1,1) -> the bow in slot 2
  await page.waitForTimeout(100)
  state = await run(page)
  expect(state?.bag.items.find((i) => i.x === 1 && i.y === 1)?.itemId).toBe('bow')
  expect(state?.staging.map((s) => s?.itemId ?? null)).toEqual(['throwing-axe', null, 'longsword'])
  expect(errors).toEqual([])
})
