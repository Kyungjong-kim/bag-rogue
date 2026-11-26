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

BODY = ('pelvis', 'spine', 'twist', 'stretch', 'near', 'far', 'back')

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

LIBRARY_FILE = os.path.join(os.path.dirname(os.path.abspath(__file__)), 'motions.json')

def library():
    """The library (motions.json); built from the source tables when missing."""
    if os.path.exists(LIBRARY_FILE): return json.load(open(LIBRARY_FILE))
    lib = _from_ogre(); json.dump(lib, open(LIBRARY_FILE, 'w'), indent=1); return json.load(open(LIBRARY_FILE))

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
        if 'rock' in k:
            key['rock'] = (ch[0] + k['rock'][0] * sp, ch[1] + k['rock'][1] * sp)
            key['hands'] = tuple((ch[0] + x * sp, ch[1] + y * sp) for x, y in k['hands'])
        keys[n] = key
    return keys, [tuple(t) for t in m['timing']]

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
