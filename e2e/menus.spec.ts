import { expect, test, type Page } from '@playwright/test'

type MenuWindow = Window & {
  __session?: { run: { characterId: string; stageId: string; phase: { type: string } } | null; meta: { getState(): { stars: number; upgrades: Record<string, number> } } }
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
  version: 1,
  stars: 23,
  upgrades: { maxHp: 0, startCoins: 0, moveSpeed: 0 },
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

test('buying an upgrade spends stars and survives a reload', async ({ page }) => {
  const errors = collectErrors(page)
  await seedMeta(page, META)
  await page.goto('/')
  await page.getByRole('button', { name: '해금·강화' }).click()
  await page.getByRole('button', { name: '★ 5 강화' }).first().click() // 최대 체력 0 → 1
  await expect(page.getByLabel('별 18개')).toBeVisible()
  await page.reload()
  await page.getByRole('button', { name: '해금·강화' }).click()
  await expect(page.getByLabel('별 18개')).toBeVisible()
  await expect(page.getByText('단계 1/5')).toBeVisible()
  await page.getByRole('tab', { name: '해금' }).click()
  await expect(page.getByText('해금됨')).toHaveCount(2)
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
