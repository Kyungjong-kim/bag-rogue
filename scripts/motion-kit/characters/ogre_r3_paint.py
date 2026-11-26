"""Ogre round 3 attack keys, stage 4: the approved rig motion (ogre_r3_rig.py) painted with the approved base's look
(sheet 13; user 2026-11-26: "색칠 진행").

Every key and in-between is posed by the shared rig (rig.py), then painted part by part:
- head and pauldrons: the base's own painted pixels (with their ink), placed on the head and shoulder joints;
- torso: the rig's torso shape filled as the tabard: red | blue split at the spine (moved by the twist), darker
  lower band and back edge, gold trim on the bottom row, a few gold pixels for the lion and the chevron, and the
  tabard tail hanging between the legs (stopping 2 rows above the ground);
- legs: the rig's two-bone legs, 3 px, in the base's colour bands (trousers, knee guard, boot), colour only;
- fists: the base's fist pixels; hammer: handle and the 3D battle-hammer head (props.py); rock: the faceted boulder;
  the quake keys carry the base's own hammer and fists, moved with the chest;
- smear frames: the hammer or rock repeated along its path in flat steel / rock mid tone, the leading copy shaded.
Then the gaps the pose opens are filled, the right/bottom ink closed and lone highlights tidied (ogre_r3_poses), and
each key is linted with the ogre's sheet flags.

Usage: python3 ogre_r3_paint.py <out_dir>   (needs Pillow)
"""
import json, math, os, subprocess, sys
from PIL import Image

HERE = os.path.dirname(os.path.abspath(__file__))
OUT = sys.argv[1]
sys.path.insert(0, os.path.dirname(HERE)); sys.path.insert(0, HERE); sys.argv = sys.argv[:1] + [OUT]
import blob_template as bt          # noqa: E402  slop-exempt: needs sys.path set and argv trimmed before import
import rig                          # noqa: E402  slop-exempt: same
import props                        # noqa: E402  slop-exempt: same
import ogre_r3_motion as om         # noqa: E402  slop-exempt: same
import ogre_r3_poses as op          # noqa: E402  slop-exempt: same
import ogre_r3_rig as orig          # noqa: E402  slop-exempt: same

P0 = om.label()   # the base's parts with their paint

def stamp_of(part, centre):
    return {(x - centre[0], y - centre[1]): c for x, y, c in P0[part]}

HEAD = stamp_of('h', (28, 14))
PAULDRON_N = stamp_of('S', (20, 17))
PAULDRON_F = stamp_of('s', (35, 16))
HOLD = [(x, y, c) for x, y, c in P0['F']]          # the base's hammer and fists (quake keys)

def put_stamp(cv, st, at, code):
    """Place a stamp on a joint: the joint is snapped to one pixel first (so the stamp never tears apart, as
    rounding each cell of a half-pixel joint would)."""
    ax, ay = math.floor(at[0] + 0.5), math.floor(at[1] + 0.5)
    for (dx, dy), c in st.items(): cv.put(ax + dx + op.OX, ay + dy + op.OY, code, c)

def torso(cv, j, k):
    a = j['a']; pel = j['pel']
    poly = rig.torso_poly(orig.RIG, j, k)   # the rig's torso: its top follows the turning shoulders
    floor = min(pel[1] + 1, orig.RIG['ground'] - 3)   # the tabard stops at the hips, at least 3 rows above the ground
    cells = {(x, y) for x, y in props._fill(poly) if y <= floor}
    if not cells: return
    ux, uy = rig.rot((1, 0), a); vx, vy = rig.rot((0, -1), a)   # across (to the right) and up the spine
    loc = {(x, y): ((x + 0.5 - pel[0]) * ux + (y + 0.5 - pel[1]) * uy, (x + 0.5 - pel[0]) * vx + (y + 0.5 - pel[1]) * vy) for x, y in cells}
    vmin = min(v for _, v in loc.values()); seam = k['twist'] * 0.4
    umax_at = {}
    for (x, y), (u, v) in loc.items(): umax_at[round(v)] = max(umax_at.get(round(v), -99), u)
    for (x, y), (u, v) in loc.items():
        low = v - vmin
        if low < 1: c = 'b'                                            # gold trim on the bottom row
        elif u < seam: c = '!' if low < 3 else 'j'                     # red half, darker lower band
        else: c = 'w' if low < 3 or u > umax_at[round(v)] - 2 else '7'   # blue half, darker lower band and back
        cv.put(x + op.OX, y + op.OY, 't', c)
    for du, dv, c in ((-4, 8, 'b'), (-3, 8, 'b'), (-3, 7, 'b'), (-4, 6, 'b'), (3, 4, 'b'), (4, 3, 'b'), (5, 4, 'b')):
        x = pel[0] + du * ux + dv * vx; y = pel[1] + du * uy + dv * vy   # lion (red) and chevron (blue)
        if (math.floor(x), math.floor(y)) in cells: cv.put(math.floor(x) + op.OX, math.floor(y) + op.OY, 't', c)
    for i in range(4):   # the tabard tail between the legs, stopping 2 rows above the ground
        y = math.floor(floor) + i
        if y > orig.RIG['ground'] - 2: break
        cv.put(math.floor(pel[0]) + op.OX, y + op.OY, 't', '!'); cv.put(math.floor(pel[0]) + 1 + op.OX, y + op.OY, 't', '7')

def leg(cv, hip, foot, part):
    hip = (hip[0], min(hip[1], orig.RIG['ground'] - 3))   # a deep crouch folds the short legs; they never vanish
    kn = rig.knee(orig.RIG, hip, foot)
    segs = [(hip, kn), (kn, foot)]; total = sum(math.dist(p, q) for p, q in segs) or 1
    bands = ('7', '7', 'S', 'P', 'P') if part == 'L' else ('w', 'w', 'P', '#', '#')
    xs = [p[0] for s in segs for p in s]; ys = [p[1] for s in segs for p in s]
    for y in range(math.floor(min(ys)) - 2, math.ceil(max(ys)) + 2):
        for x in range(math.floor(min(xs)) - 2, math.ceil(max(xs)) + 2):
            px, py = x + 0.5, y + 0.5; best = None; along = 0
            for (ax, ay), (bx, by) in segs:
                L2 = (bx - ax) ** 2 + (by - ay) ** 2 or 1e-6
                t = max(0, min(1, ((px - ax) * (bx - ax) + (py - ay) * (by - ay)) / L2))
                d = math.hypot(px - (ax + t * (bx - ax)), py - (ay + t * (by - ay)))
                if best is None or d < best[0]: best = (d, along + t * math.sqrt(L2))
                along += math.sqrt(L2)
            if best[0] <= 1.5 and y <= orig.RIG['ground']:
                if y == orig.RIG['ground'] or y == math.floor(foot[1]):   # the foot: 3 px, boot colour (colour only)
                    if abs(x + 0.5 - foot[0]) > 1.5: continue
                    cv.put(x + op.OX, y + op.OY, part, bands[4]); continue
                cv.put(x + op.OX, y + op.OY, part, bands[min(4, int(best[1] / total * 5))])

def fists(cv, hands):
    nf, ff = op.size(op.NEAR_FIST), op.size(op.FAR_FIST)
    cv.item(op.FAR_FIST, round(hands[1][0] - ff[0] / 2), round(hands[1][1] - ff[1] / 2))
    cv.item(op.NEAR_FIST, round(hands[0][0] - nf[0] / 2), round(hands[0][1] - nf[1] / 2))

def hammer(cv, hm, smear=False):
    grip, H, length, A = hm[:4]
    dx, dy = props.proj(props._n(H)); end = (round(grip[0] + dx * length), round(grip[1] + dy * length))
    head = props.hammer_head(end, H, A)
    if smear:   # a flat steel copy along the path
        for (x, y) in head: cv.put(end[0] + x + op.OX, end[1] + y + op.OY, 'F', 'P')
        return
    cv.handle((round(grip[0] - dx * 4), round(grip[1] - dy * 4)), end)
    x0 = min(x for x, _ in head); y0 = min(y for _, y in head)
    cv.item({(x - x0, y - y0): c for (x, y), c in head.items()}, end[0] + x0, end[1] + y0)
    return grip, (grip[0] + dx * 7, grip[1] + dy * 7)

def rock(cv, at, smear=False):
    rw, rh = op.size(op.ROCK)
    if smear:
        for (x, y), c in op.ROCK.items(): cv.put(round(at[0] - rw / 2) + x + op.OX, round(at[1] - rh / 2) + y + op.OY, 'F', 'n')
    else: cv.item(op.ROCK, round(at[0] - rw / 2), round(at[1] - rh / 2))

def leads(k):
    """The key with its hammer's lead mode turned into the head's axis vector; a 'hold' stays a hold (the base's own
    hammer is drawn for it)."""
    k = dict(k)
    if k.get('hammer') and isinstance(k['hammer'][3], str):
        g, H, ln, lead = k['hammer']; k['lead'] = lead; k['hammer'] = (g, H, ln, tuple(rig.lead_of(H, lead)))
    return k

def paint_key(k):
    k = leads(k); j = rig.joints(orig.RIG, k); cv = op.Canvas(); hands = None
    for hm in k.get('smear_hammer', ()): hammer(cv, hm, smear=True)
    for rc in k.get('smear_rock', ()): rock(cv, rc, smear=True)
    if k.get('hammer') and k.get('back'): hands = hammer(cv, k['hammer'])
    leg(cv, j['hip_f'], j['foot_f'], 'l'); leg(cv, j['hip_n'], j['foot_n'], 'L')
    sh = sorted([(j['z_f'], 1, PAULDRON_F, j['sh_f'], 's'), (j['z_n'], 0, PAULDRON_N, j['sh_n'], 'S')])
    for z, _, st, at, c in sh:   # the shoulder turned away goes behind the torso (user review 3)
        if z < 0: put_stamp(cv, st, at, c)
    torso(cv, j, k)
    for z, _, st, at, c in sh:
        if z >= 0: put_stamp(cv, st, at, c)
    put_stamp(cv, HEAD, j['head'], 'h')   # the head over the shoulders: a shoulder never covers the face
    for z, _, st, at, c in sh:   # a shoulder never vanishes (user: "어께가 사라져버리는데?"): if the torso and head
        need = min(5, sum(1 for v in st.values() if v != 'a'))   # hide it, it comes in front of the torso, pushed
        side = -1 if c == 'S' else 1                             # outward until it shows, under the head
        for push in range(0, 4):
            if sum(r.count(c) for r in cv.code) >= need: break
            put_stamp(cv, st, (at[0] + side * push, at[1]), c); put_stamp(cv, HEAD, j['head'], 'h')
    if k.get('hammer') and not k.get('back'): hands = hammer(cv, k['hammer'])
    if k.get('hold'):
        hx, hy = round(j['chest'][0] - 27), round(j['chest'][1] - 22)
        hy = min(hy, orig.RIG['ground'] - 1 - max(y for _, y, c in HOLD if c != 'a'))   # the hammer head rests on, not in, the ground
        for x, y, c in HOLD: cv.put(x + hx + op.OX, y + hy + op.OY, 'F', c)
    if k.get('rock'): rock(cv, k['rock']); hands = k['hands']
    if hands: fists(cv, hands)
    close_gaps(cv)
    grid, meta = op.finish(cv)
    return close_ink(grid), meta

BODY, UPPER = set('htSsLl'), set('htSs')

def close_gaps(cv, reach=2, upper_reach=4):
    """Gaps the pose opens between body parts (a pauldron off the torso, the hip off the leg) are closed: an empty
    cell with body on both sides within `reach` px (`upper_reach` between two upper-body parts), across or down, at
    least one side upper body, takes the nearer side's part and colour; next to the far shoulder it takes the far
    shoulder. Fists and props are left floating; the space between the two legs stays open."""
    code, paint = cv.code, cv.paint; H, W = len(code), len(code[0])
    def side(x, y, dx, dy, reach=reach):
        for k in range(1, reach + 1):
            nx, ny = x + dx * k, y + dy * k
            if not (0 <= nx < W and 0 <= ny < H): return None
            c = code[ny][nx]
            if c == '.': continue
            if c == 'a':   # look past a part's own ink to the part
                continue
            return (k, c, nx, ny)
        return None
    for _ in range(2):
        fills = []
        for y in range(H):
            for x in range(W):
                if code[y][x] != '.': continue
                for (ax, ay), (bx, by) in (((-1, 0), (1, 0)), ((0, -1), (0, 1))):
                    a, b = side(x, y, ax, ay), side(x, y, bx, by)
                    if not (a and b and a[1] in UPPER and b[1] in UPPER):   # between upper-body parts: reach further
                        a, b = side(x, y, ax, ay, upper_reach), side(x, y, bx, by, upper_reach)
                        if not (a and b and a[1] in UPPER and b[1] in UPPER): a, b = side(x, y, ax, ay), side(x, y, bx, by)
                    if a and b and a[1] in BODY and b[1] in BODY and (a[1] in UPPER or b[1] in UPPER):
                        if 's' in (a[1], b[1]):   # the hidden arm's side takes the far shoulder (user: "숨겨진어깨 쪽")
                            k, c, nx, ny = a if a[1] == 's' else b
                        else: k, c, nx, ny = min(a, b)
                        p = paint.get((nx, ny), 'a'); fills.append((x, y, c, p if p != 'a' else om.DEFAULT[c])); break
        for x, y, c, p in fills: code[y][x] = c; paint[(x, y)] = p

def close_ink(g):
    """The template's ink side, closed on the finished key: an empty cell right of or below a colour gets ink, except
    under the feet row and under the lit left contour."""
    g = [list(r) for r in g]; H, W = len(g), len(g[0])
    for y in range(H):
        for x in range(W):
            if g[y][x] in '.a': continue
            if x + 1 < W and g[y][x + 1] == '.': g[y][x + 1] = 'a'
            if y + 1 < H and g[y + 1][x] == '.' and not (x and g[y][x - 1] == '.'): g[y + 1][x] = 'a'
    return [''.join(r) for r in g]

TRAIL = ('c', 'c', 'd', 'd', 'S', 'P')   # newest to oldest: white -> ice blue -> grey (12 §5)

def head_centre(hm):
    grip, H, length, _ = hm; dx, dy = props.proj(props._n(H))
    return grip[0] + dx * (length + 3), grip[1] + dy * (length + 3)

def trail(points, thick):
    """A crescent trail along `points` (oldest first, base coords): discs growing to `thick`/2 px at the newest end,
    coloured newest to oldest white -> ice blue -> grey. Returns {(x, y): char}. Drawn behind the body and the hammer in the
    previews, so it shows round them and never covers the head."""
    cells = {}; n = len(points)
    for i, (px, py) in enumerate(points):
        f = (i + 1) / n; r = max(0.6, thick / 2 * f)
        col = TRAIL[min(len(TRAIL) - 1, int((1 - f) * len(TRAIL)))]
        for y in range(math.floor(py - r), math.ceil(py + r) + 1):
            for x in range(math.floor(px - r), math.ceil(px + r) + 1):
                if (x + 0.5 - px) ** 2 + (y + 0.5 - py) ** 2 <= r * r:
                    if (x, y) not in cells or TRAIL.index(col) < TRAIL.index(cells[(x, y)]): cells[(x, y)] = col
    return cells

def lint(g, meta, tag):
    path = f'{OUT}/{tag}.json'; json.dump(g, open(path, 'w')); w, h = meta['canvas']
    out = subprocess.run([sys.executable, os.path.join(bt.ROOT, 'scripts/motion-kit/lint72.py'), path, '--canvas', f'{w}x{h}',
                          '--accents', '3', '--skin', 'YZl', '--legs', '8', '--ink', 'rb', '--skip', 'eyes,toe',
                          '--material', 'onq'], capture_output=True, text=True).stdout
    return [l for l in out.splitlines() if l.startswith('FAIL')]

def frames_of(attack):
    """The attack's frames by its TIMING: (kind, key, ms). The hammerSwing's smear frames carry the swing effect
    (`fx`, a crescent trail along the head's path) and the key after each one a fading trail."""
    plan = orig.TIMING[attack]; R = orig.RIG
    K = lambda n: leads(R['rest'] if n == 'rest' else orig.KEYS[n])
    out = []; fade = None
    for (n0, hold, how), (n1, _, _) in zip(plan, plan[1:]):
        a, b = K(n0), K(n1)
        key = dict(a)
        if fade: key['fx'] = fade; fade = None
        out.append((n0, key, hold))
        if bool(a.get('hold')) != bool(b.get('hold')):   # into or out of a held base hammer: in-between as a hammer prop
            a, b = rig.resolved(R, a) if a.get('hold') else a, rig.resolved(R, b) if b.get('hold') else b
        if how == 'ease':
            for t in (0.3, 0.7): out.append(('tween', rig.lerp(a, b, t), 70))
            continue
        k = rig.lerp(a, b, 0.6)
        if 'hammer' in a and 'hammer' in b: k['smear_hammer'] = [rig.lerp(a, b, t)['hammer'] for t in (0.15, 0.3, 0.45)]
        if 'rock' in a and 'rock' in b: k['smear_rock'] = [rig.lerp(a, b, t)['rock'] for t in (0.2, 0.4)]
        if attack == 'hammerSwing' and 'hammer' in a and 'hammer' in b:   # the swing effect (user, review 2) replaces the
            k.pop('smear_hammer', None)                                     # flat smear copies on the swing
            k['fx'] = trail([head_centre(rig.lerp(a, b, t / 20)['hammer']) for t in range(0, 11)], 7)   # ends behind the head (0.6)
            fade = trail([head_centre(rig.lerp(a, b, t / 20)['hammer']) for t in range(10, 19)], 5)
        out.append(('smear', k, 50))
    last = dict(K(plan[-1][0]))
    if fade: last['fx'] = fade
    out.append((plan[-1][0], last, plan[-1][1]))
    return out

def main():
    os.makedirs(OUT, exist_ok=True)
    pal = bt.palette(); report = {}; sc = 5
    for g, names in orig.GROUPS.items():
        keys = []
        for n in names:   # the keys as stills, held (the user's raw keys; the rest pose uses the hold)
            grid, meta = paint_key(orig.KEYS[n]); report[n] = {**meta, 'lint_fail': lint(grid, meta, n)}
            bt.sprite(grid, pal).save(f'{OUT}/{n}.png'); keys.append((grid, meta))
        Hm = max(m['canvas'][1] for _, m in keys)
        sheet = Image.new('RGBA', (sum(m['canvas'][0] for _, m in keys) * sc + 20 * len(keys), Hm * sc), (232, 232, 232, 255)); x = 0
        for grid, meta in keys:
            im = bt.sprite(grid, pal).resize((meta['canvas'][0] * sc, meta['canvas'][1] * sc), Image.NEAREST)
            sheet.alpha_composite(im, (x, Hm * sc - im.height)); x += im.width + 20
        sheet.save(f'{OUT}/{g}_sheet.png')
        fl = frames_of(g)
        fr = [(paint_key(k), d, k.get('fx')) for _, k, d in fl]   # the animation with in-betweens and smears
        fxs = [(x, y) for _, _, fx in fr if fx for x, y in fx]
        half = max([max(m['pivot_feet'][0], m['canvas'][0] - m['pivot_feet'][0]) for (_, m), _, _ in fr] +
                   [abs(x + 0.5 - 26.5) + 2 for x, _ in fxs])
        top = max([m['pivot_feet'][1] for (_, m), _, _ in fr] + [35 - y + 2 for _, y in fxs])
        Hh = int(top) + 1; ims = []; fxdir = f'{OUT}/fx'; os.makedirs(fxdir, exist_ok=True)
        for i, ((grid, meta), d, fx) in enumerate(fr):
            f = bt.floor_image(int(2 * half) + 8, Hh + 6)
            ox, oy = int(half - meta['pivot_feet'][0]) + 4, Hh - 1 - meta['pivot_feet'][1] + 3
            if fx:   # the effect layer, behind the body and the hammer (so it never covers the head); saved on its own
                lay = Image.new('RGBA', f.size, (0, 0, 0, 0))
                for (x, y), c in fx.items():
                    X, Y = int(half - 26.5 + x + 0.5) + 4, Hh - 1 - (35 - y) + 3
                    if 0 <= X < f.width and 0 <= Y < f.height: lay.putpixel((X, Y), pal[c])
                f.alpha_composite(lay); lay.save(f'{fxdir}/{g}_fx_{i}.png')
            sp = bt.sprite(grid, pal); f.alpha_composite(sp, (ox, oy))
            ims.append(f.resize((f.width * 3, f.height * 3), Image.NEAREST).convert('P'))
        fr = [(a, d) for a, d, _ in fr]
        ims[0].save(f'{OUT}/{g}.gif', save_all=True, append_images=ims[1:], duration=[d for _, d in fr], loop=0)
        n = (len(ims) + 1) // 2; W2, H2 = ims[0].size
        strip = Image.new('RGBA', (W2 * n, H2 * 2), (255, 255, 255, 255))
        for i, im in enumerate(ims): strip.alpha_composite(im.convert('RGBA'), ((i % n) * W2, (i // n) * H2))
        strip.save(f'{OUT}/{g}_frames.png')
    json.dump(report, open(f'{OUT}/paint_qa.json', 'w'), indent=1)
    for n, r in report.items(): print(n, r)

if __name__ == '__main__':
    main()
