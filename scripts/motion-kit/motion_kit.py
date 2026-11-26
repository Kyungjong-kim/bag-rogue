"""Motion kit — the approved pipeline for original 2-head characters (docs/manual/10-character-design.md §11):

  1. real human motion   joint angles per cut, drawn as a reference sheet
  2. blob animation      the reference as flat-colour parts (head / body / near leg / far leg)
  3. asset proportion    the blobs simplified to the character's scale (stubby legs, thighs under the skirt)
  4. implementation      the character's own pixels on those poses: idle 6, run 8, hit 1, death 4
  5. evaluation          measured gates (qa.json); a failed gate means another pass of 3-4
  6. iterate             change the spec or the tables below, run again, compare

Usage:  python3 scripts/motion-kit/motion_kit.py scripts/motion-kit/characters/knight.json [out_dir]
Needs Pillow. Reads the palette from src/game/art/gen/0x72.ts. Output (PNGs, GIFs, .piskel) goes outside git.
"""
import base64, io, json, math, os, re, sys
from PIL import Image, ImageDraw

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..'))
SPEC = json.load(open(sys.argv[1]))
OUT = sys.argv[2] if len(sys.argv) > 2 else os.path.join(ROOT, '.superpowers', 'previews', 'character-design', 'motion-kit', SPEC['name'])
os.makedirs(OUT, exist_ok=True)

src = open(os.path.join(ROOT, 'src/game/art/gen/0x72.ts')).read()
blk = src[src.index('export const PALETTE_0X72'):]; blk = blk[:blk.index('}')]
PAL = {k: tuple(int(v[i:i + 2], 16) for i in (0, 2, 4)) + (255,) for k, v in re.findall(r'"(.)": "#([0-9a-f]{6})"', blk)}
K = PAL['K']

# stage 1 — one leg's angles (thigh from vertical, knee flexion); the other leg is 4 cuts later, lower foot carries the hip
RUN_CUTS = ['contact', 'load', 'mid-stance', 'toe-off', 'contact', 'load', 'mid-stance', 'toe-off']
THIGH = [28, 20, 10, -25, -20, 10, 70, 40]
KNEE = [10, 40, 30, 15, 85, 120, 70, 20]
def leg_pose(f):
    t, k = math.radians(THIGH[f % 8]), math.radians(KNEE[f % 8])
    knee = (math.sin(t), math.cos(t)); foot = (knee[0] + math.sin(t - k), knee[1] + math.cos(t - k))
    return knee, foot
REF = []
for f in range(8):
    near, far = leg_pose(f + 4), leg_pose(f)          # 3/4 facing right: the left leg is the near one
    REF.append({'near': near, 'far': far, 'hip_h': max(near[1][1], far[1][1])})

def stage1_reference():
    U, W, H = 60, 170, 230
    sheet = Image.new('RGB', (W * 8, H), (250, 250, 250)); d = ImageDraw.Draw(sheet)
    for f, fr in enumerate(REF):
        ox, gy = f * W + 70, 200; hip = (ox, gy - fr['hip_h'] * U)
        P = lambda p: (hip[0] + p[0] * U, hip[1] + p[1] * U)
        sh = (hip[0] + math.sin(math.radians(10)) * U * 1.1, hip[1] - math.cos(math.radians(10)) * U * 1.1)
        d.line([(f * W, gy), (f * W + W - 6, gy)], fill=(160, 160, 160), width=2)
        for side, col in (('far', (40, 70, 140)), ('near', (90, 170, 230))):
            knee, foot = fr[side]; d.line([hip, P(knee), P(foot)], fill=col, width=7)
        d.line([hip, sh], fill=(200, 70, 60), width=9)
        d.ellipse([sh[0] - 14, sh[1] - 48, sh[0] + 30, sh[1] - 4], fill=(214, 214, 214), outline=(90, 90, 90))
        d.text((f * W + 8, 8), f'{f}: {RUN_CUTS[f]}', fill=(0, 0, 0))
    sheet.save(f'{OUT}/stage1_human_reference.png')

# stage 2 — blob animation at the reference proportion
BLOB = {'head': (214, 214, 214, 255), 'body': (200, 70, 60, 255), 'near': (90, 170, 230, 255), 'far': (40, 70, 140, 255)}
def stage2_blobs():
    U, W, H = 14, 40, 64
    frames = []
    for fr in REF:
        im = Image.new('RGBA', (W, H), (245, 245, 245, 255)); d = ImageDraw.Draw(im)
        gy = H - 4; hip = (16, gy - fr['hip_h'] * U)
        for side in ('far', 'near'):
            knee, foot = fr[side]
            d.line([hip, (hip[0] + knee[0] * U, hip[1] + knee[1] * U), (hip[0] + foot[0] * U, hip[1] + foot[1] * U)], fill=BLOB[side], width=5)
        d.rectangle([hip[0] - 6, hip[1] - 20, hip[0] + 7, hip[1] + 2], fill=BLOB['body'])
        d.ellipse([hip[0] - 7, hip[1] - 38, hip[0] + 13, hip[1] - 18], fill=BLOB['head'])
        d.line([(0, gy + 1), (W, gy + 1)], fill=(150, 150, 150), width=1)
        frames.append(im)
    strip = Image.new('RGBA', (W * 8, H)); [strip.alpha_composite(f, (i * W, 0)) for i, f in enumerate(frames)]
    strip.resize((W * 8 * 3, H * 3), Image.NEAREST).save(f'{OUT}/stage2_blob_animation.png')
    gif = [f.convert('RGB').resize((W * 4, H * 4), Image.NEAREST) for f in frames]
    gif[0].save(f'{OUT}/stage2_blob_animation.gif', save_all=True, append_images=gif[1:], duration=90, loop=0)

# stage 3 — y 1.2 px/segment keeps 2-row legs, x 2.4 px keeps the swing; clamp ±2 px so a kicked heel stays attached
UX, UY = 2.4, 1.2
def raster(knee, foot, width):
    pts = [(0.0, 0.0), (knee[0] * UX, knee[1] * UY), (foot[0] * UX, foot[1] * UY)]
    cells = {}
    for (x0, y0), (x1, y1) in zip(pts, pts[1:]):
        for i in range(41):
            x = x0 + (x1 - x0) * i / 40; y = y0 + (y1 - y0) * i / 40
            cx, cy = math.floor(x + 0.5), max(0, math.floor(y + 0.5))
            for w in range(width): cells[(cx + w, cy)] = 'a' if (width == 2 and w == 0) else 'b'
    lo, hi = -2, width + 1
    cells = {(min(hi, max(lo, x)), y): c for (x, y), c in cells.items()}
    fy = max(y for _, y in cells); fx = min(x for x, y in cells if y == fy)
    for c in [c for c in cells if c[1] == fy]: del cells[c]
    cells[(fx, fy)] = 'f' if width == 2 else 'g'      # the foot: one colour-change pixel, no ink under it
    return [(x, y, c) for (x, y), c in cells.items()]
RUNPIX = [{'near': raster(*r['near'], 2), 'far': raster(*r['far'], 1), 'hip_rows': round(r['hip_h'] * UY)} for r in REF]
def stage3_simplified():
    frames = [run_frame(i, blob=True) for i in range(8)]   # same geometry as stage 4, flat part colours
    strip = Image.new('RGBA', (W * 8, Hh), (245, 245, 245, 255))
    for i, f in enumerate(frames): strip.alpha_composite(f, (i * W, 0))
    for x in range(strip.width): strip.putpixel((x, GROUND + 1), (150, 150, 150, 255))
    strip.resize((strip.width * 5, strip.height * 5), Image.NEAREST).save(f'{OUT}/stage3_asset_proportion.png')
    g = [Image.alpha_composite(Image.new('RGBA', f.size, (245, 245, 245, 255)), f).convert('RGB').resize((W * 6, Hh * 6), Image.NEAREST) for f in frames]
    g[0].save(f'{OUT}/stage3_asset_proportion.gif', save_all=True, append_images=g[1:], duration=90, loop=0)

# stage 4 — the character's own pixels on those poses
W, Hh, OX, OY = 30, 28, 4, 6
GROUND = OY + 18
R = SPEC['rows']; LG = SPEC['legs']
HEAD_LAST, (CH0, CH1), SKIRT_ROW = R['head_last'], R['chest'], R['skirt']
HEM = SKIRT_ROW + 1; HIP_ROW = SKIRT_ROW
LEGC = {'K': K, **{k: PAL[v] for k, v in LG['colours'].items()}}
GRID = SPEC['grid']; GW, GH = len(GRID[0]), len(GRID)
def grid_img(rows):
    im = Image.new('RGBA', (GW, GH), (0, 0, 0, 0))
    for y, r in enumerate(rows):
        for x, c in enumerate(r):
            if c != '.': im.putpixel((x, y), PAL[c])
    return im
def reink(im):
    px = im.load(); add = []
    for y in range(im.height):
        for x in range(im.width):
            if px[x, y][3]: continue
            if any(0 <= x + dx < im.width and 0 <= y + dy < im.height and px[x + dx, y + dy][3] and px[x + dx, y + dy][:3] != K[:3]
                   for dx, dy in ((1, 0), (-1, 0), (0, 1), (0, -1))): add.append((x, y))
    for x, y in add: px[x, y] = K
    return im
body_rows = [r if y < R['legs'][0] else '.' * GW for y, r in enumerate(GRID)]
BODY = reink(grid_img(body_rows))
def edited(body, pixels):
    b = body.copy()
    for x, y, c in pixels: b.putpixel((x, y), PAL[c])
    return b
HURT = edited(BODY, SPEC['hurt']); SHUT = edited(HURT, SPEC['shut'])
def put(im, x, y, c):
    if 0 <= x < W and 0 <= y < Hh: im.putpixel((x, y), c)
def stamp(im, rows, x0, y0):
    pix = {(x0 + i, y0 + j): PAL[c] for j, r in enumerate(rows) for i, c in enumerate(r) if c != '.'}
    for (x, y) in {(x + dx, y + dy) for (x, y) in pix for dx, dy in ((1, 0), (-1, 0), (0, 1), (0, -1))} - set(pix): put(im, x, y, K)
    for (x, y), c in pix.items(): put(im, x, y, c)
def legs_rows(im, rows, bx, top):
    for j, r in enumerate(rows):
        for i, c in enumerate(r):
            if c != '.': put(im, bx + LG['x0'] + i, top + j, LEGC[c])
REST = ['.KabKKbK', '.KfK.KgK']
def frame(body=BODY, dx=0, dy=0, legs=True, dust=0, gone=False):
    im = Image.new('RGBA', (W, Hh), (0, 0, 0, 0)); bx, by = OX + dx, OY + dy
    if not gone: im.alpha_composite(body, (bx, by))
    if legs: legs_rows(im, REST, bx, by + HEM)
    if dust == 1: stamp(im, ['..D..D..D...', '.DcD.DoD.DD.', 'DDoDDDDoDDoD', '.oooooooooo.'], bx + 2, GROUND - 4)
    if dust == 2: stamp(im, ['..DD...DD...', '.DcDD.DcDD..', 'DDDoD.DDDoD.', '.oooo..oooo.', '....DD......', '...DooD.....'], bx + 2, GROUND - 7)
    return im
def idle_frame(sink=0, head_lag=0, spread=False):
    # breathing out like the 0x72 knight: the body sinks onto the feet, the head follows a frame late
    im = Image.new('RGBA', (W, Hh), (0, 0, 0, 0)); bx, by = OX, OY + sink
    im.alpha_composite(BODY.crop((0, CH0, GW, GH)), (bx, by + CH0))
    im.alpha_composite(BODY.crop((0, 0, GW, CH0)), (bx, by + head_lag))
    rows = REST if not sink else (['KfK...KgK'] if spread else ['.KfK.KgK'])
    legs_rows(im, rows, bx, GROUND - len(rows) + 1)
    return im
def lean_body(lean):
    # the upper body is ONE rigid block with a fixed forward lean (head and chest +lean, skirt 0): separate block
    # offsets made the body ripple like a wave (user review)
    out = Image.new('RGBA', (GW + 4, GH - 1), (0, 0, 0, 0))
    for y in range(0, HEM):
        dx = lean if y <= CH1 else 0
        out.alpha_composite(BODY.crop((0, y, GW, y + 1)), (dx, y))
    return reink(out)
BOB = [0, 1, 0, -1] * 2          # whole upper body: down 1 on load, up 1 on push-off (feet leave the ground)
def ink_cells(im, x0, y0, cells):
    pix = {(x0 + x, y0 + y): LEGC[c] for x, y, c in cells}
    feet = {p for p, c in pix.items() if c in (LEGC['f'], LEGC['g'])}
    for (x, y) in list(pix):
        for nx, ny in ((x - 1, y), (x + 1, y), (x, y - 1), (x, y + 1)):
            if (nx, ny) in pix or ((x, y) in feet and ny > y): continue
            put(im, nx, ny, K)
    for (x, y), c in pix.items(): put(im, x, y, c)
def run_frame(i, blob=False):
    f = RUNPIX[i]; im = Image.new('RGBA', (W, Hh), (0, 0, 0, 0))
    dy = (GROUND - f['hip_rows']) - (OY + HIP_ROW) + BOB[i]
    bx, by = OX, OY + dy
    im.alpha_composite(lean_body(SPEC.get('lean', 1)), (bx, by))
    hip_y = min(by + HIP_ROW, GROUND - f['hip_rows'])     # on the load cut the legs fold under, not into the ground
    hem = by + HEM
    legs = Image.new('RGBA', (W, Hh), (0, 0, 0, 0))
    ink_cells(legs, bx + LG['far_x'], hip_y, f['far']); ink_cells(legs, bx + LG['near_x'], hip_y, f['near'])
    im.alpha_composite(legs.crop((0, hem, W, Hh)), (0, hem))   # thighs stay hidden under the skirt
    for x in range(W):                                          # a foot poking out past the skirt keeps its top ink
        p = legs.getpixel((x, hem - 1))
        if p[3] and not im.getpixel((x, hem - 1))[3]:
            im.putpixel((x, hem - 1), p)
            if p[:3] != K[:3] and not im.getpixel((x, hem - 2))[3]: im.putpixel((x, hem - 2), K)
    if blob:   # recolour by part: head / body / near leg / far leg
        nearx = {bx + LG['near_x'] + x for x, _, _ in f['near']} | {bx + LG['near_x'] + x + 1 for x, _, _ in f['near']}
        out = Image.new('RGBA', (W, Hh), (0, 0, 0, 0))
        for y in range(Hh):
            for x in range(W):
                if not im.getpixel((x, y))[3]: continue
                part = 'head' if y <= by + HEAD_LAST else 'body' if y < hem else ('near' if x in nearx else 'far')
                out.putpixel((x, y), BLOB[part])
        return out
    return im
def slump(body):
    out = Image.new('RGBA', body.size, (0, 0, 0, 0))
    out.paste(body.crop((0, 0, GW, CH0)), (0, 1)); out.paste(body.crop((0, CH0 + 1, GW, GH)), (0, CH0 + 1))
    return reink(out)                                       # a dropped row can uncover a fist or weapon edge
def dust_poof():
    # shared death effect (user: "just one dust-spreading effect"): the figure is gone at once, a dust cloud bursts
    # from where it stood, spreads out, breaks into puffs and thins away. 6 frames, drawn on the character canvas.
    cx, cy = OX + 8, GROUND - 3
    # hand-placed puffs (dx, dy, r) per frame: a lumpy burst that spreads, splits into separate puffs and shrinks
    PLAN = [[(0, 0, 2.5), (-2, 0, 1.8), (2, 0, 1.8)],
            [(0, -1, 3.0), (-3, 0, 2.4), (3, 0, 2.4), (-1, -3, 2.0)],
            [(-1, -2, 3.0), (-5, 0, 2.5), (4, 0, 2.5), (1, -4, 2.2), (6, -2, 1.7), (-6, -2, 1.6)],
            [(-2, -4, 2.3), (-7, -1, 2.1), (6, -1, 2.1), (2, -6, 1.9), (8, -3, 1.6), (-8, -4, 1.6)],
            [(-3, -6, 1.7), (-9, -2, 1.6), (8, -2, 1.6), (2, -8, 1.6), (10, -5, 1.4)],
            [(-3, -8, 1.4), (-10, -3, 1.4), (9, -3, 1.4), (3, -10, 1.4)]]
    frames = []
    for plan in PLAN:
        puffs = [(cx + dx, cy + dy, r) for dx, dy, r in plan]
        cells = {}
        for px_, py_, r in puffs:
            for y in range(int(py_ - r) - 1, int(py_ + r) + 2):
                for x in range(int(px_ - r) - 1, int(px_ + r) + 2):
                    dx, dy = x - px_, y - py_
                    if dx * dx + dy * dy <= r * r + 0.5 and y <= GROUND:
                        lit = dy < -r * 0.35 and dx < r * 0.3
                        shade = dy > r * 0.4
                        cells[(x, y)] = 'c' if lit else ('o' if shade else 'D')
        im = Image.new('RGBA', (W, Hh), (0, 0, 0, 0))
        for (x, y), c in cells.items(): put(im, x, y, PAL[c])
        for (x, y) in list(cells):
            for nx, ny in ((x + 1, y), (x - 1, y), (x, y + 1), (x, y - 1)):
                if (nx, ny) not in cells: put(im, nx, ny, K)
        frames.append(im)
    return frames
DUST = dust_poof()
ANIM = {
    'idle': [idle_frame(), idle_frame(), idle_frame(1), idle_frame(1, 1, spread=True), idle_frame(1), idle_frame()],
    'run': [run_frame(i) for i in range(8)],
    'hit': [frame(HURT, dx=-1)],
    'death': DUST,
}
TIMING = {'idle': 160, 'run': 90, 'hit': 300, 'death': 80}

# stage 5 — measured gates
GATES = {'off_palette': 0, 'loose_ink': 0, 'head_x_travel_max': 0, 'head_y_travel_max': 2,
         'run_consecutive_diff_min': 20, 'run_feet_down_min': 6}
def evaluate():
    palset = {c[:3] for c in PAL.values()}
    off = loose = 0
    for frs in ANIM.values():
        for f in frs:
            for y in range(Hh):
                for x in range(W):
                    p = f.getpixel((x, y))
                    if not p[3]: continue
                    if p[:3] not in palset: off += 1
                    if p[:3] != K[:3] and any(not (0 <= x + dx < W and 0 <= y + dy < Hh) or f.getpixel((x + dx, y + dy))[3] == 0
                                              for dx, dy in ((1, 0), (-1, 0), (0, -1))): loose += 1
    run = ANIM['run']
    face = PAL[SPEC.get('face_colour', 'f')][:3]
    def centre(f):
        pts = [(x, y) for y in range(OY + HEAD_LAST + 3) for x in range(W) if f.getpixel((x, y))[3] and f.getpixel((x, y))[:3] == face]   # head region only
        return (sum(x for x, _ in pts) / len(pts), sum(y for _, y in pts) / len(pts))
    heads = [centre(f) for f in run]
    masks = [{(x, y) for y in range(Hh) for x in range(W) if f.getpixel((x, y))[3]} for f in run]
    cons = [len(masks[i] ^ masks[(i + 1) % 8]) for i in range(8)]
    down = sum(max(y for _, y in m) == GROUND for m in masks)
    res = {'off_palette': off, 'loose_ink': loose,
           'head_x_travel': round(max(h[0] for h in heads) - min(h[0] for h in heads), 1),
           'head_y_travel': round(max(h[1] for h in heads) - min(h[1] for h in heads), 1),
           'run_consecutive_diff': cons, 'run_feet_down': down}
    res['pass'] = {
        'off_palette': off <= GATES['off_palette'], 'loose_ink': loose <= GATES['loose_ink'],
        'head_x_travel': res['head_x_travel'] <= GATES['head_x_travel_max'],
        'head_y_travel': res['head_y_travel'] <= GATES['head_y_travel_max'],
        'run_consecutive_diff': min(cons) >= GATES['run_consecutive_diff_min'],
        'run_feet_down': down >= GATES['run_feet_down_min']}
    return res

# outputs
def bg(f, sc=6):
    return Image.alpha_composite(Image.new('RGBA', f.size, (75, 105, 47, 255)), f).convert('RGB').resize((f.width * sc, f.height * sc), Image.NEAREST)
def piskel(name, frames, fps):
    w, h = frames[0].size; strip = Image.new('RGBA', (w * len(frames), h), (0, 0, 0, 0))
    for i, f in enumerate(frames): strip.alpha_composite(f, (i * w, 0))
    buf = io.BytesIO(); strip.save(buf, 'PNG')
    layer = {'name': 'Layer 1', 'opacity': 1, 'frameCount': len(frames),
             'chunks': [{'layout': [[i] for i in range(len(frames))], 'base64PNG': 'data:image/png;base64,' + base64.b64encode(buf.getvalue()).decode()}]}
    doc = {'modelVersion': 2, 'piskel': {'name': name, 'description': 'Bag Rogue original (0x72 palette)', 'fps': fps, 'height': h, 'width': w, 'layers': [json.dumps(layer)], 'hiddenFrames': []}}
    open(f'{OUT}/{name}.piskel', 'w').write(json.dumps(doc))
def write_outputs():
    sheet = Image.new('RGBA', (W * 8, Hh * len(ANIM)), (0, 0, 0, 0))
    for r, frs in enumerate(ANIM.values()):
        for i, f in enumerate(frs): sheet.alpha_composite(f, (i * W, r * Hh))
    sheet.save(f'{OUT}/stage4_sheet.png')
    for k, frs in ANIM.items():
        seq = frs if k != 'hit' else [ANIM['idle'][0], frs[0], ANIM['idle'][0], ANIM['idle'][0]]
        d = [TIMING[k]] * len(seq)
        if k == 'death': d[-1] = 400
        if k == 'hit': d = [300, 250, 300, 300]
        g = [bg(f) for f in seq]; g[0].save(f'{OUT}/stage4_{k}.gif', save_all=True, append_images=g[1:], duration=d, loop=0)
        piskel(f"{SPEC['name']}_{k}", frs, max(1, round(1000 / TIMING[k])))
    allm = []
    for t in range(32):
        c = Image.new('RGBA', (W * 4, Hh), (75, 105, 47, 255))
        for j, k in enumerate(ANIM):
            frs = ANIM[k]
            if k == 'hit': f = frs[0] if t % 8 in (2, 3) else ANIM['idle'][0]
            elif k == 'death': f = frs[t % 16] if t % 16 < len(frs) else Image.new('RGBA', (W, Hh))
            else: f = frs[(t // (2 if k == 'idle' else 1)) % len(frs)]
            c.alpha_composite(f, (j * W, 0))
        allm.append(c)
    g = [bg(f) for f in allm]; g[0].save(f'{OUT}/stage4_all_motions.gif', save_all=True, append_images=g[1:], duration=95, loop=0)
    g = [bg(f, 2) for f in allm]; g[0].save(f'{OUT}/stage4_all_motions_game_scale.gif', save_all=True, append_images=g[1:], duration=95, loop=0)

if __name__ == '__main__':
    stage1_reference(); stage2_blobs(); write_outputs(); stage3_simplified()
    qa = evaluate(); json.dump(qa, open(f'{OUT}/stage5_qa.json', 'w'), indent=1)
    print(json.dumps(qa['pass']), '->', 'PASS' if all(qa['pass'].values()) else 'FAIL (iterate: stage 3-4)')
    print('out:', OUT)
