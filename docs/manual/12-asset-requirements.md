# 12 — Asset generation guide (from the user's art reviews)

## 0. Work rules (read first, every time)

User decision 2026-11-26: the character-design session was replaced and these rules apply ("교체 + 규칙 적용").
They exist because corrections given only in chat were lost and repeated (the feet four times, drawing without
asking: [13a](13a-character-handoff.md) §1).

1. **Record corrections at once.** Every correction or decision the user gives in chat goes, as soon as it is
   received, into that character's sheet in [13](13-character-sheets.md) (into this page if it is shared), with
   the date and the user's words verbatim, and is committed. It never stays in chat only.
2. **No drawing before the sheet is confirmed.** Don't draw until the requirements are written in the sheet and
   confirmed by the user. When something is unknown, ask; don't guess.
3. **Comparison table before every preview.** Every time a draft is shown, put a table in front of it:
   sheet requirement → met (yes / no / partly) → evidence (image or measurement). Give the reason for every no or
   partly.
4. **Re-read before each drawing task.** Before starting any drawing, re-read the character's sheet (13) and the
   repeated-corrections list in [13a](13a-character-handoff.md) §1.

How to make every new sprite, motion and effect, built from the user's review feedback (2026-11-25 – 26). Read it
before you start. Check the result against §9 before showing the user. Measured specs and reference grids live
in [10-character-design.md](10-character-design.md): §1–§6 for the 0x72 cast rules, §7.1 for the boss lessons,
§11 for original characters. Step lists are in [09-recipes.md](09-recipes.md) recipe 11.

**This page holds only the shared rules:** base proportions, generation rules, and the features every character
of a kind has. Anything one character owns is in its sheet in [13-character-sheets.md](13-character-sheets.md):
the knight's helmet framing its face, a goblin's ears, an archer's hood. A new archer or mage follows this page and
gets its own sheet.

Two rules override everything else:

- **The user's own drawing wins.** It beats our drafts and any reference image.
- **A rule here wins over a reference.** When matching a reference image, don't bring back a detail the user has
  already ruled out.

## 1. Process

1. **Order.** Assets first, then the user reviews a catalog, then layout and wiring. Never wire art the user has
   not approved.
2. **Base sprite first.** Get one static, fully detailed sprite approved before animating it.
   - Merge scattered single-pixel highlights into blocks.
   - The base is the reference for every frame.
3. **Motion through the pipeline** (§7). The stages are real motion → blobs → asset proportion → build →
   evaluate → iterate. Don't invent poses pixel by pixel.
4. **Measure, then compare at game scale.** The gates (§7.4) must pass. Then put the asset beside the player and
   the 0x72 cast at ×2 (the game scale).
5. **Show everything.**
   - Every stage of the pipeline.
   - One GIF with all motions side by side, plus one GIF per motion. Never show a selection.
   - A game-scale GIF.
6. **Iterate** on the feedback, and write each new rule into this page (§10) and 10 §11.

Files and tools:

- **Previews** (PNG, GIF) go to `.superpowers/previews/character-design/` (ignored by git). The repo
  holds only code grids in `src/game/art` and the generator scripts in `scripts/motion-kit/`.
- **The user's own drawings** arrive as screenshots. Read them into a grid by sampling cells. Check that every
  colour is a 0x72 colour, and look for rows the screenshot cut off (it once lost the crest's top outline). We
  don't export editor files (`.piskel`) as part of the process (user).
- **Final frames for the game** go to `.superpowers/previews/character-design/final-round<N>/<character>/`:
  - `<motion>_f<N>.png` at 1×, on a transparent background;
  - a `manifest.json` per character, with frames, timing, pivot (feet centre), canvas, source commit, and the
    folders that are not to be used.
- **Tools.**
  - `scripts/motion-kit/motion_kit.py` builds 2-head characters.
  - `scripts/motion-kit/small_monsters.py` builds 0x72-style mobs; `--elite` adds a weapon.
  - Both need Pillow.

## 2. What each kind of asset is

| Kind | Style | Canvas | Weapon | Motions | Tool |
|---|---|---|---|---|---|
| Player character | Original 2-head (10 §11) | 30×28 frames (26×20 grid) | **None**: weapons are bag items with their own art and swing | idle 6, run 8, hit 1; no death frames (§5) | `motion_kit.py` |
| Small monster | Like the 0x72 cast (10 §1–§6) | 16×16 | **None**, and no red band | 4-frame walker run; no death frames (§5) | `small_monsters.py` |
| Elite monster | 0x72 style, bigger, a little extra detail | e.g. 26×16 | In a floating fist, 1 clear column from the body | its run; no death frames (§5) | `small_monsters.py --elite` (to finish) |
| Boss | Small base × integer scale 2–3 (10 §7) | its base canvas, wider pose canvases | Held; fists, no arms | run + one motion set per attack pattern | hand-drawn grids |
| Effect | pixelfx bake or code grid | as needed | — | — | pixelfx / grid |

## 3. Player characters: the common base (original 2-head)

The reference grid (the knight) is in 10 §11. Its row map and proportions are common; its helmet, crest and face
framing are the knight's own (13).

- **Proportion.**
  - Frame 30×28 (26×20 grid), 19 rows tall.
  - Head zone rows 0–11 (~60 %), including the headgear or hair.
  - Collar row 12, torso rows 13–15, skirt or hem row 16, legs rows 17–18.
  - The torso is a small 5 px box, or a trapezoid with the short edge on top. Never a rounded blob.
- **Legs and feet.** `K c c K K c K` / `K c K . K c K`.
  - The screen-left leg is 4 px including ink; the screen-right (far) leg is 3 px and dark.
  - Feet are a colour change only: no foot shape, no toe, and no ink row under the feet.
  - A cloak, skirt or shield stops at the hem row.
- **Arms.** None. No hands either, not even floating ones.
- **Face, in general.** 3/4 facing right, never front. The face sits in the lower part of the head zone and is not
  a plain circle: what frames it (hair, hood, hat, helmet) is custom per character.
  - The eye on the facing side is the bigger one (2 px / 1 px), and the eyes sit low and apart.
  - The nose is one shadow pixel. Blush is optional. There is no mouth line.
- **Identity.** 1–3 silhouette features per character (headgear, ears, a quiver…), which go in its sheet. Give
  each one its own head shape.
- **Light and colour.**
  - Light comes from the top-left.
  - Use 0x72 palette colours only. 3–4 steps per ramp are allowed on originals.
  - The outline is `#111111` (`K`).
  - Highlights go in blocks, not scattered dots. Accents ≤ 3.

## 4. Monsters: the common base

- **Small mobs follow the 0x72 cast, not the human pipeline.**
  - 16×16 head-body blob, `#222222` outline.
  - Up to 3 tones per material: base, dark on the back column and lower band, an optional light band on the lit
    top/front. No single-pixel highlight dots.
  - Two equal 2×2 eyes or sockets.
- **Faces.** No mouth line; tusks are fine. Show only the species' telling features (listed in its sheet), and
  give each species its own head shape.
- **Not on small mobs.** No weapon and no red band under the face (it reads as a mouth).
- **Silhouette breaks** (ears, horns): short tapers, no tips sticking out.
- **Size.** Smaller than the player; compare at game scale.
- **Elites.** Bigger, with a weapon in a floating fist and a little extra detail. The weapon is its own piece with
  its own ink, with at least one clear column between it and the body.
- **Bosses** (10 §7.1). Each boss's own notes are in its sheet. In common:
  - The face is 3/4 and menacing, never front-on.
  - Show fists, never arms.
  - Use an integer scale, and check the height against the other bosses.
  - A big weapon is a slab with a dark fuller, a lit rim and 1–2 decorations.
  - Headgear and capes are drawn with care, not childish.

## 5. Weapons and effects

- **Swings.**
  - A swing stays outside the body, in front. It never passes over the head or across the chest.
  - The effect must be strong: a thick crescent smear (≤ 7 px, white → ice blue → grey) plus a thin speed arc.
  - Big swings need in-between angle frames. A heavy weapon's head may grow during the swing (exaggeration).
  - Mid-swing or at a slant, don't keep the weapon's exact shape. Draw a stretched 2 px streak; the full weapon
    is drawn only at rest or straight up.
  - Weapon ink never paints over the body.
  - A hafted weapon is a T (user 2026-11-26, ogre review: "망지 자루와 망치머리는 ㅜ 형태잖아. 이걸 명심해두고
    있어야함"): the head is a crossbar across the end of the handle and turns with the handle at every angle.
- **Projectiles fly straight** at their target, never on a parabola. They tilt along their flight.
- **Impacts** hit fast. A thrown object embeds in the ground, then breaks into real fragments, not an egg-shell
  crack. Specific boss projectiles (the ogre's boulder, the bone spears) are in their sheets.
- **Death.** No character frames. Every character and monster dies with the same death look as the 0x72 enemies:
  a white flash, a pop to 1.35× that fades over 140 ms, and `fx_death_poof` on its position (`DEATH_POP` in
  `src/game/combat/death.ts`).
  - User 2026-11-26: "기존 에셋 몹 죽을 때 먼지 효과가 더 효과적. 지금 바꾼 건 먼지 부스러기가 남아서 별로"
  - The round-1 dust effect (`fx_dust`, 6 frames) is not used. Don't draw death frames or a new death effect.
  - No falling, slumping or 90° rotation.
- **Hit.** One frame: body 1 px back, eyes squeezed. The game adds the red tint and shake.

## 6. What failed (don't repeat)

| Tried | Why it failed (user) | Rule now |
|---|---|---|
| Hand-made run leg patterns | Splayed sideways, scurrying, "horse riding" | Legs come from a real human reference, pixelated (§7) |
| Dust or speed lines to sell a run | "Show the poses clearly instead" | Distinct key poses; no extras on locomotion |
| A big 3 px bob on a rigid body | Reads as horse riding | Bob ≤ 1–2 px; the body moves as one block |
| Head, chest and skirt moved by different amounts | The body ripples like a wave | One rigid upper-body block with a fixed lean |
| Head lean changing per frame | "The head moves too much" | 0 px sideways head travel |
| Long legs to show knees | Broke the stubby proportion | Keep 2-row legs; thighs hide under the skirt |
| Floating (limbless) hands on the player | Not wanted | Players have no hands |
| Rotating or slumping the body for death | Looked wrong | No death frames; the shared 0x72 death look (§5) |
| A dust-poof death effect (`fx_dust`) | "먼지 부스러기가 남아서 별로" | The 0x72 death look (`fx_death_poof`) |
| Monsters on the human 2-head body | Faces odd, looked bigger than the player | Small mobs in the 0x72 style |
| Weapon touching a small mob's body | Didn't read | No weapon on small mobs; elites get a separated one |
| Red band under a small mob's face | Read as a mouth | No red band |

## 7. Motion

### 7.1 Pipeline (every motion)

1. **Real human motion.** Describe a real person doing it, cut by cut, as joint angles. Draw the reference sheet.
2. **Blob animation.** Flat-colour parts on those poses: head grey, body red, near limb light blue, far limb dark
   blue. Judge the movement here, before detail.
3. **Asset proportion.** Simplify to the character's scale while keeping its proportions.
   - Scale x and y separately: y 1.2 px per segment keeps the 2-row legs, x 2.4 px keeps the swing readable.
   - Hide what the costume hides (thighs under the skirt).
   - Clamp limbs so they never detach from the body.
4. **Build.** Put the character's own pixels on the poses.
5. **Evaluate.** Run the gates (§7.4), then compare beside the 0x72 cast at game scale.
6. **Iterate** until the gates pass and the user approves.

The user also gave two references, and their advice is part of this pipeline:

- A pixel-motion guide: start from the base sprite, block in silhouettes, do keys before in-betweens, and leave
  detail and clean-up for last.
- Kyle McArthur's "The Process of Pixel Art Animation": a ghost reference at ≤ 50 %, a ground guide line, one
  layer per moving part, redrawing blobs instead of copy-moving them, and checking playback at the real size.

### 7.2 Locomotion rules

- **Keys.** contact → down (lowest) → passing → up (highest). Run 8 frames, with the legs alternating.
- **Legs.** They scissor front to back and never splay sideways. The near leg is drawn over the far leg.
- **Knees.** A leg out in front bends at a right angle. That only shows on legs taller than 2 rows.
- **Upper body.** One rigid block with a fixed 1 px forward lean. It moves only vertically: down 1 px on load, up
  1 px on push-off, when the feet leave the ground.
- **Grounding.** One foot is down in at least 6 of 8 frames. On the low frame the legs fold under the body;
  they never sink into the ground.
- **Small mobs** use the 0x72 walker: head top 0/−1/0/+1, feet gap 1/2/0/0, frame 1 strides 1 px wider each side,
  frame 2 is 1 px taller.

### 7.3 Other motions

- **Idle** (6 frames, 160 ms): breathe *down*, like the 0x72 knight.
  - Sequence: rest, rest, sink 1, sink 1 with the head a frame late and the feet 1 px wider, sink 1, rest.
  - Never stretch upward; that reads as a hop.
- **Attack / boss patterns.** Anticipation → stretch at the hit → follow-through. The weapon stays in front, and
  the effect rules of §5 apply.

### 7.3a Rig-based animation (shared, from the ogre's attacks)

The full guide is [14-rig-animation.md](14-rig-animation.md); this is the summary.

User 2026-11-26: "그래 이런걸 원했어. 지금은 오거용이지만 공통 템플릿으로 리깅을 통한 애니메이션 작업이 들어가면
좋겠어." Every new motion beyond the templates' run and idle (attacks, special moves) is made with the shared rig
(`scripts/motion-kit/rig.py`), not by moving blobs as rigid pieces:

1. **Rig.** Joints on the character's approved base: pelvis, chest (spine), head, near/far shoulders, near/far hips,
   feet on the ground row, fists. A big-mob template gives a starting rig (`rig.rig_from_template`); the
   character's own rig adjusts it.
2. **Joint table** per key from a real person's motion (anatomy: the hip, spine, shoulders and knees carry the
   weight), written in the character's sheet and confirmed before drawing.
3. **Blob animation** from the table: torso redrawn along the spine (bend, twist), legs folded at the knee by a
   two-bone solve, props (weapon, rock) at their 3D angle. Played with the speed techniques: anticipation held long,
   the strike as one 50 ms smear frame, the impact held (hit-stop), eased recovery, squash and stretch 1-2 px.
4. **Approval** of the motion, then painting on the rig.

Files: `scripts/motion-kit/rig.py` (rig, two-bone legs, in-betweens, timing, smear, squash and stretch, blob
sheets and GIFs; `python3 rig.py <template>.json` draws a template's starting rig in four generic poses),
`scripts/motion-kit/props.py` (3D projection, battle-hammer head). A character keeps its rig values, joint table and
timing in its own file (the ogre: `characters/ogre_r3_rig.py`).

### 7.4 Gates (`stage5_qa.json`)

| Gate | Value |
|---|---|
| Off-palette pixels | 0 |
| Loose ink (a coloured edge pixel without outline) | 0 |
| Head travel sideways / vertical (run) | 0 px / ≤ 2 px, rigid with the body |
| Silhouette difference between consecutive run frames | ≥ 20 px (the 0x72 knight: 28–42) |
| Run frames with a foot on the ground | ≥ 6 of 8 |

## 8. Animation principles → the rules they became

| Principle | Concrete rule |
|---|---|
| Squash & stretch | Idle sinks 1 px with the head a frame late. The run's low frame folds the legs under. 1–2 px is enough at this size |
| Anticipation | Pull back before a swing. The ogre lifts before it throws. Crouch before a leap |
| Staging | 3/4 view. Swings and weapons in front of the body, clear of it. Every key pose has its own silhouette |
| Pose to pose | Keys first (contact / down / passing / up; rest / wind-up / hit / follow-through), then in-betweens |
| Follow-through & overlap | The smear fades over 1–2 frames after the blade. Secondary parts lag one frame (sparingly: whole-body offsets read as a wave) |
| Timing | Run 90 ms, idle 160 ms, hit 1 frame held 250–300 ms, death pop 140 ms. A shatter starts at once |
| Arcs | Blade swings follow arcs. Thrown things fly straight on purpose |
| Secondary action | Gem sparkle, impact sparks. Never dust or speed lines to sell locomotion |
| Exaggeration | Thick smears, a bigger hammer head mid-swing, a wider leg swing (x 2.4). Not the vertical bob |
| Steady head, rigid body | The head never moves sideways. The upper body moves as one piece |
| Solid drawing | No 90° rotations, no dropped face or helmet rows, no detached limbs |
| Appeal | The approved cute face. Big head, small body. Few, clear accents |

## 9. Checklist before showing the user

- [ ] The sheet (13) is confirmed by the user, and you re-read it and 13a §1 before drawing (§0).
- [ ] The preview starts with the comparison table: requirement → yes / no / partly → evidence (§0).
- [ ] **Before drawing, write down the rules that apply** (kind → 12 §2; 0x72 style → 10 §2–§7) and draw against
      them. Never start from the reference image's own style. A reference supplies the design, not the rendering
      (user, ogre review: "what use are the docs if you draw like this").
- [ ] 0x72-style sprites (mobs, bosses) pass `python3 scripts/motion-kit/lint72.py <grid.json>`:
      - canvas size and edge ink;
      - only family, armour and accent ramps, at most 2 accent ramps, ≤ 3 tones each;
      - white use;
      - pupils on the front half;
      - feet on the last row;
      - the leg rule: two feet 2–4 px wide, colour only, no ink row under them, no toe, legs ≤ 2 rows;
      - feet centred in the canvas (±1 px), so a flip does not jump.

      It exits 1 on any FAIL. **Never show a sprite that fails.** Widen `--canvas`, `--accents` or `--skin` only
      when the character's sheet (13) says so.
- [ ] The base sprite is approved (or the user drew it). The palette is 0x72 only. Highlights are in blocks.
- [ ] The style matches the kind (§2): an original 2-head player, or a 0x72-style mob.
- [ ] The common rules hold (§3 / §4). The custom features match the character's sheet (13), and a new character
      has a filled-in sheet.
- [ ] 3/4 facing right. No mouth line. Its own head shape.
- [ ] Small mobs: no weapon, no red band. Elites: the weapon is 1 clear column from the body.
- [ ] The legs follow the leg rule. No ink under the feet. Nothing floats detached.
- [ ] The motion went through all pipeline stages, and the stage previews exist.
- [ ] All gates pass (`stage5_qa.json`).
- [ ] Compared at game scale beside the player and the 0x72 cast. Mobs are smaller than the player.
- [ ] Sent: every stage, the all-motions GIF, one GIF per motion and the game-scale GIF. After approval, the
      final frames and manifests.

## 10. Feedback log (round 1, 2026-11-26)

User notes in order, each with the rule it became. Add new rounds below.

1. Proportion: "2-head, but with the body look of chibi art". Stubby; a box or short-top trapezoid torso; head and
   hands a bit big. (Hands were later dropped.)
2. Legs: plain cylinders, the exact leg rule, no feet drawn, no ink under the feet.
3. Face: cute is approved. 3/4 view, not front. Don't fixate on round faces.
4. Helmet (knight's sheet): not a grey-painted face. The user's own design is the reference.
5. Weapons: the player sprite carries none. Monsters may; only bosses get per-pattern motions.
6. Arms: none. Floating hands were tried and removed.
7. Run: four corrections in a row, then built from a real human reference (§6, §7). Approved as "stable".
8. Death: replaced with one dust effect for everyone. Later reverted (2026-11-26, "기존 에셋 몹 죽을 때 먼지 효과가
   더 효과적. 지금 바꾼 건 먼지 부스러기가 남아서 별로"): the 0x72 death look, no character frames (§5).
9. Monsters: the 0x72 style. Equal eyes are fine. Tusks, no mouth. No weapon and no red band on small mobs.
   Trimmed ears.
10. Documentation: write every rule down so the next asset comes out at the same quality.
11. Keep shared rules (proportions, generation rules, common features) separate from one character's custom
    requirements (the knight's helmet framing, the goblin's ears). Archers, mages and other monsters look
    different, so only the common features go in 12 and the rest goes in a sheet (13).

## 11. Feedback log (round 2, 2026-11-26)

1. **Blob silhouette templates per type** (direction, details not confirmed yet).
   - "기본 idle 도트를 내가 수정하면 해당 수정을 기반으로 블롭형태나 이런것들을 저장해둘 수 있어? 내가볼땐 타입별
     블롭을 이용한 실루엣을 템플릿화 해놓고 만드는게 오히려 나을것 같단 생각이 들기도 해"
   - Meaning: a per-type template (canvas, part blobs, pivots, row map, the type's motion table); a new character
     starts from its type's template. A user-edited idle is read back into a grid and saved as part blobs.
2. **Big mobs first.** "오거 같은 덩치 큰 몹들의 블랍부터." (2026-11-26)
   - The first template is for big mobs (ogre-sized bosses). Its requirements go into 13 as a sheet and are
     confirmed before any blob is drawn (§0).

## Related

[13 character sheets](13-character-sheets.md) · [10 character design](10-character-design.md) (§7.1 boss lessons,
§11 original characters) · [09 recipes](09-recipes.md) (11: original character motions) · [04 art style guide](04-art-style-guide.md) ·
[03 art pipeline](03-art-pipeline.md) · [02 dev process](02-dev-process.md) (art review workflow)
