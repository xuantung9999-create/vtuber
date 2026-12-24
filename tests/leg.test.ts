import { describe, expect, it } from 'vitest'
import { rotate } from '../src/shared/arm'
import { parseBodyPacket, toBodyState } from '../src/shared/body'
import { legRotations } from '../src/shared/leg'
import { multiply } from '../src/shared/transform'
import type { LegState, Vec3 } from '../src/shared/types'
import { toAvatarPose, type MotionPose } from '../src/web/pose'

const unit = (v: Vec3): Vec3 => v.map((c) => c / Math.hypot(...v)) as Vec3
const close = (a: Vec3, b: Vec3) => unit(b).forEach((c, i) => expect(a[i]).toBeCloseTo(c, 3))
const DOWN: Vec3 = [0, -1, 0]
const FRONT: Vec3 = [0, 0, 1]
const UP: Vec3 = [0, 1, 0]

/** Dựng lại hướng đùi, cẳng chân, mũi chân và mu bàn chân từ quaternion. */
function rebuild({ upper, lower, foot }: LegState) {
  const shin = multiply(upper, lower)
  const sole = multiply(shin, foot)
  return {
    thigh: rotate(upper, DOWN), knee: rotate(upper, FRONT), shin: rotate(shin, DOWN),
    toe: rotate(sole, FRONT), top: rotate(sole, UP),
  }
}

describe('legRotations', () => {
  it('đứng thẳng là tư thế gốc', () => {
    const { upper, lower, foot } = legRotations(DOWN, DOWN, { toe: FRONT, up: UP })
    for (const q of [upper, lower, foot]) expect(Math.abs(q[3])).toBeCloseTo(1, 6)
  })

  const poses: [string, Vec3, Vec3, Vec3, Vec3][] = [
    ['ngồi ghế', FRONT, DOWN, FRONT, UP],
    ['co gối ra sau', DOWN, [0, 0, -1], DOWN, FRONT],
    ['đá sang bên', [1, -1, 0], [1, -1, 0], FRONT, [1, 1, 0]],
    ['ngồi xổm, gối mở', [0.5, -0.4, 0.8], [-0.2, -0.8, -0.5], [0.4, 0, 1], UP],
    ['nhón chân', DOWN, DOWN, [0, -1, 1], [0, 1, 1]],
  ]
  for (const [name, thigh, shin, toe, up] of poses) {
    it(`${name}: đúng hướng đùi, cẳng chân, bàn chân`, () => {
      const r = rebuild(legRotations(thigh, shin, { toe, up }))
      close(r.thigh, thigh)
      close(r.shin, shin)
      close(r.toe, toe)
      close(r.top, up)
    })
  }

  it('gối gập ra sau: khớp gối chỉ xoay quanh trục X, chiều dương', () => {
    const { lower } = legRotations(FRONT, DOWN, null)
    expect(lower[0]).toBeGreaterThan(0.5)
    expect(Math.abs(lower[1])).toBeLessThan(1e-6)
    expect(Math.abs(lower[2])).toBeLessThan(1e-6)
  })

  it('chân thẳng thì đầu gối quay theo mũi chân', () => {
    close(rebuild(legRotations(DOWN, DOWN, { toe: [1, 0, 1], up: UP })).knee, [1, 0, 1])
  })

  it('không thấy bàn chân thì vẫn có đùi và cẳng chân', () => {
    const leg = legRotations(FRONT, DOWN, null)
    expect(leg.foot).toEqual([0, 0, 0, 1])
  })
})

// Toạ độ MediaPipe, thứ tự như POINTS trong capture.py: x sang phải hình, y xuống, z âm là gần camera.
const STAND: Vec3[] = [
  [0.2, -0.5, 0], [-0.2, -0.5, 0], [0.2, -0.2, 0], [-0.2, -0.2, 0], [0.2, 0.1, 0], [-0.2, 0.1, 0],
  [0.1, 0, 0], [-0.1, 0, 0], [0.1, 0.4, 0], [-0.1, 0.4, 0], [0.1, 0.8, 0], [-0.1, 0.8, 0],
  [0.1, 0.85, 0], [-0.1, 0.85, 0], [0.1, 0.85, -0.15], [-0.1, 0.85, -0.15],
]
function body(world: Vec3[], image: (i: number) => { y?: number; visibility?: number } = () => ({})) {
  const lm = world.map((p, i) => [p[0], image(i).y ?? 0.5, p[2], image(i).visibility ?? 1])
  return toBodyState(parseBodyPacket(new TextEncoder().encode(JSON.stringify({ lm, w: world })))!)!
}

describe('gói có chân', () => {
  it('nâng gối trái về phía camera: đùi trái ra trước, chân phải đứng yên', () => {
    const world = STAND.map((p) => [...p] as Vec3)
    world[8] = [0.1, 0, -0.4]
    world[10] = [0.1, 0.4, -0.4]
    world[12] = [0.1, 0.45, -0.4]
    world[14] = [0.1, 0.45, -0.55]
    const state = body(world)
    const left = rebuild(state.leftLeg!)
    close(left.thigh, FRONT)
    close(left.shin, DOWN)
    close(left.toe, FRONT)
    close(rebuild(state.rightLeg!).thigh, DOWN)
  })

  it('cổ chân ngoài khung hình hoặc bị che thì chân đó là null', () => {
    expect(body(STAND, (i) => (i === 10 ? { y: 1.1 } : {})).leftLeg).toBeNull()
    const hidden = body(STAND, (i) => (i === 11 ? { visibility: 0.2 } : {}))
    expect(hidden.rightLeg).toBeNull()
    expect(hidden.leftLeg).not.toBeNull()
  })

  it('gói cũ chỉ có 6 điểm vẫn dùng được, không có chân', () => {
    const state = body(STAND.slice(0, 6))
    expect(state.left).not.toBeNull()
    expect([state.leftLeg, state.rightLeg]).toEqual([null, null])
  })
})

describe('chân trên avatar', () => {
  const id: [number, number, number, number] = [0, 0, 0, 1]
  const m: MotionPose = {
    yaw: 0, pitch: 0, roll: 0, dx: 0, dy: 0, eyeLeft: 1, eyeRight: 1, mouth: 0, breath: 0, torsoRoll: 0, torsoYaw: 0,
    leftUpper: id, leftLower: id, rightUpper: id, rightLower: id, leftHand: id, rightHand: id, leftFingers: [], rightFingers: [],
    leftThigh: [0.1, 0.2, 0.3, 0.9], leftShin: [0.4, 0, 0, 0.9], leftFoot: [0, 0.5, 0, 0.8],
    rightThigh: id, rightShin: id, rightFoot: id,
  }
  it('soi gương đưa chân trái người thật sang chân phải avatar; VRM 0.x đổi dấu x, z', () => {
    const mirrored = toAvatarPose(m, { mirror: true, vrm0: false, moveGain: 0 }).bones
    expect(mirrored.rightUpperLeg).toEqual([0.1, -0.2, -0.3, 0.9])
    expect(mirrored.rightFoot).toEqual([0, -0.5, -0, 0.8])
    expect(mirrored.leftUpperLeg[3]).toBe(1)
    const v0 = toAvatarPose(m, { mirror: false, vrm0: true, moveGain: 0 }).bones
    expect(v0.leftUpperLeg).toEqual([-0.1, 0.2, -0.3, 0.9])
  })
})
