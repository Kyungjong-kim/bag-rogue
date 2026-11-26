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


# ---- weapons (library request 2026-11-26: greatsword, cleaver, axe, spear, staff) --------------------------------
# A weapon is built in its own frame: u along the handle (from the grip toward the head), v across (A, the edge or
# head axis), w through (B = A x H, the thickness). Solids are drawn far to near and shaded by their normals; each
# solid has a material: steel S/P/#, gold b/b/A, grip #/#/p, wood %/$/$ (light, mid, dark).

MATERIALS = {'steel': ('S', 'P', '#'), 'gold': ('b', 'b', 'A'), 'grip': ('#', '#', 'p'), 'wood': ('%', '$', '$')}

def _frame(H, A):
    H = _n(H); A = _n(tuple(a - _dot(A, H) * h for a, h in zip(A, H))); return H, A, _cross(A, H)

def _shade(n, mat):
    light, mid, dark = MATERIALS[mat]
    return light if n[1] > 0.5 else mid if _dot(n, _n(LIGHT)) > 0.35 else dark

def _box(origin, H, A, B, u0, u1, v0, v1, w0, w1, mat):
    """An axis box in the weapon frame: six faces with outward normals."""
    P = lambda u, v, w: tuple(origin[i] + u * H[i] + v * A[i] + w * B[i] for i in range(3))
    faces = []
    for axis, sign, val in ((0, 1, u1), (0, -1, u0), (1, 1, v1), (1, -1, v0), (2, 1, w1), (2, -1, w0)):
        rng = [(u0, u1), (v0, v1), (w0, w1)]; o = [k for k in range(3) if k != axis]; quad = []
        for s1, s2 in ((1, 1), (1, 0), (0, 0), (0, 1)):
            c = [None, None, None]; c[axis] = val; c[o[0]] = rng[o[0]][s1]; c[o[1]] = rng[o[1]][s2]; quad.append(P(*c))
        n = (H, A, B)[axis]; faces.append((tuple(sign * x for x in n), quad, mat))
    return faces

def _plate(origin, H, A, B, poly_uv, t, mat):
    """A flat plate: a 2D outline in (u, v) extruded `t` thick along w (front and back faces and the rim)."""
    P = lambda u, v, w: tuple(origin[i] + u * H[i] + v * A[i] + w * B[i] for i in range(3))
    faces = [(B, [P(u, v, t / 2) for u, v in poly_uv], mat), (tuple(-x for x in B), [P(u, v, -t / 2) for u, v in poly_uv], mat)]
    for (u0, v0), (u1, v1) in zip(poly_uv, poly_uv[1:] + poly_uv[:1]):
        du, dv = u1 - u0, v1 - v0; ln = math.hypot(du, dv) or 1
        n = _n(tuple((dv / ln) * H[i] - (du / ln) * A[i] for i in range(3)))
        cu = sum(p[0] for p in poly_uv) / len(poly_uv); cv = sum(p[1] for p in poly_uv) / len(poly_uv)
        out = tuple((u0 - cu) * H[i] + (v0 - cv) * A[i] for i in range(3))
        if _dot(n, out) < 0: n = tuple(-x for x in n)
        faces.append((n, [P(u0, v0, t / 2), P(u1, v1, t / 2), P(u1, v1, -t / 2), P(u0, v0, -t / 2)], mat))
    return faces

def _render(faces, origin2d):
    out = {}
    for n, poly, mat in sorted(faces, key=lambda f: _dot(f[0], CAM)):
        if _dot(n, CAM) <= 0: continue
        c = _shade(n, mat)
        for px in _fill([proj(p) for p in poly]): out[px] = c
    return out

def weapon(kind, grip, H, A, length=None):
    """A library weapon held at `grip` (screen coords) along the 3D direction H, its edge / head axis A. Returns
    {(x, y): char} in screen coords (absolute). `length` overrides the haft / blade length."""
    H, A, B = _frame(H, A); g3 = (0.0, 0.0, 0.0); faces = []
    if kind == 'greatsword':   # grip 4, crossguard 7 gold, blade 20 x 3 x 1 with a tapered tip, gold pommel
        L = length or 20
        faces += _box(g3, H, A, B, -5, -4, -1, 1, -1, 1, 'gold')
        faces += _box(g3, H, A, B, -4, 0, -0.75, 0.75, -0.75, 0.75, 'grip')
        faces += _box(g3, H, A, B, 0, 1.5, -3.5, 3.5, -1, 1, 'gold')
        faces += _plate(g3, H, A, B, [(1.5, -1.5), (L - 3, -1.5), (L, 0), (L - 3, 1.5), (1.5, 1.5)], 1, 'steel')
    elif kind == 'cleaver':   # grip 6, a broad blade 10 x 7 on one side of the line
        L = length or 10
        faces += _box(g3, H, A, B, -6, 0, -0.75, 0.75, -0.75, 0.75, 'grip')
        faces += _plate(g3, H, A, B, [(0, -1), (L, -1), (L, 6), (2, 6), (0, 4)], 1, 'steel')
    elif kind == 'axe':   # a 16 px haft, a crescent bit across its end (a T like the hammer)
        L = length or 16
        faces += _box(g3, H, A, B, -2, L, -0.75, 0.75, -0.75, 0.75, 'wood')
        faces += _plate(g3, H, A, B, [(L - 6, 1), (L - 7, 4), (L - 4, 7), (L + 1, 7), (L + 3, 4), (L + 2, 1)], 1, 'steel')
        faces += _box(g3, H, A, B, L - 4, L, -2.5, 1, -1, 1, 'steel')
    elif kind == 'spear':   # a 24 px haft, a leaf blade 5 x 3 at the tip, a small collar
        L = length or 24
        faces += _box(g3, H, A, B, -4, L, -0.6, 0.6, -0.6, 0.6, 'wood')
        faces += _box(g3, H, A, B, L - 1, L + 0.5, -1, 1, -1, 1, 'gold')
        faces += _plate(g3, H, A, B, [(L + 0.5, 0), (L + 2, -1.5), (L + 5.5, 0), (L + 2, 1.5)], 1, 'steel')
    elif kind == 'staff':   # a 22 px haft, an orb head 5 x 5
        L = length or 22
        faces += _box(g3, H, A, B, -4, L, -0.6, 0.6, -0.6, 0.6, 'wood')
        faces += _box(g3, H, A, B, L - 1, L, -1.2, 1.2, -1.2, 1.2, 'gold')
    else:
        raise ValueError(kind)
    out = {(x + round(grip[0]), y + round(grip[1])): c for (x, y), c in _render(faces, grip).items()}
    if kind == 'greatsword':   # the dark fuller line down the blade's middle, where the flat face shows
        for t in range(3, (length or 20) - 3):
            x, y = proj(tuple(t * H[i] for i in range(3)))
            p = (round(grip[0] + x), round(grip[1] + y))
            if out.get(p) in ('S', 'P'): out[p] = '#'
    if kind == 'staff':   # the orb: a lit disc on the haft's end
        cx, cy = proj(tuple((L + 2.5) * H[i] for i in range(3)))
        for dy in range(-3, 4):
            for dx in range(-3, 4):
                if dx * dx + dy * dy <= 6.5:
                    out[(round(grip[0] + cx) + dx, round(grip[1] + cy) + dy)] = 'g' if dx + dy < -1 else '7' if dx + dy < 2 else 'w'
    return out

# Where the two hands hold each weapon, along H from the grip point (lower hand, upper hand), in px: always on the
# grip or haft, never on a blade (user, library blob review 2026-11-26).
GRIP = {'hammer': (0, 7), 'greatsword': (-0.8, -3.2), 'cleaver': (-1.2, -4.8), 'axe': (1, 7), 'spear': (2, 9), 'staff': (2, 9)}
