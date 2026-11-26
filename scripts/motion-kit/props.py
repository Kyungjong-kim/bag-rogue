"""Shared parts for the rig animations (manual 14 §5, §8, §11). Pure Python, no Pillow.

- projection to the 3/4 top-down view (`proj`), solid filling (`_fill`);
- the battle-hammer head seen from any angle (`hammer_head`; user 2026-11-26: a T across the handle's end, its shape
  changing with the angle, "gif 처럼 배틀해머 모양"), its lead (`lead_level`, `lead_overhead`);
- the faceted warm grey-brown boulder (`rock`, the user's reference, 16 x 15);
- the swing trail effect (`trail`: a crescent, white -> ice blue -> grey, at most 7 px).
"""
import math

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

TRAIL = ('c', 'c', 'd', 'd', 'S', 'P')   # newest to oldest: white -> ice blue -> grey (12 §5)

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
