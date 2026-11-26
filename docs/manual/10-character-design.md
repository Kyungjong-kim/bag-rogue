# 10 — Character and monster design patterns

How every player character, enemy and boss must look so it sits in the 0x72 DungeonTileset II cast.
The numbers below were **measured from the grids** (`src/game/art/gen/0x72.ts`, `src/game/art/custom/swamp.ts`)
and the extra characters of the 0x72 v1.7 pack, not chosen by taste. General style rules (camera, height classes,
palette) are in [04-art-style-guide.md](04-art-style-guide.md); how to build and register grids is in
[03-art-pipeline.md](03-art-pipeline.md).

Lesson behind this page (2026-11-25): a boss redrawn with 3+ shading steps and many small details looked foreign
next to the 0x72 cast, and so did a native 1-px redraw of the camp chief next to the upscaled bosses. What works:
the base enemy's silhouette, 2 tones per material, a few accents, and the same display scale as the other bosses.

## 1. The base cast

In the game (`ANIMATIONS` in `sources.ts`, plus hand-drawn `custom/swamp.ts`). "Body" = opaque bounding box of f0.

| Class | Canvas | Sprites (body w×h) | `ENEMY_ART` scale / radius |
|---|---|---|---|
| Small | 16×16 | goblin 10×10, imp 10×12, tiny zombie 9×10, skeleton 10×14, swampy 16×13, muddy 16×13, tiny slug 12×13, frog* 15×11, mushroom* 14×13 | 1 / 5–6 (muddy 1.5 / 9) |
| Medium | 16×23 | orc warrior 11×16, masked orc 12×16, orc shaman 11×15, necromancer 13×15, slug 13×17 | 1 / 6 (orc, masked orc 1.25 / 8) |
| Player | 16×28 | knight 15×20, elf 15×19 | — |
| Large | 32×36 | big zombie 18×26, big demon 22×28 | big zombie 1 / 12 |
| Boss | small base × scale | see §7 | 2–3 / 18–22 |

`*` = hand-drawn. Unused in the pack but good bases (same rules measured): ogre 32×36 (20×26), chort and wogol
16×23, ice zombie 16×16, pumpkin dude 16×23, lizard / dwarf / wizard / female knight 16×28.

Rules from it:

- Canvas sizes are only 16×16, 16×23, 16×28 or 32×36. A new character picks one; a boss picks its base's canvas
  (or a slightly larger one for accents, §7).
- Body width ≈ 10–13 px for small/medium, 18–23 px for large. Small bodies are about square; medium and large
  are ~0.7–0.8 as wide as tall.
- Collision `radius` ≈ 0.4–0.5 × displayed body width (small 5–6, medium 6, large 12, boss 18–22).

## 2. Outline and ink

| Measured | Value |
|---|---|
| Outline colour | `#222222` (`OUTLINE`) on 100% of edge pixels in every sprite except big zombie (dark pants `#333333` on 10 of 71 edge px) |
| Outline thickness | 1 px everywhere, also on 32×36 sprites. Never thicker |
| Share of `#222222` | 30–58% of opaque pixels: it is also the interior **ink** — pupils, mouths, seams between head/belt/legs, limb gaps |
| Interior lines | 1 px `#222222`, only where two parts meet (jaw, belt, arm over body). No lines inside one material |

## 3. Shading: 2 tones per material

- Every material has a **base tone** (≈ 60–70% of its area) and **one dark tone** (≈ 30–40%). Flat fills, no
  gradients, no dithering, no highlight dots. Measured: every in-game animation except the slime, slug and frog
  bodies uses exactly 2 tones per material (big sprites included: big zombie skin `#aa8d7a/#775c55`, ogre `#3d734f/#314152`).
- The dark tone is **hue-shifted**, not just darker: green → slate blue, red → purple/crimson, cyan → steel blue.
- Where the dark tone goes: characters face right, so the **back (left) 1-px column** inside the outline, the
  underside of the head, the back leg and the lower band. Large sprites widen that back band to 2–3 px.
  (This is relative to facing; sprites flip, so the world top-left light of 04 §2 applies to props only.)
- Front rim light is rare and only on hard materials: the knight's armour has a `#fdf7ed` 1-px rim on its front
  (right) edge. Skin and cloth get none.
- Allowed third step: slime and slug bodies (swampy `#97da3f/#49a790/#417089`, slug `#4ba747/#3d734f/#323e4f`)
  use the darkest only as the 1-px back rim. Nothing else gets a third step.
- White `#fdf7ed` is reserved for eyes, teeth/tusks, bone and that armour rim (≤ 10% of pixels; bone creatures more).

## 4. Palette ramps by creature type

All from `PALETTE_0X72`. Pick the ramp of the family the creature belongs to; accents (cloth, weapons) use
another listed ramp, max 2 accent ramps per sprite. Measured sprites use 3–9 colours including outline (median 5).

| Family | Base / dark | Used by | Extras |
|---|---|---|---|
| Orc / goblin / ogre skin | `#3d734f` / `#314152` | goblin, orc warrior, masked orc, shaman, ogre | cloth `#8f4029` / `#62232f`, tusks `#fdf7ed`, shaman mark `#d44e52` |
| Demon / imp red | `#da4e38` / `#9f294e` (big) or `#5f2d56` (small) | imp, big demon, chort, wogol | horns `#5f2d56`, inner dark `#62232f`, teeth `#fdf7ed` |
| Bone | `#fdf7ed` / `#d3bfa9` | skeleton | sockets `#222222` |
| Undead pale | `#d3bfa9` / `#aa8d7a` (small), `#aa8d7a` / `#775c55` (large) | tiny zombie, big zombie | rot `#3d734f`, pants `#333333` / `#483b3a`, sprout `#4ba747` / `#97da3f` |
| Robed caster | `#5f2d56` / `#9f294e` trim | necromancer | face void `#2a2a3a`, eyes `#fdf7ed` |
| Slime | `#97da3f` / `#49a790` / `#417089` | swampy (giant slime) | — |
| Slug / frog green | `#4ba747` / `#3d734f` (+ `#323e4f` slug rim) | slug, tiny slug, frog* | frog belly `#facb3e`, shell `#62232f` / `#483b3a` |
| Mud | `#775c55` / `#483b3a` | muddy | back rim `#5f2d56` |
| Armour / ice | `#72d6ce` / `#417089` | knight, ice zombie | rim `#fdf7ed`, plume `#da4e38` / `#ee8e2e` |
| Human skin / hair | `#fccba3` / `#e2b694`, hair `#facb3e` / `#ee8e2e` | elf | tunic `#4ba747` / `#3d734f`, eyes `#5698cc` |
| Mushroom* | cap `#da4e38` / `#9f294e`, stem `#d3bfa9` / `#aa8d7a` | mushroom | spots `#fdf7ed` |

A new creature reuses the ramp of its family (a new orc is `#3d734f` / `#314152`, not a new green). Recolouring a
known silhouette into another family's ramp is the standard elite/variant move (§8).

## 5. Faces and proportions

| Feature | Rule (measured) |
|---|---|
| Head size | Big chibi heads. Small 16×16 creatures are a head-body blob: the face fills 70–80% of the height, then 2 rows of feet. Medium: head ≈ 60% (orc: 10 of 16 rows). Large: head ≈ 45–50% (big zombie 12/26, ogre 13/26) |
| Pupils | 2×2 `#222222` blocks (3×2 on the 32×36 big zombie), on the **front (right) half** of the face, 2–3 px apart. The far eye touches the front outline and pushes it out by 1 px — the typical 3/4-view notch |
| White eyes | Alternative type: 2×2 `#fdf7ed` eyes with a dark pixel under them (imp, necromancer in a dark face void). No 1-px "glint" dot on a dark pupil anywhere in the cast |
| Mouth / tusks | 1-px `#222222` mouth line or 1–2 white tusks/teeth under the eyes (orcs, goblin, demons) |
| Feet | Two feet, 2 px wide, 1–2 rows: the back foot filled with the dark tone, the front often outline only. 3–4 px gap |
| Silhouette breaks | Horns, ears, plumes, spikes, sprouts stick out **1–3 px** (≤ 15% of body height): imp horns 2 px, orc eye notch 1 px, masked orc mask 1 px, knight plume 2 px back, ogre/demon spikes 1–3 px. Tips taper to 1 px |
| Facing | Every sprite faces right. Enemies `setFlipX(player.x < x)`, the player flips on leftward input. Keep the body centred in the canvas within ±1 px so a flip does not jump |

## 6. Animation

All looping anims are 4 frames `${name}_f0..f3` at 8 fps (`createAnimations`). Enemies only have a run loop;
players also idle. Hit feedback (white flash, red tint, squash tween) is code — never draw hit frames.

| Type | Head top vs f0 (f0..f3) | Feet gap above canvas bottom | Shape change |
|---|---|---|---|
| Walker run (goblin, imp, zombie, orcs, chort, wogol) | 0, −1, 0, +1 | 1, 2, 0, 0 | f1 back leg kicks out (+1–2 px width), f2 1 px taller (stretch), f3 back to normal height |
| Player run (knight, elf) | 0, −1/−2, 0/−1, −1/+1 | 1/0, 2, 1, 0 | as walker, plume/hair trails 1 px |
| Large run (big zombie, big demon) | 0, −3…−7, −4…−7, −3…+2 | 0/2, 4, 0, 0 | same pattern ×3–4; ogre only −1/−2 |
| Crawler (swampy, muddy, slug) | slime 0, −1, −3, −1; slug 0, +2, +1, 0 | always 0 | the body stretches up / flattens; the base never leaves the ground |
| Idle (players, pack idles) | 0, +1, +2, +1 | always 0 | body sinks (breath), feet fixed |

- **Baseline:** the feet sit on the **last canvas row** in at least two frames (bottom margin 0). Only a walker's
  airborne frames lift them, by 1–2 px.
- Side margins ≥ 1 px for hand-drawn sprites, and anything that moves between frames must stay inside the canvas.
  (0x72 slimes touch the sides; do not copy that.)
- `bobFrames(rows, top, bottom)` is only for crawlers and things without legs: pick a band that **excludes the
  bottom 1–2 rows**, so the base stays on the ground. A walker needs hand-drawn stride frames.
- Pose frames (attack, open mouth, wind-up) are a run frame with the smallest change that reads: open the mouth
  (`frog_open` changes 2 rows), raise the weapon, lean 1 px. Same canvas, same baseline, same anchor points.

## 7. Bosses

A boss is **drawn small and shown big**, like the rest of the boss cast: a base sprite of ≈ 16–32 px drawn in the
0x72 style, displayed at `ENEMY_ART` scale 2–3. It is the one exception to "1 art px = 1 world px" (04 §1);
characters (scale 1), props, floors and effects stay at native size.

| Boss | Base art | Base canvas | Scale | Shown at | radius |
|---|---|---|---|---|---|
| Giant slime | `swampy_anim` | 16×16 | 3 | 48×48 | 18 |
| Giant frog | `frog_anim` (+ `frog_open`) | 16×16 | 3 | 48×48 | 18 |
| Orc chief | `orc_chief_run` (+ `orc_chief_slam` / `_jump` / `_roar` / `_cleave_up` / `_cleave_down` poses, `orc_chief_charge` 2-frame rush loop), `custom/orcChief.ts`: orc frames + horned iron helm + 2-tone square cleaver | 24×24 | 3 | 72×72 | 18 |
| Big demon | `big_demon_run_anim` | 32×36 | 2 | 64×72 | 22 |
| Ogre (fortress) | `ogre_run` + poses, `custom/fortressUnits.ts`: 0x72 ogre + armour, red tabard, war hammer; `ogre_lift` 40×44 and `ogre_swing*` 52×36 (wider/taller pose canvases, same feet row) | 40×36 | 2 | 80×72 | ≈20 |
| Skeleton king (dungeon) | `skeleton_king_run` + poses, `custom/dungeonUnits.ts`: custom keyhole skull, crown, ermine cape, long greatsword, floating fists; `skeleton_king_spin_*` 62×34 | 30×34 (top 6 rows = sword) | 2 | 60×68 | — |

How to build one:

1. Start from the **nearest 0x72 enemy's frames** (its 4 run frames, silhouette, ramp). Copy them into a
   `custom/<theme>.ts` grid; widen the canvas only as much as the accents need (≤ +4 px per side).
2. Keep its 2-tone ramp, outline, eye and foot rules (§2–§5) exactly — at this size they are what make it match.
3. Add **at most 3 accents** that read at ×1 of the base: horns, a weapon, shoulder pads, a crown. Each accent
   is itself 2-tone + outline and breaks the silhouette by ≤ 3 base px.
4. Scale: 3 for a 16–24 px base, 2 for a 32–36 px base, so every boss shows 48–72 px tall. Integer scales only.
5. Attack poses: one run frame with a minimal change (§6). Anchors (mouth, hand) are in base px and multiplied
   by the scale (`mouthPoint(center, scale, flipX)`).

### 7.1 Lessons from the user's boss reviews (2026-11-25)

Each was a correction the user made on the ogre or the skeleton king; follow them for the next bosses.

1. **Hands, not arms, on big bodies.** Draw only floating fists/hands (gripping the weapon, raised, cupping a
   boulder) and no arm limbs. Arms on a chunky body read as hoops or noodles; the 0x72 cast implies arms.
2. **Faces in side poses are 3/4, facing right** (§5): the far eye at the front outline, the back of the head bigger.
   A frontal face is only for frames that really face the viewer (a spin's front frame).
3. **Skulls: the keyhole silhouette is the read** — a round cranium stepping in to a narrow jaw. Big squared
   sockets with a slanted brow and a burning pupil give menace; teeth stay faint (no tooth rows, no grin).
4. **Weapon swings need motion art, not just a moved weapon.** Draw the in-between angles (a spin is 8 frames,
   one per 45°, the body turning with it), put a solid slash wedge right behind the blade with a bright rim at
   the point, and trail motion streaks the width of the blade. A thin arc or a sprite that just jumps reads weak.
   Thrown objects tilt along their flight (tilt frames by angle) and land with weight (stuck in a crater, then
   shattering into chunks) — not a sprite sliding on a curve.
5. **When a weapon or a lifted object does not fit, widen that pose's canvas** (add rows on top / columns on the
   sides, keep the feet row and the centre) and export the size as a constant (`OGRE_LIFT_SIZE`,
   `SKELETON_KING_SPIN_SIZE`). Never squash the object to fit the base canvas.

Also from the same reviews: a boss must read at its size next to the other bosses — measure the shown height
(×scale) against them (the skeleton king went from ×3 = 84 px to ×2); a big weapon gets a slab blade with a dark
fuller and lit rim plus 1–2 decorations (gem guard, gold ricasso), not a thin stick.

## 8. Do / don't

| Don't | Instead |
|---|---|
| 3+ shading steps, gradients, dithering, highlight dots on a character | base + dark per material (§3) |
| Many small details (stitches, scales, studs) that blur at ×1 | ≤ 3 accents, each ≥ 2 px |
| A boss redrawn at native 1-px resolution (looks like another tileset next to the upscaled bosses) | small base × scale 2–3 (§7) |
| Non-integer `scale` (1.25, 1.5): art pixels come out 1 and 2 px wide | scale 1 for non-bosses, integer 2–3 for bosses |
| Side-view poses, front-on symmetric faces | 3/4 view facing right, eyes on the front half (§5) |
| A new green/red that is "close" to a ramp | the family ramp from §4 |
| Outline thicker than 1 px, or coloured outlines | `#222222` 1 px |
| Feet floating in every frame | feet on the last row in ≥ 2 frames (§6) |
| Pure white for anything but eyes, teeth, bone, armour rim | base tone |
| Arm limbs on a big boss | floating fists/hands only (§7.1) |
| A swing shown by moving the weapon alone | in-between angle frames + slash wedge + streaks (§7.1) |
| Squashing a weapon/boulder into the base canvas | a wider/taller pose canvas, same feet row (§7.1) |

## 9. Recipes

**New enemy** — pick the size class (§1) and the nearest 0x72 sprite. Use the 0x72 animation directly if one
fits (add it to `ANIMATIONS`), else hand-draw 4 run frames on that sprite's canvas with its family ramp (§4).
Check the walker/crawler offsets (§6). `ENEMY_ART`: scale 1, radius per §1, `color` = the body's base tone.

**New boss** — §7 steps 1–5; `ENEMY_ART` with the integer scale and radius 18–22; `ENEMY_LASH_FRAME` or other pose
frames derived from a run frame.

**Elite / variant** — same silhouette and frames, swap to another family's ramp (e.g. orc → masked orc adds one
accent; a "red goblin" uses the demon ramp) or add one accent. Never just scale it up.

## 10. Review checklist

- [ ] Canvas is a class size (§1) or a boss base ≤ 32 px; body centred ±1 px; side margins ≥ 1 px.
- [ ] `#222222` 1-px outline on every edge pixel; interior ink only between parts.
- [ ] 2 tones per material, dark tone hue-shifted and on the back/bottom; no gradients or highlight dots.
- [ ] Colours from one family ramp + ≤ 2 accent ramps (§4); white only for eyes/teeth/bone.
- [ ] Faces right; 2×2 pupils (or white eyes) on the front half; feet 2 px wide.
- [ ] Silhouette breaks 1–3 px; boss accents ≤ 3.
- [ ] 4 frames at 8 fps with the measured offsets; feet on the last row in ≥ 2 frames.
- [ ] Integer scale: 1 for characters, 2–3 for bosses; radius per §1.
- [ ] Compared side by side with its base sprite and one other enemy of the stage at game scale.
- [ ] Boss: shown height measured against the other bosses; fists not arms; side faces 3/4; swings have
      in-between frames and a slash effect (§7.1).

## 11. Original 2-head characters (draft, 2026-11-26)

The planned replacement for the 0x72 cast. These rules come from the **knight the user drew** (Piskel, second pass)
and the user's review corrections. They override §2–§5 for original characters only. Drafts, GIFs and `.piskel`
files are in `.superpowers/previews/character-design/originals/v4/`.

**In the game (round 1, 2026-11-26):** the squire (idle, run, hit), the goblin and the skeleton (run, hit; they never
stand still, so no idle) and the shared death dust, converted from the motion kit's `.piskel` files into
`gen/originals.ts` (manual 03). Each sprite keeps the kit's 30×28 canvas; its origin (`originalOrigin` in
`src/game/art/originalCast.ts`) puts the torso centre (column 12.5) on the position and the feet where the 0x72 art had
them (hero 14 px below, mob 8), so collision, ground hazards and HP bars are unchanged. A hit shows the hit frame for
0.3 s over the red flash; a death hides the figure and plays `fx_dust_poof` at its feet. The hunter and every other
enemy and boss are still 0x72.

What each kind of sprite carries:

| Kind | Weapon in the sprite | Frames |
|---|---|---|
| Player character | **none**: weapons are bag items with their own art and swing | idle 6, run 8, hit 1, death 4 |
| Monster | yes: it holds its weapon and moves with it | run/walk with the weapon (the 0x72 cast uses 4 frames) |
| Boss | yes | its run cycle plus one motion set per attack pattern (§7) |

Reference grid of the player knight: no weapon and no arms (the user's third pass). It is 15 wide; row 19 is
empty. Two fixes were made to the drawing: its top ink row was restored (the screenshot cut it off) and one
transparent plume pixel was filled (row 3, x 6), and the dome's scattered white dots were merged into one
top-left highlight (rows 4–6; the user approved the clean-up). The earlier pass with arms and a sword survives only as the
weapon-item reference further down.

```text
 0 ......KKKKK
 1 .....KkjjkkK
 2 ....KkjjjBkK
 3 ...Kkjkkj3K
 4 ..KkjKccSbPKK
 5 .KkkSccSSS3P4K
 6 .KySSSSSSSSP4K
 7 ..Kbbbbbbb33AK
 8 ..KSP%%K%b3%4K
 9 ..KSP%fKf%Kh4K
10 ..KSP%0ffff04K
11 ...KPPSSSSS4K
12 ...KKKKwwwwKK
13 .....KjjjbjK
14 .....Kkkk3kK
15 .....KbWbWbK
16 .....KkkkkkK
17 .....KP4KK4K
18 .....KSK.KPK
```

**Proportion (2-head).** 19 rows tall: head with helmet and crest rows 0–11 (~60 %), collar 12, tunic 13–14,
belt 15, skirt 16, legs 17–18. The head is big; the torso (5 px wide) and legs are small and stubby. The torso is a box or a
trapezoid with the short edge on top, never a rounded blob.

**Lower body.** Two leg rows exactly `K c c K K c K` / `K c K . K c K` (screen-left leg 4 px wide including ink,
screen-right 3 px). The second row is the feet, shown only by a colour change: no foot shape, no toe, and no
outline row under the feet. A skirt, cloak or shield stops at the hip row.

**The face is a window, not a circle** (3/4 view, facing right):

- Headgear frames the face unevenly. On the back side (left) there are two lit cheek-guard columns (`S` `P`).
  On the front side (right) there is one shaded column (`4`). The visible skin is only 7 × 3 px (x 6–12, rows 8–10).
- The helmet casts a shadow on the face. The row under the brim is a skin-shadow tone (`%`), and so is the
  back-side column (x 6). Lit skin (`f`) is only the lower middle. Use the front-cheek mid tone (`h`) at the front edge.
- The brim dips toward the front: the gold drops one row on the front half (row 8, x 10–11). This one pixel step
  makes the head read as turned.
- The eyes are asymmetric. The back eye is 2 px tall and starts in the shadow row. The front eye is 1 px, under
  the dipped brim. One shadow pixel between them is the nose (row 9, x 10). Blush is `0` on both cheeks (row 10).
- No chin outline: a steel gorget (row 11) cuts the face off. Without headgear, hair or species features frame
  the window the same way. Monster heads take their own shape (flat goblin skull with a wide jaw, boxy skull
  with a narrow jaw) and get no mouth or teeth, only their telling features.
- **Monsters are made like the 0x72 cast, not on the human pipeline** (user: they don't need human
  proportions). Each one is a 16×16 head-body blob that follows §1–§6: `#222222` outline, 2 tones per material
  with the dark tone on the back column and lower band, a 4-frame walker run (head top 0/−1/0/+1, feet gap
  1/2/0/0, f1 stride 1 px wider each side, f2 1 px taller), no mouth line (orc/goblin tusks are fine: 1 px
  `c` each). **Small mobs carry no weapon and no red band.** A red loincloth under the face read as a mouth, and a
  weapon is not needed at that size (user). Weapons and a little extra detail are for the bigger **elite** mobs.
  There the weapon sits in a floating fist, as its own piece with its own ink, one clear column from the body, on
  a 26×16 canvas. Generator: `scripts/motion-kit/small_monsters.py` (`--elite` adds the weapon).
- **Eyes on 0x72-style monsters**: two equal 2×2 eyes or sockets are fine (user). On the original 2-head
  characters, the eye on the facing side is the bigger one (the knight's 2 px / 1 px eyes).

**Arms and hands.** Player characters have none: no arms, no hands, not even floating ones (tried and dropped,
2026-11-26). The torso is a plain 5 px box under a navy collar as wide as the gorget, and weapon items are placed
beside it by the game. Monsters and bosses may show floating fists where they hold a weapon (§7.1).

**Helmet.** A crest curls back (`j` `k` `y` with a gold `B`/`3` tip). The dome is lit top-left (`c` `S`) and
shaded right (`P` `4` `t`). The gold brim (`b`) darkens toward the front and shade (`3` `A`).

**Weapon items (and monster weapons).** From the user's sword: a 5 px vertical gold guard (`b`), then a 3-row blade
(`c` top, `S` middle, `P` shadow). Each row is 1 px shorter than the one above, so the tip tapers.

**Light.** From the top-left. Ramps used: steel `c S P 4/t`; skin `f h %` plus blush `0`; red `j k y`;
gold `B b 3 A`; blue `g 7`; leather `% $ W`; navy collar `w`. A ramp may have 3–4 steps on these characters;
the §3 2-tone rule is for the 0x72-style cast.

**Motion — the approved standard (user, 2026-11-26).** Every motion goes through the same six stages, and the
tool `scripts/motion-kit/motion_kit.py` runs all of them. Previews go to `.superpowers/previews/character-design/
motion-kit/<name>/` (ignored by git). On the knight it reproduces the approved run pixel for pixel.

| Stage | What | Kit output |
|---|---|---|
| 1. Real human motion | Joint angles per cut for a real person, drawn as a reference sheet | `stage1_human_reference.png` |
| 2. Blob animation | The same poses as flat-colour parts: head grey, body red, near leg light blue, far leg dark blue | `stage2_blob_animation.png/.gif` |
| 3. Asset proportion | The blobs simplified to the character's scale (stubby legs, thighs under the skirt) | `stage3_asset_proportion.png/.gif` |
| 4. Implementation | The character's own pixels on those poses: idle 6, run 8, hit 1, plus the shared death dust (6) | `stage4_*.gif`, `stage4_sheet.png`, `<name>_<motion>.piskel` |
| 5. Evaluation | Measured gates, see below | `stage5_qa.json` |
| 6. Iterate | Fix the spec or the tables, run again, show all stages and every motion to the user | — |

Run the kit with:

```sh
python3 scripts/motion-kit/motion_kit.py scripts/motion-kit/characters/<name>.json
```

A new character needs a spec file (copy `characters/knight.json`) with:

- its 26×20 grid;
- the row map: head last row, chest rows, skirt row, leg rows;
- the hip columns of the near and far legs, and the leg/foot colours;
- the pixels that make the hurt and shut-eye faces.

**Gates (stage 5).** All must pass before the user sees the result:

| Gate | Value | Why |
|---|---|---|
| Off-palette pixels | 0 | 0x72 palette only |
| Loose ink: a coloured edge pixel without outline | 0 | Shifted parts must re-close their ink |
| Head travel, sideways | 0 px | "The head moves too much" |
| Head travel, vertical | ≤ 2 px, rigid with the body | Separate head motion read as a wave |
| Run: silhouette difference between consecutive frames | ≥ 20 px (the 0x72 knight: 28–42) | Frames that look alike read as stalling or scurrying |
| Run: frames with a foot on the ground | ≥ 6 of 8 | Mostly grounded, a short flight at push-off |

**Rules baked into the kit, each from a review:**

- **Run.**
  - The legs come from the human reference, never from hand-made patterns. Hand-made patterns failed as splayed
    sideways, horse riding and scurrying.
  - Reference angles (one leg; the other is 4 cuts later):

    | Cut | contact | load | mid-stance | toe-off | rise | tuck | knee-up | reach |
    |---|---|---|---|---|---|---|---|---|
    | Thigh | 28 | 20 | 10 | −25 | −20 | 10 | 70 | 40 |
    | Knee | 10 | 40 | 30 | 15 | 85 | 120 | 70 | 20 |

  - Simplify at y 1.2 / x 2.4 px per segment. The legs keep the 2-row proportion and the swing stays readable.
  - Clamp the swing to 2 px either side of the hip, so a kicked heel never floats.
  - The hip pivots sit on the skirt row: thighs are clipped under the skirt, and knees, shins and feet show.
  - The near leg (light) is drawn over the far leg (dark). The legs scissor front to back and never splay.
  - A leg out in front bends at a right angle (knee-up cut 70°/70°). It shows only on taller legs.
  - The upper body is one rigid block with a fixed 1 px forward lean. It moves only vertically: down 1 on load,
    up 1 on push-off. Never offset head, chest and skirt separately; that ripples like a wave.
  - On the load cut the legs fold under instead of sinking into the ground. A foot poking out past the skirt keeps
    its top ink.
  - Timing: 90 ms per frame.
- **Idle** (160 ms, after the 0x72 knight): rest, rest, sink 1, sink 1 with the head dropping a frame late and
  the feet spreading 1 px, sink 1, rest. Never stretch upward; that reads as a hop.
- **Hit** (1 frame): body 1 px back, back eye squeezed shut. The game adds the red tint and shake.
- **Death**: one shared dust-poof effect for every character (user: "death motions all need redoing, just make
  one dust-spreading effect"). The figure is gone at once. A lumpy dust burst (`c` light / `D` / `o` shade, ink
  round each puff) spreads along the ground and up, splits into separate puffs and shrinks away over 6 frames at
  80 ms, with the last frame held. Never rotate a body 90°, drop face rows or slump a figure.

**Swing effects** (weapon items, monster and boss attacks):

- The swing stays outside the body, in front. The hand reaches forward, the blade rises in front of the face,
  then comes down in a front arc. It never passes over the head or across the chest.
- A crescent smear follows the blade, at most 7 px thick, white → ice blue (`d`) → grey, with a thin speed arc
  outside it.
- Don't keep the weapon's exact shape mid-swing or at a slant. A rotated 3-row blade turns into jagged noise.
  Draw a stretched 2 px streak instead (white leading edge, ice-blue trail), a 2 px gold nub for the guard, and
  the glove. The full sword is drawn only at rest (horizontal) and straight up.
- Weapon ink never paints over the body.

## Known inconsistencies in the current art

1. `orc` and `masked-orc` use scale 1.25, `muddy` 1.5: uneven pixel sizes. Should be 1 (or a redraw on a larger canvas).
2. `frog_anim` and `mushroom_anim` run `bobFrames` over the whole height: the feet float 1–2 px in 3 of 4 frames
   (feet gap 1, 0, 1, 2) and the cycle goes down first, unlike the cast's up-first walker cycle. `frog_anim` also
   touches the right canvas edge and has a 3rd green (`#97da3f` highlight, 2 px); `swamp.ts` says "2–3 tone".
3. 13 of 19 `ENEMY_ART.color` values are not 0x72 colours and not the sprite's base tone (e.g. goblin `0x6daa2c`
   vs body `#3d734f`). It is a code tint (allowed), but the base tone reads better.
4. 04 §2 says light comes from the top-left; 0x72 characters shade their back (left) column relative to facing (§3).

## Related

[04 art style guide](04-art-style-guide.md) · [03 art pipeline](03-art-pipeline.md) ·
[06 combat content](06-combat-content.md#enemies) · [09 recipes](09-recipes.md#1-add-an-enemy)
