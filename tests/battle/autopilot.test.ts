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

  it('steers off the walls and never exceeds a full joystick push', () => {
    const corner = autopilotMove({ x: 4, y: 4 }, [{ x: 20, y: 20 }], [], 0)
    expect(corner.x).toBeGreaterThan(0)
    expect(corner.y).toBeGreaterThan(0)
    expect(len(corner)).toBeLessThanOrEqual(1.000001)
  })
})
