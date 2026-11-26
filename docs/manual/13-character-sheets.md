# 13 — Character sheets (per-character custom requirements)

The shared rules (base proportions, leg rule, faces in general, monster style, the motion pipeline and its gates)
are in [12-asset-requirements.md](12-asset-requirements.md) and [10-character-design.md](10-character-design.md)
§11. This page holds only what belongs to **one** character: its headgear, signature features, colours, items and
the pixels its spec file needs. A new character (archer, mage, a new monster…) gets its own sheet here, filled
from the template at the bottom. Nothing on this page is a rule for other characters.

Work rules (12 §0): every correction or decision the user gives in chat is written into the character's sheet at
once, with the date and the user's words verbatim, and committed. Nothing is drawn before the sheet is confirmed.
Death is the same for everyone and is not part of any sheet: no death frames, the 0x72 death look (12 §5).

## Knight (player) — approved base, round 1

Base: the user's armless knight (Piskel, third pass). Grid: 10 §11 and `scripts/motion-kit/characters/knight.json`.

- **Headgear frames the face.** This is the knight's design, not a general rule.
  - The helmet casts a shadow row (skin-shadow `%`) under the brim, plus a shadow column at the back.
  - Lit skin `f` shows only in the lower middle.
  - Two lit cheek-guard columns at the back, one shaded column at the front.
  - The gold brim dips one row on the front half.
  - A steel gorget hides the chin.
- **Helmet.**
  - A crest curls back (`j` `k` `y`, gold `B`/`3` tip).
  - The dome is lit top-left in one highlight block (`c` `S`) and shaded right (`P` `4` `t`).
  - The brim is gold `b`, darkening to `3` `A`.
  - Not a grey-painted full-face helmet. Wings, if ever added, stay small.
- **Body.** Navy collar `w` as wide as the gorget. Red tunic `j k y`. Belt with gold studs `b W`. Skirt.
- **Ramps.** Steel `c S P 4/t`; skin `f h %` + blush `0`; red `j k y`; gold `B b 3 A`; navy `w`; legs `P` / `4`,
  feet `S` / `P`.
- **Spec pixels.** Hurt: back eye squeezed (`%` at (7,8), ink at (6,9) and (7,9)). Shut: front eye (11,9).
- **Item: sword** (from the user's earlier drawing; for the weapon item, not the sprite).
  - A 5 px vertical gold guard.
  - A 3-row blade (`c` / `S` / `P`), each row 1 px shorter than the one above.

## Goblin (small mob) — round 1

Built by `scripts/motion-kit/small_monsters.py` (16×16, the 0x72 style).

- Flat skull with a head-body blob. Skin ramp `l` / `Q` (#4ba747 / #3d734f, the 0x72 frog/slug ramp; the orc ramp
  vanished on the dark-green forest floor — user pick A, 2026-11-26). Dark tone on the back column and lower band.
- One back ear, short and tapered, with no tip sticking out. The front ear is hidden in 3/4.
- A 1 px nose poke at the front. Two 2×2 eyes. Two 1 px tusks `c` and no mouth line.
- No weapon and no loincloth: a red band read as a mouth.

## Skeleton (small mob) — round 1

Built by `scripts/motion-kit/small_monsters.py`.

- Keyhole skull: a wide cranium over a narrow jaw. Bone ramp `c` / `D`.
- Two equal 2×2 sockets and a 1 px nose hole. No teeth.
- A neck pixel, then 1 row of ribs and a pelvis row. Thin legs. No weapon.

## Bosses

Custom notes are in 10 §7.1 and the fortress/dungeon/hell hand-over notes:

- **Ogre.** Full sheet below (round 2).
- **Skeleton king.** Bone spears: one thin spear per cell, with joints. A bone hand has 3 fingers.
  Face and gear: 3/4 evil face with big sockets, a thin jaw and the keyhole silhouette. A crown sits properly
  on the head. A non-childish cape. A long decorated greatsword. One hand when summoning. Shown at ×2.
- **Big demon.** A straight, long flame breath. Leap and summon poses.

## Ogre (fortress boss) — round 2 requirements (user form; requirements confirmed 2026-11-26, base sprite not approved yet)

Design source: the user's AI reference image (front view, kept as a design source only). Requirements from the
user's form answers, confirmed before drawing.

- **Kind:** boss. View: **3/4, facing right**, like every existing boss (flipped by movement).
- **Size:** the same as the old ogre, measured.
  - The figure is 26–27 rows tall in a 36-row canvas (the old ogre's body is 26 rows; its hammer used the top).
  - Head ≈ 46 % (12 of 26), as in 10 §5.
  - `ENEMY_ART` scale ×2, radius 20.
  - The canvas grows sideways only, for the hammer: 58×36 with the feet centred, so a flip does not jump (10 §5).
- **Lint:** `lint72.py ogre.json --canvas 58x36 --accents 3 --skin YZl`.
  - 3 accent ramps (red, blue, gold) by this sheet.
- **Detail:** medium (between the 0x72 bosses and the reference).
- **Shading:** option B: up to 3 tones per material (base, dark, light band ≥ 2 px). No dithering, no gradient.
  Rendering: `#222222` outline, flat fills, 0x72 palette.
- **From the reference:**
  - Bald green head, pointed ears, tusks.
  - Dark iron armour, big pauldrons.
  - Red | blue tabard, gold trim, lion and chevron charges (simplified to a few gold pixels each).
  - Spiked hammer.
  - Knee guards and boots.
- **Not taken:**
  - Heavy brows and angry eyes were not picked, so the face uses the standard eyes.
  - Bracers and straps are dropped, since there are no arms.
- **Arms:** none. Floating fists only.
- **Hammer:** held in both fists, slanted across the front of the body.
  - The head is bigger than the ogre's head.
  - The head sits low at the back (left, when facing right). The handle rises toward the front.
- **Colours:**
  - Skin: reference olive.
  - Armour: dark iron.
  - Tabard: red | blue + gold.
- **Legs and feet:** the leg rule (12 §3).
  - No rounded, cut-out part shapes, and no separate knee or boot blobs.
  - 2 rows below the body, 3 px each: a knee guard row, then a boot row, told apart by colour only.
  - No foot shape, no toe, no ink under the feet.
- **Poses (after the base is approved; notes kept from the old ogre, round 1):**
  - A hexagonal boulder.
  - A big hammer head that grows mid-swing.
  - The old note "darker legs" is replaced by the leg rule above.
- **Review notes:**
  - Round 1 (v5–v12) was rejected: it was drawn without asking, and the front view was wrong.
  - Round 2: the base `ogre_r2` passes lint and was shown with the comparison table (figure 28 rows against the
    sheet's 26–27; hammer nearly flat; lion hidden by the handle; front fist touches the pauldron; iron blends on
    the fortress floor). **On hold** (user 2026-11-26, "템플릿 나온 뒤 다시"): the ogre is remade on the big-mob
    blob template below. Handoff: [13a](13a-character-handoff.md).

### Ogre round 3 — on the bulky template (requirements in progress, 2026-11-26)

Started by the user: "오거 시작". The ogre is remade on `big_bulky` (run v2 + idle). Where these answers differ from
round 2 above, they win.

| Question | Answer (verbatim) |
|---|---|
| Hammer grip | "두 주먹 앞으로 모음" — both fists come to the front of the body and hold the handle slanted (as round 2); the template's fist positions change for this |
| Legs | "5행 + 색 띠" — the template's 5-row cylinders with colour bands: trousers on top, knee guard in the middle, boot at the bottom, told apart by colour only |
| Ink | "템플릿 잉크 그대로" — the template's ink (the user's, right and bottom), no ink on the lit left side |
| Head size | "템플릿 그대로" — the bulky head (9 rows, ≈ 35 %), with ears and tusks added |
| Features kept from the reference | "대머리 초록·뾰족 귀·엄니, 큰 어깨갑옷, 빨강\|파랑 망토 + 금테, 가시 해머" — all four |
| Iron on the grey fortress floor | "푸른빛 쇠" — the 0x72 blue steel ramp (`P` #7b8994 / `#` #414859 family) instead of dark iron |
| Canvas | "해머만큼 넓힘" — widen sideways only as far as the hammer reaches, feet centred |
| Hammer in the run | "몸과 같이만" — both fists and the hammer move only with the upper body (bob), no swing |
| Hammer slant and size | "옛 시트대로" — head low at the back (left), handle rising toward the front, head bigger than the ogre's head, spiked |

Kept from round 2 unless replaced above: 3/4 facing right; boss scale ×2, radius 20; shading B (≤ 3 tones per
material, light band ≥ 2 px, no dithering); 0x72 palette; light from the top-left; olive skin; standard 2×2 eyes,
white tusks; red | blue tabard with gold trim and a few gold pixels for the lion and chevron; no arms, no bracers;
lint `--accents 3 --skin YZl` plus the template's `--legs 5 --ink rb`.

Confirmed (2026-11-26): "확정해서 일단 한컷만 그려봐. 내가 픽스켈로 다시 조정해서 제공해줄게." — one base cut is drawn
from this sheet and handed over as a `.piskel`; the user adjusts it in Piskel and sends it back.

User edit 1 of the round-3 cut (2026-11-26, Piskel screenshot `ogre_r3/user_ogre_r3_edit1.png`): "이런 느낌을
원함. 내가 만든 블랍 픽셀을 그대로 욱여 넣지 말고 조금씩 변형을 줘. 손크기도 머리크기에 준하게 크게 강조하고."
- The user's edit is the ogre's look; it wins over the cut.
- The template is a guide, not pixels to paste: each mob's head, shoulders, torso and fists are reshaped a little
  for that mob (also a shared rule in the template section).
- Fists are big, close to the head's size, and stand out.

Answers on edit 1 (form, 2026-11-26):

| Question | Answer (verbatim) |
|---|---|
| Eyes | "눈은 생략하고 음영으로 눈부분을 인상을 찌푸린것처럼한거야. 흰점은 이빨임." — no eyes: the eye area is a frowning brow in shading; the two white pixels are teeth. Lint skips the pupil check for the ogre |
| Near leg narrowing on the last row | "발가락이 아니라 다리를 구부린 모양임." — a bent leg, kept; lint skips the toe check for the ogre |
| Missing right/bottom ink | "자루끝만." — ink added right of the handle's end cap only; the far thigh stays as drawn |

The ogre's base grid is the user's edit 1 read cell by cell plus the handle-end ink:
`scripts/motion-kit/characters/ogre_r3_user1.json` (53×36), lint `--canvas 53x36 --accents 3 --skin YZl --legs 5
--ink rb --skip eyes,toe --allow-ink '29,33'` (29,33 = the far thigh the user kept without ink).

**Ogre base approved** (2026-11-26): "확정, 동작 진행" — `scripts/motion-kit/characters/ogre_r3_user1.json`. Next: the
bulky template's run v2 + idle 4 on it (hammer and fists move with the upper body only, hip fixed).
Then (2026-11-26): "어디까지나 블랍템플릿은 기본인거고, 그걸 그대로 적용하려하지마. 어느정도는 계산이 필요해,." — the
template's motion is the starting point, not frame offsets to copy: the ogre's own numbers are worked out from its
body (leg gap and the tabard tail between the legs, hammer weight and ground clearance, where the fists grip) and
written here before the frames are made.

**Ogre run 4 + idle 4 approved** (2026-11-26): "승인" — `scripts/motion-kit/characters/ogre_r3_motion.py` (commit
0725e92). Next: the attack poses (quake, swing_up / swing / swing_end, lift, slam; hexagonal boulder; the hammer head
grows mid-swing), requirements asked first.

### Ogre round 3 — attack poses (requirements in progress, 2026-11-26)

Started by the user: "공격 포즈 시작". Reference: the old poses (`ogre_r3/old_ogre_poses.png`).

| Question | Answer (verbatim) |
|---|---|
| Still frames or animations | "짧은 애니로" — each attack pose is a short animation, not one held frame; the game side needs wiring (coordinator) |
| quake | "한발 들어 밟기" — lift one foot and stomp, as the old pose |
| Swing (swingUp / swing / swingEnd) | "신규 포즈 도트 진행해야함. 망치를 든 양 손과 함께 멀리 보내서 스윙하듯. 야구배트로 공을 치는 동작처럼." — new pixel poses: both fists with the hammer sent far out, a full swing like a baseball bat hitting a ball |
| lift (boulder) | "해머는 숨기고 양손을 머리위로 들어서 바위를 들어 던지는느낌으로. 밀리터리프레스 느낌으로 들어올려서 냅다 내리 꽃는 느낌이 중요함" — the hammer is hidden; both hands push the rock overhead like a military press, then slam it down hard: the press-up and the hurl down are what matter |
| Frames | "키 3장씩. 필요한 동작은 내가 확인후 추가요청하겠음" — 3 keys per attack; the user asks for more after checking |
| slam | "웅크리고 해머 머리 위" — crouch with the hammer raised overhead in both fists |
| Rock | "육각형 회색 돌 새로" — a new hexagonal grey stone, in the pose and for the thrown rock art too |
| Workflow | "전부 그린 뒤 한번에" — all keys drawn, then shown together |

Plan from these answers (to confirm before drawing):

- **quake** (3): weight back + near foot lifted → foot at its highest, body leaning back → stomp down, body dropped
  1 px, hammer held in front throughout.
- **hammerSwing** (3, = swingUp / swing / swingEnd): wind-up with the hammer and both fists pulled far back (left),
  body twisted back → the hit: both fists and the hammer sent far out front (right), arms' reach shown by the fists
  only (no arms), hammer head level like a bat meeting a ball → follow-through: hammer carried on round and up
  behind the front shoulder.
- **boulder** (3, = lift): hammer hidden; both fists low gripping the rock → military press: rock overhead, fists
  above the head → the hurl: rock driven forward and down, body bent forward. The rock leaves the hands after this
  key (the thrown rock art takes over).
- **slam** (3): crouch, hammer overhead in both fists (the slam's tracking) → in the air (the game's jump; may reuse
  the run frame) → impact: hammer head on the ground in front, body low.
- Rock: hexagonal grey stone in the 0x72 grey-blue steel ramp (`S`/`P`/`#`), the only grey ramp the 0x72 palette has
  above #545454; thrown, embedded and crumble frames redrawn after the poses.
- Canvas: each key grows sideways or upward only as far as the hammer or rock reaches, feet centred; the manifest
  gives each frame's canvas and feet pivot.
- No swing smear in the frames (the game draws `fx_hammer_swing`) unless the user asks.

Confirmed (2026-11-26): "확정, 그려". Also relayed by the coordinator from the user's chat there: "캐릭터 개선은 일단
진행" (2026-11-26), as go-ahead for the same plan. The 12 keys (commit dca9841) still wait for the user's review.

Review of the 12 keys, 1 (2026-11-26): "일단 망치 부터 휘두르는 각도에 맞춰 변경이 필요함. 망지 자루와 망치머리는 ㅜ
형태잖아. 이걸 명심해두고 있어야함." — the hammer is a T: the head is a crossbar across the end of the handle, so it
turns with the handle at every swing angle (not one head stamp pasted at every angle). Fix the hammer first.
Then: "기본 idle 상태에선 망치의 앞부분이 더 많이보이고 측면이 조금 보이는 상황인거고, 휘두를땐 각 프레임마다 망치의
형태가 바뀌어야겠지?" — the head is a 3D block: at rest (the base) we see mostly its striking face and a little of
its side; in a swing its outline changes every frame with the angle it is seen at (face, side, top), so each key
draws the head from its own 3D orientation.
Reference (2026-11-26): "swing.gif 파일 폴더루트에서 찾아봐." — `~/projects/swing.gif` (26 frames, 100 ms; copy in
`ogre_r3/reference_swing.gif`), a hammer swing used as a motion reference only (its character and style are not
taken). What it shows: the handle stays straight; the head is always across the handle's end; seen side-on it is the
T crossbar, seen end-on it is the square striking face, between those it is foreshortened; on the wide swings a
smear arc trails the head.
Rock (2026-11-26): "그리고 내가 원하는 바위는 이런모습임" with a reference image (a pixel-art boulder; design reference
only). It replaces "육각형 회색 돌": a roundish, faceted boulder, not a hexagon; warm grey-brown, not blue-grey; flat
facets lit from the top-left (light facets top-left, mid in the middle, dark facets bottom-right); thin dark cracks
across the facets; the outline darkest on the bottom-right. Colours: 0x72 `o` #aa8d7a light, `n` #775c55 mid,
`q` #483b3a dark (cracks in `q`), so the lift keys carry a 4th material; lint gets `--material onq` for them.
Review 2 (2026-11-26): "해머 모양은 직사각형이 아닌 gif 처럼 배틀해머 모양이고 휘두르는것도 머리위로 내려치는건 slam
스윙은 야구배트 휘두르듯이임" — the head is a battle hammer as in the GIF, not a box: a short block with a flat
striking face on one side, a spike on the other side, a small spike on top. Overhead-and-down belongs to slam only;
hammerSwing is a level baseball-bat swing around the body (wind-up behind at shoulder height, hit level in front,
follow-through carried round in front of the body), the face leading the swing.
Then: "슬램 동작에서도 손을 양손으로 잡진 않을거고 윗손 아랫손처럼 잡지 않나?" — the fists grip the handle one above
the other along it (a lower hand at the handle's end and an upper hand further up), never side by side; this holds
for every hammer key.
Then: "스윙할때 하체 도트도 다시 계산해서 그려줘. 그리고 슬램 동작도 덩크슬램 모션을 생각하고 그려주면 좋겠어." —
the swing's legs are worked out for a bat swing (load on the back leg -> stride and plant the front foot, back leg
driving -> weight through onto the front leg, back foot pivoting round), and the slam follows a basketball dunk
(gather low with the hammer cocked behind the head -> high in the air, stretched, hammer up and back -> slammed down
in front on landing, crouched).
Then: "스윙 모습에 해머 자루 빠졌고, 슬램동작에서도 마찬가지 해머 자루가 빠짐. 그리고 슬램동작에 워해머 머리가 너무
짧뚱해보임" — the handle must show: longer, with a pommel below the lower hand, a stretch between the hands and a
clear length up to the head; the war-hammer head is longer and slimmer (a smaller face, a longer block and spike),
in every hammer key.
Then: "스윙 자세도 해머가 짧아보이고, 몸통이나 하체 모션이 어색함. 실제 사람의 모션을 생각해보고 적용해주면 좋겠음" —
the swing goes through the motion pipeline (12 §7.1): a real batter's swing, cut by cut, first; then the keys.

Real bat swing for the ogre (he faces right, the hit goes right; the near leg is the back leg):

| Key | Feet and legs | Hips and torso | Shoulders | Hands and hammer |
|---|---|---|---|---|
| swingUp (load) | weight on the back leg, back knee bent (foot 2 px back); front foot lifted 2 rows, 1 px forward | body 1 px lower, upper body leaning back 2 px | closed: near shoulder pulled back 2 px, far shoulder up 1 | high at the back shoulder; hammer cocked up and back ~45° |
| swing (contact) | front foot planted 4 px forward, front leg braced; back leg bent, foot 2 px back | hips open, body 1 px lower, upper body 1 px forward | near shoulder swung forward 3 px, far shoulder back and up 1 | out in front at chest height, hammer level and long, face leading |
| swingEnd (follow-through) | weight on the front leg (3 px forward); back foot pivoted on its toe, 1 px forward, 1 row up | rising, upper body 1 px forward | fully round: near shoulder 4 px forward and up 1, far shoulder up 2 behind | high by the front shoulder; hammer wrapped round behind it |

Handles are drawn longer (the user: the hammer looked short).
Then: "망치를 바닥에 내려쳤을때 몸이 굽혀지는거나 다리를 굽히는동작이나, 스윙을 할때 무게때문에 몸이 동작하는 모습등을
고려해줘야지." — the hammer's weight drives the body in every attack key: the upper body bends about the hip (forward
into a ground hit, back to counter a hammer held out or behind), the knees bend on loading and landing, the hips sit
back as the torso folds. Bend per key (degrees, + forward): quake lift -10 / top -10 / stomp +12; swing load -12 /
contact -6 (leaning back against the hammer out front) / follow-through +15 (pulled round); lift grab +25 (squat) /
press -6 / hurl +30; slam gather +15 / air -12 / impact +32, knees deep.
Then: "인체 아나토미를 고려한 동작 모션을 생각해주고, 각 블롭형태를 그대로 유지하려하지말고 초기 idle 상태에서
인체아나토미를 고려한 모션에 맞게 도트들을 유동적으로 변경해줘야지." — moving the base's blobs as rigid pieces is not
enough: each key starts from an anatomical pose (pelvis, spine, chest, neck, head, shoulders, hands, hips, knees,
ankles) and the base's pixels are reshaped to fit it (torso bending and twisting, legs bending at the knee, shoulders
rolling), keeping the base's look.
Method answers (form, 2026-11-26): "관절 리그 + 블롭 먼저" — a joint rig on the ogre; each key posed by real joint
angles; torso and legs redrawn to the pose; the keys shown as flat-colour blobs first and painted only after the
motion is approved. "내가 표로 제안" (the user's pick: I propose the joint table, the user checks it, then I draw).

Rig (base coords, the approved base 53×36, he faces right): pelvis (26.5, 30); chest (27, 22), so the spine is 8 px;
head centre (28, 14), neck 4 px above the chest; shoulders near (20, 17) / far (35, 16); hips near (23.5, 31) / far
(30, 31); knees 2 px below the hips; feet on row 35. Legs are 5 px, so a knee bend shows as the foot moving and
the leg folding; the torso bends at the pelvis and twists about the spine (the twist shows as the shoulders sliding
in opposite directions).

Proposed joint table (to check before drawing). Angles in degrees: spine + forward / - back from upright; knee 0 =
straight; pelvis and feet in px (+ down / + forward); twist in px of near-shoulder travel (+ forward, the far
shoulder moves the other way).

| Key | Pelvis | Spine | Twist | Near leg (back) | Far leg (front) | Hands, hammer or rock |
|---|---|---|---|---|---|---|
| quake f0 lift | 0 | -10 | 0 | knee 90, foot up 3, back 1 | knee 15, planted | at the chest, hammer level, head low behind |
| quake f1 top | -1 | -12 | 0 | thigh up: knee 4 px up, shin hanging, foot up 5 | knee 10, planted | a little higher |
| quake f2 stomp | +2 | +12 | 0 | knee 30, foot slammed down 1 forward | knee 30 | pushed down with the stomp |
| swing load | +1 | -12 | -2 (closed) | knee 30, foot 2 back, weight on it | knee 20, foot up 2, 1 forward | high at the back shoulder; hammer cocked up-back 45 deg |
| swing contact | +1 | -6 (leaning back against the hammer) | +3 (open) | knee 30, heel up, foot 2 back | knee 0 (braced), foot 4 forward | out front at chest height; hammer level and long |
| swing follow | 0 | +15 (pulled round) | +4 | knee 40, on the toe, foot 1 forward, up 1 | knee 10, foot 3 forward, weight on it | high by the front shoulder; hammer wrapped behind it |
| lift grab | +3 (squat) | +25 | 0 | knee 70 | knee 70 | low at the rock's sides, rock on the ground line in front |
| lift press | 0 | -6 (tall, arched) | 0 | knee 0 | knee 0 | straight up, rock overhead |
| lift hurl | +2 | +30 | +2 | knee 10, extended back 2 | knee 30, step 2 forward | forward and down, rock leaving in front |
| slam gather | +3 | +15 | 0 | knee 70, foot 1 back | knee 70, foot 1 forward | beside the head, hammer cocked behind the head |
| slam air | -6 (feet up 3) | -12 (arched) | 0 | knee 20 | knee 20 | overhead and back, hammer up |
| slam impact | +3 | +32 | 0 | knee 70, foot 3 back | knee 70, foot 3 forward | low in front, hammer face on the ground |

Joint table confirmed (2026-11-26): "확정, 블롭 그려".
Then (2026-11-26): "관절리그를 만든상태로 애니메이션 모션을 보고 색칠을하면될거같은데" — the rig's blob keys are played
as animations (keys with in-betweens worked out by the rig) to judge the motion; painting starts once the motion is
approved.
Blob animation review (2026-11-26): "스윙은 머리위로 스윙이 아니라 몸통 옆으로 가로로 횡스윙을 말한거임. 돌도 던지는거면
무거운 짐을 머리위로 들어서 힘껏 던지는느낌이 나야함. 슬램의 경우는 손이 몸보다 더 아래쪽에 있어야 확 내려친 느낌이
날듯 야구 횡스윙 모션을 생각하면됨" —
- hammerSwing: a level side swing past the trunk (a baseball swing), the hammer at waist-to-chest height in every
  frame, never above the head; in-betweens turn it round the body on that level.
- boulder: a heavy load: hoisted from low, pressed overhead and cocked back behind the head, then thrown hard
  forward with the whole body.
- slam: at impact the hands are lower than the body (below the pelvis), the body bent over them.
Applied to the joint table: swing hands at waist-to-chest height, hammer pitch about 0 (load: pointing back, slightly
away; contact: forward and toward the viewer; follow-through: round to the far side), in-betweens turn the hammer
about the vertical axis the short way; boulder press: spine -15, rock cocked back behind the head, throw: spine +30,
front foot 3 forward, rock released in front at head height; slam impact: pelvis +4, spine +45, hands under the
shoulders at hip height, hammer face on the ground row in front.
Speed (2026-11-26): "뭔가 속도감이 느껴지려면 길게 늘어지는 느낌이라던지 이런게 들어가야할거같은데.. 애니메이션
기법에도 있지 않아?" — picked (form): "스미어 프레임, 타이밍 (예비 길게, 타격 빠르게), 몸 늘이기·찌그러뜨리기":
- smear frame: the fastest in-between draws the hammer (or the rock) stretched along its path in one frame;
- timing: the anticipation key held long, the strike in one fast smear frame (50 ms), the impact key held as a
  hit-stop, then an eased recovery;
- squash and stretch: the body stretches 1-2 px on the jump, the press and the wind-up, and squashes 1-2 px on the
  landing and the impacts.
The swoosh arc was not picked: the game's `fx_hammer_swing` stays the trail.
Painted review 1 (2026-11-26): "gif 애니메이션 보면 마지막프레임에 세로줄이 죽죽 그어져있는데 이거 수정 필요하고,
프레임별로 다리나 어께부분에 빈공간 생기는거 이런거 수정 필요." — the stamps (head, pauldrons) are snapped to one
pixel before placing (the stripes were half-pixel joints rounding cell by cell), and gaps a pose opens between body
parts (pauldron off the torso, hip off the leg) are closed with the nearer part; fists and props stay floating and
the space between the legs stays open.
Painted review 2 (2026-11-26): "헤머 스윙 숨겨진어깨 쪽 빈공간 있음. 스윙할때 해머 경로에 스윙이펙트를 넣어주는게
좋을거같음." — the gap on the hidden (far) shoulder side closes further (up to 4 px between upper-body parts, filled
with the far shoulder); the hammerSwing gets a swing effect along the hammer head's path: a crescent trail on the
smear frame and a fading one on the next key (white -> ice blue -> grey, at most 7 px thick, 12 §5), kept as a
separate effect layer (exported apart from the body frames) and drawn behind the body in the previews.
Painted review 3 (2026-11-26): "해머 스윙 할때 오른쪽 어깨위치가 그대로 유지되면서 빈공간만 채우니까 애니메이션이
이상해. 휘둘러서 몸이 움직일때 왼쪽 어깨가 오거 얼굴을 절반이상 가려" — the twist turns the shoulders round the spine:
both shoulders sit on a ring about the spine (3/4 view), the twist rotates the ring, so the near shoulder comes
forward and down while the far shoulder goes back and up behind the torso (and the other way on the wind-up); the
shoulder away from the viewer is drawn behind the torso, and the torso's top follows the shoulders. The head is
drawn over the shoulders, so a shoulder never covers the face.
Then: "어께가 사라져버리는데?" — a shoulder turned away must never vanish: the ring turns less (6 degrees per twist px,
24 at most) and the torso's top stays 1 px inside the shoulders, so the back pauldron always shows past the torso
edge.

**Ogre attack keys approved, painted** (2026-11-26): "괜찮아, 승인" — `scripts/motion-kit/characters/ogre_r3_paint.py`
(commit facf92d): quake, hammerSwing (with the swing-effect layer), boulder, slam, keys and in-betweens. Lint
waivers for these keys by pose (not drawing errors): a foot lifted (quake f0/f1, swingUp, swingEnd) fails "two feet"
and "feet centred"; the wide stride (swing) fails "feet centred"; the slam's air key has its feet off the ground.
Next: the thrown, embedded and crumbling rock in the new look, then the final-round folder and manifest.
**Rock art approved** (2026-11-26): "승인, manifest 진행" — `scripts/motion-kit/characters/ogre_r3_rock.py` (commit
93f4d85): ogre_boulder_tilt_0..4 (24x22), ogre_boulder_embedded and ogre_boulder_crumble_0..3 (36x32), the current
slots and canvases; the rock is the lift keys' 16x15 boulder. Next: final-round 2 folder + manifest for the developer.

**Blob animations approved** (2026-11-26): "그래 이런걸 원했어." (rig blob keys + smear, timing, squash and stretch,
commit b5d72a1). Next: painting the keys on the rig.

## Big-mob blob template — requirements (confirmed 2026-11-26)

A per-type silhouette template made of part blobs (12 §11). Confirmed by the user, "확정, 그려" (2026-11-26),
including the draft plan below.

User answers (form, 2026-11-26):

| Question | Answer (verbatim) |
|---|---|
| Which mobs share it | "오거 하나로 시작" — build it on the ogre first, widen to other bosses once confirmed |
| Base size and scale | "몸 26행, 표시 ×2 통일" — body 26 rows (the old ogre), canvas 36 tall, wider only for the weapon, every big mob shown at ×2 |
| Body types | "2종 (덩치형 + 마른형)" — a bulky type and a lean type |
| Ogre `ogre_r2` | "템플릿 나온 뒤 다시" — r2 is on hold; the ogre is remade on the template's blobs |
| Blob parts | "기본 6개 + 어깨 2개" — head, torso, front fist, back fist, front leg, back leg, front shoulder, back shoulder. Ears, horns, crowns, capes and weapons are per-character attachment blobs |
| Head ratio and place | "체형별로 다르게" — bulky: small head sunk between the shoulders (≈ 38 %, 10 of 26 rows); lean: bigger head with the neck showing (≈ 46 %, 12 of 26) |
| Shared motions | "달리기 4 + 대기 4" — run 4 (0x72 walker) and idle 4 in the template; attack poses stay in each boss's sheet; wiring the idle is the coordinator's call |
| Who makes the blob | "기본 안 먼저 만들어주면 내가 조정하고 네가 다시 수정하는 식으로" — I draw a base draft, the user adjusts it, I revise from the user's edit |
| How the user edits (2026-11-26) | "피스켈로 내가 찍어서 다시 프로포션이랑 제안할게. 만들어서 파인더에 띄워봐." — the draft is handed over as a `.piskel` file (1 frame, guide colours) for the user to edit in Piskel; the user sends back proportions and proposals. An exception to "no `.piskel` in the process" (13a §2) for the user's own edits only |

User edit 1 (2026-11-26): "덩치 프로포션임" — the user's own Piskel drawing of the bulky proportion (screenshot
`blob_templates/user_bulky_1_screenshot.png`). The user's drawing wins over the draft below. Read at ~18.4 px per
cell; the screenshot is cropped to 29 of 40 columns. It is the whole figure, legs to the end (user: "방금 줬던게
다리끝까지 나온 전체 그림임. 다리는 원통형으로 하기로 했었잖아." — I wrongly read it as cut at the bottom). What it
shows:

- Head 9 rows, about half of it above the shoulders (sunk 5 rows between them).
- Torso an inverted trapezoid: wide under the shoulders, narrowing to 8 px at the hips.
- Shoulders big blocks on both sides at head height; fists clearly apart from the torso (1–2 px gap), level with
  the lower torso.
- The light (front) parts are on screen-left, the dark (back) parts on screen-right; the head leans right.
- No ink between parts; parts touch directly.
- The legs are plain cylinders (as already decided: no foot shape, no toe), 5 rows under the hips, the near leg
  wider at the hip and slanting. Feet are the last row.

Answers on edit 1 (form, 2026-11-26):

| Question | Answer (verbatim) |
|---|---|
| Light parts on screen-left = near side? | "맞아, 왼쪽이 가까운 쪽" — near (light) = screen-left, far (dark) = screen-right, as the knight; this replaces the draft's "front = screen right" |
| Ink in the template blob | ~~"파트 사이까지 잊크"~~ replaced the same day: "각 섹션별로 잉크라인이 들어가면 어색할거같아서. 외곽 실루엣은 잉크로. 나머지는 음영으로 분리 되면 좋을거같긴함" — `#222222` ink on the outer silhouette only; parts inside are told apart by shading (a darker tone on the edge of the part behind), never by ink lines. The user draws flat part colours without ink; the outer ink is added outside the colours |
| Leg length on big mobs | "큰 몹은 길게" — big-mob exception to the 2-row leg rule; the row count follows the user's drawing. Feet stay a colour change, no ink under them |

Answers on the inked edit 1 (form, 2026-11-26):

| Question | Answer (verbatim) |
|---|---|
| The outer ink closes the 2 px gap between fist and torso | "틈 1px 더 벌리기" — each fist moves 1 px outward, so a clear 1 px gap stays between the fist's ink and the torso's ink |
| The far leg narrows from 3 to 2 px on the last row (reads as a rounded end) | "2px로 가늘게" — the far leg's lower 3 rows are a straight 2 px cylinder |

**Base blob approved** (2026-11-26): "승인, 동작 진행" — `big_bulky` from the user's edit 1 plus the answers above
(`scripts/motion-kit/blob_template.py`, commit 7c1674e). Next: its run 4 + idle 4, requirements asked first.

Motion answers (form, 2026-11-26):

| Question | Answer (verbatim) |
|---|---|
| Run 4 style | "0x72 걷기 방식" — the 0x72 walker (12 §7.2): rigid upper body bobs, the legs change stride; no sideways head travel |
| Fists in the run | "다리와 반대로 흔들기" — each fist swings opposite to its leg, 1 px |
| Idle 4 | "어깨 들썩임" — breathing sinks (never stretches up) and the shoulders rise and fall 1 px |
| Timing | "달리기 150 / 대기 200" — run 150 ms per frame, idle 200 ms |

Slim type, user edit 1 (2026-11-26): "이건 슬림형 몹 블랍" — the user's own Piskel drawing of the lean type
(`blob_templates/user_slim_1_screenshot.png`, read at ~18.5 px per cell). The user's drawing wins over the
"≈ 46 % head" estimate above. What it shows:

- Head 7 rows, small, sitting right of centre on a short neck gap; figure 29 rows from head top to feet.
- Torso a tall narrow box (8 px), near shoulder a big block on the left, far shoulder a thin strip on the right.
- Fists hang beside the lower torso with a 2–3 px gap; the near fist has an ink pixel on top.
- Legs 6 rows, plain cylinders: near leg 3 px then 2 px, far leg 2–3 px.
- **Ink is drawn inside the figure**: between head and torso, near shoulder and torso, torso and the far parts, under
  the torso, and on the right edge of the fists and the far leg; no ink on the left (lit) edges.

Slim answers (form, 2026-11-26):

| Question | Answer (verbatim) |
|---|---|
| Ink on the slim type | "오른쪽·아래만 잉크" — the option read "ink only on the edges away from the light (right and bottom), for both body types". So the bulky type changes too: no ink on the left/top (lit) edges. Internal edges: "A 바깥만" (form with renders A/B, `blob_templates/ink_options_AB.png`) — ink only on the right and bottom sides of the outer silhouette, added outside the colours; parts inside are split by shading; the ink the user drew inside the slim figure is replaced by the neighbouring part |
| Slim height | "29행 그대로" — the lean type is 29 rows head top to feet; the 26-row body is the bulky type's |

**Templates are a guide, not pixels to paste** (2026-11-26, ogre review): "내가 만든 블랍 픽셀을 그대로 욱여 넣지 말고
조금씩 변형을 줘. 손크기도 머리크기에 준하게 크게 강조하고." — each mob reshapes the blob a little (head, shoulders,
torso, fists), and big mobs' fists are about the size of the head.

**Base templates set** (2026-11-26): "일단 이게 기본 블롭 템플릿이고 이걸 기반으로 몹들을 디자인하고, 쥐고있는 무기에
따라 손이나 블롭의 도트를 조금씩 변형하면 될듯" — `big_bulky` and `big_slim` are the base blob templates. Each big
mob is designed on one of them; the fists and blob pixels are adjusted a little to fit the weapon it holds (in that
mob's own sheet).

Bulky ink, user edit 2 (2026-11-26): "거인블랍도 잉크라인 다시잡았어" — the user redrew the bulky blob with its ink
(`blob_templates/user_bulky_2_screenshot.png`, ~18.5 px per cell, 26 rows). Ink sits on the right and bottom of
the parts, including some part boundaries: under the head, under and right of the near shoulder, between head and
far shoulder, under the torso, between the legs. The fists and the far leg are as in the answers above (fists
apart, far leg 2 px).

Ink answer (form, 2026-11-26): "내가 그린 잉크 그대로" — both templates use the ink the user drew, cell for cell
(bulky edit 2, slim edit 1), replacing "A 바깥만". In motions each ink cell moves with the part whose right/bottom
edge it is.

Run correction (2026-11-26): "달리기시에 다리가 떼지는게 이상한데? 골반은 그대로고 다리부분 픽셀들만 유동적으로
걷는것처럼되야지" — the hip (each leg's top row) stays put; only the leg pixels below it move, sheared row by row
toward the foot, so the legs never come off the body.

Run correction 2 (2026-11-26): "지금은 걷는모션같고, 달리기 모션은 보폭이 더크고 몸도 앞으로 약간 쏠리는 느낌이
있어야하지 않을까 싶어." — the walker reads as walking. The run gets a bigger stride (feet 2 px from the hip,
the legs alternating front and back) and a fixed 1 px forward lean of the upper body (12 §7.2), the hip still in
place.

**Bulky run v2 approved** (2026-11-26): "승인" — `scripts/motion-kit/blob_motion.py` run (commit a282ef7):
contact / passing / contact / passing at 150 ms, 2 px scissor stride (1 px on the near-forward contact so both feet
show and the feet stay centred), 1 px forward lean, hip fixed.
**Bulky idle 4 approved** (2026-11-26): "대기는 괜찮은듯" — sink 1, head a frame late, shoulders drop 1 more, back (200 ms).

Slim motion answers (form, 2026-11-26):

| Question | Answer (verbatim) |
|---|---|
| Slim run | "보폭 3px + 쏠림 2px" — the bulky v2 cycle with a 3 px stride at the foot and a 2 px forward lean |
| Slim idle | "덩치형 그대로" — the bulky idle |
| Slim timing | "125 / 200" — run 125 ms, idle 200 ms |

Slim run correction (2026-11-26): "달릴때 숨겨진팔쪽 도트로 한칸 더 채워줘야하고 몸 잉크라인이 경계를 따라
안간듯함." — the far (hidden) fist must not open a gap from the body when it swings (fill the cell), and the body's
ink must follow its edge: no torso pixel poking out beside the head where the lean opens a seam.
Then (2026-11-26): "눈에 띄는점 수정이 필요하단거야. 덩치형도 마찬가지인듯" — the red torso showing beside the head when
the shoulders drop or lean must be fixed in both templates (the approved bulky frames change for this): a gap a
moving part opens is filled with the hidden (far) arm's colour next to it, not the torso.

**Both templates' motions approved** (2026-11-26): "승인" — bulky run v2 + idle and slim run + idle as of commit
67f45df (`scripts/motion-kit/blob_motion.py`; gaps filled by the far arm/shoulder/head, slim far fist swings
vertically). The torso column the user drew between head and far shoulder stays.

Plan from these answers (confirmed with the answers):

- **Order:** the bulky type first, built for the ogre (no weapon in the template; the hammer is the ogre's
  attachment later). The lean type comes when a lean boss (skeleton king) is redone.
- **Canvas:** 40×36, feet centred (±1 px) so a flip does not jump. Body 26 rows: rows 10–35.
- **Legs:** the leg rule (12 §3): 2 rows under the body, 3 px each, colour only, no foot shape, no ink under the
  feet.
- **Fists:** floating, no arms (12 §4).
- **View:** 3/4, facing right.
- **Blob colours** (flat, guide only, as 12 §7.1): head grey, torso red, front parts (fist, leg, shoulder) light
  blue, back parts dark blue, each with `#222222` ink between parts so the edges read.
- **Output:** `templates/big_bulky.json` with the grid, a per-pixel part mask, the row map (head, shoulders,
  torso, legs), the feet pivot and the fist anchors; a zoom PNG and a game-scale PNG beside the player and the
  old ogre.

## Template for a new character

Copy this, fill it in, and get the base sprite approved before any motion.

- **Kind:** player / small mob / elite / boss. The kind sets the shared rules: 12 §2.
- **Silhouette identity:** what reads at 16 px (hood, hat brim, ears, horns, a quiver…). 1–3 features.
- **Head framing:** what frames the face (hair, hood, hat, helmet), and any shadow it casts. Custom per character.
- **Face extras:** tusks, sockets, a beard… Shared face rules are in 12 §3/§4.
- **Body:** clothing on the common torso box, accents (≤ 3), and the belt/skirt rows.
- **Ramps:** 0x72 colours per material (base / dark / extra steps).
- **Item or weapon:** for elites and bosses in the sprite; for players, as a separate item.
- **Spec pixels:** the hurt and shut-eye edits, the face colour for the head-travel gate, and the leg and foot
  colours.
- **Review notes:** the user's feedback on this character, by round: date + the user's words verbatim, added the
  moment they are given (12 §0).
