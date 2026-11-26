# 12 — Asset requirements (user review log) and animation principles

Every requirement the user gave in art reviews (2026-11-25 – 26), in one place. Read it before making any new
sprite, pose, motion or effect, and check the result against it before showing the user. The measured details
live in [10-character-design.md](10-character-design.md) (§7.1 bosses, §11 original characters). This page is the
index and the "why".

When a reference image and a rule here disagree, the rule wins. When the user's own drawing and a draft of ours
disagree, the user's drawing wins.

## 1. Process

- Order: assets → the user reviews a catalog → layout and wiring. Never wire art the user has not approved.
- Show **every** motion of a character: one GIF with all motions side by side, plus one GIF per motion. Never
  show a selection.
- Previews and GIFs go to `.superpowers/previews/character-design/` (outside git). The repo holds only code grids
  (`src/game/art`), never PNGs.
- Round trip with Piskel: export drafts as `.piskel` with the 0x72 palette (`0x72.gpl`). The user edits them;
  screenshots or files come back and are read into a grid. Check every colour is a 0x72 colour, and watch for
  rows the screenshot cut off.
- Generated scripts stay in the scratchpad; what the user approves becomes a grid file.

## 2. What each kind of sprite carries

| Kind | Weapon | Motions |
|---|---|---|
| Player character | none (weapons are bag items with their own art and swing) | idle, run, hit; death = the shared dust effect |
| Small monster | none, and no red band (it reads as a mouth); built like the 0x72 cast (16×16 head-body blob) | 4-frame walker run; death = the shared dust effect |
| Elite monster | a weapon in a floating fist, 1 clear column from the body, plus a little extra detail; bigger | its run; death = the shared dust effect |
| Boss | holds its weapon | run + one motion set per attack pattern |

## 3. Bodies and faces

Original characters (details and the reference grid: 10 §11):

- **Proportion.** 2-head. The head is big. The torso is a small box or a trapezoid with the short edge on top,
  never a rounded blob. Legs are short.
- **Legs and feet.** Legs are plain cylinders: `K c c K K c K` / `K c K . K c K`. Feet are a colour change only:
  no foot shape, no toe, and no ink row under the feet.
- **Arms.** Players have no arms and no hands, not even floating ones (tried and dropped). Monsters and bosses
  show fists only, never arms.
- **Faces.** 3/4 view facing right, never straight front. The face is a window framed by headgear, not a
  circle. The helmet casts a shadow on the face. The brim dips 1 px toward the front. The eyes are asymmetric.
  Don't use one round head for every species. Monsters get no mouth line (orc/goblin tusks are fine), only their telling features:
  - goblin: ears, nose, eyes;
  - skeleton: keyhole skull, big sockets, thin jaw.

  On 2-head originals the eye on the facing side is the bigger one; 0x72-style monsters may use two equal eyes (user).
- **Bosses** (10 §7.1). The face is 3/4 and evil, not front-on. A crown sits properly on the head and is not
  childish. Capes are not childish. On the skull king, the keyhole silhouette matters more than the teeth. A boss
  is a small base × an integer scale; check its height against the other bosses. The ogre's legs are darker than
  the body (the legs only, not the whole lower body).

## 4. Weapons and effects

- **A swing stays outside the body, in front.** It never passes over the head or across the chest.
- **The swing effect must be strong.**
  - A thick crescent smear plus a speed arc follows the blade.
  - Big swings need in-between angle frames, not just a weapon moved between two poses.
  - The hammer head grows during the swing.
- **The weapon's shape is not kept mid-swing or at a slant.** Draw a stretched streak instead. The full shape is
  drawn only at rest or straight up.
- **Projectiles fly straight.**
  - A thrown boulder goes on a straight diagonal from the raised hands to just above the player's head, never
    on a parabola. It tilts along its flight.
  - Flame breath is a straight forward jet with a long reach.
- **Impacts.**
  - The boulder is a hexagonal rock with real shading, not a round blob.
  - It lands embedded in the ground, like a meteor stuck in a crater.
  - It breaks quickly (no long hold) into real fragments, not an egg-shell crack or a tear.
- **Bone attacks.** One thin spear per cell, with joints. A bone hand has three fingers. The greatsword is big
  and long, with decoration.

## 5. Animation principles → the rules they became

The classic principles of animation are a good lens for checking a motion. Each row below names a principle and
the concrete pixel rule it turned into. When a motion feels wrong, find the principle it breaks.

| Principle | What it means here | Concrete rule (where) |
|---|---|---|
| Squash & stretch | Volume shifts on impact and lift | Run contact: the head drops 1 px onto the collar. Idle breath: the legs grow 1 row. Death: the head sinks onto the shoulders (10 §11) |
| Anticipation | A wind-up before the action | Pull back before a swing. The ogre lifts before it throws. Crouch before a leap |
| Staging | The action reads in silhouette | 3/4 view. Swings in front of the body. The weapon stands clear of the body |
| Straight ahead vs pose to pose | Key poses first, then in-betweens | Run keys: contact, push-off, airborne, coming down. Swings: rest, wind-up, mid-angles, follow-through |
| Follow-through & overlapping action | Loose parts lag and settle | The crest trails, the skirt flaps, the smear fades over 1–2 frames after the blade |
| Slow in / slow out (timing) | Holds at the ends, speed in the middle | Idle 160 ms, run 100 ms, hit held 250 ms, last death frame held 900 ms. A shatter starts at once and goes fast |
| Arcs | Natural paths are curved | Blade swings follow arcs. Thrown things fly straight on purpose (§4) |
| Secondary action | Small extras support the main action, never replace it | Gem sparkle, impact sparks. **Not** dust or speed lines to sell a run: the poses must do it (user) |
| Timing (frame count) | Fewer frames = snappier | Hit is 1 frame. Run is 4 frames played twice. Death is 4 frames |
| Exaggeration | Push what must read at 16 px, on the right channel | Thick smears. Bigger hammer head mid-swing. Exaggerate the body lean and the leg shapes, **not** the vertical bob (a 3 px bob read as horse riding) |
| Steady head, rigid body | A runner's head is calm and the torso moves as one piece | No sideways head travel. Don't offset head, chest and hips by different amounts: it ripples like a wave (user). Move the upper body as one block and let the legs do the work |
| Solid drawing | Keep volume and structure | Never rotate a body 90° to make it lie down. Never drop rows out of a face or helmet. Legs end on the ground or clearly off it |
| Appeal | Charm at small size | The approved cute face. Big head, small body. Few, clear accents |

**The lesson from the run review.** "Only the legs scurry, it doesn't feel like running." A motion that moves
one part reads as twitching. Running needs the whole body: lean, a big bob, airborne frames and trailing parts. Then the user's next note:
"don't add dust to show running, make the poses clearly different." Every key pose needs its own silhouette (V
stride, kick-back, tuck, knee-up); if two frames look alike in silhouette, redraw one.
Then: "a still body with only the head and feet moving is horse riding, not running." A big up-down bob on a rigid
torso reads as riding. Keep the bob at about 1 px, like the 0x72 knight, and move the body itself: it leans and
straightens frame to frame (by blocks: head, chest, skirt), and the skirt swings against the stride. Apply the same check to every motion: what do the head, body, loose parts and the ground do in each key
pose?

## 6. Motion workflow (from the user's pixel-motion guide)

1. **Base sprite** first: a static pose with clear colour clusters. Merge scattered single-pixel highlights into
   blocks (the helmet clean-up).
2. **Silhouette blocking.** Before details, look at the key poses as flat silhouettes (one colour on a light
   background) to judge the big movement. A pose that only reads in colour is weak.
3. **Keys, then in-betweens.**
   - Walk/run keys: contact → down (lowest) → passing → up (highest), over 4–8 frames.
   - Jump/attack keys: anticipation → stretch at the launch or hit → squash on landing.
   - Fill the in-betweens against the keys (onion skin in Piskel).
4. **Details and clean-up**: outline, shading, secondary motion (crest, cape, hair, skirt). Remove frame-to-frame
   flicker (pixels that blink for no reason) and re-close the ink after any shift.

Rules from the guide:

- At this size, 1–2 px moves and squash & stretch already read as big motion.
- Draw the far leg or arm in the darker tone, so fast poses keep a clean silhouette. On our knight the screen-right
  leg is the far one and is dark.
- Secondary parts react one frame late, or follow in a soft wave.
- Start at about 12 fps (80–160 ms per frame), and hold the frames that carry weight or impact.
- Cycle sizes: idle 2–8 frames (breath, small bounce, hair or cape sway); walk or run 4–8 frames.

## 7. From the article the user linked (Kyle McArthur, "The Process of Pixel Art Animation")

- **Base sprite first, fully detailed.** It is the reference for every frame. Change it when animation shows a
  part does not work.
- **Setup.**
  - Keep the original sprite beside the work as a constant reference.
  - Draw a ground line at the feet, and add other guide lines as needed (head top, waist).
  - Put a ghost copy of the sprite at ≤ 50 % opacity in the middle, so proportions don't drift.
- **Blobs.** Split the character into flat-colour shapes, one colour per independently moving part (head,
  body, near leg, far leg, cape…), each on its own layer.
- **Mock-up with blobs.**
  - Work out the motion before any detail. Redraw the blobs fresh each frame instead of copy-paste-move, because
    copied parts make stiff motion. Copy only parts that barely change.
  - Volumes must not change by accident.
  - Use onion skin, and play the animation back **at the size it will be seen**.
- **Detail last.** Flood-fill the chiselled blobs, then do the inner animation (e.g. a tabard turning). Detailing
  before the motion is settled wastes the work.

What it changed here:

- Every motion now gets a blob strip before the detailed one (`v28_run_blob_mockup.png`: head grey, body red,
  near leg light blue, far leg dark blue).
- The run's legs became overlapping columns that scissor instead of a splayed pattern.
- Our generator still moves whole blocks (copy-move), which is what the article warns against. Where a motion
  stays stiff, the fix is a hand-drawn key, by the user in Piskel or pixel by pixel.

## 8. The motion pipeline (user, 2026-11-26): real motion → blobs → asset proportion → build → evaluate → iterate

This is how every motion is made now (tool and gates: 10 §11):

1. **Real human motion.** Describe a real person doing it, cut by cut, as joint angles, and draw the reference.
2. **Blob animation.** Flat-colour parts (head / body / near limb / far limb) on those poses. Judge the movement
   here, before any detail.
3. **Simplify to the asset's proportion.** Scale down to the character, and keep its proportions (the 2-row legs).
   Hide what the costume hides. Exaggerate only the readable axis.
4. **Build.** Put the character's own pixels on the poses.
5. **Evaluate.** Measure against the gates, and compare beside the 0x72 cast at game scale.
6. **Iterate** until the gates pass and the user approves. Show all stages and every motion.

Why: hand-made leg patterns failed five reviews in a row: splayed legs, scurrying, horse riding, a still body, and
a head moving too much. The run was approved only after this order was followed and the body moved as one block.

## Related

[10 character design](10-character-design.md) (§7.1 boss lessons, §11 original characters) ·
[04 art style guide](04-art-style-guide.md) · [03 art pipeline](03-art-pipeline.md) ·
[02 dev process](02-dev-process.md) (art review workflow)
