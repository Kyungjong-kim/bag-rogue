import { describe, expect, it } from 'vitest'
import { GATE_DELAY, GATE_MIN_PLAYER_DIST, GATE_RISE, gateEntered, gateFor, gatePhase, gatePull, gateRise, pickGateSpot } from '../../src/battle/gate'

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

  it('cracks the floor, pushes up shaking less and less, hops and settles', () => {
    expect(gateRise(0.1)).toMatchObject({ stage: 'crack', risen: 0 })
    const early = gateRise(GATE_RISE.crack + 0.05)
    const late = gateRise(GATE_RISE.up - 0.05)
    expect(early.stage).toBe('up')
    expect(late.risen).toBeGreaterThan(early.risen)
    expect(Math.abs(late.shakeX)).toBeLessThanOrEqual(1)
    expect(gateRise(GATE_RISE.up + 0.05)).toMatchObject({ stage: 'settle', risen: 1, hopY: -1 })
    expect(gateRise(GATE_RISE.settle + 1)).toEqual({ stage: 'idle', risen: 1, shakeX: 0, hopY: 0 })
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

  it('names the next theme and has no next one after the last', () => {
    expect(gateFor('fortress')).toMatchObject({ kind: 'stairs', next: 'dungeon' })
    expect(gateFor('abyss').next).toBeNull()
  })
})
