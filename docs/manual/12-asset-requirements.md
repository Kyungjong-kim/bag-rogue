# 12 — Asset generation guide (from the user's art reviews)

How to make every new sprite, motion and effect, built from the user's review feedback (2026-11-25 – 26). Read it
before you start. Check the result against §9 before showing the user. Measured specs and reference grids live
in [10-character-design.md](10-character-design.md): §1–§6 for the 0x72 cast rules, §7.1 for the boss lessons,
§11 for original characters. Step lists are in [09-recipes.md](09-recipes.md) recipe 11.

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

- **Previews** (PNG, GIF, `.piskel`) go to `.superpowers/previews/character-design/` (ignored by git). The repo
  holds only code grids in `src/game/art` and the generator scripts in `scripts/motion-kit/`.
- **Piskel round trip.**
  - Export drafts as `.piskel` with the 0x72 palette (`0x72.gpl`). The user edits them and sends back a
    screenshot or file, which we read into a grid by sampling cells.
  - Check that every colour is a 0x72 colour, and look for rows the screenshot cut off (it once lost the
    crest's top outline).
- **Tools.**
  - `scripts/motion-kit/motion_kit.py` builds 2-head characters.
  - `scripts/motion-kit/small_monsters.py` builds 0x72-style mobs; `--elite` adds a weapon.
  - Both need Pillow.

## 2. What each kind of asset is

| Kind | Style | Canvas | Weapon | Motions | Tool |
|---|---|---|---|---|---|
| Player character | Original 2-head (10 §11) | 30×28 frames (26×20 grid) | **None**: weapons are bag items with their own art and swing | idle 6, run 8, hit 1; death = dust effect | `motion_kit.py` |
| Small monster | Like the 0x72 cast (10 §1–§6) | 16×16 | **None**, and no red band | 4-frame walker run; death = dust effect | `small_monsters.py` |
| Elite monster | 0x72 style, bigger, a little extra detail | e.g. 26×16 | In a floating fist, 1 clear column from the body | its run; death = dust effect | `small_monsters.py --elite` (to finish) |
| Boss | Small base × integer scale 2–3 (10 §7) | its base canvas, wider pose canvases | Held; fists, no arms | run + one motion set per attack pattern | hand-drawn grids |
| Effect | pixelfx bake or code grid | as needed | — | — | pixelfx / grid |

## 3. Player characters (original 2-head)

Full specs and the reference grid are in 10 §11.

- **Proportion.**
  - Head big: 12 of 19 rows, with the crest.
  - Torso small: a 5 px box, or a trapezoid with the short edge on top. Never a rounded blob.
  - Legs short: 2 rows.
- **Legs and feet.** `K c c K K c K` / `K c K . K c K`.
  - The screen-left leg is 4 px including ink; the screen-right leg is 3 px.
  - Feet are a colour change only: no foot shape, no toe, and no ink row under them.
  - The far (screen-right) leg is the dark one.
- **Arms.** None. Players have no arms and no hands, not even floating ones (tried, then dropped).
- **Face, 3/4 facing right.** The face is a window framed by the headgear, not a circle.
  - The headgear casts a shadow row on the face, and the shading is uneven: two lit guard columns at the back,
    one shaded column at the front.
  - The brim dips 1 px toward the front.
  - The eye on the facing side is the bigger one (2 px / 1 px).
  - The nose is one shadow pixel. The cheeks get blush. There is no chin line.
- **Helmet design.** The user's design: a crest curling back, a dome lit top-left in one highlight block, a gold
  brim.
  - A full-face helmet is not a grey-painted face.
  - Keep wings small if any.
- **Light and colour.**
  - Light comes from the top-left.
  - Use 0x72 palette colours only. 3–4 steps per ramp are allowed on originals.
  - The outline is `#111111` (`K`), from the user's drawing.

## 4. Monsters

- **Small mobs follow the 0x72 cast, not the human pipeline.** They don't need human proportions.
  - 16×16 head-body blob, `#222222` outline.
  - 2 tones per material, with the dark tone on the back column and lower band.
  - Two equal 2×2 eyes or sockets.
- **Faces.** No mouth line. Orc and goblin tusks are fine (1 px each). Show only the telling features:
  - goblin: ears, nose, tusks;
  - skeleton: keyhole skull, sockets, nose hole.

  Give each species its own head shape. Don't reuse the knight's round head.
- **Not on small mobs.** No weapon and no red band: a red loincloth under the face reads as a mouth.
- **Ears and horns.** Short taper, no tip sticking out.
- **Size.** Smaller than the player; compare at game scale.
- **Elites.** Bigger, with a weapon in a floating fist and a little extra detail. The weapon is its own piece with
  its own ink, with at least one clear column between it and the body. A weapon stuck to the body doesn't read.
- **Bosses (10 §7.1).**
  - The face is 3/4 and evil, never front-on. A crown sits properly on the head. Crowns and capes are not childish.
  - On a skull, the keyhole silhouette matters more than the teeth.
  - Show fists, never arms. One hand when summoning.
  - Check the height against the other bosses (the skull king went from ×3 to ×2).
  - A big weapon is a slab blade with a dark fuller, a lit rim and 1–2 decorations.
  - The ogre's legs only (not the whole lower body) are darker than the body.

## 5. Weapons and effects

- **Swings.**
  - A swing stays outside the body, in front. It never passes over the head or across the chest.
  - The effect must be strong: a thick crescent smear (≤ 7 px, white → ice blue → grey) plus a thin speed arc.
  - Big swings need in-between angle frames. A hammer head grows during the swing.
  - Mid-swing or at a slant, don't keep the weapon's exact shape. Draw a stretched 2 px streak; the full weapon
    is drawn only at rest or straight up.
  - Weapon ink never paints over the body.
- **Projectiles fly straight.**
  - A thrown boulder goes on a straight diagonal from the raised hands to above the player's head, tilting along
    its flight. Never a parabola.
  - Flame breath is a straight, long forward jet.
- **Impacts.**
  - A boulder is a hexagonal rock with real shading.
  - It embeds in the ground like a meteor in a crater, then breaks quickly into real fragments, not an egg-shell
    crack.
- **Bone attacks.** One thin spear per cell, with joints. A bone hand has 3 fingers.
- **Death.** One shared dust-poof effect for every character and monster.
  - The figure vanishes at once.
  - A lumpy dust burst spreads along the ground and up, splits into separate puffs and shrinks away: 6 frames at
    80 ms, with the last frame held.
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
| Rotating or slumping the body for death | Looked wrong | Shared dust effect |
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
| Timing | Run 90 ms, idle 160 ms, hit 1 frame held 250–300 ms, dust 80 ms with the last frame held. A shatter starts at once |
| Arcs | Blade swings follow arcs. Thrown things fly straight on purpose |
| Secondary action | Gem sparkle, impact sparks. Never dust or speed lines to sell locomotion |
| Exaggeration | Thick smears, a bigger hammer head mid-swing, a wider leg swing (x 2.4). Not the vertical bob |
| Steady head, rigid body | The head never moves sideways. The upper body moves as one piece |
| Solid drawing | No 90° rotations, no dropped face or helmet rows, no detached limbs |
| Appeal | The approved cute face. Big head, small body. Few, clear accents |

## 9. Checklist before showing the user

- [ ] The base sprite is approved (or the user drew it). The palette is 0x72 only. Highlights are in blocks.
- [ ] The style matches the kind (§2): an original 2-head player, or a 0x72-style mob.
- [ ] 3/4 facing right. The face follows §3 / §4. No mouth line. Species shapes, not the knight's head.
- [ ] Small mobs: no weapon, no red band. Elites: the weapon is 1 clear column from the body.
- [ ] The legs follow the leg rule. No ink under the feet. Nothing floats detached.
- [ ] The motion went through all pipeline stages, and the stage previews exist.
- [ ] All gates pass (`stage5_qa.json`).
- [ ] Compared at game scale beside the player and the 0x72 cast. Mobs are smaller than the player.
- [ ] Sent: every stage, the all-motions GIF, one GIF per motion, the game-scale GIF, and `.piskel` files.

## 10. Feedback log (round 1, 2026-11-26)

User notes in order, each with the rule it became. Add new rounds below.

1. Proportion: "2-head, but with the body look of chibi art". Stubby; a box or short-top trapezoid torso; head and
   hands a bit big. (Hands were later dropped.)
2. Legs: plain cylinders, the exact leg rule, no feet drawn, no ink under the feet.
3. Face: cute is approved. 3/4 view, not front. Don't fixate on round faces.
4. Helmet: not a grey-painted face. The user's own design is the reference (crest, dome, gold brim).
5. Weapons: the player sprite carries none. Monsters may; only bosses get per-pattern motions.
6. Arms: none. Floating hands were tried and removed.
7. Run: four corrections in a row, then built from a real human reference (§6, §7). Approved as "stable".
8. Death: replaced with one dust effect for everyone.
9. Monsters: the 0x72 style. Equal eyes are fine. Tusks, no mouth. No weapon and no red band on small mobs.
   Trimmed ears.
10. Documentation: write every rule down so the next asset comes out at the same quality.

## Related

[10 character design](10-character-design.md) (§7.1 boss lessons, §11 original characters) ·
[09 recipes](09-recipes.md) (11: original character motions) · [04 art style guide](04-art-style-guide.md) ·
[03 art pipeline](03-art-pipeline.md) · [02 dev process](02-dev-process.md) (art review workflow)
