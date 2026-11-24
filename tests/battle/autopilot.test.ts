import { describe, expect, it } from 'vitest'
import { autopilotMove } from '../../src/battle/autopilot'

const center = { x: 180, y: 320 }
const len = (p: { x: number; y: number }) => Math.hypot(p.x, p.y)

describe('autopilotMove', () => {
  it('backs away from a close enemy and ignores far ones', () => {
    const away = autopilotMove(center, [{ x: 200, y: 320 }], [], 0)
    expect(away.x).toBeLessThan(-0.2)
    const far = autopilotMove(center, [{ x: 330, y: 320 }], [], 0)
    expect(len(far)).toBeLessThanOrEqual(0.36) // wander only
  })

  it('heads for a nearby coin when nothing threatens', () => {
    const m = autopilotMove(center, [], [{ x: 180, y: 260 }], 0)
    expect(m.y).toBeLessThan(-0.3)
  })

  it('never exceeds a full joystick push when crowded', () => {
    const crowd = [0, 1, 2, 3, 4, 5].map((i) => ({ x: 180 + 10 + i, y: 320 + i }))
    const m = autopilotMove(center, crowd, [], 0)
    expect(m.x).toBeLessThan(0)
    expect(len(m)).toBeLessThanOrEqual(1.000001)
  })

  it('runs straight out of a boss warning zone, ignoring coins until clear', () => {
    const out = autopilotMove(center, [], [{ x: 150, y: 320 }], 0, [{ x: 190, y: 320, r: 40 }])
    expect(out.x).toBeCloseTo(-1)
    expect(len(out)).toBeCloseTo(1)
    const clear = autopilotMove(center, [], [], 0, [{ x: 400, y: 320, r: 40 }])
    expect(len(clear)).toBeLessThanOrEqual(0.36)
  })

  it('drifts out of a soft zone (mud) without dropping everything else', () => {
    const p = { x: 100, y: 100 }
    const m = autopilotMove(p, [], [], 0, [], [{ x: 98, y: 100, r: 20 }])
    expect(m.x).toBeGreaterThan(0.3)
  })

  it('never lets a soft zone override escaping a boss warning zone', () => {
    const danger = [{ x: 190, y: 320, r: 40 }]
    const pure = autopilotMove(center, [], [], 0, danger)
    const both = autopilotMove(center, [], [], 0, danger, [{ x: 100, y: 320, r: 120 }])
    expect(both).toEqual(pure)
  })
})
