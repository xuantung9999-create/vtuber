import { describe, expect, it } from 'vitest'
import { rotate } from '../src/shared/arm'
import { fingerCurls, handRotations } from '../src/shared/hand'
import { multiply } from '../src/shared/transform'
import type { Quat, Vec3 } from '../src/shared/types'

const identity: Quat = [0, 0, 0, 1]

/** Bàn tay trái: ngón dọc `along`, ngón cái về phía `side`; bend = góc gập mỗi khớp. */
function hand(along: Vec3, side: Vec3, bend = 0, down: Vec3 = [0, -1, 0]): Vec3[] {
  const at = (x: number, y: number, z: number): Vec3 =>
    [0, 1, 2].map((i) => along[i]! * x + down[i]! * y + side[i]! * z) as Vec3
  const points: Vec3[] = [at(0, 0, 0)]
  for (const offset of [0.03, 0.015, 0, -0.015, -0.03]) {
    let x = 0.08
    let y = 0
    points.push(at(x, y, offset))
    for (let j = 1; j <= 3; j++) {
      x += 0.03 * Math.cos(bend * j)
      y += 0.03 * Math.sin(bend * j)
      points.push(at(x, y, offset))
    }
  }
  return points
}

describe('bàn tay', () => {
  it('tay xoè thì không gập, nắm thì gập nhiều', () => {
    const open = fingerCurls(hand([1, 0, 0], [0, 0, 1])).slice(3)
    const fist = fingerCurls(hand([1, 0, 0], [0, 0, 1], 1.3)).slice(3)
    expect(Math.max(...open)).toBeLessThan(0.05)
    expect(Math.min(...fist)).toBeGreaterThan(1)
  })

  it('tư thế chữ T cho cổ tay identity', () => {
    const { lower, hand: state } = handRotations(hand([1, 0, 0], [0, 0, 1]), identity, identity, true)
    identity.forEach((v, i) => expect(multiply(lower, state.wrist)[i]).toBeCloseTo(v, 5))
  })

  it('ngửa lòng bàn tay: xoắn chia đôi cho cẳng tay, tổng vẫn đúng', () => {
    // Lòng bàn tay ngửa lên, ngón cái ra sau.
    const { lower, hand: state } = handRotations(hand([1, 0, 0], [0, 0, -1], 0, [0, 1, 0]), identity, identity, true)
    const total = multiply(lower, state.wrist)
    rotate(total, [0, 0, 1]).forEach((v, i) => expect(v).toBeCloseTo([0, 0, -1][i]!, 4))
    expect(Math.abs(lower[0])).toBeCloseTo(Math.SQRT1_2, 4)
  })

  it('cổ tay không bẻ quá 80 độ', () => {
    const { lower, hand: state } = handRotations(hand([-0.5, 0.866, 0], [0, 0, 1]), identity, identity, true)
    const x = rotate(multiply(lower, state.wrist), [1, 0, 0])
    expect(Math.acos(x[0]) * (180 / Math.PI)).toBeCloseTo(80, 0)
  })
})
