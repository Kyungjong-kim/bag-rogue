"""Shared 3D props for the rig animations (manual 12 §7.3a): projection to the 3/4 top-down view and a battle-hammer
head seen from any angle (user 2026-11-26: the head is a T across the handle's end and changes shape with the angle;
"gif 처럼 배틀해머 모양"). Pure Python, no Pillow.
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

