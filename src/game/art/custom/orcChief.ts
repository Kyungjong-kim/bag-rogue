import type { Palette, Sprite } from '../grid'

/**
 * 오크 족장 (camp boss) at native resolution in the 0x72 orc style, facing right; hand-drawn parts stamped back to
 * front so every frame shares one body. For review only: not registered in SPRITES or ENEMY_ART yet.
 * a outline · h/g/s/d skin · i/m/k/K iron · w/b/B bone · n/u/U fur · L/r/R leather · p/P paint, blood · e/O gold ·
 * 9 mouth · t tongue
 */
const P: Palette = {
  a: '#222222',
  h: '#5c7a56', g: '#3d734f', s: '#3e5442', d: '#314152',
  i: '#b6cbcf', m: '#7b8994', k: '#414859', K: '#323e4f',
  w: '#fdf7ed', b: '#d3bfa9', B: '#aa8d7a',
  n: '#775c55', u: '#483b3a', U: '#38262d',
  L: '#c56025', r: '#8f4029', R: '#62232f',
  p: '#d44e52', P: '#9b1a0a',
  e: '#facb3e', O: '#ee8a2e',
  9: '#550f0a', t: '#9f294e',
}

/** Canvas of every frame; feet rest on row `BASELINE`. */
export const ORC_CHIEF_SIZE = [48, 56] as const
const [W, H] = ORC_CHIEF_SIZE

type Part = readonly string[]

const HEAD: Part = [
  '....aaaaaaaaaa....',
  '...aiimmmmmmmka...',
  '..aiimmmmmmmmmka..',
  '.aiimmmmmmmmmmmka.',
  '.aimmmmmmmmmmmkka.',
  'aakikkikkikkikkkaa',
  'aKKKKKKKKKKKKKKKKa',
  'addssssssssssssssa',
  'adghaaagggaaaggsga',
  'adpppeeappaeeppppa',
  'adgpggpggssgpggpga',
  'adhggggggggssgggsa',
  'adggwggggggggwggsa',
  'adgwbaaaaaaaawbgsa',
  'addbbggggggggbbsda',
  '.adddssssssssssda.',
  '..aaaaaaaaaaaaaa..',
]

/** War cry: jaw dropped, mouth open on a dark throat, tongue, tusks and teeth. */
const HEAD_ROAR: Part = [
  '....aaaaaaaaaa....',
  '...aiimmmmmmmka...',
  '..aiimmmmmmmmmka..',
  '.aiimmmmmmmmmmmka.',
  '.aimmmmmmmmmmmkka.',
  'aakikkikkikkikkkaa',
  'aKKKKKKKKKKKKKKKKa',
  'addssssssssssssssa',
  'adgaaaggggggaaagsa',
  'adppaeepppppeeapPa',
  'adgpggpggssgpggpga',
  'adhgaaaaaaaaaaagsa',
  'adgwbwbwbwbwbwbgsa',
  'adgw999999999wbgsa',
  'adgw9999tt9999bgsa',
  'adgwb99tttt99wbgsa',
  'addbbwbwbwbwbbbsda',
  '.adddssssssssssda.',
  '..aaaaaaaaaaaaaa..',
]

const HORN: Part = [
  'a.......',
  'wa......',
  'wba.....',
  'bwba....',
  'abbba...',
  'aBbbba..',
  '.aBbbba.',
  '.aBBbbba',
  '..aBBbbb',
  '...aaBBb',
  '.....aaa',
]

const TORSO: Part = [
  '..aaaaaaaaaaaaaaaaaaa..',
  '.adhhgggggggggggggggsa.',
  'adhhgnnggggggggggnngssa',
  'adhgggggnnnnnnnnnnggssa',
  'adhggggwgwgwgwgwggggssa',
  'adhggggbgggwgggbggggssa',
  'adhggggggggbggggggggssa',
  'adhgggggggggggggggggssa',
  'adhgggsssggggsssggggssa',
  'adhggggggggggggggggsssa',
  'addhgggggggggggggggsssa',
  'addhggggggggggggggssssa',
  'addhggggggggggggggssssa',
  'adddgggggggggggggsssssa',
  'adddggggggggggggssssssa',
  'adddddgggggggggsssssdda',
  'aaddddddssssssssssdddaa',
  'aaaaaaaaaaaaaaaaaaaaaaa',
]

/** Claw-mark war paint on the belly, relative to the torso. */
const PAINT: readonly (readonly [number, number])[] = [
  [15, 9], [14, 10], [13, 11],
  [17, 9], [16, 10], [15, 11],
  [19, 10], [18, 11], [17, 12],
]

const BELT: Part = [
  'aaaaaaaaaaaaaaaaaaaaaaa',
  'aLLrrrrrrrrrrrrrrrrrRRa',
  'arrrrrrrrrrrrrrrrrrRRRa',
  'aRRRRRRRRRRRRRRRRRRRRRa',
  'aaaaaaaaaaaaaaaaaaaaaaa',
]

/** Hide flap hanging from the buckle, red paint stripe. */
const FLAP: Part = [
  'annnnna',
  'aBnnnua',
  'anBnnua',
  'appppPa',
  'annnnua',
  'anunuUa',
  '.aUaUa.',
  '..a.a..',
]


const BUCKLE: Part = [
  '.aaaaa.',
  'awwwwba',
  'aaawaaa',
  'awwbwBa',
  '.abaBa.',
  '..aaa..',
]

const PANTS: Part = [
  'aaaaaaaaaaaaaaaaaaaaa',
  'aLrrrrrrrrrrrrrrrrRRa',
  'aLrrrrrrrrrrrrrrrrRRa',
  'arrrrrrrRRRRrrrrrrRRa',
  'arrrrrrRaaaaRrrrrRRRa',
  'aRrrrrRa....aRrrrRRRa',
  'aRRRRRa......aRRRRRa.',
  '.aaaaa........aaaaa..',
]

const LEG: Part = [
  '.arrrRa..',
  '.arrRRa..',
  'annnnnua.',
  'auuuuuUa.',
  'auuuuuuUa',
  'aUUUUUUUa',
  '.aaaaaaa.',
]

const CAPE: Part = [
  '.....aaaaaaa.',
  '....annnnnnna',
  '...annuuuuuua',
  '...anuuuuuuua',
  '..anuuuuuuuua',
  '..anuuuUuuuua',
  '..anuuuUuuuua',
  '.anuuuuUuuuua',
  '.anuuuuUuuuua',
  '.anuuuUuuuuua',
  '.anuuuUuuuuua',
  '.anuuuUuuuuua',
  'anuuuuUuuuuua',
  'anuuuuUuuuuua',
  'anuuuUuuuuuua',
  'anuuuUuuuuuua',
  'anuuuUuuuuuua',
  'auuuuUuuuuuua',
  'auuuUuuuuuuua',
  'auuuUuuuuuuua',
  'auuuUuuuuuuua',
  'auuUUuuuuuuua',
  'aUuUUuuuuuuua',
  'aUUUUuuuUuuua',
  'aUUaUUuUUaUUa',
  'aaa.aaUaa.aaa',
  '......a......',
]

const BACK_PAD: Part = [
  '.....a......',
  '....awa.....',
  '....awba....',
  '..aaabBaaa..',
  '.aiiimmmmmka',
  'aiimmmmmmmka',
  'aimmmmmmmmka',
  'akikkikkikKa',
  'anunununuuUa',
  '.aUaUaaUaUa.',
]

const FRONT_PAD: Part = [
  '......a......',
  '.....awa.....',
  '.....awba....',
  '...aaabBaaa..',
  '..aiimmmmmka.',
  '.aimmmmmmmkka',
  'aimmmmmmmkkKa',
  'akikkikkikkKa',
  'anununununuUa',
  '.aUaUaUaaUaa.',
]

const FRONT_ARM: Part = [
  'agggggsa',
  'ahggggsa',
  'ahgggssa',
  'aggggsda',
  'aLrrrrRa',
  'arrrrRRa',
  'aRRRRRRa',
  'agggggsa',
  'ahggggsa',
  'ahgaagsa',
  'aggggssa',
  '.aaaaaa.',
]

/** Forearm up, fist at the top (war cry, slam wind-up). */
const ARM_UP: Part = [
  '.aaaaaa..',
  'ahggggsa.',
  'ahgaaasa.',
  'aggggssa.',
  'aLrrrRRa.',
  'arrrrRRa.',
  'aRRRRRRa.',
  'ahggggsa.',
  'ahgggssa.',
  'agggggssa',
  'aggggsssa',
  '.aaaaaaa.',
]

const BACK_ARM: Part = [
  'agggsa',
  'ahggsa',
  'ahggsa',
  'agggsa',
  'aLrrRa',
  'arrRRa',
  'aRRRRa',
  'aggssa',
  'ahggsa',
  'aggssa',
  '.aaaa.',
]

/** Back arm bent up: upper arm out of the shoulder pad, forearm and fist raised. */
const BACK_ARM_UP: Part = [
  '.aaaa....',
  'ahggsa...',
  'ahaasa...',
  'aggssa...',
  'aLrRRa...',
  'arrRRa...',
  'aRRRRa...',
  'ahggsa...',
  'ahgggaaaa',
  'ahgggggsa',
  'aggggggsa',
  'agggggssa',
  '.aaaaaaa.',
]

/** The cleaver upright, handle down (held in a fist over rows 19–24, handle column 2). */
const CLEAVER: Part = [
  '.aaaaaaa...',
  'aiiiiimmaa.',
  'aimmmmmmmia',
  'aimaammmmia',
  'aimaammmmia',
  '.aimmmmmmia',
  'aimmmmmmmia',
  'aimmmmmmPia',
  'aimmmmmmmia',
  '.aimmmmmPpa',
  'aimmmmmmmPa',
  'akmmmmmmmia',
  'akmmmmmmPia',
  '.akmmmmmmia',
  'akkmmmmmmia',
  'akkkmmmmmia',
  'akkkkkkkkia',
  'aaaaaaaaaaa',
  'aeOOa......',
  '.arRa......',
  '.aRRa......',
  '.arRa......',
  '.aRRa......',
  '.arRa......',
  '.aRRa......',
  'aeOOa......',
  '.aaa.......',
]

function check(name: string, part: Part): Part {
  const w = part[0]?.length ?? 0
  part.forEach((row, y) => {
    if (row.length !== w) throw new Error(`orcChief ${name} row ${y} is ${row.length} wide, expected ${w}`)
  })
  return part
}
for (const [name, part] of Object.entries({ HEAD, HEAD_ROAR, HORN, TORSO, BELT, FLAP, BUCKLE, PANTS, LEG, CAPE, BACK_PAD, FRONT_PAD, FRONT_ARM, ARM_UP, BACK_ARM, BACK_ARM_UP, CLEAVER })) {
  check(name, part)
}

const mirror = (part: Part): Part => part.map((r) => [...r].reverse().join(''))

/**
 * `part` turned `deg` degrees clockwise about `pivot` (nearest pixel), then re-outlined so the edge stays one clean
 * #222222 pixel. Returns the turned part and where the pivot landed in it.
 */
function turn(part: Part, deg: number, pivot: At): { part: Part; pivot: At } {
  if (deg === 0) return { part, pivot }
  const w = part[0]?.length ?? 0
  const h = part.length
  const src = (x: number, y: number): string => part[y]?.[x] ?? '.'
  const outer = (x: number, y: number): boolean =>
    src(x, y) === 'a' && [src(x - 1, y), src(x + 1, y), src(x, y - 1), src(x, y + 1)].includes('.')
  const c = Math.cos((deg * Math.PI) / 180)
  const s = Math.sin((deg * Math.PI) / 180)
  const corners = [[0, 0], [w, 0], [0, h], [w, h]].map(([x = 0, y = 0]) => {
    const dx = x - pivot[0]
    const dy = y - pivot[1]
    return [dx * c - dy * s, dx * s + dy * c] as const
  })
  const minX = Math.floor(Math.min(...corners.map((p) => p[0]))) - 1
  const minY = Math.floor(Math.min(...corners.map((p) => p[1]))) - 1
  const tw = Math.ceil(Math.max(...corners.map((p) => p[0]))) - minX + 2
  const th = Math.ceil(Math.max(...corners.map((p) => p[1]))) - minY + 2
  const px = Array.from({ length: th }, (_, ty) =>
    Array.from({ length: tw }, (_, tx) => {
      const dx = tx + 0.5 + minX
      const dy = ty + 0.5 + minY
      const sx = Math.floor(pivot[0] + dx * c + dy * s)
      const sy = Math.floor(pivot[1] - dx * s + dy * c)
      return outer(sx, sy) ? '.' : src(sx, sy)
    }),
  )
  const filled = (x: number, y: number): boolean => (px[y]?.[x] ?? '.') !== '.'
  const out = px.map((row, y) =>
    row.map((ch, x) => (ch === '.' && (filled(x - 1, y) || filled(x + 1, y) || filled(x, y - 1) || filled(x, y + 1)) ? 'a' : ch)).join(''),
  )
  return { part: out, pivot: [-minX, -minY] }
}

class Canvas {
  readonly px: string[][] = Array.from({ length: H }, () => Array<string>(W).fill('.'))
  stamp(part: Part, x0: number, y0: number): this {
    part.forEach((row, y) => {
      for (let x = 0; x < row.length; x++) {
        const ch = row[x]
        const line = this.px[y0 + y]
        if (ch && ch !== '.' && line && x0 + x >= 0 && x0 + x < W) line[x0 + x] = ch
      }
    })
    return this
  }
  dots(ch: string, pts: readonly (readonly [number, number])[], x0: number, y0: number): this {
    for (const [x, y] of pts) {
      const line = this.px[y0 + y]
      if (line && x0 + x >= 0 && x0 + x < W) line[x0 + x] = ch
    }
    return this
  }
  sprite(): Sprite {
    return { palette: P, rows: this.px.map((r) => r.join('')) }
  }
}

type At = readonly [number, number]
const add = ([x, y]: At, dx: number, dy: number): At => [x + dx, y + dy]

/** Middle of the cleaver's grip. */
const GRIP: At = [2.5, 22]

interface Pose {
  cape: At
  backArm?: At
  backArmUp?: At
  legs: readonly [At, At]
  pants: At
  torso: At
  backPad: At
  frontPad: At
  head: At
  roar?: boolean
  /** Front shoulder drawn over the head (shoulder lowered into a charge). */
  padOverHead?: boolean
  /** Cleaver tilted `deg` clockwise from upright. */
  tilt: number
  /** Cleaver drawn behind the head (wound back overhead). */
  cleaverBehind?: boolean
  frontArm?: At
  armUp?: At
}

function draw(p: Pose): Sprite {
  const c = new Canvas()
  c.stamp(CAPE, ...p.cape)
  if (p.backArmUp) c.stamp(BACK_ARM_UP, ...p.backArmUp)
  if (p.backArm) c.stamp(BACK_ARM, ...p.backArm)
  c.stamp(LEG, ...p.legs[0]).stamp(LEG, ...p.legs[1])
  c.stamp(PANTS, ...p.pants)
  c.stamp(TORSO, ...p.torso).dots('p', PAINT, ...p.torso)
  const belt = add(p.torso, 0, 16)
  c.stamp(BELT, ...belt)
  c.stamp(FLAP, ...add(belt, 8, 4)).stamp(BUCKLE, ...add(belt, 8, -1))
  c.stamp(BACK_PAD, ...p.backPad)
  const fist = p.frontArm ? add(p.frontArm, 4, 9) : p.armUp ? add(p.armUp, 3.5, 2.5) : undefined
  const cleaver = (): void => {
    if (!fist) return
    const t = turn(CLEAVER, p.tilt, GRIP)
    c.stamp(t.part, Math.round(fist[0] - t.pivot[0]), Math.round(fist[1] - t.pivot[1]))
  }
  if (p.cleaverBehind) cleaver()
  if (!p.padOverHead) c.stamp(FRONT_PAD, ...p.frontPad)
  c.stamp(HORN, ...add(p.head, -6, -5)).stamp(mirror(HORN), ...add(p.head, 16, -5))
  c.stamp(p.roar ? HEAD_ROAR : HEAD, ...p.head)
  if (p.padOverHead) c.stamp(FRONT_PAD, ...p.frontPad)
  if (!p.cleaverBehind) cleaver()
  if (p.frontArm) c.stamp(FRONT_ARM, ...p.frontArm)
  if (p.armUp) c.stamp(ARM_UP, ...p.armUp)
  return c.sprite()
}

/** Standing pose moved by a body bob `dy`, front arm swing, the two legs and the cape's sway. */
function run(dy: number, swing: number, back: At, front: At, capeDx: number): Sprite {
  return draw({
    cape: [7 + capeDx, 19 + dy],
    backArm: [8 - swing, 25 + dy],
    legs: [back, front],
    pants: [13, 41 + dy],
    torso: [12, 21 + dy],
    backPad: [8, 16 + dy],
    frontPad: [28, 17 + dy],
    head: [17, 6 + dy],
    tilt: 0,
    frontArm: [33 + swing, 26 + dy],
  })
}

export const SPRITES_ORC_CHIEF: Readonly<Record<string, Sprite>> = {
  orc_chief_run_f0: run(0, 0, [14, 48], [25, 48], 0),
  orc_chief_run_f1: run(-1, 1, [11, 46], [27, 48], -1),
  orc_chief_run_f2: run(0, 0, [15, 48], [24, 48], -1),
  orc_chief_run_f3: run(1, -1, [13, 48], [28, 46], 0),
  /** Crouched before the jump, cleaver raised high. */
  orc_chief_slam: draw({
    cape: [7, 23],
    legs: [[10, 48], [29, 48]],
    pants: [13, 45],
    torso: [12, 25],
    backArm: [8, 29],
    backPad: [8, 20],
    frontPad: [28, 21],
    head: [17, 10],
    tilt: -55,
    cleaverBehind: true,
    armUp: [34, 12],
  }),
  /** Shoulder down, leaning into the dash, cleaver held low and forward, cape streaming back. */
  orc_chief_charge: draw({
    cape: [5, 22],
    backArm: [9, 29],
    legs: [[8, 48], [31, 48]],
    pants: [15, 43],
    torso: [14, 23],
    backPad: [10, 19],
    frontPad: [31, 19],
    head: [20, 14],
    padOverHead: true,
    tilt: 25,
    frontArm: [31, 28],
  }),
  /** War cry: head up, mouth open, both fists raised, cleaver high. */
  orc_chief_roar: draw({
    cape: [7, 18],
    backArmUp: [2, 9],
    legs: [[13, 48], [26, 48]],
    pants: [13, 41],
    torso: [12, 20],
    backPad: [8, 15],
    frontPad: [28, 16],
    head: [17, 5],
    roar: true,
    tilt: 0,
    armUp: [34, 22],
  }),
}
