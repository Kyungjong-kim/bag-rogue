# 11 — Team roles (sessions)

Work is split across Claude sessions by role. The coordinator is the director: it decides open questions for the role sessions (what to fix first, whether art passes, which way numbers move) and sends directions; the user is the final approver and is asked only for ambiguous or product-level calls and for milestone sign-off (e.g. a theme's art set). The user may also talk to a role session directly; the user's word always wins. Every session reads `CLAUDE.md`, this file and the manual pages listed for its role before working.

## Roles

| Role | Session | Owns | Does not touch |
|---|---|---|---|
| **Coordinator** | main session | architecture, specs (`docs/specs/`), plans (`docs/plans/`), manual upkeep, assigning work, reviewing, merging role branches, final gates, releases | writing gameplay code itself (goes to the developer session) |
| **Developer** | `developer` | gameplay and systems code: core systems (`src/core/**`, saves, unlocks, stage structure), boss attacks, gimmick logic, world/scene wiring, wiring approved art (sprites, poses, fx, converter runs), bot/autopilot, tooling | art design, numbers tuning (unless asked), layouts |
| **Character design** | `character-design` | characters, enemies, bosses and their pose frames (`src/game/art/custom/` character files), character/boss effects authored in pixelfx (`src/fx/bagrogue/` in the pixelfx clone), catalogs and GIFs for review | gameplay numbers, layouts, floor sets |
| **Map design** | `map-design` | floor layer sets (L1–L4 assets, gimmick objects' art), layouts (`src/battle/fieldDeco.ts` `FLOOR_SETS`, placement helpers like `tentsIn`/`towersIn`), hazard placement, colliders, catalogs and layout previews | character art, combat numbers |
| **QA / test user** | `qa` | play-testing on its own dev server: runs the waves/boss/gimmicks the balance session or coordinator asks about, with the autopilot bot (`&bot=1`), dev URLs and the in-app browser; screenshots, logs and measured outcomes (time alive, HP lost, deaths, coins) in `.superpowers/previews/qa/`; bug reports with repro URLs | code changes (report bugs instead) |
| **Balance** | `balance` | numbers: stage/enemy stats, waves, boss HP/timings/areas, gimmick numbers, difficulty multipliers; play-testing with the user on a dev server; balance tests once tests resume | art, layout code, new systems |

Overlaps go through the coordinator: if a role needs a change outside its column (e.g. map design needs a new gameplay hook, character design needs a new pose wired), it writes the request in its report and the coordinator assigns or does it.

## Required reading per role

| Role | Read |
|---|---|
| Character design | `10-character-design.md`, `04-art-style-guide.md`, `03-art-pipeline.md`, `02-dev-process.md` §4 |
| Map design | `05-stages-and-floors.md`, `04-art-style-guide.md`, `03-art-pipeline.md`, `02-dev-process.md` §4 |
| Developer | `01-architecture.md`, `06-combat-content.md`, `05-stages-and-floors.md`, `03-art-pipeline.md`, `09-recipes.md` |
| QA / test user | `08-testing-and-tools.md` (dev URLs, bot), the theme specs of what it tests |
| Balance | `06-combat-content.md`, `07-meta-save-balance.md`, `08-testing-and-tools.md` |
| All | the current theme spec in `docs/specs/` (e.g. `2026-11-25-fortress-design.md`) and `2026-11-25-stage-structure-design.md` |

## Branches and merging

- Each role session works in its own git worktree on its own branch cut from the integration branch (now `plan7-stage-structure`).
- Before starting a task: `git merge <integration branch>` so you build on the latest.
- Commit each finished piece separately (`feat:` / `fix:` / `tune:` / `docs:`), with `git -c user.name=Kyungjong-kim -c user.email=rudwhd4474@naver.com commit`, no trailer, never push.
- Only the coordinator merges role branches into the integration branch, after checking typecheck and lint.
- Releases: `main` is the deployed branch (Netlify builds every push to `origin` = github.com/Kyungjong-kim/bag-rogue, private). Only the coordinator merges the integration branch into `main` and pushes, and only when the user asks for a release. Role sessions never push.
- Keep commits small and inside your column so merges stay clean. Shared hot files (`src/game/combat/world.ts`, `src/game/assets.ts`, `src/battle/bossAi.ts`): change only what your task needs and say so in the report.

## Balance evidence

The user's own play-test outranks bot data (user beta 1 feedback, 2026-11-26): QA bot runs calibrate the RELATIVE order between themes, waves and bosses; the user's feel sets the ABSOLUTE level. When they disagree, follow the user and use bot data only to keep the order.

## Art review

Art still follows **assets → catalog review by the user → layout/wiring** (`02-dev-process.md` §4). Character design and map design put review images in `.superpowers/previews/<role>/` (git-ignored, shared by all sessions) and give the user the paths.

## Verification

User rule (2026-11-25): no new tests and no test runs until more content exists — run `npm run typecheck` and `npm run lint` after each change. Bot play-throughs and screenshots are the QA session's job (user decision 2026-11-25); other roles don't run them, they ask QA through the coordinator. Balance tests resume in the balance/testing phase (stage-structure spec §9 step 8).

## Dev servers

| Session | Port |
|---|---|
| Coordinator | 5199 |
| Developer | 5204 |
| Balance | 5200 |
| Map design | 5201 |
| Character design | 5202 |
| QA / test user | 5203 |

Never use 3001 (another project). Stop your server when the user is done.

## Reporting

End every task with a short Korean report (read by the coordinator and the user): what changed, commits, where previews are, open weak spots, and any request for another role or the coordinator. The coordinator receives the session's report automatically.
