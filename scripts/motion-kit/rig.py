"""Shared joint rig for character animation (manual 12 §7.3a; user 2026-11-26: "공통 템플릿으로 리깅을 통한 애니메이션").

A rig is a dict of joint positions and part sizes on a character's approved base (base coords, facing right):

  pelvis (x, y)            chest_d, head_d   spine length to the chest and to the head centre
  head_cells [(dx, dy)]    the base head's outline relative to the head centre (ears included)
  sh_ring {r, near (deg, the near shoulder's angle at rest, 90 = toward the viewer), h (dy from the chest),
  deg_per_px (twist px -> degrees)}: the shoulders on a ring about the spine, turned by the twist (the far one is
  opposite); sh_near_r / sh_far_r (rx, ry). Without a ring: sh_near / sh_far (dx, dy) and twist_far slide them.
  hip_near / hip_far (dx, dy) relative to the pelvis; foot_near_x / foot_far_x; ground (feet row)
  leg (hip-to-foot length), leg_w (px)
  torso_chest (left, right, dy) half-widths at the shoulder line; torso_pelvis (half, dy); torso_twist (l, r)
  fist_near_r / fist_far_r (rx, ry)
  rest (key) the standing pose; hold_draw(blob, joints) draws what a 'hold' key holds; hold_prop(joints) gives it as
  a prop for in-betweens

A key is a pose from the character's joint table: pelvis (dx, dy), spine deg (+ forward), twist px (+ near shoulder
forward), stretch px (squash and stretch), near / far foot (dx, lift), and props: hammer (grip, H, length, lead,
back) with `weapon` naming a library weapon (props.weapon; default the battle hammer; the hands go on its grip,
props.GRIP), rock (x, y) with hands ((x, y), (x, y)), empty `hands` (the far hand drawn behind the torso, or both
with hands_behind='both'), or hold. The rig redraws the parts from the joints (torso along the
spine, legs by a two-bone solve), plays keys with eased in-betweens or smear frames and holds (timing), and draws the
props in 3D (`props.py`). Output is flat-colour blobs for judging the motion (stage 2).
"""
import math
from PIL import Image, ImageDraw

import props

COL = {'h': (214, 214, 214), 't': (200, 70, 60), 'S': (90, 170, 230), 'L': (90, 170, 230), 'F': (90, 170, 230),
       's': (40, 70, 140), 'l': (40, 70, 140), 'f': (40, 70, 140), 'W': (95, 95, 105), 'R': (140, 110, 95)}
OX, OY, WC, HC = 30, 30, 120, 75   # working canvas: base coords + (OX, OY)

def rot(v, deg):
    """Rotate a screen offset by `deg` (+ = the top leans forward, the way he faces)."""
    t = math.radians(deg); x, y = v
    return x * math.cos(t) - y * math.sin(t), x * math.sin(t) + y * math.cos(t)

def joints(rig, k):
    px, py = k['pelvis']; pel = (rig['pelvis'][0] + px, rig['pelvis'][1] + py); a = k['spine']; tw = k['twist']
    up = lambda d: (pel[0] + rot((0, -d), a)[0], pel[1] + rot((0, -d), a)[1])
    st = k.get('stretch', 0)   # squash and stretch: + longer spine and neck, - squashed
    chest = up(rig['chest_d'] + st); head = up(rig['head_d'] + 1.5 * st)
    ring = rig.get('sh_ring')
    if ring:   # the shoulders on a ring about the spine; the twist turns the ring (user review 3)
        tn = math.radians(ring['near'] - tw * ring['deg_per_px']); tf = tn - math.pi
        loc = lambda t: (ring['r'] * math.cos(t), ring['h'] - 0.4 * ring['r'] * math.sin(t))   # nearer (z+) is lower
        (nx, ny), (fx, fy) = loc(tn), loc(tf); zn, zf = math.sin(tn), math.sin(tf)
        top = (min(min(nx, fx) + 1, -4), max(max(nx, fx) - 1, 4))   # 1 px inside: the shoulder turned away still shows
    else:
        (nx, ny), (fx, fy) = rig['sh_near'], rig['sh_far']; nx += tw; fx -= rig['twist_far'] * tw; zn, zf = 1, -1; top = None
    sh_n = (chest[0] + rot((nx, ny), a)[0], chest[1] + rot((nx, ny), a)[1])
    sh_f = (chest[0] + rot((fx, fy), a)[0], chest[1] + rot((fx, fy), a)[1])
    hip_n = (pel[0] + rig['hip_near'][0], pel[1] + rig['hip_near'][1]); hip_f = (pel[0] + rig['hip_far'][0], pel[1] + rig['hip_far'][1])
    g = rig['ground']
    foot_n = (rig['foot_near_x'] + k['near'][0], g - k['near'][1]); foot_f = (rig['foot_far_x'] + k['far'][0], g - k['far'][1])
    return dict(pel=pel, chest=chest, head=head, sh_n=sh_n, sh_f=sh_f, z_n=zn, z_f=zf, top=top,
                hip_n=hip_n, hip_f=hip_f, foot_n=foot_n, foot_f=foot_f, a=a)

def torso_poly(rig, j, k):
    """The torso from the shoulder line to the pelvis along the spine; with a shoulder ring its top follows the
    shoulders (the twist narrows or widens it)."""
    a = j['a']; pel, ch = j['pel'], j['chest']
    w = lambda c0, hw, dy: (c0[0] + rot((hw, dy), a)[0], c0[1] + rot((hw, dy), a)[1])
    sw = 1 - 0.06 * k.get('stretch', 0)   # a squashed torso widens, a stretched one narrows
    (cl, cr, cdy), (ph, pdy), (tl, tr) = rig['torso_chest'], rig['torso_pelvis'], rig['torso_twist']
    left, right = j['top'] if j.get('top') else (cl + k['twist'] * tl, cr - k['twist'] * tr)
    return [w(ch, left * sw, cdy), w(ch, right * sw, cdy), w(pel, ph * sw, pdy), w(pel, -ph * sw, pdy)]

def knee(rig, hip, foot):
    """Two-bone solve: the knee comes forward (+x) when the hip is closer to the foot than the leg's length."""
    dx, dy = foot[0] - hip[0], foot[1] - hip[1]; d = max(1e-6, math.hypot(dx, dy)); half = rig['leg'] / 2
    mid = (hip[0] + dx / 2, hip[1] + dy / 2)
    if d >= rig['leg']: return mid
    off = math.sqrt(half * half - (d / 2) ** 2); nx, ny = -dy / d, dx / d
    if nx < 0: nx, ny = -nx, -ny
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

def lead_of(H, lead):
    return props.lead_level(H) if lead == 'level' else props.lead_overhead(H) if lead == 'overhead' else lead

def draw(rig, k):
    """One key (or in-between) as flat-colour blobs; returns (image, joints)."""
    j = joints(rig, k); b = Blob()
    def leg(hip, foot, c):
        kn = knee(rig, hip, foot); b.line(hip, kn, rig['leg_w'], c); b.line(kn, foot, rig['leg_w'], c)
    def hammer():
        grip, H, length, lead = k['hammer'][:4]
        A = lead_of(H, lead)
        dx, dy = props.proj(props._n(H)); end = (grip[0] + dx * length, grip[1] + dy * length)
        h0, h1 = props.GRIP.get(k.get('weapon', 'hammer'), (0, 7))   # the hands on the grip / haft, never the blade
        hands = (grip[0] + dx * h0, grip[1] + dy * h0), (grip[0] + dx * h1, grip[1] + dy * h1)
        if k.get('weapon', 'hammer') != 'hammer':   # a library weapon (props.weapon), drawn from the grip
            b.cells(props.weapon(k['weapon'], (0, 0), H, A, round(length)).keys(), (round(grip[0]), round(grip[1])), 'W')
            return hands
        b.line((grip[0] - dx * 4, grip[1] - dy * 4), end, 2, 'W')
        b.cells(props.hammer_head(end, H, A).keys(), (round(end[0]), round(end[1])), 'W')
        return hands
    hands = None
    behind = k.get('hands_behind', 'far' if k.get('hands') and not k.get('rock') and not k.get('hammer') else None)
    for hm in k.get('smear_hammer', ()):   # smear frame: the weapon along its path, one stretched shape
        g0, H0, l0, A0 = hm; ddx, ddy = props.proj(props._n(H0)); e0 = (g0[0] + ddx * l0, g0[1] + ddy * l0)
        if k.get('weapon', 'hammer') != 'hammer':
            b.cells(props.weapon(k['weapon'], (0, 0), H0, A0, round(l0)).keys(), (round(g0[0]), round(g0[1])), 'W'); continue
        b.cells(props.hammer_head(e0, H0, A0).keys(), (round(e0[0]), round(e0[1])), 'W')
        b.line(g0, e0, 2, 'W')
    for rc in k.get('smear_rock', ()): b.ell(rc, 8, 7, 'R')
    if k.get('hammer') and k.get('back'): hands = hammer()
    leg(j['hip_f'], j['foot_f'], 'l'); leg(j['hip_n'], j['foot_n'], 'L')
    if behind and k.get('hands'):   # empty hands on the far side (or both, behind the back) go behind the torso
        b.ell(k['hands'][1], *rig['fist_far_r'], 'f')
        if behind == 'both': b.ell(k['hands'][0], *rig['fist_near_r'], 'F')
    sh = [(j['z_f'], j['sh_f'], rig['sh_far_r'], 's'), (j['z_n'], j['sh_n'], rig['sh_near_r'], 'S')]
    for z, at, r, c in sorted(sh):   # the shoulder turned away goes behind the torso
        if z < 0: b.ell(at, *r, c)
    b.poly(torso_poly(rig, j, k), 't')
    for z, at, r, c in sorted(sh):
        if z >= 0: b.ell(at, *r, c)
    b.cells(rig['head_cells'], j['head'], 'h')   # the head over the shoulders: a shoulder never covers the face
    if k.get('hammer') and not k.get('back'): hands = hammer()
    if k.get('hold'): hands = rig['hold_draw'](b, j)
    if k.get('rock'):
        b.ell(k['rock'], 8, 7, 'R'); hands = k['hands']
    if not hands and k.get('hands'): hands = k['hands']   # empty fists (a template's rest)
    if hands:
        if behind is None: b.ell(hands[1], *rig['fist_far_r'], 'f')
        if behind != 'both': b.ell(hands[0], *rig['fist_near_r'], 'F')
    return b.im, j

def resolved(rig, k):
    """A key in one form for in-betweening: a 'hold' becomes its prop (rig['hold_prop']), the lead mode a vector."""
    k = dict(k)
    if k.get('hold'):
        k.pop('hold'); k.update(rig['hold_prop'](joints(rig, k)))
    if k.get('hammer'):
        grip, H, length, lead = k['hammer']
        if isinstance(lead, str): k['lead'] = lead
        k['hammer'] = (grip, H, length, tuple(lead_of(H, lead)))
    return k

def lerp(a, b, t):
    """In-between two resolved keys: numbers and points interpolate; the hammer turns round the body (yaw the short way,
    pitch straight); drawing order (behind / in front) switches at the half."""
    def L(x, y):
        if isinstance(x, (int, float)) and isinstance(y, (int, float)): return x + (y - x) * t
        if isinstance(x, tuple) and isinstance(y, tuple) and len(x) == len(y): return tuple(L(p, q) for p, q in zip(x, y))
        return x if t < 0.5 else y
    out = {}
    for key in set(a) | set(b):
        if key in a and key in b: out[key] = L(a[key], b[key])
        else: out[key] = (a if t < 0.5 else b).get(key)
        if out[key] is None: out.pop(key)
    if 'hammer' in a and 'hammer' in b:
        (ga, Ha, la, Aa), (gb, Hb, lb, Ab) = a['hammer'], b['hammer']
        ya, yb = math.atan2(Ha[2], Ha[0]), math.atan2(Hb[2], Hb[0])
        dy = (yb - ya + math.pi) % (2 * math.pi) - math.pi
        pa, pb = math.asin(max(-1, min(1, props._n(Ha)[1]))), math.asin(max(-1, min(1, props._n(Hb)[1])))
        yaw, pit = ya + dy * t, pa + (pb - pa) * t
        H = (math.cos(yaw) * math.cos(pit), math.sin(pit), math.sin(yaw) * math.cos(pit))
        if a.get('lead') == b.get('lead') == 'level': A = props.lead_level(H)
        elif a.get('lead') == b.get('lead') == 'overhead': A = props.lead_overhead(H)
        else: A = tuple(x + (y - x) * t for x, y in zip(Aa, Ab))
        A = props._n(tuple(x - props._dot(A, H) * h for x, h in zip(A, H)))
        out['hammer'] = (tuple(x + (y - x) * t for x, y in zip(ga, gb)), H, la + (lb - la) * t, A)
    return out

def animate(rig, keys, plan, path):
    """Play `plan` [(key name or 'rest', hold ms, 'ease' | 'smear' | None)]: holds on the keys, two eased in-betweens
    (70 ms) or one 50 ms smear frame per gap (12 §7.3a speed techniques). Returns the frame images."""
    def K(n): return resolved(rig, rig['rest'] if n == 'rest' else keys[n])
    frames = []
    for (n0, hold, how), (n1, _, _) in zip(plan, plan[1:]):
        a, b = K(n0), K(n1); frames.append((a, hold))
        if how == 'ease':
            for t in (0.3, 0.7): frames.append((lerp(a, b, t), 70))
        else:
            k = lerp(a, b, 0.6)
            if 'hammer' in a and 'hammer' in b: k['smear_hammer'] = [lerp(a, b, t)['hammer'] for t in (0.15, 0.3, 0.45, 0.6)]
            if 'rock' in a and 'rock' in b: k['smear_rock'] = [lerp(a, b, t)['rock'] for t in (0.2, 0.4, 0.6)]
            frames.append((k, 50))
    frames.append((K(plan[-1][0]), plan[-1][1]))
    sc = 4; ims = []; g = rig['ground']
    for k, d in frames:
        im, _ = draw(rig, k); big = Image.new('RGBA', (WC * sc, HC * sc), (240, 240, 240, 255))
        ImageDraw.Draw(big).line([(0, (g + OY + 1) * sc), (WC * sc, (g + OY + 1) * sc)], fill=(160, 160, 160), width=2)
        big.alpha_composite(im.resize((WC * sc, HC * sc), Image.NEAREST)); ims.append(big.crop((0, 2 * sc, WC * sc, (g + OY + 4) * sc)))
    q = [i.convert('P') for i in ims]
    q[0].save(path, save_all=True, append_images=q[1:], duration=[d for _, d in frames], loop=0)
    return ims

def key_sheet(rig, keys, groups, out_dir):
    """All keys as blobs, one row per group, on a ground line; returns the per-key joints."""
    sc = 4; rows = []; report = {}; g = rig['ground']
    for gname, names in groups.items():
        row = Image.new('RGBA', (WC * sc * len(names) + 20 * len(names), HC * sc), (240, 240, 240, 255))
        for i, n in enumerate(names):
            im, j = draw(rig, keys[n]); report[n] = {kk: [round(v, 1) for v in p] if isinstance(p, tuple) else p for kk, p in j.items()}
            d = ImageDraw.Draw(row); gy = (g + OY + 1) * sc
            d.line([(i * (WC * sc + 20), gy), (i * (WC * sc + 20) + WC * sc, gy)], fill=(160, 160, 160), width=2)
            row.alpha_composite(im.resize((WC * sc, HC * sc), Image.NEAREST), (i * (WC * sc + 20), 0))
        top = min(y for y in range(row.height) if any(row.getpixel((x, y))[:3] not in ((240, 240, 240), (160, 160, 160))
                                                      for x in range(0, row.width, 2)))
        row = row.crop((0, max(0, top - 8), row.width, (g + OY + 4) * sc)); row.save(f'{out_dir}/{gname}_blob.png'); rows.append(row)
    sheet = Image.new('RGBA', (max(r.width for r in rows), sum(r.height for r in rows) + 30 * len(rows)), (240, 240, 240, 255)); y = 0
    for r in rows: sheet.alpha_composite(r, (0, y)); y += r.height + 30
    sheet.save(f'{out_dir}/all_blob_keys.png')
    return report

def strip(ims, path):
    n = (len(ims) + 1) // 2; W2, H2 = ims[0].width // 2, ims[0].height // 2
    s = Image.new('RGBA', (W2 * n, H2 * 2), (255, 255, 255, 255))
    for i, im in enumerate(ims): s.alpha_composite(im.resize((W2, H2)), ((i % n) * W2, (i // n) * H2))
    s.save(path)

def rig_from_template(tpl):
    """A starting rig from a big-mob blob template's json (blob_template): joints from its parts' extents. The
    character's own rig adjusts these to its approved base."""
    ext = tpl['extents']; grid = tpl['grid']
    c = lambda p: tuple(ext[p]['centre'])
    t = ext['t']; pel = ((t['x'][0] + t['x'][1]) / 2, t['y'][1]); top = ext['h']['y'][0]
    head = c('h'); chest = (pel[0], pel[1] - (pel[1] - head[1]) / 2)
    legs = ext['L'], ext['l']
    return dict(
        pelvis=pel, chest_d=pel[1] - chest[1], head_d=pel[1] - head[1],
        head_cells=[(x - head[0], y - head[1]) for y, r in enumerate(grid) for x, ch in enumerate(r) if ch == 'h'],
        sh_near=(c('S')[0] - chest[0], c('S')[1] - chest[1]), sh_far=(c('s')[0] - chest[0], c('s')[1] - chest[1]), twist_far=0.6,
        sh_ring=dict(r=(abs(c('S')[0] - chest[0]) + abs(c('s')[0] - chest[0])) / 2, near=160,
                     h=(c('S')[1] + c('s')[1]) / 2 - chest[1], deg_per_px=6),
        sh_near_r=(max(2, (ext['S']['x'][1] - ext['S']['x'][0] + 1) // 2), max(2, (ext['S']['y'][1] - ext['S']['y'][0] + 1) // 2)),
        sh_far_r=(max(2, (ext['s']['x'][1] - ext['s']['x'][0] + 1) // 2), max(2, (ext['s']['y'][1] - ext['s']['y'][0] + 1) // 2)),
        hip_near=((legs[0]['x'][0] + legs[0]['x'][1]) / 2 - pel[0], 1), hip_far=((legs[1]['x'][0] + legs[1]['x'][1]) / 2 - pel[0], 1),
        foot_near_x=(legs[0]['x'][0] + legs[0]['x'][1]) / 2, foot_far_x=(legs[1]['x'][0] + legs[1]['x'][1]) / 2,
        ground=tpl['canvas'][1] - 1, leg=legs[0]['y'][1] - legs[0]['y'][0] + 0.4, leg_w=3,
        torso_chest=(t['x'][0] - pel[0], t['x'][1] - pel[0], -3), torso_pelvis=(max(3, (t['x'][1] - t['x'][0]) / 4), 1), torso_twist=(0.5, 0.3),
        fist_near_r=(max(2, (ext['F']['x'][1] - ext['F']['x'][0] + 1) // 2), max(2, (ext['F']['y'][1] - ext['F']['y'][0] + 1) // 2)),
        fist_far_r=(max(2, (ext['f']['x'][1] - ext['f']['x'][0] + 1) // 2), max(2, (ext['f']['y'][1] - ext['f']['y'][0] + 1) // 2)),
        rest=dict(pelvis=(0, 0), spine=0, twist=0, near=(0, 0), far=(0, 0), hands=(c('F'), c('f'))),
        top=top,
    )

DEMO = {   # a few generic poses to check a template's starting rig
    'rest': dict(pelvis=(0, 0), spine=0, twist=0, near=(0, 0), far=(0, 0)),
    'crouch': dict(pelvis=(0, 3), spine=20, twist=0, near=(-1, 0), far=(1, 0), stretch=-1),
    'overhead': dict(pelvis=(0, 0), spine=-10, twist=0, near=(0, 0), far=(0, 0), stretch=2),
    'lunge': dict(pelvis=(0, 2), spine=15, twist=3, near=(-2, 0), far=(3, 0)),
}

def demo(tpl_json, out_png):
    """The template's starting rig in four generic poses (fists placed from the shoulders), for a quick check."""
    import json
    r = rig_from_template(json.load(open(tpl_json)))
    ims = []
    for name, k in DEMO.items():
        k = dict(k); j = joints(r, k)
        if name == 'overhead': k['hands'] = ((j['head'][0] - 3, j['head'][1] - 9), (j['head'][0] + 4, j['head'][1] - 10))
        else: k['hands'] = ((j['sh_n'][0] - 1, j['sh_n'][1] + 8), (j['sh_f'][0] + 1, j['sh_f'][1] + 7))
        im, _ = draw(r, k); big = Image.new('RGBA', (WC * 4, HC * 4), (240, 240, 240, 255))
        g = r['ground']; ImageDraw.Draw(big).line([(0, (g + OY + 1) * 4), (WC * 4, (g + OY + 1) * 4)], fill=(160, 160, 160), width=2)
        big.alpha_composite(im.resize((WC * 4, HC * 4), Image.NEAREST)); ims.append(big)
    box = [min(i.getbbox()[0] for i in ims), 0, 0, (r['ground'] + OY + 3) * 4]   # the poses' common box
    bb = [Image.new('RGBA', i.size, (0, 0, 0, 0)) for i in ims]
    for i, b2 in zip(ims, bb): b2.paste(i, (0, 0), Image.eval(i.convert('L'), lambda v: 255 if v < 235 else 0))
    xs = [b2.getbbox() for b2 in bb if b2.getbbox()]
    box = (min(b[0] for b in xs) - 16, min(b[1] for b in xs) - 16, max(b[2] for b in xs) + 16, (r['ground'] + OY + 3) * 4)
    ims = [i.crop(box) for i in ims]
    out = Image.new('RGBA', (sum(i.width for i in ims), ims[0].height), (240, 240, 240, 255)); x = 0
    for i in ims: out.alpha_composite(i, (x, 0)); x += i.width
    out.save(out_png)

if __name__ == '__main__':
    import sys
    for path in sys.argv[1:]: demo(path, path.replace('.json', '_rig_demo.png'))
