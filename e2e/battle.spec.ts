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
