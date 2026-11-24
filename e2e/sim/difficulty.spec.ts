import { test, type Page } from '@playwright/test'

type W = Window & {
  __screens?: { getState(): { kind: string; outcome?: { summary: { stageId: string; won: boolean; reached: number; coinsEarned: number } } } }
  __session?: { run: { phase: { type: string; index?: number } } | null }
}
const RUNS = Number(process.env.RUNS ?? 4)
const SPEED = Number(process.env.SPEED ?? 4)
const ALL_UNLOCKED = { version: 3, stars: 0, gold: 0, level: 0, perks: [], unlocked: ['hunter', 'swamp', 'crypt', 'lightning-orb', 'throwing-axe', 'fire-charm', 'lucky-pendant'], best: { forest: 7, swamp: 7, crypt: 0 }, tutorial: { firstPrep: true, firstAccessory: true } }

async function playOnce(page: Page, stage: '숲길' | '늪지대' | '지하묘지', meta: object | null): Promise<string> {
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
  test(`swamp run ${i}`, async ({ page }) => {
    test.setTimeout(16 * 60_000)
    console.log('RESULT', await playOnce(page, '늪지대', ALL_UNLOCKED))
  })
  test(`crypt run ${i}`, async ({ page }) => {
    test.setTimeout(16 * 60_000)
    console.log('RESULT', await playOnce(page, '지하묘지', ALL_UNLOCKED))
  })
}
