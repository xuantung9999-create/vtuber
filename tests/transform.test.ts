import { describe, expect, it } from 'vitest'
import { anglesFromQuat, eyeCurve, limitHead, pairEyes, quatFromAngles, smoothing } from '../src/shared/motion'
import { headFromQuat, offsetFrom, quatFromHead } from '../src/shared/transform'
import type { Quat } from '../src/shared/types'

const q0: Quat = [0.599, 0.777, 0.049, -0.188]
const q: Quat = [0.539, 0.822, 0.049, -0.179]

function rotationVectorDegrees([x, y, z, w]: Quat): number[] {
  const sign = w < 0 ? -1 : 1
  const s = Math.hypot(x, y, z)
  const angle = 2 * Math.atan2(s, sign * w)
  return s === 0 ? [0, 0, 0] : [x, y, z].map((v) => (sign * v * angle * 180) / Math.PI / s)
}

describe('đổi hệ trục (mục 4.3)', () => {
  it('số đo thật cho khoảng (-1.4, -0.9, 8.5) độ', () => {
    const v = rotationVectorDegrees(headFromQuat(q, q0))
    const expected = [-1.4, -0.9, 8.5]
    expected.forEach((e, i) => expect(Math.abs(v[i]! - e)).toBeLessThan(0.5))
  })

  it('q = q0 cho identity', () => {
    const head = headFromQuat(q0, q0)
    ;[0, 0, 0, 1].forEach((e, i) => expect(head[i]).toBeCloseTo(e, 6))
  })

  it('quatFromHead là phép ngược', () => {
    const h = quatFromAngles({ yaw: 20, pitch: -10, roll: 15 })
    const back = headFromQuat(quatFromHead(h, q0), q0)
    h.forEach((e, i) => expect(back[i]).toBeCloseTo(e, 5))
  })

  it('offset: dx theo -y, dy theo x', () => {
    expect(offsetFrom([1.5, 2, 9], [1, 3, 9])).toEqual([1, 0.5])
  })
})

describe('chuyển động', () => {
  it('góc đi và về giống nhau', () => {
    const a = anglesFromQuat(quatFromAngles({ yaw: 30, pitch: -20, roll: 10 }))
    expect(a.yaw).toBeCloseTo(30, 5)
    expect(a.pitch).toBeCloseTo(-20, 5)
    expect(a.roll).toBeCloseTo(10, 5)
  })

  it('giới hạn góc đầu 45 / 30 / 30', () => {
    expect(limitHead({ yaw: 80, pitch: -50, roll: 40 })).toEqual({ yaw: 45, pitch: -30, roll: 30 })
  })

  it('hai ngưỡng mắt', () => {
    expect(eyeCurve(0.1, 0.2, 0.8)).toBe(0)
    expect(eyeCurve(0.9, 0.2, 0.8)).toBe(1)
    expect(eyeCurve(0.5, 0.2, 0.8)).toBeCloseTo(0.5)
  })

  it('ghép mắt', () => {
    expect(pairEyes(1, 0.9, 0)).toEqual([0.95, 0.95])
    expect(pairEyes(0, 1, 0)).toEqual([0, 1])
    expect(pairEyes(0, 1, 30)).toEqual([1, 1])
    expect(pairEyes(0, 1, -30)).toEqual([0, 0])
  })

  it('nội suy không phụ thuộc fps', () => {
    const half = smoothing(10, 1 / 120)
    expect(1 - (1 - half) ** 2).toBeCloseTo(smoothing(10, 1 / 60), 10)
  })
})
