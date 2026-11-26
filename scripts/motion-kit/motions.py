"""The shared motion library (manual 14; user 2026-11-26: "동작 라이브러리 및 공통으로 쓸 부품들을 마련", "있는걸 가져다
쓰거나, 없으면 추가 생성요청").

Each motion is an approved joint table in a rig-free form: joint values as they were approved, props placed relative
to the chest joint and sized in units of the source rig's spine (chest_d), and the timing. `retarget(rig, name)` gives
the keys and timing for any rig (a big-mob template's starting rig or a character's own). New motions are added here
only after the user approves them on a character (manual 14 §2), with their source.

Motions (all from the ogre round 3, approved 2026-11-26, commit facf92d):
  stomp         lift the near foot -> highest, leaning back -> stomp (a weapon held level in front)
  bat_swing     a level side swing round the trunk (a baseball swing): load -> contact -> follow-through
  heavy_throw   hoist a heavy rock -> press overhead, cocked back -> hurl it forward and down
  dunk_slam     gather low, weapon cocked behind the head -> high in the air -> slammed down, hands below the body

Usage: python3 motions.py <out_dir> <template.json> [...]   (blob animations of every motion on each template rig)
"""
import json, math, os, sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import rig      # noqa: E402  slop-exempt: the motion-kit folder on sys.path first
import props    # noqa: E402  slop-exempt: same

BODY = ('pelvis', 'spine', 'twist', 'stretch', 'near', 'far', 'back', 'hands_behind')

def _from_ogre():
    """Build the library from the ogre's approved table: props relative to the chest, in spine units."""
    sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), 'characters'))
    argv = sys.argv; sys.argv = [argv[0], '/tmp']
    import ogre_r3_rig as o   # noqa: E402  slop-exempt: reads the source table
    sys.argv = argv
    R = o.RIG; s = R['chest_d']
    def rel(k):
        j = rig.joints(R, k); ch = j['chest']; out = {f: k[f] for f in BODY if f in k}
        if k.get('hold'):   # the base's held weapon, as a prop
            k = dict(k, **R['hold_prop'](j)); k['hammer'] = k['hammer'][:3] + ('face',)
        if k.get('hammer'):
            g, H, ln, lead = k['hammer']
            out['hammer'] = {'grip': ((g[0] - ch[0]) / s, (g[1] - ch[1]) / s), 'H': H, 'length': ln / s,
                             'lead': lead if isinstance(lead, str) else 'face'}
        if k.get('rock'):
            out['rock'] = ((k['rock'][0] - ch[0]) / s, (k['rock'][1] - ch[1]) / s)
            out['hands'] = tuple(((h[0] - ch[0]) / s, (h[1] - ch[1]) / s) for h in k['hands'])
        return out
    names = {'stomp': 'quake', 'bat_swing': 'hammerSwing', 'heavy_throw': 'boulder', 'dunk_slam': 'slam'}
    lib = {}
    for name, attack in names.items():
        keys = {n: rel(o.KEYS[n]) for n in o.GROUPS[attack]}
        lib[name] = {'keys': keys, 'timing': o.TIMING[attack], 'prop': 'rock' if attack == 'boulder' else 'hammer',
                     'source': 'ogre round 3, approved 2026-11-26 (commit facf92d)'}
    return lib

# Requested motions (user form 2026-11-26), proposed in manual 14 §11 and confirmed; blob stage until approved.
# Props are in the library's rig-free form: grip / hands relative to the chest in spine units, length in spine units.
REQUESTED = {
    'charge': {'prop': 'cleaver', 'source': 'requested 2026-11-26 (manual 14 §11), blob stage',
               'timing': [['rest', 200, 'ease'], ['gather', 300, 'ease'], ['lunge', 90, 'ease'], ['drive', 90, 'ease'],
                          ['lunge', 90, 'ease'], ['drive', 90, 'ease'], ['rest', 300, None]],
               'keys': {
                   'gather': {'pelvis': [0, 2], 'spine': 25, 'twist': -1, 'stretch': -1, 'near': [-2, 0], 'far': [1, 0],
                              'hammer': {'grip': [0.6, 0.9], 'H': [0.8, -0.2, 0.4], 'length': 1.2, 'lead': 'level', 'weapon': 'cleaver'}},
                   'lunge': {'pelvis': [0, 1], 'spine': 35, 'twist': 1, 'stretch': 1, 'near': [-3, 1], 'far': [3, 0],
                             'hammer': {'grip': [1.0, 0.8], 'H': [1, -0.1, 0.3], 'length': 1.2, 'lead': 'level', 'weapon': 'cleaver'}},
                   'drive': {'pelvis': [0, 1], 'spine': 30, 'twist': 2, 'near': [2, 0], 'far': [-2, 2],
                             'hammer': {'grip': [1.1, 0.9], 'H': [1, 0, 0.3], 'length': 1.2, 'lead': 'level', 'weapon': 'cleaver'}}}},
    'roar': {'prop': None, 'source': 'requested 2026-11-26 (manual 14 §11), blob stage',
             'timing': [['rest', 200, 'ease'], ['inhale', 350, 'ease'], ['roar', 250, 'ease'], ['shake', 60, 'ease'],
                        ['roar', 60, 'ease'], ['shake', 60, 'ease'], ['roar', 300, 'ease'], ['rest', 300, None]],
             'keys': {
                 'inhale': {'pelvis': [0, 0], 'spine': -15, 'twist': 0, 'stretch': 2, 'near': [0, 0], 'far': [0, 0],
                            'hands': [[-1.1, 1.0], [0.9, 0.9]], 'hands_behind': 'both'},
                 'roar': {'pelvis': [0, 1], 'spine': 10, 'twist': 0, 'stretch': -1, 'near': [-2, 0], 'far': [2, 0],
                          'hands': [[-1.6, 0.0], [1.7, -0.1]]},
                 'shake': {'pelvis': [1, 1], 'spine': 11, 'twist': 0, 'stretch': -1, 'near': [-2, 0], 'far': [2, 0],
                           'hands': [[-1.5, 0.1], [1.8, -0.2]]}}},
    'cleave': {'prop': 'greatsword', 'source': 'requested 2026-11-26 (manual 14 §11), blob stage',
               'timing': [['rest', 200, 'ease'], ['raise', 400, 'smear'], ['impact', 250, 'ease'], ['rest', 300, None]],
               'keys': {
                   'raise': {'pelvis': [0, 0], 'spine': -12, 'twist': 0, 'stretch': 2, 'near': [-1, 0], 'far': [1, 0], 'back': True,
                             'hammer': {'grip': [-0.1, -1.6], 'H': [-0.4, 0.9, -0.2], 'length': 2.5, 'lead': 'overhead', 'weapon': 'greatsword'}},
                   'impact': {'pelvis': [0, 2], 'spine': 30, 'twist': 0, 'stretch': -1, 'near': [-2, 0], 'far': [2, 0],
                              'hammer': {'grip': [0.9, 0.9], 'H': [1, -0.6, 0.2], 'length': 2.5, 'lead': 'overhead', 'weapon': 'greatsword'}}}},
}

LIBRARY_FILE = os.path.join(os.path.dirname(os.path.abspath(__file__)), 'motions.json')

def library():
    """The library (motions.json); built from the source tables when missing."""
    if os.path.exists(LIBRARY_FILE):
        lib = json.load(open(LIBRARY_FILE))
    else:
        lib = _from_ogre(); json.dump(lib, open(LIBRARY_FILE, 'w'), indent=1); lib = json.load(open(LIBRARY_FILE))
    return {**lib, **{k: v for k, v in REQUESTED.items() if k not in lib}}   # requested ones join until approved and saved

def retarget(R, name, lib=None):
    """The motion's keys for rig `R`: body values scaled by the rig's spine, props placed from its chest joint."""
    m = (lib or library())[name]; s = R['chest_d'] / 8.0; keys = {}
    for n, k in m['keys'].items():
        key = {f: (tuple(v) if isinstance(v, list) else v) for f, v in k.items() if f in BODY}
        key['pelvis'] = (key['pelvis'][0] * s, key['pelvis'][1] * s)
        key['near'] = (key['near'][0] * s, key['near'][1] * s); key['far'] = (key['far'][0] * s, key['far'][1] * s)
        j = rig.joints(R, key); ch = j['chest']; sp = R['chest_d']
        if 'hammer' in k:
            h = k['hammer']; lead = h['lead'] if h['lead'] in ('level', 'overhead') else (0, 0, 1)
            key['hammer'] = ((ch[0] + h['grip'][0] * sp, ch[1] + h['grip'][1] * sp), tuple(h['H']), h['length'] * sp, lead)
            if h.get('weapon'): key['weapon'] = h['weapon']
        if 'hands' in k and 'rock' not in k:   # empty hands (a roar)
            key['hands'] = tuple((ch[0] + x * sp, ch[1] + y * sp) for x, y in k['hands'])
        if 'rock' in k:
            key['rock'] = (ch[0] + k['rock'][0] * sp, ch[1] + k['rock'][1] * sp)
            key['hands'] = tuple((ch[0] + x * sp, ch[1] + y * sp) for x, y in k['hands'])
        keys[n] = key
    return keys, [tuple(t) for t in m['timing']]

def weapon_sheet(path):
    """Every library weapon at five angles (level right, up, down-forward, toward the viewer, away), with ink on the
    right and bottom, to check that each reads from every side."""
    from PIL import Image
    pal = __import__('blob_template').palette()
    views = [((1, 0, 0.2), (0, 1, 0)), ((0.1, 1, -0.2), (1, 0, 0)), ((1, -0.7, 0.2), (0, -1, 0.3)), ((0.3, 0.1, 1), (0, 1, 0)), ((-0.7, 0.3, -0.6), (0, 1, 0))]
    kinds = ['greatsword', 'cleaver', 'axe', 'spear', 'staff']; cell = 40; sc = 4
    out = Image.new('RGBA', (cell * len(views) * sc, cell * len(kinds) * sc), (232, 232, 232, 255))
    for r, kind in enumerate(kinds):
        for c, (H, A) in enumerate(views):
            cells = props.weapon(kind, (0, 0), H, A)   # centred in its cell
            mx = (min(x for x, _ in cells) + max(x for x, _ in cells)) // 2; my = (min(y for _, y in cells) + max(y for _, y in cells)) // 2
            cells = {(x - mx + cell // 2, y - my + cell // 2): ch for (x, y), ch in cells.items()}
            for (x, y) in list(cells):
                for dx, dy in ((1, 0), (0, 1)):
                    if (x + dx, y + dy) not in cells: cells[(x + dx, y + dy)] = cells.get((x + dx, y + dy), 'a')
            im = Image.new('RGBA', (cell, cell), (0, 0, 0, 0))
            for (x, y), ch in cells.items():
                if 0 <= x < cell and 0 <= y < cell: im.putpixel((x, y), pal[ch])
            out.alpha_composite(im.resize((cell * sc, cell * sc), Image.NEAREST), (c * cell * sc, r * cell * sc))
    out.save(path)

def main():
    out = sys.argv[1]; os.makedirs(out, exist_ok=True); lib = library()
    for tpl in sys.argv[2:]:
        R = rig.rig_from_template(json.load(open(tpl))); tname = os.path.basename(tpl).replace('.json', '')
        for name in lib:
            keys, timing = retarget(R, name, lib)
            ims = rig.animate(R, keys, timing, f'{out}/{tname}_{name}.gif')
            rig.strip(ims, f'{out}/{tname}_{name}_strip.png')
    print('ok', list(lib))

if __name__ == '__main__':
    main()
