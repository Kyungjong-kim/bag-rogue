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
  await page.goto(`/?dev=battle&${query}`)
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
  expect(typeof last?.command.coins).toBe('number')
  expect(last?.command.coins ?? -1).toBeGreaterThanOrEqual(0)
  expect(errors).toEqual([])
})

test('giving up the stage from the pause menu reports abandon', async ({ page }) => {
  const errors = collectErrors(page)
  await open(page, 'stage=dungeon&round=boss&build=strong')
  await page.waitForTimeout(500)
  await page.keyboard.press('Escape')
  await page.waitForTimeout(200)
  await tapGame(page, 180, 360) // 스테이지 포기
  await page.waitForTimeout(200)
  await tapGame(page, 180, 325) // 포기
  await page.waitForFunction(() => (window as DevWindow).__lastBattle !== undefined, null, { timeout: 5000 })
  expect(await page.evaluate(() => (window as DevWindow).__lastBattle?.command)).toEqual({ type: 'abandon' })
  expect(errors).toEqual([])
})

async function measureFps(page: Page, build: string): Promise<void> {
  const errors = collectErrors(page)
  await open(page, `stage=dungeon&round=5&build=${build}`)
  await page.evaluate(() => {
    const battle = (window as DevWindow).__battle?.()
    if (!battle) return
    battle.debugInvincible()
    battle.debugSpawn(300)
  })
  await page.waitForTimeout(1000)
  const result = await page.evaluate(async () => {
    const battle = () => (window as DevWindow).__battle?.()
    const samples: number[] = []
    let minEnemies = Infinity
    // Top up to 300 every 110 ms (a strong build kills fast and a loaded parallel run delays refills); sample fps every third tick.
    for (let i = 0; i < 45; i++) {
      await new Promise((r) => setTimeout(r, 110))
      if (i % 3 === 2) samples.push(battle()?.game.loop.actualFps ?? 0)
      const count = battle()?.debugState().enemies ?? 0
      minEnemies = Math.min(minEnemies, count)
      if (count < 300) battle()?.debugSpawn(300 - count)
    }
    return { avgFps: samples.reduce((a, b) => a + b, 0) / samples.length, minFps: Math.min(...samples), minEnemies }
  })
  const description = JSON.stringify({ build, ...result })
  test.info().annotations.push({ type: 'fps', description })
  console.log(`fps ${description}`)
  expect(result.minEnemies).toBeGreaterThanOrEqual(200)
  expect(result.avgFps).toBeGreaterThanOrEqual(50)
  expect(errors).toEqual([])
}

test('keeps at least 50 fps with 200 enemies', async ({ page }) => {
  await measureFps(page, 'start')
})

test('keeps at least 50 fps with 200 enemies and a strong build', async ({ page }) => {
  await measureFps(page, 'strong')
})

test('on the endless field, sprites stay in front of the floor after running far up', async ({ page }) => {
  const errors = collectErrors(page)
  await open(page, 'stage=forest&round=4&build=mid')
  await page.keyboard.down('ArrowUp')
  await page.waitForTimeout(3000)
  await page.keyboard.up('ArrowUp')
  const r = await page.evaluate(() => {
    const scene = (window as unknown as { __battle: () => { children: { list: { depth: number; type: string }[] } } }).__battle()
    const floor = scene.children.list.find((o) => o.type === 'TileSprite')?.depth ?? 0
    const sprites = scene.children.list.filter((o) => o.type === 'Sprite')
    return { sprites: sprites.length, hidden: sprites.filter((o) => o.depth <= floor).length }
  })
  expect(r.sprites).toBeGreaterThan(1)
  expect(r.hidden).toBe(0)
  expect(errors).toEqual([])
})

test('the sword sweep never turns more than its cone (no full spins)', async ({ page }) => {
  test.setTimeout(60_000)
  await open(page, 'stage=forest&round=4&build=start&bot=1')
  const r = await page.evaluate(async () => {
    type O = { type: string; texture?: { key: string }; rotation: number; active: boolean }
    const scene = (window as unknown as { __battle: () => { children: { list: O[] } } }).__battle()
    const travel = new Map<O, { last: number; sum: number }>()
    const done: number[] = []
    const end = performance.now() + 8000
    while (performance.now() < end) {
      await new Promise((resolve) => requestAnimationFrame(resolve))
      for (const s of scene.children.list.filter((o) => o.type === 'Image' && o.texture?.key === 'weapon_knight_sword')) {
        const t = travel.get(s)
        if (!t) {
          travel.set(s, { last: s.rotation, sum: 0 })
          continue
        }
        const d = Math.abs(s.rotation - t.last)
        t.sum += Math.min(d, 2 * Math.PI - d) // rotation is wrapped to [-π, π]
        t.last = s.rotation
      }
      for (const [s, t] of travel) {
        if (s.active) continue
        done.push(t.sum)
        travel.delete(s)
      }
    }
    return done
  })
  expect(r.length).toBeGreaterThan(3)
  expect(Math.max(...r)).toBeLessThan((2 * Math.PI) / 3 + 0.05) // the cone is 120°
})

