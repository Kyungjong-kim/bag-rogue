# 13 — Character sheets (per-character custom requirements)

The shared rules (base proportions, leg rule, faces in general, monster style, the motion pipeline and its gates)
are in [12-asset-requirements.md](12-asset-requirements.md) and [10-character-design.md](10-character-design.md)
§11. This page holds only what belongs to **one** character: its headgear, signature features, colours, items and
the pixels its spec file needs. A new character (archer, mage, a new monster…) gets its own sheet here, filled
from the template at the bottom. Nothing on this page is a rule for other characters.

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

- **Ogre.** Darker legs (the legs only). Fists, no arms. A hexagonal boulder. A big hammer head that grows
  mid-swing.
- **Skeleton king.** Bone spears: one thin spear per cell, with joints. A bone hand has 3 fingers.
  Face and gear: 3/4 evil face with big sockets, a thin jaw and the keyhole silhouette. A crown sits properly
  on the head. A non-childish cape. A long decorated greatsword. One hand when summoning. Shown at ×2.
- **Big demon.** A straight, long flame breath. Leap and summon poses.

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
- **Review notes:** the user's feedback on this character, by round.
