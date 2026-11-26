"""Ogre round 3 attack keys, stage 2: a joint rig posed by the confirmed joint table (sheet 13), drawn as flat-colour
blobs to judge the motion before any paint (12 §7.1; user 2026-11-26: "관절 리그 + 블롭 먼저").

Rig (base coords of the approved 53x36 base, facing right): pelvis (26.5, 30); chest 8 px up the spine; head centre
8 px above the chest; shoulders either side of the chest, sliding apart with the twist; hips beside the pelvis;
feet on row 35. Each part is redrawn from the joints, so the torso bends and twists and the legs fold at the knee:
- torso: a tapered body from the pelvis (9 px wide) to the shoulder line (16 px), along the spine;
- head: the base head's own outline (ears included) on the neck, moved with the chest;
- shoulders: pauldron blobs on the shoulder joints (near 8x7, far 5x7);
- legs: 4 px cylinders hip -> knee -> foot (the base's 3 px plus its ink); the knee comes forward when the hip-foot distance is shorter than the
  leg (two-bone solve);
- fists: blobs about the head's size (user: fists close to the head's size), one above the other on the handle;
- hammer: handle and a battle-hammer head (face block, back spike, top spike) from its 3D angle; rock: a blob.

The rig itself is the shared one (`scripts/motion-kit/rig.py`, manual 12 §7.3a); this file holds the ogre's rig
values, its joint table and its timing.

Usage: python3 ogre_r3_rig.py <out_dir>   (needs Pillow)
"""
import json, os, sys

HERE = os.path.dirname(os.path.abspath(__file__))
OUT = sys.argv[1]
sys.path.insert(0, os.path.dirname(HERE)); sys.argv = sys.argv[:1] + [OUT]
import rig                          # noqa: E402  slop-exempt: needs sys.path set and argv trimmed before import

BASE = json.load(open(os.path.join(HERE, 'ogre_r3_user1.json')))

# the base head's outline (skin, teeth, ears) relative to its centre (28, 14)
HEAD = [(x - 28, y - 14) for y, r in enumerate(BASE) for x, c in enumerate(r) if c in 'YZc' and y <= 18]
REST_H = (-1, -0.2, 0.3)   # the base's hammer: head low behind, seen mostly face-on (the user's base)

def hold_draw(b, j):
    """The base's own hammer (steel pixels outside the pauldrons), moved with the chest; fists where the base has them."""
    hx, hy = j['chest'][0] - 27, j['chest'][1] - 22
    for y, r in enumerate(BASE):
        for x, c in enumerate(r):
            if c in 'PS#' and not (17 <= x <= 23 and 14 <= y <= 20) and not (33 <= x <= 37 and 13 <= y <= 19) and y >= 17:
                b.im.putpixel((x + round(hx) + rig.OX, y + round(hy) + rig.OY), rig.COL['W'] + (255,))
    return (20 + hx, 26 + hy), (35 + hx, 22 + hy)

def hold_prop(j):
    """The held base hammer as a prop for in-betweens: grip on the near fist, moved with the chest, seen face-on."""
    return dict(hammer=((20 + j['chest'][0] - 27, 26 + j['chest'][1] - 22), REST_H, 16, (0, 0, 1)), back=False)

RIG = dict(
    pelvis=(26.5, 30), chest_d=8, head_d=16, head_cells=HEAD,
    sh_near=(-7, -4), sh_far=(8, -5), twist_far=0.6, sh_near_r=(4, 4), sh_far_r=(3, 4),
    sh_ring=dict(r=7.5, near=160, h=-4.5, deg_per_px=6),    # 24 deg at most: a turned-away shoulder never vanishes   # the base's shoulders: near (-7, -4), far (7, -5)
    hip_near=(-3, 1), hip_far=(3.5, 1), foot_near_x=23, foot_far_x=30.5, ground=35, leg=5.4, leg_w=4,
    torso_chest=(-8, 8, -3), torso_pelvis=(4.5, 1), torso_twist=(0.5, 0.3),
    fist_near_r=(4, 4), fist_far_r=(3, 4),
    rest=dict(pelvis=(0, 0), spine=0, twist=0, near=(0, 0), far=(0, 0), hold='base'),
    hold_draw=hold_draw, hold_prop=hold_prop,
)

# the confirmed joint table: pelvis (dx, dy), spine deg (+ forward), twist px (+ near shoulder forward),
# near/far foot (dx, lift), hands near/far (x, y) in base coords, hammer (grip, H, length) or rock (x, y)
KEYS = {
    'quake_f0': dict(pelvis=(0, 0), spine=-10, twist=0, near=(-1, 3), far=(0, 0), hold='base'),
    'quake_f1': dict(stretch=1, pelvis=(0, -1), spine=-12, twist=0, near=(0, 5), far=(0, 0), hold='base'),
    'quake_f2': dict(stretch=-2, pelvis=(0, 2), spine=12, twist=0, near=(1, 0), far=(0, 0), hold='base'),
    # level side swing (user: "몸통 옆으로 가로로 횡스윙", a baseball swing): waist-to-chest height in every key
    'swing_up': dict(stretch=1, pelvis=(0, 1), spine=-10, twist=-3, near=(-2, 0), far=(1, 2),
                     hammer=((17, 23), (-0.95, 0.05, -0.3), 22, 'level'), back=True),
    'swing': dict(stretch=-1, pelvis=(0, 1), spine=-6, twist=3, near=(-2, 1), far=(4, 0),
                  hammer=((37, 24), (0.9, 0.0, 0.45), 22, 'level')),
    'swing_end': dict(pelvis=(0, 0), spine=12, twist=4, near=(1, 1), far=(3, 0),
                      hammer=((36, 22), (0.45, 0.1, -0.9), 22, 'level'), back=True),
    # a heavy throw (user: "무거운 짐을 머리위로 들어서 힘껏 던지는"): hoist -> overhead, cocked back -> thrown forward
    'lift_f0': dict(pelvis=(0, 3), spine=25, twist=0, near=(0, 0), far=(0, 0), rock=(37, 28), hands=((31, 28), (43, 28))),
    'lift_f1': dict(stretch=2, pelvis=(0, 0), spine=-15, twist=0, near=(-1, 0), far=(1, 0), rock=(21, -1), hands=((18, 5), (29, 3))),
    'lift_f2': dict(stretch=-1, pelvis=(0, 2), spine=30, twist=2, near=(-2, 0), far=(3, 0), rock=(50, 13), hands=((42, 17), (46, 14))),
    'slam_f0': dict(stretch=-1, pelvis=(0, 3), spine=15, twist=0, near=(-1, 0), far=(1, 0),
                    hammer=((26, 14), (-0.55, 0.85, -0.2), 20, 'overhead'), back=True),
    'slam_f1': dict(stretch=2, pelvis=(0, -6), spine=-12, twist=0, near=(0, 3), far=(0, 3),
                    hammer=((25, 3), (-0.25, 1, -0.2), 20, 'overhead'), back=True),
    # impact: the hands below the body (user: "손이 몸보다 더 아래쪽에 있어야 확 내려친 느낌")
    'slam_f2': dict(stretch=-2, pelvis=(0, 4), spine=45, twist=0, near=(-3, 0), far=(3, 0),
                    hammer=((37, 29), (1, 0.12, 0.15), 11, 'overhead')),   # face on the ground row, hands under the shoulders
}

# timing (user picks, 2026-11-26): anticipation held long, the strike as one 50 ms smear frame, the impact held as a
# hit-stop, eased recovery. Per attack: [(key, hold ms, how the next gap is crossed: 'ease' | 'smear')]
TIMING = {
    'quake': [('rest', 200, 'ease'), ('quake_f0', 150, 'ease'), ('quake_f1', 350, 'smear'), ('quake_f2', 250, 'ease'), ('rest', 300, None)],
    'hammerSwing': [('rest', 200, 'ease'), ('swing_up', 400, 'smear'), ('swing', 200, 'smear'), ('swing_end', 250, 'ease'), ('rest', 300, None)],
    'boulder': [('lift_f0', 300, 'ease'), ('lift_f1', 400, 'smear'), ('lift_f2', 250, 'ease'), ('lift_f0', 300, None)],
    'slam': [('rest', 200, 'ease'), ('slam_f0', 300, 'ease'), ('slam_f1', 350, 'smear'), ('slam_f2', 300, 'ease'), ('rest', 300, None)],
}

GROUPS = {'quake': ['quake_f0', 'quake_f1', 'quake_f2'], 'hammerSwing': ['swing_up', 'swing', 'swing_end'],
          'boulder': ['lift_f0', 'lift_f1', 'lift_f2'], 'slam': ['slam_f0', 'slam_f1', 'slam_f2']}

def main():
    os.makedirs(OUT, exist_ok=True)
    report = rig.key_sheet(RIG, KEYS, GROUPS, OUT)
    json.dump(report, open(f'{OUT}/rig_joints.json', 'w'), indent=1)
    for g in GROUPS:   # the motion, played (user: judge the animation, then paint)
        ims = rig.animate(RIG, KEYS, TIMING[g], f'{OUT}/{g}_anim.gif')
        rig.strip(ims, f'{OUT}/{g}_anim_strip.png')
    print('ok')

if __name__ == '__main__':
    main()
