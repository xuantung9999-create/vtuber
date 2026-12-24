import { describe, expect, it } from 'vitest'
import { toAvatarPose, type MotionPose } from '../src/web/pose'

const m: MotionPose = { yaw: 20, pitch: 10, roll: 5, dx: 0.5, dy: 0.2, eyeLeft: 0, eyeRight: 1, mouth: 0.6, breath: 0,
  leftUpper: [0, 0, -0.6, 0.8], leftLower: [0, -0.6, 0, 0.8], rightUpper: [0.6, 0, 0, 0.8], rightLower: [0, 0.6, 0, 0.8],
  torsoRoll: 4, torsoYaw: 6,
  leftThigh: [0, 0, 0, 1], leftShin: [0, 0, 0, 1], leftFoot: [0, 0, 0, 1],
  rightThigh: [0, 0, 0, 1], rightShin: [0, 0, 0, 1], rightFoot: [0, 0, 0, 1],
  leftHand: [0.2, 0, 0, 0.98], rightHand: [0, 0.2, 0, 0.98], leftFingers: Array<number>(15).fill(1), rightFingers: Array<number>(15).fill(0) }
const base = { mirror: false, vrm0: false, moveGain: 0.2 }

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

  it('soi gương đổi tay: tay phải người thật sang tay trái avatar', () => {
    const plain = toAvatarPose(m, base)
    const mirrored = toAvatarPose(m, { ...base, mirror: true })
    const flip = ([x, y, z, w]: number[]) => [x!, -y!, -z!, w!]
    flip(plain.bones.rightUpperArm).forEach((v, i) => expect(mirrored.bones.leftUpperArm[i]).toBeCloseTo(v, 10))
    flip(plain.bones.rightLowerArm).forEach((v, i) => expect(mirrored.bones.leftLowerArm[i]).toBeCloseTo(v, 10))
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
