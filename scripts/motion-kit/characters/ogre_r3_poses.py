"""Ogre round 3 attack keys: 3 per attack (sheet 13, "Ogre round 3 - attack poses", confirmed 2026-11-26).

quake: lift the near foot -> foot highest, leaning back -> stomp, body dropped.
hammerSwing (swingUp / swing / swingEnd): a level baseball-bat swing round the body: wind-up behind at shoulder height
  -> hit level, far out in front -> follow-through carried on round to the right and away (overhead is the slam's).
boulder (lift): hammer hidden; grab the rock low -> military press overhead -> hurl it forward and down.
slam (a dunk): gather low, hammer cocked behind the head -> high in the air, stretched -> slammed down in front.
Legs are worked out per key (the swing: load, stride and drive, pivot through).

The body is the approved base's parts (head, shoulders, torso, legs, with their paint). The fists are the user's own
pixels used as stamps. The hammer is a battle hammer seen from each key's 3D angle (user 2026-11-26): the handle,
then the head across its end (`hammer_head`: block with a striking face, back spike, top spike), its face leading
the swing (`lead_level` for the bat swing, `lead_overhead` for the slam); the quake keys keep the base's own hammer, which is level. The rock is drawn here:
the faceted warm grey-brown boulder of the user's reference (2026-11-26). Legs keep the hip on
the torso and the foot on the ground (or lifted), folding or stretching in the middle; feet are colour only.

Usage: python3 ogre_r3_poses.py <out_dir>   (needs Pillow)
"""
import json, math, os, subprocess, sys
from PIL import Image

HERE = os.path.dirname(os.path.abspath(__file__))
OUT = sys.argv[1]
sys.path.insert(0, os.path.dirname(HERE)); sys.argv = sys.argv[:1] + [OUT]
import blob_template as bt          # noqa: E402  slop-exempt: needs sys.path set and argv trimmed before import
import blob_motion as bm            # noqa: E402  slop-exempt: same
import ogre_r3_motion as om         # noqa: E402  slop-exempt: same

BASE = om.BASE
OX, OY = 30, 30                      # working canvas offset; the base's feet row 35 sits on row GROUND
WC, HC = 120, 70
GROUND = 35 + OY
FEET_X = 26.5 + OX                   # the base's feet centre

def stamp(x0, x1, y0, y1, keep):
    """{(dx, dy): char} from the base box, the cells `keep` accepts plus ink touching them; origin = box top-left."""
    cells = {(x, y): BASE[y][x] for y in range(y0, y1 + 1) for x in range(x0, x1 + 1) if keep(BASE[y][x], x, y)}
    for y in range(y0, y1 + 1):
        for x in range(x0, x1 + 1):
            if BASE[y][x] == 'a' and any((x + dx, y + dy) in cells and cells[(x + dx, y + dy)] != 'a'
                                         for dx, dy in ((1, 0), (-1, 0), (0, 1), (0, -1))):
                cells[(x, y)] = 'a'
    return {(x - x0, y - y0): c for (x, y), c in cells.items()}

NEAR_FIST = stamp(17, 23, 23, 30, lambda c, x, y: c in 'YZ')
FAR_FIST = stamp(31, 39, 18, 25, lambda c, x, y: c in 'YZ')
HAMMER_HEAD = stamp(0, 13, 20, 34, lambda c, x, y: c in 'PS#' and not (x >= 13 and 26 <= y <= 28))

CAM = (0.0, 0.37, 0.93)     # toward the viewer: the 3/4 top-down camera, a little above
LIGHT = (-0.6, 0.7, 0.5)    # top-left, toward the viewer

def _n(v):
    l = sum(c * c for c in v) ** 0.5; return tuple(c / l for c in v)

def _dot(a, b): return sum(x * y for x, y in zip(a, b))

def _cross(a, b): return (a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0])

def proj(v):
    """World offset (x right, y up, z toward the viewer) to screen pixels (y down; nearer is lower)."""
    return v[0], -v[1] + 0.4 * v[2]

def _fill(poly):
    """Pixels whose centres lie in a convex screen polygon."""
    xs = [p[0] for p in poly]; ys = [p[1] for p in poly]; out = set()
    for y in range(math.floor(min(ys)) - 1, math.ceil(max(ys)) + 1):
        for x in range(math.floor(min(xs)) - 1, math.ceil(max(xs)) + 1):
            px, py = x + 0.5, y + 0.5; sg = 0; ok = True
            for i in range(len(poly)):
                (x1, y1), (x2, y2) = poly[i], poly[(i + 1) % len(poly)]
                cr = (x2 - x1) * (py - y1) - (y2 - y1) * (px - x1)
                if abs(cr) < 1e-9: continue
                if sg == 0: sg = 1 if cr > 0 else -1
                elif (cr > 0) != (sg > 0): ok = False; break
            if ok: out.add((x, y))
    return out

def hammer_head(end, H, A, face=8, block=(-3, 5), spike=9, top=3):
    """A battle hammer head (user: "gif 처럼 배틀해머 모양"), seen from this key's 3D angle: across the handle's end
    (the T), a short block from `block[0]` to `block[1]` px along A with a flat striking face (`face` px square) on
    the +A side, a spike `spike` px long on the -A side, and a small spike `top` px beyond the handle's end. Each
    visible face of each solid is filled and shaded by its normal (top light S, lit sides P, the rest #); solids are
    drawn far to near. Returns {(x, y): char} in screen coords relative to the handle's end."""
    H = _n(H); A = _n(tuple(a - _dot(A, H) * h for a, h in zip(A, H))); B = _cross(A, H)
    h = face / 2; c0 = tuple(x * (h - 1) for x in H)   # the handle passes through the block's middle
    P = lambda a, hh, b: tuple(c0[i] + a * A[i] + hh * H[i] + b * B[i] for i in range(3))
    faces = []
    a0, a1 = block   # the block: 6 quads
    for ax, sign in ((0, 1), (0, -1), (1, 1), (1, -1), (2, 1), (2, -1)):
        quad = []
        for s1, s2 in ((1, 1), (1, -1), (-1, -1), (-1, 1)):
            v = [None, None, None]; v[ax] = sign; o = [k for k in range(3) if k != ax]; v[o[0]] = s1; v[o[1]] = s2
            quad.append(P(a1 if v[0] > 0 else a0, v[1] * h, v[2] * h))
        n = (A, H, B)[ax]; faces.append((tuple(sign * x for x in n), quad))
    def pyramid(base, tip):
        cen = tuple(sum(p[i] for p in base) / 4 for i in range(3))
        for k in range(4):
            tri = [base[k], base[(k + 1) % 4], tip]
            n = _n(_cross(tuple(tri[1][i] - tri[0][i] for i in range(3)), tuple(tri[2][i] - tri[0][i] for i in range(3))))
            if _dot(n, tuple(tri[0][i] - cen[i] for i in range(3))) < 0: n = tuple(-x for x in n)
            faces.append((n, tri))
    hb = h - 2   # the back spike, on the -A side
    pyramid([P(a0, hb, hb), P(a0, hb, -hb), P(a0, -hb, -hb), P(a0, -hb, hb)], P(a0 - spike, 0, 0))
    ht = 1.5     # the top spike, beyond the handle's end
    pyramid([P(-ht, h, -ht), P(ht, h, -ht), P(ht, h, ht), P(-ht, h, ht)], P(0, h + top, 0))
    out = {}
    L = _n(LIGHT)
    for n, poly in sorted(faces, key=lambda f: _dot(f[0], CAM)):
        if _dot(n, CAM) <= 0: continue
        c = 'S' if n[1] > 0.5 else 'P' if _dot(n, L) > 0.35 else '#'
        for px in _fill([proj(p) for p in poly]): out[px] = c
    return out

def lead_level(H):
    """The face leads a level (bat) swing, which turns back -> front (toward the viewer) -> right -> away: the
    tangent of that turn about the vertical axis."""
    return _cross((0, 1, 0), _n(H))

def lead_overhead(H):
    """The face leads an overhead (slam) swing: the tangent of a turn about the view axis."""
    return _cross(_n(H), (0, 0, 1))

def size(st):
    return max(x for x, _ in st) + 1, max(y for _, y in st) + 1

def rock():
    """The boulder the user asked for (reference 2026-11-26): roundish and faceted, warm grey-brown, flat facets lit
    from the top-left (`o` light, `n` mid, `q` dark toward the bottom-right), thin `q` cracks; 16 x 15. The game's
    #222222 ink goes on its right and bottom when it is stamped."""
    poly = [(5, 0), (11, 0), (15, 4), (16, 9), (13, 14), (7, 15), (2, 13), (0, 8), (1, 3)]
    def inside(px, py):
        sg = 0
        for i in range(len(poly)):
            (x1, y1), (x2, y2) = poly[i], poly[(i + 1) % len(poly)]
            cr = (x2 - x1) * (py - y1) - (y2 - y1) * (px - x1)
            if cr == 0: continue
            if sg == 0: sg = 1 if cr > 0 else -1
            elif (cr > 0) != (sg > 0): return False
        return True
    cells = {}
    cx, cy = 7.5, 7.0
    for y in range(16):
        for x in range(17):
            if not inside(x + 0.5, y + 0.5): continue
            ax = math.atan2(y + 0.5 - cy, x + 0.5 - cx)           # facets by direction from the middle
            d = math.hypot(x + 0.5 - cx, y + 0.5 - cy)
            if d < 3.2: tone = 'n'                                # the middle facet
            elif -2.6 < ax < -0.9: tone = 'o'                     # top
            elif ax <= -2.6 or ax > 2.7: tone = 'o'               # left
            elif -0.9 <= ax < 0.6: tone = 'n'                     # right
            elif 0.6 <= ax < 2.0: tone = 'q'                      # bottom-right, away from the light
            else: tone = 'n'                                      # bottom-left
            cells[(x, y)] = tone
    for x, y in ((4, 4), (5, 5), (5, 6), (10, 3), (11, 4), (9, 9), (10, 10), (3, 10)):   # cracks
        if cells.get((x, y)) in ('o', 'n'): cells[(x, y)] = 'q'
    return cells

ROCK = rock()

class Canvas:
    def __init__(self):
        self.code = [['.'] * WC for _ in range(HC)]; self.paint = {}

    def put(self, x, y, code, c):
        if 0 <= x < WC and 0 <= y < HC:
            self.code[y][x] = 'a' if c == 'a' else code; self.paint[(x, y)] = c

    def item(self, cells, x0, y0, code='F', ink=True):
        """Stamp an item (base coords) in front, with #222222 on its right and bottom."""
        for (dx, dy), c in cells.items(): self.put(x0 + dx + OX, y0 + dy + OY, code, c)
        if ink:
            for (dx, dy), c in cells.items():
                if c == 'a': continue
                for ex, ey in ((1, 0), (0, 1)):
                    if (dx + ex, dy + ey) not in cells: self.put(x0 + dx + ex + OX, y0 + dy + ey + OY, code, 'a')

    def hammer(self, grip, H, length, A):
        """Handle from 4 px behind the lower hand's grip to `length` px along the 3D direction H, then the 3D head
        across its end."""
        dx, dy = proj(_n(H)); end = (round(grip[0] + dx * length), round(grip[1] + dy * length))
        self.handle((round(grip[0] - dx * 4), round(grip[1] - dy * 4)), end)   # a pommel below the lower hand
        head = hammer_head(end, H, A); x0 = min(x for x, _ in head); y0 = min(y for _, y in head)
        self.item({(x - x0, y - y0): c for (x, y), c in head.items()}, end[0] + x0, end[1] + y0)

    def handle(self, p0, p1):
        """2 px handle from p0 to p1 (base coords): the upper pixel lit, the lower dark, ink under and right."""
        (x0, y0), (x1, y1) = p0, p1; n = max(abs(x1 - x0), abs(y1 - y0)); pts = {}
        for i in range(n + 1):
            x = round(x0 + (x1 - x0) * i / n); y = round(y0 + (y1 - y0) * i / n)
            if abs(x1 - x0) >= abs(y1 - y0): pts[(x, y)] = 'P'; pts.setdefault((x, y + 1), '#')
            else: pts[(x, y)] = 'P'; pts.setdefault((x + 1, y), '#')
        self.item({(x - min(a for a, _ in pts), y - min(b for _, b in pts)): c for (x, y), c in pts.items()},
                  min(a for a, _ in pts), min(b for _, b in pts))

def legs(cv, P, part, hip_y, foot_y, foot_dx):
    """Draw a leg from its hip row (on the torso) to its foot row: rows dropped from the middle to fold it, the top row
    repeated to stretch it, and the rows below the hip sheared toward `foot_dx`."""
    cells = P[part]; rows = sorted({y for _, y, c in cells if c != 'a'}); n = foot_y - hip_y + 1
    src = rows[:1] * max(0, n - len(rows)) + rows if n >= len(rows) else rows[:1] + rows[len(rows) - n + 1:]
    for i, sy in enumerate(src):
        off = round(foot_dx * min(i, n - 2) / max(1, n - 2)) if n > 1 else 0
        for x, y, c in cells:
            if y == sy or (c == 'a' and y == sy + 1 and i == n - 1 and y < 35):
                cv.put(x + off + OX, hip_y + i + (y - sy) + OY, part, c)

def bend_off(y, bend):
    """Upper body bent `bend` degrees about the hip (row 31; + forward, the way he faces): a cell r rows above the hip
    moves r*tan forward and r*(1-cos) down, so the head travels most and the hip stays (user: the hammer's weight
    bends the body)."""
    r = max(0, 31 - y); t = math.radians(bend)
    return round(r * math.tan(t)), round(r * (1 - math.cos(t)))

def body(cv, P, moves, near, far, by=0, bend=0):
    """near/far: (foot_y, foot_dx) for each leg; moves: part -> (dx, dy) for h S s t; `bend` about the hip."""
    hip = 31 + by
    legs(cv, P, 'l', hip, far[0], far[1]); legs(cv, P, 'L', hip, near[0], near[1])
    for p in ('s', 't', 'h', 'S'):
        dx, dy = moves.get(p, (0, by))
        for x, y, c in P[p]:
            if p == 't' and y + dy > 33: continue   # the tabard tail stops 2 rows above the ground (ink closes it)
            bx, bdy = bend_off(y, bend)
            cv.put(x + dx + bx + OX, y + dy + bdy + OY, p, c)

def finish(cv):
    bm.W, bm.H = WC, HC
    codes = bm.close_leg_ink(bm.fill_holes([r[:] for r in cv.code]))
    base = {'S': 'P', 'l': 'Y', 'j': '!', 'o': 'n'}   # shading B: a lone light pixel takes its base tone
    for (x, y), c in list(cv.paint.items()):
        if c in base and codes[y][x] not in '.a' and not any(cv.paint.get((x + dx, y + dy)) == c and codes[y + dy][x + dx] not in '.a'
                                                              for dx, dy in ((1, 0), (-1, 0), (0, 1), (0, -1))):
            cv.paint[(x, y)] = base[c]
    g = [''.join('.' if k == '.' else 'a' if k == 'a' else (cv.paint.get((x, y)) if cv.paint.get((x, y), 'a') != 'a'
                                                             else om.DEFAULT[k]) for x, k in enumerate(r)) for y, r in enumerate(codes)]
    xs = [x for r in g for x, c in enumerate(r) if c != '.']; ys = [y for y, r in enumerate(g) if r.strip('.')]
    half = int(max(FEET_X - min(xs), max(xs) - FEET_X) + 0.5) + 1
    x0 = int(FEET_X - half + 0.5); x1 = int(FEET_X + half + 0.5)
    y0 = min(ys)
    return [r[x0:x1] for r in g[y0:GROUND + 1]], {'canvas': [x1 - x0, GROUND + 1 - y0], 'pivot_feet': [FEET_X - x0, GROUND - y0]}

def body_parts():
    """The base's parts, plus what the fists and the handle hid: the user only drew the torso and shoulders where they
    showed. Cells the base gave to the hammer group take the bulky template's part there (shifted as the ogre was
    built, `ogre_r3.OX`), painted like the rest of the ogre: the tabard red | blue with dark lower and back bands and
    the gold trim row; shoulders steel; template ink stays ink."""
    P = om.label()
    hid = {(x, y) for x, y, c in P['F']}
    tpl = bt.flat_grid('big_bulky'); own = bt.ink_owner(tpl); TX = 6
    trows = {}
    for y, r in enumerate(tpl):
        for x, c in enumerate(r):
            if c == 't': trows.setdefault(y, []).append(x + TX)
    tb = 29
    for y, r in enumerate(tpl):
        for x, c in enumerate(r):
            part = own.get((x, y)) if c == 'a' else c
            X = x + TX
            if (X, y) not in hid or part not in ('t', 'S', 's', 'h'): continue
            if c == 'a': paint = 'a'
            elif part == 't':
                xs = trows[y]
                paint = ('b' if y == tb else ('!' if y >= tb - 2 else 'j') if X < 27 else
                         'w' if X >= max(xs) - 1 or y >= tb - 2 else '7')
            else: paint = {'S': 'P', 's': '#', 'h': 'Y'}[part]
            P[part].append((X, y, paint))
    return P

def keys():
    P = body_parts(); out = {}
    def frame(moves, near, far, by, items_back=(), items_front=(), base_hammer=None, bend=0):
        cv = Canvas()
        for fn in items_back: fn(cv)
        body(cv, P, moves, near, far, by, bend)
        if base_hammer is not None:   # the base's own hammer and fists, bent with the body at the grip rows
            dx, dy = base_hammer; bx, bdy = bend_off(23, bend)
            for x, y, c in P['F']: cv.put(x + dx + bx + OX, y + dy + bdy + OY, 'F', c)
        for fn in items_front: fn(cv)
        return finish(cv)
    up = lambda dx, dy: {p: (dx, dy) for p in 'htSs'}
    G = 35
    nf, ff = size(NEAR_FIST), size(FAR_FIST); hw, hh = size(HAMMER_HEAD); rw, rh = size(ROCK)
    fists = lambda nx, ny, fx, fy: (lambda cv: (cv.item(FAR_FIST, fx - ff[0] // 2, fy - ff[1] // 2), cv.item(NEAR_FIST, nx - nf[0] // 2, ny - nf[1] // 2)))
    def on_handle(grip, H, gap=7):
        """One hand above the other on the handle (user: "윗손 아랫손처럼"): the near fist at the grip, the far fist
        `gap` px further along the handle."""
        dx, dy = proj(_n(H))
        return fists(grip[0], grip[1], round(grip[0] + dx * gap), round(grip[1] + dy * gap))

    # quake: near foot up, leaning back; the hammer group stays in the fists
    out['quake_f0'] = frame(up(-1, 0), (G - 2, -1), (G, 0), 0, base_hammer=(-1, 0))
    out['quake_f1'] = frame(up(-1, -1), (G - 4, -2), (G, 0), -1, base_hammer=(-1, -1))
    out['quake_f2'] = frame(up(0, 1), (G, -1), (G, 1), 1, base_hammer=(0, 1))

    # hammerSwing: a real batter's swing (sheet 13 table): load -> contact -> follow-through. The near leg is the back
    # leg, the far leg the front one (he faces right). Shoulders move on their own to show the torso turning.
    def swing_keys():
        Hu = (-0.6, 0.6, -0.5)          # cocked up and back
        Hc = (0.9, -0.05, 0.4)          # level, out in front
        He = (0.3, 0.5, -0.8)           # wrapped round behind the front shoulder
        return {
            'swing_up': frame({'h': (-1, 1), 't': (-2, 1), 'S': (-2, 1), 's': (-1, 0)}, (G, -2), (G - 2, 1), 1,
                              items_back=(lambda cv: cv.hammer((15, 17), Hu, 22, lead_level(Hu)),),
                              items_front=(on_handle((15, 17), Hu),)),
            'swing': frame({'h': (1, 1), 't': (1, 1), 'S': (3, 1), 's': (1, 0)}, (G, -2), (G, 4), 1,
                           items_front=(lambda cv: cv.hammer((38, 22), Hc, 22, lead_level(Hc)), on_handle((38, 22), Hc))),
            'swing_end': frame({'h': (1, 0), 't': (1, 0), 'S': (4, -1), 's': (0, -2)}, (G - 1, 1), (G, 3), 0,
                               items_back=(lambda cv: cv.hammer((37, 17), He, 22, lead_level(He)),),
                               items_front=(on_handle((37, 17), He),)),
        }
    out.update(swing_keys())

    # boulder: hammer hidden; grab low -> military press -> hurl forward and down
    out['lift_f0'] = frame({'h': (1, 1), 't': (0, 1), 'S': (0, 1), 's': (0, 1)}, (G, -1), (G, 1), 1,
                           items_front=(lambda cv: cv.item(ROCK, 30, 20), fists(29, 27, 46, 27)))
    out['lift_f1'] = frame(up(0, 0), (G, 0), (G, 0), 0,
                           items_front=(lambda cv: cv.item(ROCK, 28 - rw // 2, -5), fists(21, 9, 36, 8)))
    out['lift_f2'] = frame({'h': (2, 1), 't': (1, 1), 'S': (1, 1), 's': (1, 1)}, (G, -1), (G, 2), 1,
                           items_front=(lambda cv: cv.item(ROCK, 40, 16), fists(37, 19, 41, 15)))

    # slam as a dunk (user: "덩크슬램 모션"): gather low, hammer cocked behind the head -> high in the air, stretched,
    # hammer up and back -> slammed down in front on landing, crouched
    def cocked(grip, H, length):
        return lambda cv: cv.hammer(grip, H, length, lead_overhead(H))
    H0 = (-0.55, 0.85, -0.2)
    out['slam_f0'] = frame(up(0, 3), (G, -1), (G, 1), 3, items_back=(cocked((25, 15), H0, 17),), items_front=(on_handle((25, 15), H0),))
    H1 = (-0.25, 1, -0.2)
    out['slam_f1'] = frame(up(0, -6), (G - 3, -1), (G - 3, 1), -6, items_back=(cocked((26, 4), H1, 17),), items_front=(on_handle((26, 4), H1),))
    def impact(cv):
        H = (1, -0.25, 0.2); cv.hammer((36, 21), H, 15, lead_overhead(H))   # the face down on the ground
    out['slam_f2'] = frame({'h': (2, 3), 't': (1, 3), 'S': (1, 3), 's': (1, 3)}, (G, -2), (G, 2), 3,
                           items_front=(impact, on_handle((36, 21), (1, -0.25, 0.2))))
    return out

ATTACKS = {'quake': (['quake_f0', 'quake_f1', 'quake_f2'], 267), 'hammerSwing': (['swing_up', 'swing', 'swing_end'], 300),
           'boulder': (['lift_f0', 'lift_f1', 'lift_f2'], 333), 'slam': (['slam_f0', 'slam_f1', 'slam_f2'], 300)}

def lint(g, meta, tag):
    path = f'{OUT}/{tag}.json'; json.dump(g, open(path, 'w'))
    w, h = meta['canvas']
    return [l for l in subprocess.run([sys.executable, os.path.join(bt.ROOT, 'scripts/motion-kit/lint72.py'), path,
                                       '--canvas', f'{w}x{h}', '--accents', '3', '--skin', 'YZl', '--legs', '8', '--ink', 'rb',
                                       '--skip', 'eyes,toe', '--material', 'onq'], capture_output=True, text=True).stdout.splitlines()
            if l.startswith('FAIL')]

def main():
    os.makedirs(OUT, exist_ok=True)
    pal = bt.palette(); ks = keys(); report = {}
    for attack, (names, ms) in ATTACKS.items():
        ims = []
        for n in names:
            g, meta = ks[n]; report[n] = {**meta, 'lint_fail': lint(g, meta, n)}
            sp = bt.sprite(g, pal); sp.save(f'{OUT}/{n}.png'); ims.append(sp)
        Hm = max(i.height for i in ims); sc = 5
        sheet = Image.new('RGBA', (sum(i.width for i in ims) * sc + 20 * len(ims), Hm * sc), (232, 232, 232, 255)); x = 0
        frames = []
        half = max(max(ks[n][1]['pivot_feet'][0], i.width - ks[n][1]['pivot_feet'][0]) for n, i in zip(names, ims))
        for n, i in zip(names, ims):   # the GIF lines every key up on its feet pivot
            b = i.resize((i.width * sc, i.height * sc), Image.NEAREST); sheet.alpha_composite(b, (x, Hm * sc - b.height)); x += b.width + 20
            f = Image.new('RGBA', (int(2 * half * sc), Hm * sc), (232, 232, 232, 255))
            f.alpha_composite(b, (int((half - ks[n][1]['pivot_feet'][0]) * sc), Hm * sc - b.height)); frames.append(f.convert('P'))
        sheet.save(f'{OUT}/{attack}_sheet.png')
        frames[0].save(f'{OUT}/{attack}.gif', save_all=True, append_images=frames[1:], duration=ms, loop=0)
    json.dump(report, open(f'{OUT}/poses_qa.json', 'w'), indent=1)
    for n, r in report.items(): print(n, r)

if __name__ == '__main__':
    main()
