import type { Palette, Sprite } from '../grid'
import { bobFrames } from '../grid'

/**
 * Hand-drawn swamp sprites in the 0x72 style: #222222 outline, 2–3 tone shading, colours from the 0x72 palette.
 * a outline · d/m/l greens · w white · y belly · r/R cap reds (R also the open mouth) · k tongue pink · o/s stem · p/P mud · q/n spit mud
 */
const P: Palette = {
  a: '#222222', d: '#3d734f', m: '#4ba747', l: '#97da3f', w: '#fdf7ed', y: '#facb3e',
  r: '#da4e38', R: '#9f294e', k: '#dc4a7b', o: '#d3bfa9', s: '#aa8d7a', p: '#3e5442', P: '#5c7a56', q: '#483b3a', n: '#775c55',
}

const FROG = [
  '................',
  '................',
  '................',
  '................',
  '.....aaa.aaa....',
  '....awwwawwwa...',
  '....awwaawwaa...',
  '....admmamaama..',
  '...admmmmmmmmma.',
  '...admlmmmmlmma.',
  '...admaaaaaaama.',
  '...addmyyyyymda.',
  '..aaddyyyyyydaa.',
  '.amdaaaaaaaaadma',
  '.aaaa......aaaa.',
  '................',
]

/** The frog with its mouth wide open (shown while the giant frog's tongue is out): dark mouth, tongue root. */
const FROG_OPEN = [
  '................',
  '................',
  '................',
  '................',
  '.....aaa.aaa....',
  '....awwwawwwa...',
  '....awwaawwaa...',
  '....admmamaama..',
  '...admmmmmmmmma.',
  '...admlmmmmlmma.',
  '...admaaaaaaama.',
  '...adaRRRRRRRda.',
  '..aadaRkkkkkRaa.',
  '.amdaaaaaaaaadma',
  '.aaaa......aaaa.',
  '................',
]

const MUSHROOM = [
  '................',
  '................',
  '.....aaaaaa.....',
  '...aarrrrrraa...',
  '..arrwrrrrwrra..',
  '.aRrrrrrrwwrrra.',
  '.aRwrrrrrrrrwra.',
  '.aRRRrrrrrrrrRa.',
  '.aaaaaaaaaaaaaa.',
  '....aooooooa....',
  '....asooaoaa....',
  '....asoooooa....',
  '....assaaasa....',
  '....aoa..aoa....',
  '....aaa..aaa....',
  '................',
]

/** The mud glob the giant frog spits: 8×8, outlined, brown with a green side and a highlight. */
const MUD_GLOB = [
  '..aaaa..',
  '.aqnnqa.',
  'aqnqqqpa',
  'aqqqqppa',
  'aqqqqppa',
  'aqqqppqa',
  '.aqppqa.',
  '..aaaa..',
]

const frames = (name: string, rows: string[], top: number, bottom: number): [string, Sprite][] =>
  bobFrames(rows, top, bottom).map((f, i): [string, Sprite] => [`${name}_f${i}`, { palette: P, rows: f }])

export const SPRITES_SWAMP: Readonly<Record<string, Sprite>> = Object.fromEntries([
  ...frames('frog_anim', FROG, 3, 16),
  ['frog_open', { palette: P, rows: FROG_OPEN }],
  ...frames('mushroom_anim', MUSHROOM, 2, 16),
  ['mud_glob', { palette: P, rows: MUD_GLOB }],
])
