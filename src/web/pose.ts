import { quatFromAngles, type Angles } from '../shared/motion'
import type { Quat } from '../shared/types'

/** Trạng thái đã làm mượt, theo người điều khiển, CHƯA soi gương. */
export type MotionPose = Angles & {
  dx: number
  dy: number
  eyeLeft: number
  eyeRight: number
  mouth: number
  breath: number // radian
  leftArmZ: number // radian, VRM 1.0
  leftElbow: number
  rightArmZ: number
  rightElbow: number
  torsoRoll: number // độ
  torsoYaw: number
}

export type PoseOptions = { mirror: boolean; vrm0: boolean; moveGain: number }

export type AvatarPose = {
  bones: Record<
    'head' | 'neck' | 'chest' | 'spine' | 'leftUpperArm' | 'rightUpperArm' | 'leftLowerArm' | 'rightLowerArm',
    Quat
  >
  position: [number, number]
  blinkLeft: number
  blinkRight: number
  aa: number
}

const HEAD_SHARE = 0.7
const MOVE_LIMIT = 0.15 // mét

const limit = (v: number) => Math.min(MOVE_LIMIT, Math.max(-MOVE_LIMIT, v))
const aboutX = (a: number): Quat => [Math.sin(a / 2), 0, 0, Math.cos(a / 2)]
const aboutY = (a: number): Quat => [0, Math.sin(a / 2), 0, Math.cos(a / 2)]
const aboutZ = (a: number): Quat => [0, 0, Math.sin(a / 2), Math.cos(a / 2)]

/** Nơi DUY NHẤT xử lý soi gương và khác biệt giữa VRM 0.x với 1.0. */
export function toAvatarPose(m: MotionPose, o: PoseOptions): AvatarPose {
  const side = o.mirror ? -1 : 1
  const head = (share: number) =>
    quatFromAngles({
      // Đầu là con của thân, nên trừ phần thân đã xoay.
      yaw: (m.yaw - m.torsoYaw) * side * share,
      pitch: m.pitch * share,
      roll: (m.roll - m.torsoRoll) * side * share,
    })
  // Soi gương: tay phải của người thật điều khiển tay trái avatar, góc đổi dấu.
  const arms = o.mirror
    ? { lz: -m.rightArmZ, le: -m.rightElbow, rz: -m.leftArmZ, re: -m.leftElbow }
    : { lz: m.leftArmZ, le: m.leftElbow, rz: m.rightArmZ, re: m.rightElbow }
  // VRM 0.x: (x, y, z, w) -> (-x, y, -z, w), áp dụng sau bước soi gương.
  const fix = ([x, y, z, w]: Quat): Quat => (o.vrm0 ? [-x, y, -z, w] : [x, y, z, w])
  return {
    bones: {
      head: fix(head(HEAD_SHARE)),
      neck: fix(head(1 - HEAD_SHARE)),
      chest: fix(aboutX(m.breath)),
      spine: fix(quatFromAngles({ yaw: m.torsoYaw * side, pitch: 0, roll: m.torsoRoll * side })),
      leftUpperArm: fix(aboutZ(arms.lz)),
      rightUpperArm: fix(aboutZ(arms.rz)),
      leftLowerArm: fix(aboutY(arms.le)),
      rightLowerArm: fix(aboutY(arms.re)),
    },
    position: [limit(m.dx * o.moveGain) * side, limit(m.dy * o.moveGain)],
    blinkLeft: 1 - (o.mirror ? m.eyeRight : m.eyeLeft),
    blinkRight: 1 - (o.mirror ? m.eyeLeft : m.eyeRight),
    aa: m.mouth,
  }
}
