import { describe, expect, it } from 'vitest'
import { GATE_ART_MAX_HEIGHT, GATE_DELAY, GATE_HUD_HEIGHT, GATE_MIN_PLAYER_DIST, GATE_OVERSHOOT, GATE_RISE, GATE_VIEW_MARGIN, gateArt, gateCrackFrame, gateDebris, gateDebrisFrame, gateEntered, gateFor, gatePhase, gatePull, gateRise, pickGateSpot } from '../../src/battle/gate'

const never = () => false

describe('gate', () => {
  it('opens where the boss fell when that is far enough from the player', () => {
    expect(pickGateSpot({ x: 200, y: 0 }, { x: 0, y: 0 }, never)).toEqual({ x: 200, y: 0 })
  })

  it('moves straight away from the player to the minimum distance', () => {
    const p = pickGateSpot({ x: 30, y: 0 }, { x: 0, y: 0 }, never)
    expect(p.x).toBeCloseTo(GATE_MIN_PLAYER_DIST)
    expect(p.y).toBeCloseTo(0)
  })

  it('takes the nearest free spot that is still far enough when the spot is blocked', () => {
    const blocked = (p: { x: number; y: number }) => Math.hypot(p.x - 200, p.y) < 20
    const p = pickGateSpot({ x: 200, y: 0 }, { x: 0, y: 0 }, blocked)
    expect(blocked(p)).toBe(false)
    expect(Math.hypot(p.x - 200, p.y)).toBeLessThanOrEqual(24)
    expect(Math.hypot(p.x, p.y)).toBeGreaterThanOrEqual(GATE_MIN_PLAYER_DIST)
  })

  it('waits, rises, then stays open', () => {
    expect(gatePhase(0)).toBe('waiting')
    expect(gatePhase(GATE_DELAY + 0.1)).toBe('rising')
    expect(gatePhase(GATE_DELAY + GATE_RISE.settle)).toBe('open')
  })

  it('cracks the floor in 3 steps, bursts up shaking less and less, overshoots, thumps down and idles', () => {
    expect(gateRise(0.05)).toMatchObject({ stage: 'crack', crack: 1, risen: 0 })
    expect(gateRise(GATE_RISE.crack - 0.01).crack).toBe(3)
    const early = gateRise(GATE_RISE.crack + 0.15)
    const late = gateRise(GATE_RISE.up - 0.05)
    expect(early.stage).toBe('up')
    expect(early.risen).toBeGreaterThan(0.3) // ease-out: fast at first
    expect(late.risen).toBeGreaterThan(early.risen)
    expect(early.quake).toBeGreaterThan(late.quake)
    expect(Math.abs(late.shakeX)).toBeLessThanOrEqual(1.5)
    expect(gateRise(GATE_RISE.peak).hopY).toBe(-GATE_OVERSHOOT)
    expect(gateRise(GATE_RISE.land + 0.01)).toMatchObject({ stage: 'land', hopY: 0 })
    expect(gateRise(GATE_RISE.settle + 1)).toMatchObject({ stage: 'idle', risen: 1, shakeX: 0, hopY: 0 })
  })

  it('throws debris out and up, which falls back below the floor line', () => {
    const foot = { x: 0, y: 0 }
    const up = gateDebris(0, 0.1, foot)
    expect(up && up.y).toBeLessThan(0)
    expect(gateDebris(0, 2, foot)).toBeNull()
  })

  it('keeps the gate inside the view below the HUD, pulled toward the player', () => {
    // the tallest gate art stands fully under the HUD
    expect(GATE_VIEW_MARGIN.top).toBeGreaterThanOrEqual(GATE_ART_MAX_HEIGHT + GATE_HUD_HEIGHT)
    const view = { x: -90, y: -160, width: 180, height: 320 }
    const p = pickGateSpot({ x: 0, y: -170 }, { x: 0, y: 0 }, () => false, view)
    expect(p.y).toBeGreaterThanOrEqual(view.y + GATE_VIEW_MARGIN.top)
    expect(Math.hypot(p.x, p.y)).toBeGreaterThanOrEqual(GATE_MIN_PLAYER_DIST)
    const side = pickGateSpot({ x: -200, y: 0 }, { x: 0, y: 0 }, () => false, view)
    expect(side.x).toBeGreaterThanOrEqual(view.x + GATE_VIEW_MARGIN.side)
    expect(Math.hypot(side.x, side.y)).toBeGreaterThanOrEqual(GATE_MIN_PLAYER_DIST)
  })

  it('is entered by the feet within 20 px', () => {
    expect(gateEntered({ x: 0, y: 20 }, { x: 0, y: 0 })).toBe(true)
    expect(gateEntered({ x: 0, y: 21 }, { x: 0, y: 0 })).toBe(false)
  })

  it('pulls the player onto the gate while shrinking it to nothing', () => {
    expect(gatePull({ x: 0, y: 0 }, { x: 10, y: 0 }, 0)).toEqual({ x: 0, y: 0, scale: 1 })
    const end = gatePull({ x: 0, y: 0 }, { x: 10, y: 0 }, 10)
    expect(end.x).toBe(10)
    expect(end.scale).toBe(0)
  })

  it('names the art: gates that lead down rise as their frame alone, the default gate is the ladder', () => {
    expect(gateArt('vines')).toEqual({ idle: 'fx_gate_vines', rising: 'fx_gate_vines_0' })
    expect(gateArt('stairs')).toEqual({ idle: 'fx_gate_stairs', rising: 'fx_gate_stairs_frame_0' })
    expect(gateArt('default')).toEqual({ idle: 'fx_gate_ladder', rising: 'fx_gate_ladder_frame_0' })
    expect(gateCrackFrame('camp', 2, false)).toBe('fx_gate_crack_camp_1')
    expect(gateCrackFrame('camp', 3, true)).toBe('fx_gate_crack_camp_3')
    expect(gateDebrisFrame('swamp', 4)).toBe('fx_gate_debris_4')
  })

  it('names the next theme and has no next one after the last', () => {
    expect(gateFor('fortress')).toMatchObject({ kind: 'stairs', next: 'dungeon' })
    expect(gateFor('abyss').next).toBeNull()
  })
})
