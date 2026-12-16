import { describe, expect, it } from 'vitest'
import { armRotations, rotate } from '../src/shared/arm'
import { parseBodyPacket, toBodyState } from '../src/shared/body'
import { multiply } from '../src/shared/transform'
import type { Vec3 } from '../src/shared/types'

const unit = (v: Vec3): Vec3 => v.map((c) => c / Math.hypot(...v)) as Vec3
const close = (a: Vec3, b: Vec3) => unit(b).forEach((c, i) => expect(a[i]).toBeCloseTo(c, 3))

/** Dựng lại hướng hai đoạn tay từ quaternion. */
function forward(upperDir: Vec3, lowerDir: Vec3, isLeft: boolean) {
  const { upper, lower } = armRotations(upperDir, lowerDir, isLeft)
  const rest: Vec3 = [isLeft ? 1 : -1, 0, 0]
  return { u: rotate(upper, rest), f: rotate(multiply(upper, lower), rest), upper, lower }
}

describe('armRotations', () => {
  const poses: [string, Vec3, Vec3][] = [
    ['buông', [0, -1, 0], [0, -1, 0]],
    ['ngang', [1, 0, 0], [1, 0, 0]],
    ['đưa thẳng ra trước', [0, 0, 1], [0, 0, 1]],
    ['đầu hàng', [1, 0, 0], [0, 1, 0]],
    ['khuỷu sát sườn, tay đưa ra trước', [0, -1, 0], [0, 0, 1]],
    ['tay trước ngực', [0.3, -0.8, 0.4], [-0.7, 0.4, 0.5]],
  ]
  for (const [name, upper, lower] of poses) {
    it(`${name}: đúng hướng cả hai tay`, () => {
      const left = forward(upper, lower, true)
      close(left.u, upper)
      close(left.f, lower)
      const mirror = ([x, y, z]: Vec3): Vec3 => [-x, y, z]
      const right = forward(mirror(upper), mirror(lower), false)
      close(right.u, mirror(upper))
      close(right.f, mirror(lower))
    })
  }

  it('gập khuỷu là xoay quanh trục Y của cẳng tay', () => {
    const { lower } = forward([0, -1, 0], [0, 0, 1], true)
    expect(Math.abs(lower[0])).toBeLessThan(1e-6)
    expect(Math.abs(lower[2])).toBeLessThan(1e-6)
    expect(lower[1]).toBeLessThan(0)
  })
})

// Toạ độ MediaPipe: tay trái người thật nằm bên phải hình, y xuống, z âm là gần camera.
const shoulders: Vec3[] = [[0.2, -0.5, 0], [-0.2, -0.5, 0]]
const packet = (elbowL: Vec3, wristL: Vec3, visibleL = 1) => {
  const world = [...shoulders, elbowL, [-0.2, -0.2, 0], wristL, [-0.2, 0.1, 0]]
  const image = world.map((p, i) => [p[0], p[1], p[2], i === 2 ? visibleL : 1])
  return new TextEncoder().encode(JSON.stringify({ lm: image, w: world }))
}

describe('gói thân người', () => {
  it('đưa tay trái ra trước camera thì hướng ra trước avatar', () => {
    const body = toBodyState(parseBodyPacket(packet([0.2, -0.5, -0.3], [0.2, -0.5, -0.6]))!)!
    close(rotate(body.left!.upper, [1, 0, 0]), [0, 0, 1])
    close(rotate(body.right!.upper, [-1, 0, 0]), [0, -1, 0])
  })

  it('khuỷu ngoài khung hình thì tay đó là null', () => {
    const body = toBodyState(parseBodyPacket(packet([0.2, -0.2, 0], [0.2, 0.1, 0], 0.1))!)!
    expect(body.left).toBeNull()
    expect(body.right).not.toBeNull()
  })

  it('bỏ gói hỏng', () => {
    expect(parseBodyPacket(new TextEncoder().encode('abc'))).toBeNull()
    expect(parseBodyPacket(new TextEncoder().encode('{"lm":[[1,2,3,null]]}'))).toBeNull()
  })
})
