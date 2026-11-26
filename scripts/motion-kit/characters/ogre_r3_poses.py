"""Ogre round 3 attack keys: 3 per attack (sheet 13, "Ogre round 3 - attack poses", confirmed 2026-11-26).

quake: lift the near foot -> foot highest, leaning back -> stomp, body dropped.
hammerSwing (swingUp / swing / swingEnd): like a baseball bat: wind-up far back -> hit far out front -> follow-through
  up behind the front shoulder.
boulder (lift): hammer hidden; grab the rock low -> military press overhead -> hurl it forward and down.
slam: crouch, hammer overhead -> in the air -> impact, hammer head on the ground in front.

The body is the approved base's parts (head, shoulders, torso, legs, with their paint). The fists and the hammer head
are the user's own pixels used as stamps; the handle and the hexagonal grey rock are drawn here. Legs keep the hip on
the torso and the foot on the ground (or lifted), folding or stretching in the middle; feet are colour only.

Usage: python3 ogre_r3_poses.py <out_dir>   (needs Pillow)
"""
import json, os, subprocess, sys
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

def size(st):
    return max(x for x, _ in st) + 1, max(y for _, y in st) + 1

def rock():
    """Hexagonal grey stone, 14 x 12: light band on top, dark back and lower band, a crack (0x72 grey-blue ramp)."""
    w, h = 14, 12; cells = {}
    for y in range(h):
        inset = max(0, 3 - y, y - (h - 4))
        for x in range(inset, w - inset):
            dark = x >= w - inset - 2 or y >= h - 2
            cells[(x, y)] = 'S' if y <= 1 and not dark else '#' if dark else 'P'
    for x, y in ((5, 4), (6, 5), (6, 6), (7, 7)):
        cells[(x, y)] = '#'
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

def body(cv, P, moves, near, far, by=0):
    """near/far: (foot_y, foot_dx) for each leg; moves: part -> (dx, dy) for h S s t."""
    hip = 31 + by
    legs(cv, P, 'l', hip, far[0], far[1]); legs(cv, P, 'L', hip, near[0], near[1])
    for p in ('s', 't', 'h', 'S'):
        dx, dy = moves.get(p, (0, by))
        for x, y, c in P[p]:
            if p == 't' and y + dy > 33: continue   # the tabard tail stops 2 rows above the ground (ink closes it)
            cv.put(x + dx + OX, y + dy + OY, p, c)

def finish(cv):
    bm.W, bm.H = WC, HC
    codes = bm.close_leg_ink(bm.fill_holes([r[:] for r in cv.code]))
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
    def frame(moves, near, far, by, items_back=(), items_front=(), base_hammer=None):
        cv = Canvas()
        for fn in items_back: fn(cv)
        body(cv, P, moves, near, far, by)
        if base_hammer is not None:
            dx, dy = base_hammer
            for x, y, c in P['F']: cv.put(x + dx + OX, y + dy + OY, 'F', c)
        for fn in items_front: fn(cv)
        return finish(cv)
    up = lambda dx, dy: {p: (dx, dy) for p in 'htSs'}
    G = 35
    nf, ff = size(NEAR_FIST), size(FAR_FIST); hw, hh = size(HAMMER_HEAD); rw, rh = size(ROCK)
    fists = lambda nx, ny, fx, fy: (lambda cv: (cv.item(FAR_FIST, fx - ff[0] // 2, fy - ff[1] // 2), cv.item(NEAR_FIST, nx - nf[0] // 2, ny - nf[1] // 2)))

    # quake: near foot up, leaning back; the hammer group stays in the fists
    out['quake_f0'] = frame(up(-1, 0), (G - 2, -1), (G, 0), 0, base_hammer=(-1, 0))
    out['quake_f1'] = frame(up(-1, -1), (G - 4, -2), (G, 0), -1, base_hammer=(-1, -1))
    out['quake_f2'] = frame(up(0, 1), (G, -1), (G, 1), 1, base_hammer=(0, 1))

    # hammerSwing: a baseball swing
    def swing_up(cv):   # wind-up: fists at the back shoulder, hammer up and back
        cv.handle((18, 16), (9, 4)); cv.item(HAMMER_HEAD, 9 - hw + 2, 4 - hh // 2)
    out['swing_up'] = frame(up(-1, 0), (G, -1), (G, 1), 0, items_back=(swing_up,), items_front=(fists(17, 18, 21, 15),))
    def swing_hit(cv):  # the hit: fists far out front, hammer level
        cv.handle((44, 23), (53, 23)); cv.item(HAMMER_HEAD, 53, 23 - hh // 2 - 1)
    out['swing'] = frame(up(1, 0), (G, 1), (G, -1), 0, items_front=(swing_hit, fists(41, 24, 46, 23)))
    def swing_end(cv):  # follow-through: fists high in front, hammer up behind the front shoulder
        cv.handle((38, 13), (40, 1)); cv.item(HAMMER_HEAD, 40 - hw // 2, 1 - hh + 1)
    out['swing_end'] = frame(up(1, 0), (G, 0), (G, 0), 0, items_back=(swing_end,), items_front=(fists(36, 15, 40, 12),))

    # boulder: hammer hidden; grab low -> military press -> hurl forward and down
    out['lift_f0'] = frame({'h': (1, 1), 't': (0, 1), 'S': (0, 1), 's': (0, 1)}, (G, -1), (G, 1), 1,
                           items_front=(lambda cv: cv.item(ROCK, 30, 22), fists(29, 27, 44, 27)))
    out['lift_f1'] = frame(up(0, 0), (G, 0), (G, 0), 0,
                           items_front=(lambda cv: cv.item(ROCK, 28 - rw // 2, -3), fists(22, 9, 35, 8)))
    out['lift_f2'] = frame({'h': (2, 1), 't': (1, 1), 'S': (1, 1), 's': (1, 1)}, (G, -1), (G, 2), 1,
                           items_front=(lambda cv: cv.item(ROCK, 40, 16), fists(37, 19, 41, 15)))

    # slam: crouch, hammer overhead -> air -> impact in front
    def overhead(dy):
        return lambda cv: (cv.handle((27, 7 + dy), (27, -3 + dy)), cv.item(HAMMER_HEAD, 27 - hw // 2, -3 + dy - hh + 1))
    out['slam_f0'] = frame(up(0, 2), (G, -1), (G, 1), 2, items_back=(overhead(2),), items_front=(fists(24, 10, 31, 9),))
    out['slam_f1'] = frame(up(0, -4), (G - 4, -1), (G - 4, 1), -4, items_back=(overhead(-4),), items_front=(fists(24, 4, 31, 3),))
    def impact(cv):
        cv.handle((40, 27), (47, 29)); cv.item(HAMMER_HEAD, 47, G - hh + 1)
    out['slam_f2'] = frame({'h': (2, 2), 't': (1, 2), 'S': (1, 2), 's': (1, 2)}, (G, -2), (G, 1), 2,
                           items_front=(impact, fists(36, 26, 40, 25)))
    return out

ATTACKS = {'quake': (['quake_f0', 'quake_f1', 'quake_f2'], 267), 'hammerSwing': (['swing_up', 'swing', 'swing_end'], 300),
           'boulder': (['lift_f0', 'lift_f1', 'lift_f2'], 333), 'slam': (['slam_f0', 'slam_f1', 'slam_f2'], 300)}

def lint(g, meta, tag):
    path = f'{OUT}/{tag}.json'; json.dump(g, open(path, 'w'))
    w, h = meta['canvas']
    return [l for l in subprocess.run([sys.executable, os.path.join(bt.ROOT, 'scripts/motion-kit/lint72.py'), path,
                                       '--canvas', f'{w}x{h}', '--accents', '3', '--skin', 'YZl', '--legs', '8', '--ink', 'rb',
                                       '--skip', 'eyes,toe'], capture_output=True, text=True).stdout.splitlines() if l.startswith('FAIL')]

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
