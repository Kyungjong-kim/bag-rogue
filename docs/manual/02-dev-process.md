# 02 — Development process

How work moves from an idea to merged code in this repo. Follow it unless the user says otherwise in the current conversation.

## 1. Pipeline

| Step | Output | Where |
|---|---|---|
| 1. Design | A spec section: goals, rules, numbers, open questions closed with the user | `docs/specs/YYYY-MM-DD-<topic>-design.md` |
| 2. Plan | Tasks of one deliverable each, with files, values and tests | `docs/plans/YYYY-MM-DD-planN-<topic>.md` |
| 3. Build | One branch per task or per phase, commits per task | git worktree branch |
| 4. Check | Targeted tests + typecheck + lint per change | see §3 |
| 5. Review | Only the user's review of visuals; one whole-branch review at phase end | — |
| 6. Final | Full unit suite, e2e, build, then merge to `main` | see §3 |

- New gameplay systems get a spec section first. Small tweaks (a number, a colour, a timing) go straight to code.
- A plan task names exact files, exported names, constants and the tests that prove it. Exact values live in the plan or the spec, never only in a chat.
- Keep `.superpowers/sdd/progress.md` (git-ignored ledger) up to date when executing a plan: one line per finished task with its commits. After a context reset, trust the ledger and `git log`.

## 2. Working with subagents

- One implementer per task; brief it with the task text, the interfaces it touches and the global constraints, nothing else.
- Agents that write code run in their own git worktree (`isolation: "worktree"`). Read-only exploration does not need one.
- No per-task reviewer loop. Verify the agent's claims yourself by exit codes, then move on. One whole-branch review at the end of a phase.
- Agents report in a few lines; long output goes to files.
- An agent inside a worktree cannot commit to other repositories (e.g. the pixelfx clone). The controller commits those.

## 3. Verification policy

| When | Run | Notes |
|---|---|---|
| After each change | `npm run typecheck`, `npm run lint`, and only the test files covering the change (`npx vitest run tests/<area>/<file>.test.ts`) | seconds |
| End of a phase / user says "final" | `npm test` (full, includes the ~70 s balance tests), `npx playwright test`, `npm run build` | once |

- Do not run bot simulations, the training room or screenshot checks unless the user asks.
- A failing gate is fixed before moving on. Never report success without the exit code.
- Balance tests are the gate for difficulty. Tuning method is in [07-meta-save-balance.md](07-meta-save-balance.md).

## 4. Art workflow (assets → review → layout)

Art is reviewed by the user before it reaches the game. Never place, wire or tune art the user has not seen.

1. **Assets only.** Draw the sprites as code grids (see [03-art-pipeline.md](03-art-pipeline.md)) following [04-art-style-guide.md](04-art-style-guide.md). Commit them unplaced (not in layouts, not wired).
2. **Catalog image.** Render a preview PNG outside the repo (scratchpad), not with the game. Layout:
   - One labelled row per layer or group (Korean labels: `1층 바닥`, `2층 덩어리`, `3층 장식`, `4층 방해 오브젝트`, …).
   - Every asset at ×4 on the stage ground colour, with a short Korean name underneath.
   - The player knight and one stage enemy at the same scale at the left of each row, for size.
   - Ground tiles also as a tiled sample (e.g. 4×3).
   - Obstacles a second time with their collider drawn as a thin red circle.
   - A contrast row: hazards (mud, poison, …) and enemies on the ground.
   - When reworking: an extra "수정 전/후" row, old vs new side by side (old grids kept only in the scratchpad).
3. **Field sample.** A ×2 hand-placed scene (~256×160 world px) built in the preview script only: ground + clustered patches/decals/props + hazards + enemies + knight. This is where "floating", colour clashes and hazard confusion show up.
4. **User review.** Show the images, list known weak spots honestly, ask what to change. Iterate on the assets only.
5. **Layout.** After approval: placement rules, density, chunk baking, colliders, wiring, tests.

Render previews with Python/PIL or a node script. Use the Galmuri font for Korean labels (system fonts render tofu).

## 5. Git rules

- Commit author: `git -c user.name=Kyungjong-kim -c user.email=rudwhd4474@naver.com commit -m "..."`.
- No `Co-Authored-By` or other trailer. Never push. Never change git config.
- Commit messages: conventional prefix (`feat:`, `fix:`, `docs:`, `test:`, `refactor:`), short English summary.
- Work on a branch or worktree; merge into `main` (`merge: <summary>`) only when the user asks, after the gates pass.
- Do not modify `../ui-kit` (the linked UI kit package) without an explicit go-ahead.

## 6. Talking to the user

- Replies and every UI card (plan items, questions, buttons) in Korean.
- When a visual request arrives, diagnose why it looks wrong (in terms of the style guide) before changing it, and say the diagnosis in one or two lines.
- When a fix conflicts with an earlier decision of the user (e.g. reverting an asset they chose), ask before changing it.

## Related
- [README.md](README.md) — manual index
- [04-art-style-guide.md](04-art-style-guide.md) — what makes an asset acceptable
- [08-testing-and-tools.md](08-testing-and-tools.md) — commands and test layout
- [09-recipes.md](09-recipes.md) — step lists per job
