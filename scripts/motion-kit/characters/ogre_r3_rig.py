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

Usage: python3 ogre_r3_rig.py <out_dir>   (needs Pillow)
"""
import json, math, os, sys
from PIL import Image, ImageDraw

HERE = os.path.dirname(os.path.abspath(__file__))
OUT = sys.argv[1]
sys.path.insert(0, os.path.dirname(HERE)); sys.argv = sys.argv[:1] + [OUT]
import blob_template as bt          # noqa: E402  slop-exempt: needs sys.path set and argv trimmed before import
import ogre_r3_poses as op          # noqa: E402  slop-exempt: same (hammer head geometry, projection, lead helpers)

BASE = json.load(open(os.path.join(HERE, 'ogre_r3_user1.json')))
COL = {'h': (214, 214, 214), 't': (200, 70, 60), 'S': (90, 170, 230), 'L': (90, 170, 230), 'F': (90, 170, 230),
       's': (40, 70, 140), 'l': (40, 70, 140), 'f': (40, 70, 140), 'W': (95, 95, 105), 'R': (140, 110, 95)}
OX, OY, WC, HC = 30, 30, 120, 75
GROUND = 35
LEG = 5.4          # hip to foot, straight

# the base head's outline (skin, teeth, ears) relative to its centre (28, 14)
HEAD = [(x - 28, y - 14) for y, r in enumerate(BASE) for x, c in enumerate(r) if c in 'YZc' and y <= 18]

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

def rot(v, deg):
    """Rotate a screen offset by `deg` (+ = the top leans forward, the way he faces)."""
    t = math.radians(deg); x, y = v
    return x * math.cos(t) - y * math.sin(t), x * math.sin(t) + y * math.cos(t)

def joints(k):
    px, py = k['pelvis']; pel = (26.5 + px, 30 + py); a = k['spine']; tw = k['twist']
    up = lambda d: (pel[0] + rot((0, -d), a)[0], pel[1] + rot((0, -d), a)[1])
    st = k.get('stretch', 0)   # squash and stretch: + longer spine and neck (jump, press, wind-up), - squashed (landing, impact)
    chest = up(8 + st); head = up(16 + 1.5 * st)
    sh_n = (chest[0] + rot((-7 + tw, -4), a)[0], chest[1] + rot((-7 + tw, -4), a)[1])
    sh_f = (chest[0] + rot((8 - 0.6 * tw, -5), a)[0], chest[1] + rot((8 - 0.6 * tw, -5), a)[1])
    hip_n = (pel[0] - 3, pel[1] + 1); hip_f = (pel[0] + 3.5, pel[1] + 1)
    foot_n = (23 + k['near'][0], GROUND - k['near'][1]); foot_f = (30.5 + k['far'][0], GROUND - k['far'][1])
    return dict(pel=pel, chest=chest, head=head, sh_n=sh_n, sh_f=sh_f, hip_n=hip_n, hip_f=hip_f, foot_n=foot_n, foot_f=foot_f, a=a)

def knee(hip, foot):
    """Two-bone solve: the knee comes forward (+x) when the hip is closer to the foot than the leg's length."""
    dx, dy = foot[0] - hip[0], foot[1] - hip[1]; d = max(1e-6, math.hypot(dx, dy)); half = LEG / 2
    mid = (hip[0] + dx / 2, hip[1] + dy / 2)
    if d >= LEG: return mid
    off = math.sqrt(half * half - (d / 2) ** 2); nx, ny = -dy / d, dx / d
    if nx < 0: nx, ny = -nx, -ny           # forward
    return mid[0] + nx * off, mid[1] + ny * off

class Blob:
    def __init__(self):
        self.im = Image.new('RGBA', (WC, HC), (0, 0, 0, 0)); self.d = ImageDraw.Draw(self.im)
    def P(self, p): return (p[0] + OX, p[1] + OY)
    def poly(self, pts, c): self.d.polygon([self.P(p) for p in pts], fill=COL[c] + (255,))
    def ell(self, c0, rx, ry, c): x, y = self.P(c0); self.d.ellipse([x - rx, y - ry, x + rx - 1, y + ry - 1], fill=COL[c] + (255,))
    def line(self, a, b, w, c): self.d.line([self.P(a), self.P(b)], fill=COL[c] + (255,), width=w)
    def cells(self, pts, at, c):
        for x, y in pts:
            X, Y = round(at[0] + x) + OX, round(at[1] + y) + OY
            if 0 <= X < WC and 0 <= Y < HC: self.im.putpixel((X, Y), COL[c] + (255,))

def draw(name, k):
    j = joints(k); b = Blob()
    def leg(hip, foot, c):
        kn = knee(hip, foot); b.line(hip, kn, 4, c); b.line(kn, foot, 4, c)
    def hammer():
        grip, H, length, lead = k['hammer'][:4]
        A = op.lead_level(H) if lead == 'level' else op.lead_overhead(H) if lead == 'overhead' else lead
        dx, dy = op.proj(op._n(H)); end = (grip[0] + dx * length, grip[1] + dy * length)
        b.line((grip[0] - dx * 4, grip[1] - dy * 4), end, 2, 'W')
        b.cells(op.hammer_head(end, H, A).keys(), (round(end[0]), round(end[1])), 'W')
        return grip, (grip[0] + dx * 7, grip[1] + dy * 7)
    hands = None
    for hm in k.get('smear_hammer', ()):   # smear frame: the head along its path, one stretched shape
        g0, H0, l0, A0 = hm; ddx, ddy = op.proj(op._n(H0)); e0 = (g0[0] + ddx * l0, g0[1] + ddy * l0)
        b.cells(op.hammer_head(e0, H0, A0).keys(), (round(e0[0]), round(e0[1])), 'W')
        b.line(g0, e0, 2, 'W')
    for rc in k.get('smear_rock', ()): b.ell(rc, 8, 7, 'R')
    if k.get('hammer') and k.get('back'): hands = hammer()
    leg(j['hip_f'], j['foot_f'], 'l'); leg(j['hip_n'], j['foot_n'], 'L')
    b.ell(j['sh_f'], 3, 4, 's')
    a = j['a']; pel, ch = j['pel'], j['chest']
    w = lambda c0, hw, dy: (c0[0] + rot((hw, dy), a)[0], c0[1] + rot((hw, dy), a)[1])
    sw = 1 - 0.06 * k.get('stretch', 0)   # a squashed torso widens, a stretched one narrows
    b.poly([w(ch, (-8 + k['twist'] * 0.5) * sw, -3), w(ch, (8 - k['twist'] * 0.3) * sw, -3), w(pel, 4.5 * sw, 1), w(pel, -4.5 * sw, 1)], 't')
    b.cells(HEAD, j['head'], 'h')
    b.ell(j['sh_n'], 4, 4, 'S')
    if k.get('hammer') and not k.get('back'): hands = hammer()
    if k.get('hold') == 'base':   # quake: the base hammer and fists, moved with the chest
        hx, hy = j['chest'][0] - 27, j['chest'][1] - 22
        for y, r in enumerate(BASE):
            for x, c in enumerate(r):
                if c in 'PS#' and not (17 <= x <= 23 and 14 <= y <= 20) and not (33 <= x <= 37 and 13 <= y <= 19) and y >= 17:
                    b.im.putpixel((x + round(hx) + OX, y + round(hy) + OY), COL['W'] + (255,))
        hands = ((20 + hx, 26 + hy), (35 + hx, 22 + hy))
    if k.get('rock'):
        b.ell(k['rock'], 8, 7, 'R'); hands = k['hands']
    if hands:
        b.ell(hands[1], 3, 4, 'f'); b.ell(hands[0], 4, 4, 'F')
    return b.im, j

REST = dict(pelvis=(0, 0), spine=0, twist=0, near=(0, 0), far=(0, 0), hold='base')
REST_H = (-1, -0.2, 0.3)   # the base's hammer: head low behind, seen mostly face-on (the user's base)

def resolved(k):
    """A key in one form for in-betweening: the base's held hammer becomes a hammer (grip on the near fist, moved with
    the chest), and the lead mode becomes the head's axis vector."""
    k = dict(k)
    if k.get('hold') == 'base':
        j = joints(k); k.pop('hold')
        k['hammer'] = ((20 + j['chest'][0] - 27, 26 + j['chest'][1] - 22), REST_H, 16, (0, 0, 1)); k['back'] = False
    if k.get('hammer'):
        grip, H, length, lead = k['hammer']
        if isinstance(lead, str): k['lead'] = lead
        A = op.lead_level(H) if lead == 'level' else op.lead_overhead(H) if lead == 'overhead' else lead
        k['hammer'] = (grip, H, length, tuple(A))
    return k

def lerp(a, b, t):
    """In-between two resolved keys: numbers and points are interpolated; the hammer's direction and head axis are
    interpolated and renormalised; drawing order (behind / in front) switches at the half."""
    def L(x, y):
        if isinstance(x, (int, float)) and isinstance(y, (int, float)): return x + (y - x) * t
        if isinstance(x, tuple) and isinstance(y, tuple) and len(x) == len(y): return tuple(L(p, q) for p, q in zip(x, y))
        return x if t < 0.5 else y
    out = {}
    for key in set(a) | set(b):
        if key in a and key in b: out[key] = L(a[key], b[key])
        else: out[key] = (a if t < 0.5 else b).get(key)
        if out[key] is None: out.pop(key)
    if 'hammer' in a and 'hammer' in b:   # the hammer turns round the body: yaw by the shorter way, pitch straight
        (ga, Ha, la, Aa), (gb, Hb, lb, Ab) = a['hammer'], b['hammer']
        ya, yb = math.atan2(Ha[2], Ha[0]), math.atan2(Hb[2], Hb[0])
        dy = (yb - ya + math.pi) % (2 * math.pi) - math.pi
        pa, pb = math.asin(max(-1, min(1, op._n(Ha)[1]))), math.asin(max(-1, min(1, op._n(Hb)[1])))
        yaw, pit = ya + dy * t, pa + (pb - pa) * t
        H = (math.cos(yaw) * math.cos(pit), math.sin(pit), math.sin(yaw) * math.cos(pit))
        if a.get('lead') == b.get('lead') == 'level': A = op.lead_level(H)
        elif a.get('lead') == b.get('lead') == 'overhead': A = op.lead_overhead(H)
        else: A = tuple(x + (y - x) * t for x, y in zip(Aa, Ab))
        A = op._n(tuple(x - op._dot(A, H) * h for x, h in zip(A, H)))
        out['hammer'] = (tuple(x + (y - x) * t for x, y in zip(ga, gb)), H, la + (lb - la) * t, A)
    return out

# timing (user picks, 2026-11-26): anticipation held long, the strike as one 50 ms smear frame, the impact held as a
# hit-stop, eased recovery. Per attack: [(key, hold ms, how the next gap is crossed: 'ease' | 'smear')]
TIMING = {
    'quake': [('rest', 200, 'ease'), ('quake_f0', 150, 'ease'), ('quake_f1', 350, 'smear'), ('quake_f2', 250, 'ease'), ('rest', 300, None)],
    'hammerSwing': [('rest', 200, 'ease'), ('swing_up', 400, 'smear'), ('swing', 200, 'smear'), ('swing_end', 250, 'ease'), ('rest', 300, None)],
    'boulder': [('lift_f0', 300, 'ease'), ('lift_f1', 400, 'smear'), ('lift_f2', 250, 'ease'), ('lift_f0', 300, None)],
    'slam': [('rest', 200, 'ease'), ('slam_f0', 300, 'ease'), ('slam_f1', 350, 'smear'), ('slam_f2', 300, 'ease'), ('rest', 300, None)],
}

def animate(attack, path):
    """Play an attack by TIMING: holds on the keys, two eased in-betweens (70 ms) or one smear frame (50 ms) per gap."""
    plan = TIMING[attack]; frames = []
    for (n0, hold, how), (n1, _, _) in zip(plan, plan[1:]):
        a = resolved(REST if n0 == 'rest' else KEYS[n0]); b = resolved(REST if n1 == 'rest' else KEYS[n1])
        frames.append((a, hold))
        if how == 'ease':
            for t in (0.3, 0.7): frames.append((lerp(a, b, t), 70))
        else:   # smear: the body at 0.6, the hammer or rock stretched along its path from 0.15 to 0.75
            k = lerp(a, b, 0.6)
            if 'hammer' in a and 'hammer' in b: k['smear_hammer'] = [lerp(a, b, t)['hammer'] for t in (0.15, 0.3, 0.45, 0.6)]
            if 'rock' in a and 'rock' in b: k['smear_rock'] = [lerp(a, b, t)['rock'] for t in (0.2, 0.4, 0.6)]
            frames.append((k, 50))
    last = plan[-1]; frames.append((resolved(REST if last[0] == 'rest' else KEYS[last[0]]), last[1]))
    sc = 4; ims = []
    for k, d in frames:
        im, _ = draw('tween', k); big = Image.new('RGBA', (WC * sc, HC * sc), (240, 240, 240, 255))
        ImageDraw.Draw(big).line([(0, (GROUND + OY + 1) * sc), (WC * sc, (GROUND + OY + 1) * sc)], fill=(160, 160, 160), width=2)
        big.alpha_composite(im.resize((WC * sc, HC * sc), Image.NEAREST)); ims.append(big.crop((0, 2 * sc, WC * sc, (GROUND + OY + 4) * sc)))
    q = [i.convert('P') for i in ims]
    q[0].save(path, save_all=True, append_images=q[1:], duration=[d for _, d in frames], loop=0)
    return ims

def main():
    os.makedirs(OUT, exist_ok=True)
    groups = {'quake': ['quake_f0', 'quake_f1', 'quake_f2'], 'hammerSwing': ['swing_up', 'swing', 'swing_end'],
              'boulder': ['lift_f0', 'lift_f1', 'lift_f2'], 'slam': ['slam_f0', 'slam_f1', 'slam_f2']}
    sc = 4; rows = []; report = {}
    for g, names in groups.items():
        row = Image.new('RGBA', (WC * sc * 3 + 40, HC * sc), (240, 240, 240, 255))
        for i, n in enumerate(names):
            im, j = draw(n, KEYS[n]); report[n] = {k: [round(v, 1) for v in p] if isinstance(p, tuple) else p for k, p in j.items()}
            big = im.resize((WC * sc, HC * sc), Image.NEAREST)
            d = ImageDraw.Draw(row); gy = (GROUND + OY + 1) * sc
            d.line([(i * (WC * sc + 20), gy), (i * (WC * sc + 20) + WC * sc, gy)], fill=(160, 160, 160), width=2)
            row.alpha_composite(big, (i * (WC * sc + 20), 0))
        top = min(y for y in range(row.height) if any(row.getpixel((x, y))[:3] != (240, 240, 240) and row.getpixel((x, y))[:3] != (160, 160, 160)
                                                      for x in range(0, row.width, 2)))
        row = row.crop((0, max(0, top - 8), row.width, (GROUND + OY + 4) * sc)); row.save(f'{OUT}/{g}_blob.png'); rows.append(row)
    sheet = Image.new('RGBA', (rows[0].width, sum(r.height for r in rows) + 30 * len(rows)), (240, 240, 240, 255)); y = 0
    for r in rows: sheet.alpha_composite(r, (0, y)); y += r.height + 30
    sheet.save(f'{OUT}/all_blob_keys.png')
    json.dump(report, open(f'{OUT}/rig_joints.json', 'w'), indent=1)
    for g in groups:   # the motion, played (user: judge the animation, then paint)
        ims = animate(g, f'{OUT}/{g}_anim.gif')
        n = (len(ims) + 1) // 2; W2, H2 = ims[0].width // 2, ims[0].height // 2
        strip = Image.new('RGBA', (W2 * n, H2 * 2), (255, 255, 255, 255))
        for i, im in enumerate(ims): strip.alpha_composite(im.resize((W2, H2)), ((i % n) * W2, (i // n) * H2))
        strip.save(f'{OUT}/{g}_anim_strip.png')
    print('ok', sheet.size)

if __name__ == '__main__':
    main()
