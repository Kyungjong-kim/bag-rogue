"""Template motions for the big-mob blob templates (sheet 13 "Big-mob blob template", motion answers 2026-11-26).

- run 4, 150 ms (user: "보폭이 더크고 몸도 앞으로 약간 쏠리는"): contact / passing / contact / passing. On contact
  the legs scissor 2 px at the foot (near back + far forward, then the other way), on passing they come together
  and the body is up 1 px. The head, the shoulders and the upper torso lean 1 px forward in every frame (12 §7.2);
  the head never moves sideways between frames. The hip (each leg's top row) never moves; the rows below shear
  toward the foot ("골반은 그대로고 다리부분 픽셀들만"). Legs grow a row when the body rises.
  Fists swing opposite to their leg, 1 px, along the torso's slope so the gap to the torso stays open.
- idle 4, 200 ms: breathing sinks, never stretches up ("어깨 들썩임"). f0 rest; f1 torso, shoulders and fists sink
  1 (the head a frame late); f2 the head sinks too and the shoulders drop 1 more; f3 the shoulders come back to 1.
  A gap a moving part opens inside the figure shows the torso behind it.

Parts move as rigid blobs with their own ink (the user's ink; each cell belongs to the part whose right/bottom edge
it is, `blob_template.ink_owner`).
- slim (answers 2026-11-26): the same run with a 3 px stride and a 2 px lean (graded down the upper torso) at
  125 ms; the bulky idle.

Usage: python3 blob_motion.py <out_dir> [template]   (big_bulky or big_slim, default big_bulky; needs Pillow)
"""
import json, math, os, sys
from PIL import Image

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
OUT = sys.argv[1] if len(sys.argv) > 1 else None
NAME = sys.argv[2] if len(sys.argv) > 2 else 'big_bulky'
sys.argv = sys.argv[:2]
import blob_template as bt   # noqa: E402  slop-exempt: needs sys.path set and argv trimmed before import

W, H = bt.W, bt.H
ORDER = 'lLfstShF'   # back to front: far leg, near leg, far fist, far shoulder, torso, head, near shoulder, near fist

SLIM_B = (1, 0)   # near-forward contact of the slim run (feet must both show and stay centred)
RUN = {'ms': 150, 'lean': 1, 'frames': [   # body dy, near/far leg dx at the foot, near/far fist (dx, dy) vs the body
    dict(body=0, L=-2, l=2, F=(0, 1), f=(1, -1)),     # contact: near leg back, far leg forward
    dict(body=-1, L=0, l=0, F=(0, 0), f=(0, 0)),      # passing, in the air
    dict(body=0, L=1, l=-1, F=(-1, -1), f=(0, 1)),    # contact: near leg forward, far leg back (1 px: both feet show)
    dict(body=-1, L=0, l=0, F=(0, 0), f=(0, 0)),      # passing, in the air
]}
# slim answers 2026-11-26: "보폭 3px + 쏠림 2px", "125 / 200"; graded: the shoulders lean by row with the torso
SLIM_RUN = {'ms': 125, 'lean': 2, 'graded': True, 'frames': [
    dict(body=0, L=-3, l=3, F=(0, 1), f=(0, -1)),     # the slim far fist touches the body: swing up/down only
    dict(body=-1, L=0, l=0, F=(0, 0), f=(0, 0)),
    dict(body=0, L=SLIM_B[0], l=SLIM_B[1], F=(-1, -1), f=(0, 1)),
    dict(body=-1, L=0, l=0, F=(0, 0), f=(0, 0)),
]}
RUNS = {'big_bulky': RUN, 'big_slim': SLIM_RUN}
IDLE = {'ms': 200, 'frames': [   # dy per part group
    dict(head=0, torso=0, shoulders=0, fists=0),
    dict(head=0, torso=1, shoulders=1, fists=1),
    dict(head=1, torso=1, shoulders=2, fists=1),
    dict(head=1, torso=1, shoulders=1, fists=1),
]}

def parts(grid):
    """part -> [(x, y, char)]: its colour cells and the ink cells it owns."""
    own = bt.ink_owner(grid); P = {p: [] for p in ORDER}
    for y, r in enumerate(grid):
        for x, c in enumerate(r):
            if c == '.': continue
            p = own.get((x, y)) if c == 'a' else c
            if p: P[p].append((x, y, c))
    return P

def lean_break(P):
    """(top, break) rows of the torso lean: it breaks at the first row from the torso's middle down where the left
    (lit) edge already steps in, so the shifted upper part leaves no notch on that edge."""
    left = {}
    for x, y, c in P['t']:
        if c != 'a': left[y] = min(left.get(y, W), x)
    ys = sorted(left); mid = (ys[0] + ys[-1]) / 2
    return ys[0], next((y for y in ys[1:] if y >= mid and left[y] >= left[y - 1] + 1), mid)

def compose(P, moves, leg_dx, torso_dy, lean=0, graded=False, paint=None):
    """moves: part -> (dx, dy). Legs keep their feet on the last row; a raised torso stretches them by repeating each
    leg's top row, a lowered torso covers their top. `lean` shifts the head, the shoulders and the upper half of the
    torso forward; the lower torso and the hip stay. Each part is drawn with its ink, back to front. With `paint`
    (a dict), the source char of every placed cell is recorded there, for painted characters."""
    g = [['.'] * W for _ in range(H)]
    top0, mid = lean_break(P); ys = [top0]
    put = paint.__setitem__ if paint is not None else (lambda k, v: None)
    for p in ORDER:
        cells = P[p]
        if p in 'Ll':
            dx = leg_dx[p]; top = min(y for _, y, c in cells if c != 'a')
            extra = [(x, top - k, c) for k in range(1, -torso_dy + 1) for x, y, c in cells if y == top] if torso_dy < 0 else []
            hip = top - max(0, -torso_dy)
            for x, y, c in cells + extra:   # the hip stays; the rows below shear toward the foot (user 2026-11-26)
                off = dx * min(y - hip, H - 2 - hip) / (H - 2 - hip)   # the last two rows share the foot's offset
                nx = x + int(math.copysign(math.floor(abs(off) + 0.5), off))
                g[y][nx] = p if c != 'a' else 'a'; put((nx, y), c)
        else:
            dx, dy = moves[p]
            for x, y, c in cells:
                # the head (and the bulky shoulders, as approved) lean the full amount; the torso, and with `graded`
                # the shoulders, lean by row down to the break
                lx = (lean if p == 'h' or (p in 'Ss' and not graded) else
                      math.ceil(lean * (mid - y) / (mid - ys[0])) if p in 'tSs' and y < mid else 0)
                g[y + dy][x + dx + lx] = p if c != 'a' else 'a'; put((x + dx + lx, y + dy), c)
    return [''.join(r) for r in close_leg_ink(fill_holes(g))]

def close_leg_ink(g):
    """A sheared leg, the leaning torso or a lagging head opens a step: give its right/bottom edge the ink the
    user's style puts there (not under the feet, not under the lit left contour)."""
    for y in range(H - 1):
        for x in range(W - 1):
            if g[y][x] not in 'Llth': continue
            if g[y][x + 1] == '.': g[y][x + 1] = 'a'
            if g[y + 1][x] == '.' and not (x and g[y][x - 1] == '.'): g[y + 1][x] = 'a'
    return g

def fill_holes(g):
    """Empty cells shut inside the figure (a part moved off what was behind it) take the part around them, the
    hidden (far) arm first, then the near shoulder and the head; the torso only when nothing else borders the gap
    (user 2026-11-26: no red torso showing beside the head)."""
    outside, stack = set(), [(x, y) for x in range(W) for y in (0, H - 1)] + [(x, y) for y in range(H) for x in (0, W - 1)]
    while stack:
        x, y = stack.pop()
        if (x, y) in outside or not (0 <= x < W and 0 <= y < H) or g[y][x] != '.': continue
        outside.add((x, y)); stack += [(x + 1, y), (x - 1, y), (x, y + 1), (x, y - 1)]
    seen = set()
    for y in range(H):
        for x in range(W):
            if g[y][x] != '.' or (x, y) in outside or (x, y) in seen: continue
            region, stack = [], [(x, y)]
            while stack:
                cx, cy = stack.pop()
                if (cx, cy) in seen or g[cy][cx] != '.': continue
                seen.add((cx, cy)); region.append((cx, cy)); stack += [(cx + 1, cy), (cx - 1, cy), (cx, cy + 1), (cx, cy - 1)]
            border = {g[cy + dy][cx + dx] for cx, cy in region for dx, dy in ((1, 0), (-1, 0), (0, 1), (0, -1))
                      if 0 <= cx + dx < W and 0 <= cy + dy < H}
            fill = next((p for p in 'sShf' if p in border), 't')
            for cx, cy in region: g[cy][cx] = fill
    return g

def run_frames(P, run):
    out = []
    for f in run['frames']:
        b = f['body']
        moves = {p: (0, b) for p in 'htSs'}
        moves['F'] = (f['F'][0], b + f['F'][1]); moves['f'] = (f['f'][0], b + f['f'][1])
        out.append(compose(P, moves, {'L': f['L'], 'l': f['l']}, b, run['lean'], run.get('graded', False)))
    return out

def idle_frames(P):
    out = []
    for f in IDLE['frames']:
        moves = {'h': (0, f['head']), 't': (0, f['torso']), 'S': (0, f['shoulders']), 's': (0, f['shoulders']),
                 'F': (0, f['fists']), 'f': (0, f['fists'])}
        out.append(compose(P, moves, {'L': 0, 'l': 0}, f['torso']))
    return out

def mask(g): return {(x, y) for y, r in enumerate(g) for x, c in enumerate(r) if c != '.'}

def gates(frames, name):
    heads = [bt.extent(g, 'h') for g in frames]
    feet = [[x for x, c in enumerate(g[-1]) if c not in '.a'] for g in frames]
    diffs = [len(mask(frames[i]) ^ mask(frames[(i + 1) % len(frames)])) for i in range(len(frames))]
    return {
        'motion': name,
        'head_sideways_px': max(h['x'][0] for h in heads) - min(h['x'][0] for h in heads),
        'head_vertical_px': max(h['y'][0] for h in heads) - min(h['y'][0] for h in heads),
        'silhouette_diff_consecutive': diffs,
        'frames_with_feet_on_last_row': sum(bool(f) for f in feet),
        'feet_centre': [round((min(f) + max(f)) / 2, 1) for f in feet],
    }

def strip(frames, sc):
    im = Image.new('RGBA', (W * sc * len(frames) + 10 * (len(frames) - 1), (H + 2) * sc), (232, 232, 232, 255))
    for i, g in enumerate(frames):
        im.alpha_composite(bt.render(g, sc), (i * (W * sc + 10), 0))
    return im

def gif(frames, ms, path, sc=6, bg=(232, 232, 232, 255)):
    imgs = []
    for g in frames:
        im = Image.new('RGBA', (W * sc, H * sc), bg); im.alpha_composite(bt.render(g, sc)); imgs.append(im.convert('P'))
    imgs[0].save(path, save_all=True, append_images=imgs[1:], duration=ms, loop=0, disposal=2)

def main():
    out = OUT or os.path.join(bt.ROOT, '.superpowers', 'previews', 'character-design', 'blob_templates')
    out = os.path.join(out, f'{NAME}_motion'); os.makedirs(out, exist_ok=True)
    P = parts(bt.flat_grid(NAME))
    RUN_ = RUNS[NAME]
    motions = {'run': (run_frames(P, RUN_), RUN_['ms']), 'idle': (idle_frames(P), IDLE['ms'])}
    report = {'template': NAME, 'motions': {}}
    for m, (flat, ms) in motions.items():
        frames = flat
        report['motions'][m] = {'ms': ms, 'gates': gates(frames, m), 'lint': []}
        for i, g in enumerate(frames):
            legs = bt.extent(g, 'Ll')['y']
            lint = bt.lint_grid(g, f'{NAME}_{m}_f{i}', legs[1] - legs[0] + 1)
            report['motions'][m]['lint'].append([l for l in lint.splitlines() if l.startswith('FAIL')])
            bt.render(g).save(f'{out}/{m}_f{i}.png')
        strip(frames, 8).save(f'{out}/{m}_sheet.png')
        gif(frames, ms, f'{out}/{m}.gif')
        report['motions'][m]['grids'] = frames
    # all motions side by side, looping on a common clock (bulky 600/800 ms -> 2400; slim 500/800 -> 4000)
    run, idle = motions['run'][0], motions['idle'][0]
    sc, tick = 6, 50; both = []
    for t in range(0, math.lcm(4 * RUN_['ms'], 4 * IDLE['ms']), tick):
        im = Image.new('RGBA', (W * sc * 2 + 20, H * sc), (232, 232, 232, 255))
        im.alpha_composite(bt.render(run[(t // RUN_['ms']) % 4], sc), (0, 0))
        im.alpha_composite(bt.render(idle[(t // IDLE['ms']) % 4], sc), (W * sc + 20, 0))
        both.append(im.convert('P'))
    both[0].save(f'{out}/all_motions.gif', save_all=True, append_images=both[1:], duration=tick, loop=0, disposal=2)
    # game scale: on the fortress floor beside the player knight (x1), blob x2, run
    pal = bt.palette()
    knight = [r for r in json.load(open(os.path.join(bt.ROOT, 'scripts/motion-kit/characters/knight.json')))['grid'] if r.strip('.')]
    k = bt.sprite(knight, pal); games = []
    for g in run:
        im = bt.floor_image(120, 80); im.alpha_composite(k, (10, 76 - k.height))
        b = bt.render(g, 2); im.alpha_composite(b, (36, 76 - b.height))
        games.append(im.resize((im.width * 3, im.height * 3), Image.NEAREST).convert('P'))
    games[0].save(f'{out}/run_game.gif', save_all=True, append_images=games[1:], duration=RUN_['ms'], loop=0)
    json.dump(report, open(f'{out}/motion_qa.json', 'w'), indent=1, ensure_ascii=False)
    for m, r in report['motions'].items(): print(m, json.dumps(r['gates']), r['lint'])

if __name__ == '__main__':
    main()
