import { describe, expect, it } from 'vitest'
import { toAvatarPose, type MotionPose } from '../src/web/pose'

const m: MotionPose = { yaw: 20, pitch: 10, roll: 5, dx: 0.5, dy: 0.2, eyeLeft: 0, eyeRight: 1, mouth: 0.6, breath: 0 }
const base = { mirror: false, vrm0: false, armAngle: 1.2, moveGain: 0.2 }

describe('toAvatarPose', () => {
  it('soi gương đổi yaw, roll, dx và hai mắt', () => {
    const plain = toAvatarPose(m, base)
    const mirrored = toAvatarPose(m, { ...base, mirror: true })
    const [x, y, z, w] = plain.bones.head
    ;[x, -y, -z, w].forEach((v, i) => expect(mirrored.bones.head[i]).toBeCloseTo(v, 10))
    expect(mirrored.position[0]).toBeCloseTo(-plain.position[0])
    expect([plain.blinkLeft, plain.blinkRight]).toEqual([1, 0])
    // Người thật nhắm mắt trái -> avatar nhắm blinkRight.
    expect([mirrored.blinkLeft, mirrored.blinkRight]).toEqual([0, 1])
  })

  it('VRM 0.x: (x, y, z, w) -> (-x, y, -z, w), tay đổi dấu', () => {
    const v1 = toAvatarPose(m, base)
    const v0 = toAvatarPose(m, { ...base, vrm0: true })
    for (const name of ['head', 'neck', 'leftUpperArm', 'rightUpperArm'] as const) {
      const [x, y, z, w] = v1.bones[name]
      expect(v0.bones[name]).toEqual([-x, y, -z, w])
    }
    expect(v1.bones.leftUpperArm[2]).toBeLessThan(0)
    expect(v0.bones.leftUpperArm[2]).toBeGreaterThan(0)
    expect([v0.blinkLeft, v0.aa]).toEqual([v1.blinkLeft, v1.aa])
  })
})
