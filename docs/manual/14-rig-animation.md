# 14 — Rig animation (boss attacks, player and special motions)

How to make every motion beyond a template's run and idle — boss attacks, player character motions, special moves —
with the shared joint rig and the animation techniques the user approved on the ogre (2026-11-26). Read it with
[12](12-asset-requirements.md) (shared rules, §0 work rules) and the character's sheet in [13](13-character-sheets.md).

User decision, 2026-11-26: "3d 리깅 작업을 통한 보스몹 모션, 사용자 캐릭터 모션 등은 꾸준히 사용할거 같아. 애니메이션
모션을 활용한 기법도 마찬가지. 관련해서 문서로 남겨서 앞으로도 동일한 작업을 이어가게 해줘."

User decision, 2026-11-26: "메뉴얼에 넣어두기보단 동작 라이브러리 및 공통으로 쓸 부품들을 마련해두는게 좋을거같긴해." —
approved motions go into a shared motion library and reusable parts are kept as code, not only described here.
Then: "메뉴얼은 그냥 거기에 있는걸 가져다 쓰거나, 없으면 추가 생성요청을 하는방식으로." — **library first:** a new
character's motion or part is taken from the library (`scripts/motion-kit/motions.py`, `props.py`, the parts list in
§11) and retargeted to its rig; only when the library has nothing that fits is a new one requested from the user, made
by the pipeline below, approved, and then added to the library for the next character.

## 1. Why a rig

Moving a sprite's blobs as rigid pieces did not read as a body moving (user: "인체 아나토미를 고려한 동작 모션 …
각 블롭형태를 그대로 유지하려하지말고 … 도트들을 유동적으로 변경"). The rig poses a character by its joints and
redraws its parts from them, so the torso bends and twists, the shoulders turn round the spine, the knees fold, and a
held weapon is drawn from its own 3D angle.

## 2. The pipeline (every new motion)

Each step is confirmed before the next (12 §0: record each answer in the sheet, verbatim, and commit; no drawing
before the sheet is confirmed; a comparison table with every preview).

1. **Requirements.** Ask per item (form): the motion's purpose, its keys (usually 3 per attack: anticipation,
   strike, follow-through or impact), the prop and how it is held, what the game does in each phase
   (`bossPose`, telegraph / act / recover timings).
2. **Real motion.** Describe a real person doing it, key by key: weight, hips, spine, shoulders, knees, feet, hands
   (a batter's swing, a basketball dunk, an overhead press and throw, a stomp). Write it as the **joint table** in
   the sheet (§4) and get it confirmed.
3. **Rig blobs.** Pose the rig by the table and draw flat-colour blobs (§5). Show the keys as a sheet.
4. **Blob animation.** Play the keys with the speed techniques (§6): rest -> keys -> rest, in-betweens and smear
   frames worked out by the rig. The user judges the motion here, before any paint.
5. **Paint on the rig** (§7): the base's own pixels and colours on the posed parts. Show GIFs on the stage floor,
   frame strips and a zoom of the keys.
6. **Effects** on their own layer (§8), e.g. the swing trail.
7. **Export** the final round folder and manifest (§9) and hand it to the coordinator.

## 3. The rig

Code: `scripts/motion-kit/rig.py` (shared), `scripts/motion-kit/props.py` (3D props). A character keeps its rig
values, joint table and timing in its own file (the ogre: `scripts/motion-kit/characters/ogre_r3_rig.py`).

Rig values (base coords of the approved base, facing right; the near side is screen-left):

| Field | Meaning |
|---|---|
| `pelvis` | the pelvis joint (x, y) |
| `chest_d`, `head_d` | spine length to the chest and to the head centre |
| `head_cells` | the base head's outline relative to its centre (ears included) |
| `sh_ring` | the shoulders on a ring about the spine: `r`, `near` (the near shoulder's angle at rest, 90 = toward the viewer), `h` (height from the chest), `deg_per_px` (twist px -> degrees, 6) |
| `sh_near_r`, `sh_far_r` | pauldron / shoulder blob radii |
| `hip_near`, `hip_far`, `foot_near_x`, `foot_far_x`, `ground` | hips beside the pelvis, the feet on the ground row |
| `leg`, `leg_w` | hip-to-foot length and width (two-bone solve: the knee comes forward when the hip-foot distance is shorter than the leg) |
| `torso_chest`, `torso_pelvis`, `torso_twist` | the torso shape (a tapered body along the spine; with a ring its top follows the shoulders, 1 px inside them) |
| `fist_near_r`, `fist_far_r` | fists about the head's size (user: "손크기도 머리크기에 준하게") |
| `rest`, `hold_draw`, `hold_prop` | the standing pose; what a 'hold' key holds (the base's own weapon), and that as a prop for in-betweens |

A big-mob template gives a starting rig: `rig.rig_from_template(json)`; `python3 scripts/motion-kit/rig.py
<template>.json` draws it in four generic poses. Adjust it to the character's approved base.

## 4. The joint table (per key)

| Field | Meaning |
|---|---|
| `pelvis` (dx, dy) | + down: a crouch, a landing; - up: a jump |
| `spine` (deg) | + forward (the way he faces), - back; the upper body bends about the hip |
| `twist` (px) | + opens the shoulders (near shoulder forward and down), - closes them (a wind-up) |
| `stretch` (px) | squash and stretch: + longer spine and neck (jump, press, wind-up), - squashed (landing, impact) |
| `near`, `far` (dx, lift) | each foot: dx forward, lift above the ground |
| props | `hammer` (grip, H 3D direction, length, lead 'level' / 'overhead', back), `rock` (x, y) + `hands`, or `hold` |

Lessons from the ogre's table (user corrections, 2026-11-26):

- The weapon's weight drives the body: bend into a ground hit, lean back against a weapon held out, knees bend on
  loading and landing, hips sit back as the torso folds ("망치를 바닥에 내려쳤을때 몸이 굽혀지는거 … 무게때문에 몸이
  동작하는 모습").
- A swing is the motion the user names: "횡스윙" is a level side swing round the trunk at waist-to-chest height
  (a baseball swing); overhead-and-down is a slam.
- A slam is a dunk: gather low with the weapon cocked behind the head, high and stretched in the air, then down with
  the hands lower than the body ("손이 몸보다 더 아래쪽에 있어야 확 내려친 느낌").
- A throw of a heavy load: hoist, press overhead and cock it back behind the head, then hurl it with the whole body.
- Feet: a stride is front/back on screen; keep both feet visible; the feet centre stays within 1 px where the pose
  allows.

## 5. Props in 3D (`props.py`)

- **Projection:** x right, y up, z toward the viewer; screen = (x, -y + 0.4 z). Camera and light (top-left) fixed.
- **Hafted weapon:** a T (user: "망지 자루와 망치머리는 ㅜ 형태"): the head is a crossbar across the handle's end and
  is drawn from its own 3D angle every frame ("휘두를땐 각 프레임마다 망치의 형태가 바뀌어야"). The battle-hammer head
  (`hammer_head`): a short block with a flat striking face, a back spike and a top spike; faces lit by their normal.
- **Lead:** the striking face leads the swing: `lead_level` (a level swing about the vertical axis),
  `lead_overhead` (an overhead swing). In-betweens turn the weapon round the body the short way (yaw), pitch straight.
- **Grip:** one hand above the other along the handle ("윗손 아랫손"), the handle showing below the lower hand, between
  the hands and up to the head ("해머 자루 빠졌고" was a correction).
- **Rock / held objects:** a stamp, smeared along its path in smear frames.

## 6. Animation techniques (approved by the user)

| Technique | How |
|---|---|
| Anticipation | the wind-up key held long (350–400 ms) |
| Smear frame | the fastest gap is one 50 ms frame: the weapon or rock repeated along its path ("길게 늘어지는 느낌") |
| Hit-stop | the impact key held (200–300 ms) |
| Ease | other gaps get two in-betweens (70 ms) worked out by the rig |
| Squash and stretch | 1–2 px: stretch on the jump, press and wind-up; squash on landing and impact |
| Follow-through | the motion carries past the hit (the swing wraps round the body) |

Timing lives in the character's file (`TIMING`: per attack, `(key, hold ms, 'ease' | 'smear')`). The swoosh trail is
an effect (§8), not a smear.

## 7. Painting on the rig

Code example: `scripts/motion-kit/characters/ogre_r3_paint.py`.

- **Stamps:** the head and pauldrons are the base's own painted pixels (with their ink), placed on their joints. Snap
  the joint to one pixel before placing a stamp: rounding each cell of a half-pixel joint tore the head into stripes.
- **Torso:** the rig's torso shape filled with the base's clothing pattern (the ogre's tabard: red | blue split at the
  spine, darker lower band and back edge, gold trim, charges, the tail between the legs).
- **Legs:** the two-bone legs in the base's colour bands; the foot row is 3 px of boot colour (colour only, no ink
  under the feet); a deep crouch keeps the hips at least 3 rows above the ground so the short legs never vanish.
- **Shoulders:** on the ring; the one turned away is drawn behind the torso; a shoulder never vanishes (if hidden by
  the torso it comes in front, pushed outward until it shows); the head is drawn over the shoulders, so a shoulder
  never covers the face.
- **Gaps:** cells a pose opens between body parts are closed (up to 2 px, 4 px between upper-body parts; on the hidden
  arm's side with the far shoulder); fists and props stay floating; the space between the legs stays open.
- **Ink:** the template's right/bottom ink, closed again on every finished frame; lone highlights take their base
  tone (shading B).
- **Lint** each key (`lint72.py` with the character's sheet flags). Feet checks that fail because of the pose (a
  lifted foot, a wide stride, an air key) are waived in the sheet by name.

## 8. Effects on their own layer

- The swing trail (user: "스윙할때 해머 경로에 스윙이펙트"): a crescent along the weapon head's path, ≤ 7 px thick,
  white -> ice blue -> grey (12 §5), on the smear frame, fading on the next key; it replaces the flat smear copies on
  that swing.
- Drawn behind the body and the weapon (it shows round them and never covers the head); exported as separate frames
  with their own canvas and the body's feet pivot.

## 9. Export and hand-over

`scripts/motion-kit/characters/ogre_r3_export.py` writes `.superpowers/previews/character-design/final-round<N>/<character>/`:
every frame 1x PNG on transparent, and `manifest.json` with: base, loops (run, idle), each attack's frames (file, ms,
kind key / tween / smear, key name, phase: anticipation / impact / release / follow-through, canvas, feet pivot), the
effect layers, props art, the anchor formula (origin = ((pivot_x + 0.5) / w, (pivot_y + 1 - feet) / h)), lint
waivers, not_use, and what the game must wire. Tell the coordinator the commit and the folder.

## 10. Checklist

- [ ] Requirements asked per item and recorded verbatim in the sheet; the joint table confirmed.
- [ ] Rig values match the approved base; template rig adjusted.
- [ ] Blob keys and blob animation shown and approved before painting.
- [ ] Weight, anatomy and the named motion (swing / slam / throw) as the user means them.
- [ ] Weapon: T head from its 3D angle, face leading, hands one above the other, the handle visible.
- [ ] Speed: anticipation hold, smear frame, hit-stop, eased in-betweens, squash and stretch.
- [ ] Painted: stamps snapped, no gaps between body parts, shoulders never vanish, the face never covered, legs never
      vanish, ink closed, lint clean apart from waived pose checks.
- [ ] Effects on their own layer; exported with the frames and the manifest.

## 11. Library (take from here first)

Use what is here; when nothing fits, ask the user for a new one (made by §2, approved, then added here with its
source).

**Motions** (`scripts/motion-kit/motions.py`, data in `motions.json`; `motions.retarget(rig, name)` gives a rig its keys
and timing; `python3 scripts/motion-kit/motions.py <out> <template>.json ...` plays them on template rigs):

| Motion | Keys | Prop | Source |
|---|---|---|---|
| `stomp` | lift -> highest -> stomp | weapon held level | ogre round 3 (quake) |
| `bat_swing` | load -> contact -> follow-through, a level side swing | hafted weapon | ogre round 3 (hammerSwing) |
| `heavy_throw` | hoist -> overhead, cocked back -> hurl | rock | ogre round 3 (boulder) |
| `dunk_slam` | gather -> air -> slam, hands below the body | hafted weapon | ogre round 3 (slam) |
| `charge` | gather -> lunge <-> drive (looped while rushing) | cleaver tucked | library request, approved 2026-11-26 |
| `roar` | inhale (hands behind) -> roar, arms spread -> shaking hold | empty hands | library request, approved 2026-11-26 |
| `cleave` | raise overhead -> chop (smear) -> into the ground | greatsword | library request, approved 2026-11-26 |

Props are stored relative to the chest joint in spine units, so they follow any rig; body values scale with the
rig's spine.

**Parts** (`scripts/motion-kit/props.py`):

| Part | Function | Notes |
|---|---|---|
| 3/4 projection, solid fill | `proj`, `_fill` | camera a little above, light top-left |
| Battle-hammer head | `hammer_head(end, H, A)` | T across the handle, face block + back spike + top spike |
| Swing lead | `lead_level`, `lead_overhead` | the face leads a level / overhead swing |
| Boulder | `rock()` | faceted warm grey-brown, 16 x 15 |
| Swing trail effect | `trail(points, thick)` | crescent, white -> ice blue -> grey, <= 7 px, its own layer |
| Weapons | `weapon(kind, grip, H, A)`: `greatsword`, `cleaver`, `axe`, `spear`, `staff` | 3D solids (steel, gold, grip, wood); the hands go on `GRIP[kind]` (never on a blade); approved 2026-11-26 |

**Requested for the library** (user form, 2026-11-26): weapons "대검(해골왕), 큰 칼·도끼(오크 족장), 창·지팡이";
motions "돌진(charge), 포효(roar), 내리찍기(cleave)". Each is proposed below, confirmed by the user, then built by §2
(blobs first) and added to the tables above.

Proposal (to confirm):

| Item | Proposal |
|---|---|
| Greatsword | long straight blade 20 px x 3 px (steel `S`/`P`/`#`, a dark fuller line), gold crossguard 7 px (`b`/`A`), dark grip 4 px, gold pommel; a flat blade in 3D: full width seen flat, a 1 px line seen edge-on |
| Cleaver | broad blade 10 x 7 (steel, dark spine on the back edge, light edge band), on a 6 px grip; flat blade in 3D |
| Axe | crescent bit 8 px tall on a 16 px haft (a T like the hammer: the bit across the haft's end), back spike optional |
| Spear | 24 px haft, leaf blade 5 x 3 at the tip, a small collar |
| Staff | 22 px haft, an ornament head 5 x 5 (an orb or a skull, the character's sheet picks) |
| charge | gather (pelvis +2, spine +25, feet -2 / +1, weapon tucked) -> lunge (pelvis +1, spine +35, stretch +1, back foot -3 up 1, front foot +3) -> drive (spine +30, feet swapped +2 / -2 up 2); lunge and drive loop while rushing |
| roar | inhale (spine -15 arched, stretch +2, hands low behind) -> roar (spine +10, head forward, stretch -1, hands spread wide at the sides, feet planted wide) -> hold (the roar key shaking 1 px) |
| cleave | raise (spine -12, stretch +2, weapon cocked overhead behind the head) -> chop (smear) -> impact (spine +30, hands low in front, the blade into the ground in front) |

Proposals confirmed (2026-11-26): "확정, 만들어" — built blobs first, shown, then added to the library when approved.
Blob review 1 (2026-11-26): "내려찍기할때 대검인데 칼날에 손이 위치해있음. 포효 할때 몸통에 가려져야할 손이 몸통위에
있어." — hands sit on each weapon's grip section (a greatsword's short grip: both hands close together below the
guard; a long haft: spread along it), never on a blade; a hand on the far side of the body is drawn behind the
torso (both hands when they are behind the back), not over it.
Approved and added to the library (2026-11-26): "승인, 라이브러리에 추가" — the five weapons and charge, roar, cleave
(commit 75fed78).

The rig itself (`rig.py`: joints, shoulder ring, two-bone legs, in-betweens, timing, smear, squash and stretch) and a
template's starting rig (`rig.rig_from_template`) are shared too. Character-specific pieces (the ogre's tabard,
pauldron and fist stamps) stay in the character's files.

## Related

[12 asset requirements](12-asset-requirements.md) (§0 work rules, §5 effects, §7 motion, §7.3a summary) ·
[13 character sheets](13-character-sheets.md) (the ogre's round 3 record) · [10 character design](10-character-design.md)
