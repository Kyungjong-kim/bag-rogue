# 13a — Character design handoff (2026-11-26)

The coordinator replaced the character-design session with a new one, because long-chat compaction kept dropping
corrections. Read this page before you draw anything.

- Rules: [12](12-asset-requirements.md) and [10](10-character-design.md) §11.
- Per-character requirements: [13](13-character-sheets.md).
- Branch: `claude/character-design-7c8596`. Times are KST. Quotes are the user's own words.

## 1. Work process — the user's hardest corrections (repeated)

These led to the most rework. Follow them before anything else.

1. **Ask first, draw after the requirements are confirmed.**
   - Write a requirement table, ask about every gap with a per-item choice form, write the answers into the
     character's sheet (13), and get it confirmed. Only then draw.
   - No previews, test drawings or "improve on your own" rounds outside the confirmed sheet.
   - 15:19 "이 이미지가 어떻게 저렇게까지 변하게 되는건지..."
   - 15:25 "저게 내가 원하는 이미지인거같아?"
   - 15:26 "일단 내 요구사항부터 확실하게 정리되면 이미지를 생성해."
   - 15:27 "어떻게 그려지기를 원하는 지 물어보지도 않고 멋대로 그릴래?"
   - 15:29 "항목별 선택 인터페이스 제공해줘."
2. **Follow the written rules. A rule that is written down but not checked gets broken.**
   - 14:58 "캐릭터 디자인 문서를 만들면 뭐해 요청하면 저렇게 개판으로 그리는데"
   - 15:36 "규칙에 분명 발 표현 뭉툭하게 만들어놓지 말란게 있었을텐데"
   - 15:36 "어길때마다 벌칙을 둬야 지킬래?"
   - Response: `scripts/motion-kit/lint72.py` now checks the leg rule and flip centring and exits 1 on FAIL
     (12 §9). Never show a sprite that fails.
   - If you find a written rule that lint does not check yet, add the check before you draw.
3. **Feet and legs (said 4 times).**
   - 11:21 "내가 하체에 발은 그려넣지 말라했지?"
   - 11:21 "둘 다 보면 발끝에 도트가 잘려있어. 도트를 넣으니까 이상해보이잖아."
   - 11:23 "다리끝에는 아웃라인 없이. 그리고 하체 기준을 보면 색상만 다를뿐이지 오른다리 4픽셀 왼다리 3픽셀 동일 패턴이야. 발같은경우는 동일하게 3픽셀이고, 발끝아래 닫히는 아웃라인도트는없어."
   - 15:31 (form) "발이나 다리부분을 둥그스름하게 부분별로 잘라내지 말고, 기존 플레이어블 캐릭터처럼 도트색상으로만 구분이 가면 좋겠음."
   - 15:36 "규칙에 분명 발 표현 뭉툭하게 만들어놓지 말란게 있었을텐데"
   - Rule: 12 §3 (feet are a colour change only; no foot shape, no toe, no ink row under the feet). It applies to
     bosses too.
4. **View: 3/4 facing right, never front, bosses included.**
   - 12:48 "정면보단 반측면으로 해야 자연스러울거같아."
   - 12:49 "내가 준 샘플들 역시 반측면으로 자연스런 포즈잖아."
   - 15:26 "기존보스몹이 정면으로 보여?"
   - A front-view reference is redrawn in 3/4.
5. **A reference image is the design source.**
   - Neither "copy its rendering" nor "drop its features to fit the rules" is right. Ask which features to keep
     (step 1).
   - 14:55 "기존 실루엣 부터 바꿔야해. 무료 에셋에 색상만 교체한 거라서.."
   - 14:57 "적어도 기존 스타일에 맞춰서 그려줘야하지 않을까"

## 2. Other decisions not written elsewhere

- **Piskel.** 14:44 "피스캘파일은 작업프로세스에 넣을 필요 없음." Do not produce `.piskel` files. The old ones in
  previews are unused. Exception (2026-11-26, "피스켈로 내가 찍어서 다시 프로포션이랑 제안할게. 만들어서 파인더에
  띄워봐."): when the user wants to edit a draft in Piskel themself, hand it over as a `.piskel` file.
- **Merging.**
  - 14:42 "캐릭터시트 개발자가 쓰고있는게 옛날 버전인데 작업내역 빨리 메인에 머지해야할듯"
  - 14:42 "코디네이터에 맡겨"
  - Only the coordinator merges this branch.
- **Goblin colour.** "A로" (15:40 on 11-26, colour proposal A: `l`/`Q` ramp). This is already in 13 and
  `small_monsters.py`.
- **PixelLab (pixelizing API).**
  - 14:09 "픽셀랩이라는 픽샐라이즈 해주는 api 인데 이게 도움이 될까?"
  - The user pasted a key in chat. It was never used or stored. It should be reissued.
  - Not part of the process.
- **Vector to pixel.** 14:53 "만약 캐릭터 디자인 이미지를 일반 벡터로 제공하면 픽셀라이즈하고 단순화까지 가능해?"
  - Answered "possible". No tool was built.
  - The pixelation in `ogre_reskin/` (grid fit, palette snap) is a rough guide only.
- **Death effect reverted.** "기존 에셋 몹 죽을 때 먼지 효과가 더 효과적. 지금 바꾼 건 먼지 부스러기가 남아서 별로"
  (2026-11-26). The original cast dies with the 0x72 death look (white flash, pop to 1.35× over 140 ms,
  `fx_death_poof`); no character death frames. The game already does it (plan7 `f3acae2`). Rule: 12 §5.
- **Session replaced, rules applied.** "교체 + 규칙 적용" (2026-11-26). The work rules are 12 §0: record each
  correction in the sheet at once (date + verbatim) and commit, no drawing before the sheet is confirmed, a
  comparison table before every preview, re-read the sheet and §1 here before each drawing task.
- **Shading.** 15:04 "톤은 3톤까지 허용하는걸로 문서도 업데이트." The user then picked B (3 tones with a light
  band, no dithering). Both are in 10 §3 and the ogre sheet.

## 3. In progress

### Ogre (fortress boss)

- **Requirements:** confirmed. The user answered the per-item form (15:31) and said "확정, 그려" (15:33). The
  sheet is in 13.
- **Three extra answers:**
  - Bracers and straps: dropped.
  - Hammer head: at the back, low.
  - Canvas: grows sideways only.
- **Base sprite `ogre_r2`:** drawn by the sheet. It passes `lint72.py --canvas 58x36 --accents 3 --skin YZl` and
  was shown. **It waits for the user's approval**; nothing has been said yet. The art is not committed.
  - Size by measurement: figure 27 rows, head 12/26, canvas 58×36 with the feet centred.
  - Known weak spots:
    - The handle covers the middle of the tabard, so the lion barely reads.
    - The front fist touches the front pauldron.
    - Olive skin is weak on the forest-green floor. It is not yet checked on the fortress floor.
- **After approval:**
  - 10 poses: run f0–3, quake, swing_up / swing / swing_end, lift, slam.
  - The pose canvases must keep the feet row and the centre.
  - Hexagonal boulder; the hammer head grows mid-swing.
  - Run them through the motion pipeline and gates (12 §7).
  - Then hand the frames and manifests to the coordinator for wiring. The canvas is 58 wide instead of 40, so the
    anchor and `ENEMY_ART` need a look.

### Other open items

- **Elite monsters:** the rule is written (weapon in a floating fist, one clear column). Nothing is drawn.
- **Skeleton king and big demon:** round-1 notes are in 13. No redesign has been requested.

## 4. Approved vs unused

**Approved and delivered (coordinator merged them):**

- `.superpowers/previews/character-design/final-round1/`:
  - knight idle 6 / run 8 / hit 1;
  - `fx_dust` poof 6: delivered but **not used** (death reverted to the 0x72 look, §2);
  - goblin (colour A) and skeleton run 4;
  - manifests.

**Unused (사용 X):**

- `ogre_reskin/`:
  - `before_after_all_poses_x4.png`, `v2_*`, `v3_*`, `run_before_after.gif`, `reskin.py`: reskin, rejected.
  - `new_silhouette_*`, `ogre_base.py`: front view, rejected.
  - `rules_base_*`, `v5_*`, `ogre_v5.py`: drawn without asking, rejected.
  - `v12_*`, `ogre_v12.*`: front view, rejected.
  - `reference_pixelated_raw.png`: a rough guide only.
- `shading_test/`: decided (B). Keep it for reference only.
- Every `*.piskel` under `motion-kit/`.
- `ogre_before_after.png`, `ogre_poses.gif`, `ogre_run.gif`, `ogre_swing.gif` (top level): the old reskin era.

**Current ogre inputs (`.superpowers/previews/character-design/ogre_reskin/`):**

- `reference_ogre_user.png`: the user's reference, 1024² with a checker background.
- `old_ogre_grids.json`: the 10 old poses, for size and pose reference.
- `ogre_r2.py` / `ogre_r2.json`: the base waiting for approval. Run it with
  `python3 ogre_r2.py <dir>`, where `<dir>/ogre/` is the output folder.
- `r2_zoom.png`, `r2_game.png`, `r2_lint.txt`.

## 5. Tools

| Tool | State |
|---|---|
| `scripts/motion-kit/motion_kit.py` + `characters/knight.json` | 6 stages + gates. It reproduces final-round1 exactly. Piskel output removed |
| `scripts/motion-kit/small_monsters.py` | 16×16 0x72-style goblin/skeleton (goblin ramp `l`/`Q`). `--elite` makes 26×16 with a weapon in a floating fist; never reviewed |
| `scripts/motion-kit/lint72.py` | Boss/mob rule gate. `--canvas`, `--accents` and `--skin` are widened only by a sheet. Exits 1 on FAIL |

All need Pillow and read the palette from `src/game/art/gen/0x72.ts`. In a worktree, symlink `node_modules` from
the main checkout first.

## 6. Since the handoff (2026-11-26)

- Big-mob blob templates (bulky, slim) and their run/idle: sheet 13. Every other motion is made with the shared rig:
  [14](14-rig-animation.md) (user: "3d 리깅 작업을 통한 보스몹 모션, 사용자 캐릭터 모션 등은 꾸준히 사용할거 같아").
- The ogre round 3 is complete: base, run, idle, quake, hammerSwing (+ trail), boulder, slam, rock art, in
  `final-round2/ogre/` with its manifest.
