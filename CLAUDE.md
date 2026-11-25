# Bag Rogue

2D top-down survivor-like roguelike for the mobile portrait web: grid-bag prep between timed waves, a boss per stage,
meta progression between runs. Phaser 3 + React 19 + TypeScript, Vite, Vitest, Playwright.

**Read `docs/manual/README.md` first.** It maps every task to the doc that covers it; `docs/manual/09-recipes.md`
has the step lists. Code is the source of truth; fix the manual when it drifts.
Work is split into role sessions (coordinator, character design, map design, balance) — see
`docs/manual/11-team-roles.md` for who owns what, branches, merging and dev-server ports.

## Hard rules

- **Purity:** `src/{core,battle,store,save,flow,prep,menu}` and `src/game/art` import no `phaser`/`react`;
  `src/ui` imports no `phaser` and nothing under `game/`. ESLint enforces it (`eslint.config.js`). Rules,
  timings and geometry go in pure modules with tests under `tests/`.
- **Art only as code grids** (`Sprite { palette, rows }` in `src/game/art`). No PNGs in the repo.
  Generated files in `src/game/art/gen/` are never edited by hand — change `src/game/art/sources.ts` and rerun
  `scripts/png-to-grid.ts`.
- **0x72 palette only** for hand-drawn grids and baked effects, unless the exception is documented in
  `docs/manual/03-art-pipeline.md`.
- **Art order:** assets → catalog review by the user → layout/wiring. Do not lay out art the user has not approved.
- **New characters, monsters and bosses:** design them from `docs/manual/10-character-design.md` (size classes,
  2-tone shading, `#222222` outline, eyes, run cycle, boss = small base shown at scale 2–3) and run its checklist
  before showing the catalog.
- **Saves never move progress backwards.** Every format change bumps `SAVE_VERSION` with a stepwise migration.
- **Never modify `../ui-kit`** without the user's explicit go-ahead.

## Git

- Commit with `git -c user.name=Kyungjong-kim -c user.email=rudwhd4474@naver.com commit`.
- No `Co-Authored-By` trailer. Never change git config. Never push — except the coordinator pushing `main` for a release the user asked for (remote `origin` = personal GitHub `Kyungjong-kim/bag-rogue`, Netlify deploys `main`; switch `gh` to the personal account for it and back to the work account after).
- Work on a branch; merge to `main` only when asked.

## Verification

- Per change: the tests for what changed + `npm run typecheck` + `npm run lint`.
- End of a phase only: full `npm test`, `npm run e2e`, `npm run build`.
- No bot sims, no screenshot or training-room visual checks unless the user asks.

## Commands

```sh
npm test                                   # vitest, all of tests/
npx vitest run tests/battle/bossAi.test.ts # one file (-t "<name>" to filter)
npm run typecheck
npm run lint
npm run build
PW_CHROMIUM=/Users/gimgyeongjong/Library/Caches/ms-playwright/chromium_headless_shell-1248/chrome-headless-shell-mac-arm64/chrome-headless-shell npm run e2e
npm run sim:difficulty                     # only when asked
npm run dev                                # http://localhost:5173 (never use port 3001)
```

Dev URLs: `/?dev=battle&stage=…&round=…&build=…`, `/?dev=training`, `&bot=1`, `&speed=N`
(see `docs/manual/08-testing-and-tools.md`).
In a worktree, symlink the main checkout's `node_modules` before running anything.
