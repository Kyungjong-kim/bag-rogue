import { expect, test, type Page } from '@playwright/test'

type MenuWindow = Window & {
  __session?: { run: { characterId: string; stageId: string; phase: { type: string } } | null; meta: { getState(): { stars: number; gold: number; level: number; perks: string[] } } }
  __screens?: { getState(): { kind: string } }
  __battle?: () => { debugState(): { elapsed: number } }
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
  version: 3,
  stars: 23,
  gold: 200,
  level: 9,
  perks: [] as string[],
  unlocked: ['hunter', 'swamp', 'crypt'],
  best: { forest: 7, swamp: 0, crypt: 0 },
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

test('the swamp is selectable once unlocked, the crypt stays locked, and the swamp battle starts', async ({ page }) => {
  const errors = collectErrors(page)
  await seedMeta(page, { ...META, unlocked: ['hunter', 'swamp'] })
  await page.goto('/')
  await page.getByRole('button', { name: '시작' }).click()
  await expect(page.getByRole('radio', { name: '지하묘지 (잠김)' })).toBeDisabled()
  await page.getByRole('radio', { name: '늪지대' }).click()
  await page.getByRole('button', { name: '출발' }).click()

  await page.waitForFunction(() => (window as MenuWindow).__screens?.getState().kind === 'game')
  const run = await page.evaluate(() => (window as MenuWindow).__session?.run)
  expect(run).toMatchObject({ stageId: 'swamp', phase: { type: 'wave' } })
  await page.waitForFunction(() => ((window as MenuWindow).__battle?.()?.debugState().elapsed ?? 0) > 1)
  // About one seed in nine has no puddle near the start, so walk sideways until one shows up (at most 10 screens).
  const puddles = await page.evaluate(async () => {
    type Scene = { puddles?: unknown[]; player?: { x: number } }
    const battle = () => (window as unknown as { __battle?: () => Scene }).__battle?.()
    for (let i = 0; i < 10; i++) {
      const n = battle()?.puddles?.length ?? 0
      if (n > 0) return n
      const player = battle()?.player
      if (player) player.x += 200
      await new Promise((r) => setTimeout(r, 400))
    }
    return battle()?.puddles?.length ?? 0
  })
  expect(puddles).toBeGreaterThan(0)
  expect(errors).toEqual([])
})

test('locked characters and stages cannot be chosen', async ({ page }) => {
  await page.goto('/')
  await page.getByRole('button', { name: '시작' }).click()
  await expect(page.getByRole('radio', { name: '사냥꾼 (잠김)' })).toBeDisabled()
  await expect(page.getByRole('radio', { name: '늪지대 (잠김)' })).toBeDisabled()
  await expect(page.getByRole('radio', { name: '지하묘지 (잠김)' })).toBeDisabled()
  await expect(page.getByText('해금: 숲길 클리어').first()).toBeVisible()
})

test('growth: gold raises the level to the cap, a breakthrough perk is bought with stars, both survive a reload', async ({ page }) => {
  const errors = collectErrors(page)
  await seedMeta(page, META)
  await page.goto('/')
  await expect(page.getByLabel('골드 200')).toBeVisible()
  await page.getByRole('button', { name: '성장' }).click()
  await page.getByRole('button', { name: '133 올리기 (골드, 레벨 +1)' }).click() // Lv 9 → 10 (the first cap)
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
  await expect(page.getByText('해금됨')).toHaveCount(3)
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
